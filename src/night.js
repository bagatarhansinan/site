// Özgün izometrik piksel-art "kod şehri" (canvas 2D, düşük çözünürlük + büyütme).
const TW = 16, TH = 8, N = 34;
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

// çokgeni piksel piksel doldurur (kenar yumuşatma yok, piksel-art görünümü için)
function poly(c, pts, color) {
  c.fillStyle = color;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const l = Math.round(xs[i]);
      c.fillRect(l, y, Math.max(1, Math.round(xs[i + 1]) - l), 1);
    }
  }
}

const C = {
  ground: ["#0d1322", "#0f1627", "#0b101d", "#121a2e"],
  lane: ["#0e2a3c", "#103044"],
  laneLine: "#1bbcd6",
  base: ["#25354f", "#18243a", "#101a2c"],
  tower: ["#263a58", "#16233a", "#0e1829"],
  core: ["#2b4466", "#1a2b47", "#111d33"],
  neon: ["#7df3ff", "#2de2ff", "#16a8c4"],
  magenta: ["#ff9ad0", "#ff4fa3", "#b82f73"],
  lights: ["#2de2ff", "#2de2ff", "#ff4fa3", "#ffd166", "#7dff9b"],
};

// 3x5 piksel yazı tipi: kod karakterleri
const GLYPHS = [
  "111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
  "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111",
  "011100100100011", "110001001001110", "001010100010001", "100010001010100", "111000000000111", "010111010111010",
].map((s) => [...s].map((v) => v === "1"));

