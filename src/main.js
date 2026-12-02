import { startEyes } from "./eyes.js";
import { startGrain, startNight } from "./night.js";
import { initAiChat } from "./ai-chat.js";
import { initProjects } from "./projects.js";
import { initAnalytics } from "./analytics.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const bg = document.getElementById("bg");
// her ziyarette rastgele arka plan; ?bg=eyes veya ?bg=devre ile sabitlenebilir
const pick = new URLSearchParams(location.search).get("bg") || (Math.random() < 0.5 ? "eyes" : "devre");
if (pick === "eyes") { bg.style.imageRendering = "auto"; startEyes(bg, { reduced }); }
else startNight(bg, { reduced });
startGrain(document.getElementById("grain"), { reduced });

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
