const API_BASE = "https://api.bagatarhan.com.tr";

let cachedSessionId = "";

export function getSessionId() {
  if (cachedSessionId) return cachedSessionId;
  try {
    cachedSessionId = sessionStorage.getItem("bag_sid") || "";
    if (!cachedSessionId) {
      cachedSessionId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).slice(0, 16);
      sessionStorage.setItem("bag_sid", cachedSessionId);
    }
  } catch {
    cachedSessionId = String(Date.now());
  }
  return cachedSessionId;
}

function getVisitCount() {
  try {
    const counted = sessionStorage.getItem("bag_vc_done");
    let count = Number.parseInt(localStorage.getItem("bag_vc") || "0", 10) || 0;
    if (!counted) {
      count += 1;
      localStorage.setItem("bag_vc", String(count));
      sessionStorage.setItem("bag_vc_done", "1");
    }
    return count;
  } catch {
    return 1;
  }
}

function detectClientOS() {
  const ua = navigator.userAgent || "";
  if (/Windows NT 10/i.test(ua)) return "Windows";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "";
}

function getScreenInfo() {
  try {
    return `${window.screen.width}x${window.screen.height}`;
  } catch {
    return "";
  }
}

function sendVisit(payload, useBeacon = false) {
  const url = `${API_BASE}/api/visit`;
  const data = JSON.stringify(payload);
  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([data], { type: "text/plain;charset=UTF-8" }));
    return;
  }
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: data,
    keepalive: true,
  }).catch(() => {});
}

export function initAnalytics() {
  const sid = getSessionId();
  const startedAt = Date.now();
  let leftSent = false;

  const base = {
    session_id: sid,
    path: location.pathname + location.search,
    referrer: document.referrer || "",
    os: detectClientOS(),
    screen: getScreenInfo(),
    visit_count: getVisitCount(),
  };

  sendVisit({ ...base, event: "enter", duration_sec: 0 }, false);

  // Proje kartları ve sosyal medya link tıklamaları
  document.addEventListener("click", (e) => {
    const a = e.target?.closest?.("a[href]");
    if (!a) return;
    const bold = a.querySelector("b")?.textContent?.trim();
    const label = (bold || a.textContent || a.getAttribute("aria-label") || a.getAttribute("href") || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!label) return;
    sendVisit({ ...base, event: "click", target: label, duration_sec: Math.round((Date.now() - startedAt) / 1000) }, true);
  });

  function sendLeave() {
    if (leftSent) return;
    leftSent = true;
    const duration_sec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    sendVisit({ ...base, event: "leave", duration_sec }, true);
  }

  addEventListener("pagehide", sendLeave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") sendLeave();
  });
}
