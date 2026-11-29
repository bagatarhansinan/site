import { startGrain, startNight } from "./night.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
startNight(document.getElementById("bg"), { reduced });
startGrain(document.getElementById("grain"), { reduced });
