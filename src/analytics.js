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
  };

  sendVisit({ ...base, event: "enter", duration_sec: 0 }, false);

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