export function startNight(canvas, { reduced = false } = {}) {
  const ctx = canvas.getContext("2d");
  let W, H, S, ox, oy, stat, beacons, blink, rain, raf, last = 0;
  const P = (x, y, z = 0) => [Math.round(ox + ((x - y) * TW) / 2), Math.round(oy + ((x + y) * TH) / 2 - z)];

  const tile = (c, x, y, color) => poly(c, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], color);
  function box(c, x, y, w, d, z0, z1, col) {
    poly(c, [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x, y + d, z1)], col[1]);
    poly(c, [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x + w, y, z1)], col[2]);
    poly(c, [P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)], col[0]);
  }
  function line(c, a, b, color) {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    c.fillStyle = color;
    for (let i = 0; i <= n; i++) c.fillRect(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), 1, 1);
  }
  function glyph(c, g, x, y) {
    for (let i = 0; i < 15; i++) if (GLYPHS[g][i]) c.fillRect(x + (i % 3), y + ((i / 3) | 0), 1, 1);
  }

  // veri şeritleri ve çekirdek
  const CORE = { x: 12, y: 14, w: 6, d: 5 };
  const LANES = [
    { a: [0, 8.5], b: [N, 8.5] },
    { a: [14.5, 8.5], b: [14.5, CORE.y] },
    { a: [4, 21.5], b: [CORE.x + CORE.w + 4, 21.5] },
    { a: [CORE.x + CORE.w / 2, CORE.y + CORE.d], b: [CORE.x + CORE.w / 2, 21.5] },
  ];
  const kind = (x, y) => (y === 8 || ((x === 14) && y > 8 && y < CORE.y) || (y === 21 && x > 3 && x < CORE.x + CORE.w + 4) || (x === 14 && y >= CORE.y + CORE.d && y <= 21) ? 1 : 0);
  const inCore = (x, y) => x > CORE.x - 3 && x < CORE.x + CORE.w + 2 && y > CORE.y - 3 && y < CORE.y + CORE.d + 2;

  function core(c) {
    const { x, y, w, d } = CORE;
    box(c, x, y, w, d, 0, 3, C.base);
    box(c, x + 1, y + 0.8, w - 2, d - 1.6, 3, 20, C.core);
    box(c, x + 2, y + 1.6, w - 4, d - 3.2, 20, 34, C.core);
    box(c, x + 2.3, y + 1.9, w - 4.6, d - 3.8, 34, 36, C.neon);
    // yüzlerde neon şeritler
    for (let z = 6; z < 20; z += 4) { line(c, P(x + 1, y + d - 0.8, z), P(x + w - 1, y + d - 0.8, z), "#16a8c4"); line(c, P(x + w - 1, y + 0.8, z), P(x + w - 1, y + d - 0.8, z), "#0f6f85"); }
  }

  function tower(c, x, y, h, r) {
    const w = 0.8, d = 0.8;
    box(c, x + 0.1, y + 0.1, w, d, 0, h, C.tower);
    for (let s = 0.12; s < w; s += 0.2) for (let z = 4; z < h - 2; z += 3) {
      if (r() > 0.4) continue;
      const col = C.lights[(r() * C.lights.length) | 0];
      const [px, py] = P(x + 0.1 + s, y + 0.1 + d, z); c.fillStyle = col; c.fillRect(px, py, 1, 1);
      if (r() < 0.12) blink.push([px, py, col, r() * 6]);
    }
    for (let s = 0.12; s < d; s += 0.2) for (let z = 4; z < h - 2; z += 3) {
      if (r() > 0.4) continue;
      const col = C.lights[(r() * C.lights.length) | 0];
      const [px, py] = P(x + 0.1 + w, y + 0.1 + s, z); c.fillStyle = col; c.fillRect(px, py, 1, 1);
    }
    if (r() < 0.4) { const [px, py] = P(x + 0.5, y + 0.5, h); c.fillStyle = "#3a4f72"; c.fillRect(px, py - 4, 1, 4); c.fillStyle = "#ff4fa3"; c.fillRect(px, py - 5, 1, 1); blink.push([px, py - 5, "#ff4fa3", r() * 6]); }
  }

  function beacon(c, x, y, mag) {
    const col = mag ? C.magenta : C.neon;
    box(c, x, y, 0.2, 0.2, 0, 12, C.base);
    box(c, x - 0.05, y - 0.05, 0.3, 0.3, 12, 14, col);
    const [sx, sy] = P(x + 0.1, y + 0.1, 13);
    beacons.push([sx, sy, 30, x * 2.7, mag]);
  }

  function build() {
    S = Math.max(3, Math.min(6, Math.round(innerWidth / 300)));
    W = Math.ceil(innerWidth / S); H = Math.ceil(innerHeight / S);
    canvas.width = W; canvas.height = H;
    ox = W / 2; oy = H / 2 - (N * TH) / 2 + 6;
    beacons = []; blink = [];
    stat = document.createElement("canvas"); stat.width = W; stat.height = H;
    const c = stat.getContext("2d");
    const r = rnd(11);

    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#04060d"); sky.addColorStop(1, "#0a0f1c");
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.002; i++) { c.fillStyle = `rgba(190,220,255,${0.2 + r() * 0.5})`; c.fillRect((r() * W) | 0, (r() * H * 0.6) | 0, 1, 1); }

    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = kind(x, y);
      const pal = k ? C.lane : C.ground;
      tile(c, x, y, pal[(r() * pal.length) | 0]);
      if (!k && r() < 0.35) { // devre izi
        const a = P(x + 0.2 + r() * 0.2, y + 0.3, 0), b = P(x + 0.5 + r() * 0.3, y + 0.3, 0);
        line(c, a, b, "#16304a");
      }
    }
    for (const L of LANES) line(c, P(L.a[0], L.a[1]), P(L.b[0], L.b[1]), C.laneLine);

    const items = [{ d: CORE.x + CORE.w / 2 + CORE.y + CORE.d / 2, f: () => core(c) }];
    [[11.2, 20.4, 0], [18.8, 20.4, 1], [13.4, 12.4, 1], [16.2, 7.2, 0], [13.6, 5.4, 1], [9.6, 22.8, 0]].forEach(([x, y, m]) => items.push({ d: x + y, f: () => beacon(c, x, y, m) }));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (kind(x, y) || inCore(x, y)) continue;
      if (r() < 0.17) { const h = 8 + ((r() * 34) | 0), seed = (x * 31 + y * 17) | 0; items.push({ d: x + y + 0.5, f: () => tower(c, x, y, h, rnd(seed)) }); }
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();

    rain = Array.from({ length: Math.floor(W / 5) }, (_, i) => ({ x: i * 5 + 1, y: -r() * H, v: 18 + r() * 34, n: 5 + ((r() * 9) | 0), on: r() < 0.4 }));
  }

  const pulses = LANES.map((L, i) => Array.from({ length: 3 }, (_, j) => ({ u: j / 3, v: 0.05 + 0.04 * ((i + j) % 3), m: (i + j) % 2 })));

  function draw(t, dt) {
    const c = ctx;
    c.globalCompositeOperation = "source-over";
    c.drawImage(stat, 0, 0);

    // veri paketleri şeritlerde akar
    LANES.forEach((L, i) => pulses[i].forEach((p) => {
      p.u = (p.u + p.v * dt) % 1;
      for (let k = 0; k < 6; k++) {
        const u = p.u - k * 0.012; if (u < 0) continue;
        const [px, py] = P(L.a[0] + (L.b[0] - L.a[0]) * u, L.a[1] + (L.b[1] - L.a[1]) * u);
        c.fillStyle = k === 0 ? "#ffffff" : (p.m ? `rgba(255,79,163,${1 - k / 6})` : `rgba(45,226,255,${1 - k / 6})`);
        c.fillRect(px, py, 1, 1);
      }
    }));
    // yanıp sönen pencereler
    for (const [x, y, col, ph] of blink) if (Math.sin(t * 3 + ph) > 0.2) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } else { c.fillStyle = "#0a1020"; c.fillRect(x, y, 1, 1); }

    c.globalCompositeOperation = "lighter";
    for (const [x, y, rad, ph, mag] of beacons) {
      const f = 0.75 + 0.25 * Math.sin(t * 4 + ph);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, mag ? `rgba(255,79,163,${0.5 * f})` : `rgba(45,226,255,${0.5 * f})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // çekirdek: ışın ve genişleyen halkalar
    const cx = CORE.x + CORE.w / 2, cy = CORE.y + CORE.d / 2;
    const [bx, by] = P(cx, cy, 36);
    const beam = c.createLinearGradient(0, by, 0, 0);
    beam.addColorStop(0, "rgba(45,226,255,.45)"); beam.addColorStop(1, "rgba(45,226,255,0)");
    c.fillStyle = beam; c.fillRect(bx - 2, 0, 5, by);
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.35 + i / 3) % 1, rr = 4 + ph * 14;
      const [rx, ry] = P(cx, cy, 3);
      c.strokeStyle = `rgba(45,226,255,${0.55 * (1 - ph)})`; c.lineWidth = 1;
      c.beginPath(); c.ellipse(rx, ry, rr * (TW / 2) * 0.75, rr * (TH / 2) * 0.75, 0, 0, Math.PI * 2); c.stroke();
    }

    // yağan kod
    for (const d of rain) {
      if (!d.on) { if (Math.random() < dt * 0.15) d.on = true; continue; }
      d.y += d.v * dt;
      if (d.y - d.n * 6 > H) { d.y = -Math.random() * 30; d.on = Math.random() < 0.6; continue; }
      for (let k = 0; k < d.n; k++) {
        const gy = Math.round(d.y - k * 6); if (gy < -5 || gy > H) continue;
        c.fillStyle = k === 0 ? "rgba(210,255,240,.95)" : `rgba(45,226,255,${0.5 * (1 - k / d.n)})`;
        glyph(c, (d.x * 7 + ((gy / 6) | 0) * 13 + ((t * 2) | 0) * (k % 3 === 0 ? 1 : 0)) % GLYPHS.length, d.x, gy);
      }
    }
    c.globalCompositeOperation = "source-over";
  }

  function frame(ts) {
    const t = ts / 1000, dt = Math.min(0.05, t - last); last = t;
    draw(t, dt);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (!innerWidth || !innerHeight) return; // gizli sekme: boyut gelince resize tetikler
    build();
    draw(2, 0); // ilk kare hemen çizilir (sekme gizliyse rAF çalışmaz)
    if (!reduced) raf = requestAnimationFrame(frame);
  }
  start();
  let to;
  addEventListener("resize", () => { clearTimeout(to); to = setTimeout(start, 150); });
  if (!reduced) addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    canvas.style.transform = `translate(${(-x * 14).toFixed(1)}px, ${(-y * 10).toFixed(1)}px) scale(1.04)`;
  });
}

// ASCII karakter dokusu: rastgele kod karakterlerinden oluşan tekrar eden döşeme
export function startGrain(el, { reduced = false } = {}) {
  const T = 192, t = document.createElement("canvas");
  t.width = t.height = T;
  const c = t.getContext("2d"), r = rnd(3), chars = "01{}<>/;=()[]*#+-_";
  c.font = "10px Consolas, monospace"; c.textBaseline = "top";
  for (let y = 0; y < T; y += 12) for (let x = 0; x < T; x += 8) {
    if (r() < 0.55) continue;
    c.fillStyle = `rgba(120,230,255,${0.08 + r() * 0.14})`;
    c.fillText(chars[(r() * chars.length) | 0], x, y);
  }
  el.style.backgroundImage = `url(${t.toDataURL()})`;
  el.style.backgroundSize = `${T}px ${T}px`;
  if (!reduced) el.style.animation = "grain 1.6s steps(8) infinite";
}
