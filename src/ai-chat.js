const API_BASE = "https://api.bagatarhan.com.tr";

export function initAiChat() {
  const log = document.getElementById("ai-log");
  const form = document.getElementById("ai-form");
  const input = document.getElementById("ai-input");
  const sendBtn = document.getElementById("ai-send");
  const quotaEl = document.getElementById("ai-quota");
  const chips = document.querySelectorAll(".ai-chip");
  if (!log || !form || !input || !sendBtn || !quotaEl) return;

  const history = [];
  let busy = false;
  let remaining = 10;
  let limit = 10;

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
      if (busy || document.hidden || remaining <= 0) {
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

  function renderQuota() {
    quotaEl.textContent = `${remaining}/${limit} hak`;
    quotaEl.classList.toggle("empty", remaining <= 0);
    if (remaining <= 0) {
      input.disabled = true;
      sendBtn.disabled = true;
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

  async function sendMessage(text) {
    const clean = text.trim();
    if (!clean || busy || remaining <= 0) return;

    busy = true;
    input.value = "";
    input.disabled = true;
    sendBtn.disabled = true;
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
      }
    } catch {
      thinking.remove();
      appendLine("err", "API'ye ulaşılamadı, birazdan tekrar dene.");
    } finally {
      busy = false;
      if (remaining > 0) {
        input.disabled = false;
        sendBtn.disabled = false;
        input.focus();
      }
      renderQuota();
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  for (const chip of chips) {
    chip.addEventListener("click", () => {
      const preset = chip.dataset.q || "";
      if (chip.dataset.fill === "1") {
        input.value = preset;
        input.focus();
      } else {
        sendMessage(preset);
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
