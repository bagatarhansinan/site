import { startEyes } from "./eyes.js";
import { initAiChat } from "./ai-chat.js";
import { initProjects } from "./projects.js";
import { initAnalytics } from "./analytics.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const bg = document.getElementById("bg");
bg.style.imageRendering = "auto";
const head = document.querySelector("header");
const scene = startEyes(bg, { reduced, avoid: () => (head ? [head.getBoundingClientRect()] : []) });

// arka plan durdur/oynat
const pauseBtn = document.getElementById("bg-pause");
if (reduced) pauseBtn?.remove();
pauseBtn?.addEventListener("click", () => {
  const on = pauseBtn.getAttribute("aria-pressed") !== "true";
  pauseBtn.setAttribute("aria-pressed", String(on));
  pauseBtn.setAttribute("aria-label", on ? "Arka plan animasyonunu oynat" : "Arka plan animasyonunu durdur");
  scene.setPaused(on);
});

// isim açılışta bir kez kod karakterlerinden çözülerek belirir (eş aralıklı yazı: kayma yok)
const h1 = document.querySelector("h1");
if (h1 && !reduced) {
  const name = h1.textContent, pool = "01{}<>/=+*#";
  h1.setAttribute("aria-label", name);
  const t0 = performance.now(), dur = 900;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur), k = Math.floor(p * name.length);
    h1.textContent = name.slice(0, k) + [...name.slice(k)].map((ch) => (ch === " " ? " " : pool[(Math.random() * pool.length) | 0])).join("");
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Sekme geçişi: bagatarhan_ai / projelerim
const tabAi = document.getElementById("tab-ai");
const tabProj = document.getElementById("tab-projects");
const panelAi = document.getElementById("panel-ai");
const panelProj = document.getElementById("panel-projects");

function selectTab(name) {
  const isProj = name === "projects";
  tabAi?.classList.toggle("active", !isProj);
  tabProj?.classList.toggle("active", isProj);
  tabAi?.setAttribute("aria-selected", String(!isProj));
  tabProj?.setAttribute("aria-selected", String(isProj));
  if (panelAi) panelAi.hidden = isProj;
  if (panelProj) panelProj.hidden = !isProj;
}

tabAi?.addEventListener("click", () => selectTab("ai"));
tabProj?.addEventListener("click", () => selectTab("projects"));
if (location.hash === "#projelerim") selectTab("projects");

initAnalytics();
initProjects();
initAiChat();

// cam yüzeylerde parlama fareyi izler (yalnızca fareli cihazlarda)
if (matchMedia("(hover: hover)").matches) {
  for (const el of document.querySelectorAll(".glass")) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
      el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  }
}
