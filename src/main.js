import { startGrain, startNight } from "./night.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
startNight(document.getElementById("bg"), { reduced });
startGrain(document.getElementById("grain"), { reduced });

// cam yüzeylerde parlama fareyi izler
for (const el of document.querySelectorAll(".card, .links a, .avatar")) {
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  });
}
