const API_BASE = "https://api.bagatarhan.com.tr";

export function initAiChat() {
  const log = document.getElementById("ai-log");
  const form = document.getElementById("ai-form");
  const input = document.getElementById("ai-input");
  const sendBtn = document.getElementById("ai-send");
  const micBtn = document.getElementById("ai-mic");
  const micTime = document.getElementById("ai-mic-time");
  const ttsBtn = document.getElementById("ai-tts");
  const quotaEl = document.getElementById("ai-quota");
  const chips = document.querySelectorAll(".ai-chip");
  if (!log || !form || !input || !sendBtn || !quotaEl) return;

  const history = [];
  let busy = false;
  let remaining = 10;
  let limit = 10;
  let ttsEnabled = true;

  // Sesli kayıt durumu
  let recorder = null;
  let recStream = null;
  let recChunks = [];
  let recTick = null;
  let recStart = 0;
  const MAX_REC_SEC = 15;

  // 20 sn hareketsizlikte yerel kontrol mesajları (kota ve Neuron harcamaz)
  const IDLE_MS = 20000;
  const MAX_IDLE_NUDGES = 3;
  const IDLE_PROMPTS = [
    "Hâlâ orada mısın? Bazar'ı mı inceliyorsun yoksa soracak bir şeyin mi var?",
    "Sessizlik çöktü... Merak ettiğin bir şey varsa sor ya da Sinan'a kısa bir ileti bırak.",
    "Buradayım, beklemedeyim. Projelerden biri hakkında teknik detay ister misin?",
    "Ekrana dalıp gittin galiba :) İstersen Sinan'a bir selam iletebilirim.",
  ];
  let idleTimer = null;
  let idleStreak = 0;
  let idleIdx = 0;

  function scheduleIdle() {
    clearTimeout(idleTimer);
    if (remaining <= 0 || idleStreak >= MAX_IDLE_NUDGES) return;
    idleTimer = setTimeout(() => {
      if (busy || recorder || document.hidden || remaining <= 0) {
        scheduleIdle();
        return;
      }
      appendLine("bot", IDLE_PROMPTS[idleIdx % IDLE_PROMPTS.length]);
      idleIdx += 1;
      idleStreak += 1;
      scheduleIdle();
    }, IDLE_MS);
  }

  function resetIdle() {
    idleStreak = 0;
    scheduleIdle();
  }

  let currentAudio = null;
  let currentAudioUrl = null;

  function stopAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakFallback(text) {
    if (!ttsEnabled || !("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "tr-TR";
      u.rate = 1.04;
      const trVoice = window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("tr"));
      if (trVoice) u.voice = trVoice;
      window.speechSynthesis.speak(u);
    } catch {
      // tarayıcı ses sentezini desteklemiyorsa sessiz geç
    }
  }

  async function speakTurkish(text) {
    if (!ttsEnabled || !text) return;
    stopAudio();
    try {
      const res = await fetch(`${API_BASE}/api/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 420) }),
      });
      if (!res.ok) {
        speakFallback(text);
        return;
      }
      const blob = await res.blob();
      if (!ttsEnabled) return;
      currentAudioUrl = URL.createObjectURL(blob);
      currentAudio = new Audio(currentAudioUrl);
      currentAudio.onended = () => stopAudio();
      await currentAudio.play();
    } catch {
      speakFallback(text);
    }
  }

  function setControlsDisabled(disabled) {
    input.disabled = disabled || remaining <= 0;
    sendBtn.disabled = disabled || remaining <= 0;
    if (micBtn) micBtn.disabled = disabled || remaining <= 0;
  }

  function renderQuota() {
    quotaEl.textContent = `${remaining}/${limit} hak`;
    quotaEl.classList.toggle("empty", remaining <= 0);
    if (remaining <= 0) {
      setControlsDisabled(true);
      input.placeholder = "Bugünlük soru hakkın doldu. Yarın tekrar gel.";
    }
  }

  function appendLine(role, text, badge = "") {
    const row = document.createElement("div");
    row.className = `ai-msg ai-${role}`;
    const prefix = document.createElement("span");
    prefix.className = "ai-prefix";
    prefix.textContent = role === "user" ? "> " : role === "err" ? "! " : "ai> ";
    const body = document.createElement("span");
    body.textContent = text;
    row.append(prefix, body);
    if (badge) {
      const b = document.createElement("span");
      b.className = "ai-badge";
      b.textContent = badge;
      row.append(b);
    }
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  async function refreshQuota() {
    try {
      const res = await fetch(`${API_BASE}/api/quota`);
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.limit === "number") limit = data.limit;
      if (typeof data.remaining === "number") remaining = data.remaining;
      renderQuota();
    } catch {
      quotaEl.textContent = "çevrimdışı";
    }
  }

  async function sendMessage(text, fromVoice = false) {
    const clean = text.trim();
    if (!clean || busy || remaining <= 0) return;

    busy = true;
    input.value = "";
    setControlsDisabled(true);
    appendLine("user", clean);
    const thinking = appendLine("bot", "düşünüyor...");

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, history: history.slice(-6) }),
      });
      const data = await res.json().catch(() => ({}));
      thinking.remove();

      if (typeof data.limit === "number") limit = data.limit;
      if (typeof data.remaining === "number") remaining = data.remaining;

      if (!res.ok) {
        appendLine("err", data.error || "Bir hata oluştu, tekrar dene.");
      } else {
        const badge = data.message_saved ? `ileti kaydedildi #${data.message_saved.id}` : "";
        appendLine("bot", data.reply || "...", badge);
        history.push({ role: "user", content: clean });
        history.push({ role: "assistant", content: data.reply || "" });
        if (fromVoice && ttsEnabled) speakTurkish(data.reply);
      }
    } catch {
      thinking.remove();
      appendLine("err", "API'ye ulaşılamadı, birazdan tekrar dene.");
    } finally {
      busy = false;
      setControlsDisabled(false);
      if (remaining > 0) input.focus();
      renderQuota();
      resetIdle();
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function sendVoiceBlob(blob) {
    if (!blob || blob.size < 400 || remaining <= 0) {
      appendLine("err", "Ses kaydı çok kısa, biraz daha uzun konuş.");
      return;
    }
    busy = true;
    setControlsDisabled(true);
    const thinking = appendLine("bot", "ses çözülüyor...");

    try {
      const audioB64 = await blobToBase64(blob);
      const res = await fetch(`${API_BASE}/api/voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: audioB64, history: history.slice(-6) }),
      });
      const data = await res.json().catch(() => ({}));
      thinking.remove();

      if (typeof data.limit === "number") limit = data.limit;
      if (typeof data.remaining === "number") remaining = data.remaining;

      if (!res.ok) {
        appendLine("err", data.error || "Ses işlenemedi, tekrar dene.");
      } else {
        if (data.transcript) appendLine("user", data.transcript, "ses");
        const badge = data.message_saved ? `ileti kaydedildi #${data.message_saved.id}` : "";
        appendLine("bot", data.reply || "...", badge);
        history.push({ role: "user", content: data.transcript || "" });
        history.push({ role: "assistant", content: data.reply || "" });
        speakTurkish(data.reply);
      }
    } catch {
      thinking.remove();
      appendLine("err", "Sesli API'ye ulaşılamadı, tekrar dene.");
    } finally {
      busy = false;
      setControlsDisabled(false);
      renderQuota();
      resetIdle();
    }
  }

  function stopRecording() {
    clearInterval(recTick);
    recTick = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    if (recStream) {
      for (const tr of recStream.getTracks()) tr.stop();
      recStream = null;
    }
    if (micBtn) {
      micBtn.classList.remove("rec");
    }
    if (micTime) micTime.textContent = "";
  }

  async function toggleRecording() {
    if (busy || remaining <= 0) return;
    if (recorder && recorder.state === "recording") {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      appendLine("err", "Bu tarayıcı mikrofon kaydını desteklemiyor.");
      return;
    }
    try {
      stopAudio();
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      recorder = mime ? new MediaRecorder(recStream, { mimeType: mime }) : new MediaRecorder(recStream);
      recChunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recChunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recChunks, { type: recorder?.mimeType || "audio/webm" });
        recorder = null;
        sendVoiceBlob(blob);
      };
      recorder.start();
      recStart = Date.now();
      micBtn.classList.add("rec");
      if (micTime) micTime.textContent = "0:00";
      recTick = setInterval(() => {
        const sec = Math.floor((Date.now() - recStart) / 1000);
        if (micTime) micTime.textContent = `0:${String(sec).padStart(2, "0")}`;
        if (sec >= MAX_REC_SEC) stopRecording();
      }, 250);
    } catch {
      stopRecording();
      appendLine("err", "Mikrofon izni verilmedi.");
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(input.value, false);
  });

  if (micBtn) {
    micBtn.addEventListener("click", () => {
      resetIdle();
      toggleRecording();
    });
  }

  if (ttsBtn) {
    ttsBtn.addEventListener("click", () => {
      ttsEnabled = !ttsEnabled;
      ttsBtn.classList.toggle("on", ttsEnabled);
      ttsBtn.textContent = ttsEnabled ? "ses: açık" : "ses: kapalı";
      if (!ttsEnabled) stopAudio();
    });
  }

  for (const chip of chips) {
    chip.addEventListener("click", () => {
      const preset = chip.dataset.q || "";
      if (chip.dataset.fill === "1") {
        input.value = preset;
        input.focus();
      } else {
        sendMessage(preset, false);
      }
    });
  }

  for (const ev of ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"]) {
    addEventListener(ev, resetIdle, { passive: true });
  }
  input.addEventListener("input", resetIdle);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleIdle();
  });

  refreshQuota();
  scheduleIdle();
}
