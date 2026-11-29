// Özgün izometrik piksel-art "devre kartı şehri" (canvas 2D, düşük çözünürlük + büyütme).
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
function line(c, a, b, color) {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1;
  c.fillStyle = color;
  for (let i = 0; i <= n; i++) c.fillRect(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), 1, 1);
}

// tek renk ailesi: yazılım (terminal) yeşili
const G = { hi: "#b9ffd2", bright: "#3dff8a", mid: "#1fd16a", low: "#0f8a45", dim: "#0a5a2e" };
const C = {
  ground: ["#06200f", "#072512", "#051a0c", "#082a15"],
  slab: ["#0a301a", "#0b381e", "#052012"],
  trace: G.mid,
  traceBus: G.low,
  shadow: "#021208",
  pad: G.bright,
  via: G.dim,
  silk: "#8fe6ae",
  chip: ["#16261c", "#0e1912", "#09110c"],
  metal: ["#2f4a3a", "#1f3428", "#15241c"],
  capA: ["#24553a", "#183d29", "#0f281b"],
  capB: ["#1b4430", "#123022", "#0b2016"],
  res: ["#24382c", "#18281f", "#101b15"],
  gold: "#7fe0a8",
  leds: [G.bright, G.mid, G.hi, G.bright, G.low],
};

// 3x5 piksel yazı tipi
const F = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111",
  U: "101101101101111", C: "111100100100111", R: "110101110101101", "{": "011100100100011", "}": "110001001001110",
  "<": "001010100010001", ">": "100010001010100", "=": "111000000000111", "+": "010111010111010",
  "/": "001001010100100", "-": "000000111000000", "\\": "100100010001001", "|": "010010010010010",
  A: "010101111101101", B: "110101110101110", G: "011100101101011", T: "111010010010010", H: "101101111101101", N: "101111111101101",
};
for (const k in F) F[k] = [...F[k]].map((v) => v === "1");
const RAIN = "0123456789{}<>=+";
function glyph(c, ch, x, y) {
  const g = F[ch]; if (!g) return;
  for (let i = 0; i < 15; i++) if (g[i]) c.fillRect(x + (i % 3), y + ((i / 3) | 0), 1, 1);
}
function text(c, str, x, y, color) { c.fillStyle = color; for (let i = 0; i < str.length; i++) glyph(c, str[i], x + i * 4, y); }

