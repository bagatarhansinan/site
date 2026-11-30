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
initAnalytics();
initProjects();
initAiChat();

// cam yüzeylerde parlama fareyi izler
for (const el of document.querySelectorAll(".card, .links a, .avatar, .ai-box")) {
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  });
}
