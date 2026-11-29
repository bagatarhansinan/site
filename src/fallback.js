// WebGPU olmayan tarayıcılar için: aynı simit, metin karakterleriyle (CPU).
export function startFallback(el, reduced) {
  const W = 100, H = 44, K = 60, R = ".,-~:;=!*#$@";
  let A = 0, B = 0;
  function frame() {
    const b = new Array(W * H).fill(" "), z = new Array(W * H).fill(0);
    const sA = Math.sin(A), cA = Math.cos(A), sB = Math.sin(B), cB = Math.cos(B);
    for (let j = 0; j < 6.28; j += 0.07) {
      const ct = Math.cos(j), st = Math.sin(j);
      for (let i = 0; i < 6.28; i += 0.02) {
        const sp = Math.sin(i), cp = Math.cos(i), h = ct + 2;
        const D = 1 / (sp * h * sA + st * cA + 5), t = sp * h * cA - st * sA;
        const x = 0 | (W / 2 + K * D * (cp * h * cB - t * sB));
        const y = 0 | (H / 2 + (K / 2) * D * (cp * h * sB + t * cB));
        const o = x + W * y;
        const N = 0 | (8 * ((st * sA - sp * ct * cA) * cB - sp * ct * sA - st * cA - cp * ct * sB));
        if (y > 0 && y < H && x > 0 && x < W && D > z[o]) { z[o] = D; b[o] = R[N > 0 ? N : 0]; }
      }
    }
    let s = "";
    for (let k = 0; k < W * H; k++) s += k % W ? b[k] : "\n" + b[k];
    el.textContent = s;
    A += 0.03; B += 0.015;
  }
  frame();
  if (!reduced) setInterval(frame, 50);
}