export function startNight(canvas, { reduced = false } = {}) {
  const ctx = canvas.getContext("2d");
  let W, H, S, ox, oy, stat, cover, traces, allSamples, blink, flashes, rain, raf, last = 0, mouse = null;
  let bolts = [], sparks = [], nextCrackle = 0;
  const P = (x, y, z = 0) => [Math.round(ox + ((x - y) * TW) / 2), Math.round(oy + ((x + y) * TH) / 2 - z)];

  const tile = (c, x, y, color) => poly(c, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], color);
  function box(c, x, y, w, d, z0, z1, col) {
    poly(c, [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x, y + d, z1)], col[1]);
    poly(c, [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x + w, y, z1)], col[2]);
    poly(c, [P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)], col[0]);
  }
  function disc(c, cx, cy, rad, z, color) {
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push(P(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, z)); }
    poly(c, pts, color);
  }
  function rectOutline(c, x, y, w, d, color) {
    line(c, P(x, y), P(x + w, y), color); line(c, P(x + w, y), P(x + w, y + d), color);
    line(c, P(x + w, y + d), P(x, y + d), color); line(c, P(x, y + d), P(x, y), color);
  }

  // iz: dik parçalardan oluşan yol; animasyon için piksel örnekleri tutar
  function makeTrace(c, pts, r, color) {
    const samples = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = P(pts[i][0], pts[i][1]), b = P(pts[i + 1][0], pts[i + 1][1]);
      const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1;
      const w0 = pts[i][0] + pts[i][1], w1 = pts[i + 1][0] + pts[i + 1][1];
      for (let k = 0; k < n; k++) { const u = k / n; samples.push([Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u), w0 + (w1 - w0) * u]); }
    }
    c.fillStyle = C.shadow; for (const [x, y] of samples) c.fillRect(x, y + 1, 1, 1);
    c.fillStyle = color; for (const [x, y] of samples) c.fillRect(x, y, 1, 1);
    for (const s of [samples[0], samples[samples.length - 1]]) if (s) { c.fillStyle = C.pad; c.fillRect(s[0] - 1, s[1] - 1, 3, 3); c.fillStyle = C.shadow; c.fillRect(s[0], s[1], 1, 1); }
    // her izde 1-2 kod akışı: karakter dizisi iz boyunca kayar
    const streams = Array.from({ length: 1 + ((r() * 2) | 0) }, () => ({
      i: r() * samples.length, v: 16 + r() * 22, m: r() < 0.18,
      chars: Array.from({ length: 3 + ((r() * 6) | 0) }, () => RAIN[(r() * RAIN.length) | 0]).join(""),
    }));
    return { samples, streams };
  }

  function chip(c, o, r) {
    const { x, y, w, d, h } = o;
    box(c, x, y, w, d, 0, h, C.chip);
    // kat çizgileri: çipler bina gibi görünsün
    for (let z = 6; z < h - 1; z += 6) { line(c, P(x, y + d, z), P(x + w, y + d, z), "#12172a"); line(c, P(x + w, y, z), P(x + w, y + d, z), "#0b1020"); }
    c.fillStyle = C.gold;
    for (let s = 0.1; s < w; s += 0.2) { const p = P(x + s, y + d + 0.1, 0); c.fillRect(p[0], p[1], 1, 1); }
    for (let s = 0.1; s < d; s += 0.2) { const p = P(x + w + 0.1, y + s, 0); c.fillRect(p[0], p[1], 1, 1); }
    // yüzlerde led pencereler, bazıları yanıp söner
    for (let s = 0.12; s < w; s += 0.2) for (let z = 3; z < h - 1; z += 3) if (r() < 0.38) {
      const p = P(x + s, y + d, z), col = C.leds[(r() * C.leds.length) | 0];
      c.fillStyle = col; c.fillRect(p[0], p[1], 1, 1);
      if (r() < 0.16) blink.push([p[0], p[1], col, r() * 6]);
    }
    for (let s = 0.12; s < d; s += 0.2) for (let z = 3; z < h - 1; z += 3) if (r() < 0.38) {
      const p = P(x + w, y + s, z); c.fillStyle = C.leds[(r() * C.leds.length) | 0]; c.fillRect(p[0], p[1], 1, 1);
    }
    // tepe: neon ya da sade kenar, 1. pin işareti, çatı ünitesi
    const rim = h > 14 && r() < 0.4 ? (r() < 0.6 ? G.bright : G.mid) : "#24382c";
    line(c, P(x, y + d, h), P(x + w, y + d, h), rim); line(c, P(x + w, y, h), P(x + w, y + d, h), rim);
    const n = P(x + 0.22, y + 0.22, h); c.fillStyle = "#6fbf8f"; c.fillRect(n[0], n[1], 1, 1);
    if (h > 12 && r() < 0.6) box(c, x + w * 0.45, y + d * 0.2, w * 0.35, d * 0.3, h, h + 2.5, C.metal);
    if (h > 10 && r() < 0.5) { const t = P(x + w / 2, y + d / 2, h); c.fillStyle = "#2f4a3a"; c.fillRect(t[0], t[1] - 3, 1, 3); c.fillStyle = G.bright; c.fillRect(t[0], t[1] - 4, 1, 1); blink.push([t[0], t[1] - 4, G.bright, r() * 6]); }
  }

  function cap(c, o) {
    const { x, y, h, col } = o;
    disc(c, x + 0.35, y + 0.35, 0.36, 0, col[2]);
    box(c, x, y, 0.7, 0.7, 0, h, col);
    disc(c, x + 0.35, y + 0.35, 0.3, h, col[0]);
    const p = P(x + 0.35, y + 0.35, h); c.fillStyle = "#b9ffd2"; c.fillRect(p[0] - 1, p[1], 3, 1); c.fillRect(p[0], p[1] - 1, 1, 3);
  }

  // işlemci: kapağı bir kod ekranı; logo bu ekranın içinde yazılı
  const CPU = { x: 19, y: 8, w: 6, d: 6 };
  const PLATE = "#03170b";
  function cpu(c) {
    const { x, y, w, d } = CPU;
    box(c, x, y, w, d, 0, 3, C.chip);
    c.fillStyle = C.gold;
    for (let s = 0.15; s < w; s += 0.18) { const p = P(x + s, y + d + 0.1, 0); c.fillRect(p[0], p[1], 1, 1); }
    for (let s = 0.15; s < d; s += 0.18) { const p = P(x + w + 0.1, y + s, 0); c.fillRect(p[0], p[1], 1, 1); }
    box(c, x + 0.3, y + 0.3, w - 0.6, d - 0.6, 3, 5, C.metal);
    box(c, x + 0.5, y + 0.5, w - 1, d - 1, 5, 6, [PLATE, "#0b2416", "#071a10"]);
    line(c, P(x + 0.5, y + d - 0.5, 6), P(x + w - 0.5, y + d - 0.5, 6), G.mid);
    line(c, P(x + w - 0.5, y + 0.5, 6), P(x + w - 0.5, y + d - 0.5, 6), G.low);
  }

  function build() {
    S = Math.max(3, Math.min(6, Math.round(innerWidth / 300)));
    W = Math.ceil(innerWidth / S); H = Math.ceil(innerHeight / S);
    canvas.width = W; canvas.height = H;
    ox = W / 2; oy = H / 2 - (N * TH) / 2 + 8;
    blink = []; traces = []; flashes = [];
    stat = document.createElement("canvas"); stat.width = W; stat.height = H;
    const c = stat.getContext("2d", { willReadFrequently: true });
    const r = rnd(21);

    // bileşen yerleşimi (önce plan, sonra çizim)
    const comps = [], used = new Set();
    const mark = (x, y, w, d) => { for (let i = Math.floor(x); i < x + w; i++) for (let j = Math.floor(y); j < y + d; j++) used.add(i + "," + j); };
    mark(CPU.x - 0.5, CPU.y - 0.5, CPU.w + 1, CPU.d + 1);
    let nU = 1, nC = 1, nR = 1;
    for (let y = 2; y < N - 3; y += 3) for (let x = 2; x < N - 3; x += 3) {
      if (used.has(x + "," + y) || used.has(x + 1 + "," + (y + 1))) continue;
      const roll = r();
      if (roll < 0.5) { const o = { t: "U", x: x + 0.2, y: y + 0.2, w: 1 + r() * 1.3, d: 1 + r() * 1.3, h: 8 + ((r() * 26) | 0), seed: (x * 31 + y * 17) | 0, label: "U" + nU++ }; comps.push(o); mark(o.x, o.y, o.w, o.d); }
      else if (roll < 0.68) { const o = { t: "C", x: x + 0.6, y: y + 0.6, w: 0.7, d: 0.7, h: 6 + ((r() * 8) | 0), col: r() < 0.5 ? C.capA : C.capB, label: "C" + nC++ }; comps.push(o); mark(o.x, o.y, 1, 1); }
      else if (roll < 0.84) { const o = { t: "R", x: x + 0.4, y: y + 1, w: 0.9, d: 0.35, h: 2, label: "R" + nR++ }; comps.push(o); mark(o.x, o.y, 1, 1); }
    }

    // arka plan, kart levhası ve zemin
    c.fillStyle = "#02070a"; c.fillRect(0, 0, W, H);
    box(c, 0, 0, N, N, -5, 0, C.slab);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) tile(c, x, y, C.ground[(r() * C.ground.length) | 0]);
    // kenar konnektörü (altın dişler)
    for (let s = 9; s < 25; s += 0.55) poly(c, [P(s, N, -4.2), P(s + 0.32, N, -4.2), P(s + 0.32, N, -0.8), P(s, N, -0.8)], C.gold);
    // vialar
    for (let i = 0; i < N * N * 0.12; i++) { const p = P(r() * N, r() * N); c.fillStyle = C.via; c.fillRect(p[0], p[1], 2, 2); c.fillStyle = C.shadow; c.fillRect(p[0], p[1], 1, 1); }
    // vida delikleri
    for (const [hx, hy] of [[1.3, 1.3], [N - 1.3, 1.3], [1.3, N - 1.3], [N - 1.3, N - 1.3]]) { disc(c, hx, hy, 0.75, 0, C.gold); disc(c, hx, hy, 0.48, 0, "#010403"); }

    // bakır izler (bazıları 3'lü veri yolu)
    const clamp = (v) => Math.max(1, Math.min(N - 1, v));
    for (let i = 0; i < 30; i++) {
      let x = 1 + ((r() * (N - 2)) | 0), y = 1 + ((r() * (N - 2)) | 0), dir = r() < 0.5 ? 0 : 1;
      const pts = [[x, y]];
      for (let s = 0, n = 3 + ((r() * 4) | 0); s < n; s++) {
        const len = (2 + ((r() * 7) | 0)) * (r() < 0.5 ? 1 : -1);
        if (dir === 0) x = clamp(x + len); else y = clamp(y + len);
        pts.push([x, y]); dir ^= 1;
      }
      const offs = r() < 0.3 ? [-0.35, 0, 0.35] : [0];
      for (const o of offs) traces.push(makeTrace(c, pts.map(([px, py]) => [px + o, py + o]), r, offs.length > 1 ? C.traceBus : C.trace));
    }

    // baskı çerçeveleri ve etiketler
    for (const o of comps) {
      rectOutline(c, o.x - 0.15, o.y - 0.15, o.w + 0.3, o.d + 0.3, "rgba(130,230,165,.55)");
      const p = P(o.x - 0.1, o.y + o.d + 0.45);
      text(c, o.label, p[0] - 2, p[1], "rgba(165,240,190,.7)");
    }
    rectOutline(c, CPU.x - 0.3, CPU.y - 0.3, CPU.w + 0.6, CPU.d + 0.6, "rgba(130,230,165,.6)");
    { const p = P(CPU.x, CPU.y + CPU.d + 0.6); text(c, "U0", p[0] - 2, p[1], "rgba(165,240,190,.8)"); }

    const base = c.getImageData(0, 0, W, H).data;

    // nesneler (derinliğe göre sıralı)
    const items = [{ d: CPU.x + CPU.w / 2 + CPU.y + CPU.d / 2, f: () => cpu(c) }];
    for (const o of comps) {
      const dd = o.x + o.w / 2 + o.y + o.d / 2;
      if (o.t === "U") items.push({ d: dd, f: () => chip(c, o, rnd(o.seed)) });
      else if (o.t === "C") items.push({ d: dd, f: () => cap(c, o) });
      else items.push({ d: dd, f: () => box(c, o.x, o.y, o.w, o.d, 0, o.h, C.res) });
    }
    // küçük SMD parçalar
    for (let i = 0; i < 70; i++) {
      const x = 1 + r() * (N - 2), y = 1 + r() * (N - 2);
      if (used.has(Math.floor(x) + "," + Math.floor(y))) continue;
      const col = r() < 0.5 ? C.chip : C.res, w = r() < 0.5 ? 0.35 : 0.18, d = w === 0.35 ? 0.18 : 0.35;
      items.push({ d: x + y, f: () => box(c, x, y, w, d, 0, 1.5, col) });
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();

    // üstü kapalı pikseller: izler/paketler çiplerin altından geçsin
    const after = c.getImageData(0, 0, W, H).data;
    cover = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const j = i * 4;
      if (base[j] !== after[j] || base[j + 1] !== after[j + 1] || base[j + 2] !== after[j + 2]) cover[i] = 1;
    }
    allSamples = traces.flatMap((tr) => tr.samples);

    // derinlik sisi: uzak (üst) kısım daha loş
    const fog = c.createLinearGradient(0, 0, 0, H * 0.6);
    fog.addColorStop(0, "rgba(2,7,8,.55)"); fog.addColorStop(1, "rgba(2,7,8,0)");
    c.fillStyle = fog; c.fillRect(0, 0, W, H * 0.6);

    rain = Array.from({ length: Math.floor(W / 7) }, (_, i) => ({ x: i * 7 + 2, y: -r() * H, v: 14 + r() * 26, n: 4 + ((r() * 6) | 0), on: r() < 0.25 }));
  }

  const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !cover[y * W + x];
  // izdeki kod karakteri: koyu zemin + karakter, çiplerin altında kalan pikseller atlanır
  function codeGlyph(c, ch, x, y, color) {
    const g = F[ch]; if (!g) return;
    c.fillStyle = "#03140f";
    for (let j = -1; j < 6; j++) for (let i = -1; i < 4; i++) if (free(x + i, y + j)) c.fillRect(x + i, y + j, 1, 1);
    c.fillStyle = color;
    for (let i = 0; i < 15; i++) if (g[i]) { const px = x + (i % 3), py = y + ((i / 3) | 0); if (free(px, py)) c.fillRect(px, py, 1, 1); }
  }

  // --- elektrik: imleçten en yakın izlere şimşek, kıvılcım parçacıkları ---
  function nearestTrace(x, y, minD, maxD) {
    let best = null, bd = Infinity;
    for (let i = 0; i < 60; i++) {
      const s = allSamples[(Math.random() * allSamples.length) | 0];
      if (!s || !free(s[0], s[1])) continue;
      const dx = s[0] - x, dy = (s[1] - y) * 1.6, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd >= minD && dd <= maxD && dd < bd) { bd = dd; best = s; }
    }
    return best;
  }
  function zap(x, y, now, big = false) {
    const s = nearestTrace(x, y, 4, big ? 60 : 38);
    if (!s) return;
    bolts.push({ a: [x, y], b: [s[0], s[1]], t0: now, dur: big ? 0.32 : 0.16 + Math.random() * 0.1, big });
    flashes.push([s[0], s[1], now, Math.random() < 0.2]);
  }
  function spray(x, y, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random());
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: 0.35 + Math.random() * 0.45, });
    }
    if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
  }
  function boltPath(c, a, b, jitter, color) {
    const n = 7; let prev = a;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      let x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
      if (i < n) { x += (Math.random() - 0.5) * jitter; y += (Math.random() - 0.5) * jitter; }
      const cur = [Math.round(x), Math.round(y)];
      line(c, prev, cur, color);
      if (i === 3 && Math.random() < 0.5) line(c, cur, [cur[0] + ((Math.random() - 0.5) * 10) | 0, cur[1] + ((Math.random() * 6) | 0)], color); // çatal
      prev = cur;
    }
  }

  function draw(t, dt) {
    const c = ctx;
    c.globalCompositeOperation = "source-over";
    c.drawImage(stat, 0, 0);

    // tarama dalgası + fare tarayıcısı izleri aydınlatır
    const wave = ((t * 7) % (2 * N + 30)) - 10;
    const mr = 20;
    for (const tr of traces) for (const [x, y, w] of tr.samples) {
      if (!free(x, y)) continue;
      const dd = Math.abs(w - wave);
      if (dd < 2.5) { c.fillStyle = dd < 1 ? "#b9ffd2" : "rgba(61,255,138,.6)"; c.fillRect(x, y, 1, 1); }
      else if (mouse) { const dx = x - mouse[0], dy = (y - mouse[1]) * 2; if (dx * dx + dy * dy < mr * mr) { c.fillStyle = "rgba(150,255,185,.85)"; c.fillRect(x, y, 1, 1); } }
    }
    // yollarda akan kod: karakterler iz boyunca ilerler, iz sonunda pedde parlama
    for (const tr of traces) {
      const L = tr.samples.length;
      for (const p of tr.streams) {
        const prev = p.i;
        p.i = (p.i + p.v * dt) % L;
        if (p.i < prev) { const e = tr.samples[L - 1]; flashes.push([e[0], e[1], t, p.m]); }
        const n = p.chars.length;
        for (let k = 0; k < n; k++) {
          const idx = Math.floor(p.i) - k * 5;
          if (idx < 0) continue; // dizi izin başından doğar, uçtan sarmaz
          const s = tr.samples[idx];
          const ch = k > 0 && Math.random() < 0.02 ? RAIN[(Math.random() * RAIN.length) | 0] : p.chars[k];
          const a = k === 0 ? 1 : 1 - (k / n) * 0.7;
          codeGlyph(c, ch, s[0] - 1, s[1] - 2, k === 0 ? G.hi : p.m ? `rgba(61,255,138,${a})` : `rgba(31,209,106,${a})`);
        }
      }
    }
    // yanıp sönen ledler
    for (const [x, y, col, ph] of blink) { c.fillStyle = Math.sin(t * 3 + ph) > 0.1 ? col : "#0a1018"; c.fillRect(x, y, 1, 1); }

    c.globalCompositeOperation = "lighter";
    let g;
    // ped parlamaları
    flashes = flashes.filter(([x, y, t0, m]) => {
      const k = 1 - (t - t0) / 0.6; if (k <= 0) return false;
      g = c.createRadialGradient(x, y, 0, x, y, 7);
      g.addColorStop(0, `rgba(61,255,138,${0.8 * k})`); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(x - 7, y - 7, 14, 14);
      return true;
    });
    // fare tarayıcısı ışığı + ara ara çıtırtı
    if (mouse) {
      g = c.createRadialGradient(mouse[0], mouse[1], 0, mouse[0], mouse[1], mr);
      g.addColorStop(0, "rgba(61,255,138,.14)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(mouse[0] - mr, mouse[1] - mr, mr * 2, mr * 2);
      if (t > nextCrackle) { zap(mouse[0], mouse[1], t); spray(mouse[0], mouse[1], 4, 30); nextCrackle = t + 0.35 + Math.random() * 0.8; }
    }
    // şimşekler: her karede yeniden titrer
    bolts = bolts.filter((b) => {
      const k = 1 - (t - b.t0) / b.dur; if (k <= 0) return false;
      boltPath(c, b.a, b.b, b.big ? 9 : 6, `rgba(61,255,138,${0.5 * k})`);
      boltPath(c, b.a, b.b, b.big ? 5 : 3, `rgba(220,255,230,${k})`);
      const rr = b.big ? 12 : 7;
      g = c.createRadialGradient(b.a[0], b.a[1], 0, b.a[0], b.a[1], rr);
      g.addColorStop(0, `rgba(170,255,200,${0.55 * k})`); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(b.a[0] - rr, b.a[1] - rr, rr * 2, rr * 2);
      return true;
    });
    // kıvılcım parçacıkları
    sparks = sparks.filter((s) => {
      s.life += dt; if (s.life > s.max) return false;
      const px = s.x, py = s.y;
      s.vy += 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const k = 1 - s.life / s.max;
      line(c, [Math.round(px), Math.round(py)], [Math.round(s.x), Math.round(s.y)], k > 0.6 ? `rgba(200,255,220,${k})` : `rgba(61,255,138,${k})`);
      return true;
    });

    // hafif kod yağmuru
    for (const d of rain) {
      if (!d.on) { if (Math.random() < dt * 0.12) d.on = true; continue; }
      d.y += d.v * dt;
      if (d.y - d.n * 6 > H) { d.y = -Math.random() * 30; d.on = Math.random() < 0.5; continue; }
      for (let k = 0; k < d.n; k++) {
        const gy2 = Math.round(d.y - k * 6); if (gy2 < -5 || gy2 > H) continue;
        c.fillStyle = k === 0 ? "rgba(200,255,220,.75)" : `rgba(61,255,138,${0.28 * (1 - k / d.n)})`;
        glyph(c, RAIN[(d.x * 7 + ((gy2 / 6) | 0) * 13 + ((t * 2) | 0) * (k % 3 === 0 ? 1 : 0)) % RAIN.length], d.x, gy2);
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
  if (!reduced) {
    const toLow = (e) => { const rect = canvas.getBoundingClientRect(); return [((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H]; };
    let moved = 0;
    addEventListener("pointermove", (e) => {
      const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      canvas.style.transform = `translate(${(-x * 14).toFixed(1)}px, ${(-y * 10).toFixed(1)}px) scale(1.04)`;
      const m = toLow(e), now = performance.now() / 1000;
      if (mouse) moved += Math.hypot(m[0] - mouse[0], m[1] - mouse[1]);
      mouse = m;
      // hareket ettikçe kıvılcım saçılır, arada şimşek atlar
      if (moved > 5) { spray(m[0], m[1], 2 + ((moved / 5) | 0), 40); if (Math.random() < 0.35) zap(m[0], m[1], now); moved = 0; }
    });
    addEventListener("pointerdown", (e) => {
      const m = toLow(e), now = performance.now() / 1000;
      for (let i = 0; i < 5; i++) zap(m[0], m[1], now, true);
      spray(m[0], m[1], 30, 70);
    });
    document.addEventListener("pointerleave", () => { mouse = null; });
  }
}

// ASCII karakter dokusu: rastgele kod karakterlerinden oluşan tekrar eden döşeme
export function startGrain(el, { reduced = false } = {}) {
  const T = 192, t = document.createElement("canvas");
  t.width = t.height = T;
  const c = t.getContext("2d"), r = rnd(3), chars = "01{}<>/;=()[]*#+-_";
  c.font = "10px Consolas, monospace"; c.textBaseline = "top";
  for (let y = 0; y < T; y += 12) for (let x = 0; x < T; x += 8) {
    if (r() < 0.55) continue;
    c.fillStyle = `rgba(90,255,140,${0.07 + r() * 0.13})`;
    c.fillText(chars[(r() * chars.length) | 0], x, y);
  }
  el.style.backgroundImage = `url(${t.toDataURL()})`;
  el.style.backgroundSize = `${T}px ${T}px`;
  if (!reduced) el.style.animation = "grain 1.6s steps(8) infinite";
}
