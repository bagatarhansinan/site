// Özgün ASCII göz sahnesi: karakter ızgarasında beliren, kırpışan, fareyi izleyen gözler.
const CW = 7, CH = 12; // hücre boyutu (CSS pikseli)
const RAMP = " .,:-=+*o#%@";
const LASH = "/|\\";
const LEVELS = 7;
const COLS_HEX = ["#06341a", "#0a5a2e", "#0f8a45", "#1fd16a", "#3dff8a", "#8dffb6", "#e2ffec"];

// göz tipleri: kapak eğrileri (üst/alt), alt kapak derinliği, ağır kapak, köşe eğimi, iris boyu
const SHAPES = [
  { name: "badem", top: 0.75, bot: 0.9, low: 0.8, hood: 0, slant: 0, iris: 0.78 },
  { name: "yuvarlak", top: 0.5, bot: 0.55, low: 0.95, hood: 0, slant: 0, iris: 0.82 },
  { name: "agir", top: 0.9, bot: 0.85, low: 0.65, hood: 0.25, slant: 0.06, iris: 0.74 },
  { name: "kalkik", top: 0.7, bot: 1.0, low: 0.6, hood: 0.08, slant: -0.14, iris: 0.76 },
  { name: "dar", top: 1.1, bot: 1.1, low: 0.55, hood: 0, slant: 0, iris: 0.72 },
  { name: "derin", top: 0.6, bot: 0.65, low: 1.0, hood: 0.12, slant: 0.04, iris: 0.8 },
];

export function startEyes(canvas, { reduced = false } = {}) {
  const ctx = canvas.getContext("2d");
  const glowC = document.createElement("canvas"), gctx = glowC.getContext("2d");
  let W, H, cols, rows, dpr, atlas, lashAtlas, eyes = [], mouse = null, raf, last = 0, nextSpawn = 0, glitch = 0;
  let finale = null, nextFinale = 0;

  function makeAtlas(chars, levels, colors) {
    const a = document.createElement("canvas");
    a.width = chars.length * CW * dpr; a.height = levels * CH * dpr;
    const x = a.getContext("2d");
    x.scale(dpr, dpr); x.font = `${CH - 2}px Consolas, "Courier New", monospace`; x.textAlign = "center"; x.textBaseline = "middle";
    for (let l = 0; l < levels; l++) { x.fillStyle = colors[l]; for (let i = 0; i < chars.length; i++) x.fillText(chars[i], i * CW + CW / 2, l * CH + CH / 2 + 1); }
    return a;
  }

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    if (!W || !H) return false;
    canvas.width = W * dpr; canvas.height = H * dpr;
    glowC.width = Math.ceil(W / 4); glowC.height = Math.ceil(H / 4);
    cols = Math.ceil(W / CW); rows = Math.ceil(H / CH);
    atlas = makeAtlas(RAMP, LEVELS, COLS_HEX);
    lashAtlas = makeAtlas(LASH, 3, COLS_HEX.slice(1, 4));
    return true;
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const hash = (c, r) => { const s = Math.sin(c * 127.1 + r * 311.7) * 43758.5453; return s - Math.floor(s); };

  function fits(x, y, a, b, pad = 30) {
    if (x - a < 6 || x + a > W - 6 || y - b * 1.5 < 6 || y + b * 1.5 > H - 6) return false;
    return eyes.every((e) => ((x - e.x) / (a + e.a + pad)) ** 2 + ((y - e.y) / (b + e.b + pad + 10)) ** 2 > 1);
  }
  function makeEye(t, x, y, a, b, life) {
    const sh = SHAPES[(Math.random() * SHAPES.length) | 0];
    return { x, y, a, b, sh, t0: t, life, blinkAt: t + rand(1.2, 4), gx: rand(-1, 1), gy: 0, tx: 0, ty: 0, nextSac: t, tilt: rand(-0.14, 0.14), pupil: rand(0, 6), scale: 1 };
  }
  function spawn(t, at, sizeMul = 1, life) {
    const big = Math.min(W, H);
    for (let k = 0; k < 80; k++) {
      const a = rand(0.16, eyes.length ? 0.27 : 0.38) * big * sizeMul, b = a * rand(0.5, 0.7);
      const near = at && k < 25;
      const x = near ? at[0] + rand(-50, 50) : rand(a, W - a), y = near ? at[1] + rand(-40, 40) : rand(b * 1.5, H - b * 1.5);
      if (!fits(x, y, a, b, finale ? 8 : 30)) continue;
      eyes.push(makeEye(t, x, y, a, b, life ?? rand(9, 16)));
      return true;
    }
    return false;
  }

  function openness(e, t) {
    const age = t - e.t0;
    let o = Math.min(1, age / 0.6) * Math.min(1, Math.max(0, (e.life - age) / 0.6));
    if (t >= e.blinkAt && t < e.blinkAt + 0.2) o *= Math.abs((t - e.blinkAt) / 0.1 - 1);
    if (t >= e.blinkAt + 0.2) e.blinkAt = t + rand(2, 6);
    return Math.max(0, o);
  }

  function cell(c, r, ch, lvl) {
    const i = RAMP.indexOf(ch); if (i < 1) return;
    const l = Math.max(0, Math.min(LEVELS - 1, Math.round(lvl)));
    ctx.drawImage(atlas, i * CW * dpr, l * CH * dpr, CW * dpr, CH * dpr, c * CW * dpr, r * CH * dpr, CW * dpr, CH * dpr);
  }
  function lash(c, r, k, lvl = 1) { ctx.drawImage(lashAtlas, k * CW * dpr, lvl * CH * dpr, CW * dpr, CH * dpr, c * CW * dpr, r * CH * dpr, CW * dpr, CH * dpr); }
  const lumChar = (l) => RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round(l * (RAMP.length - 2)) + 1))];

  function gaze(e, t) {
    if (finale && t > finale.look) { e.tx = 0; e.ty = 0; } // finalde hepsi izleyiciye bakar
    else if (mouse) { const dx = mouse[0] - e.x, dy = mouse[1] - e.y, d = Math.hypot(dx, dy) || 1, f = Math.min(1, d / 280); e.tx = (dx / d) * f; e.ty = (dy / d) * f; }
    else if (t > e.nextSac) { e.tx = rand(-1, 1); e.ty = rand(-0.7, 0.7); e.nextSac = t + rand(0.3, 1.4); } // sıçrayan bakış
    const k = mouse || finale ? 0.3 : 0.55;
    e.gx += (e.tx - e.gx) * k; e.gy += (e.ty - e.gy) * k;
  }

  function drawEye(e, t) {
    const o = openness(e, t), sh = e.sh;
    gaze(e, t);
    const sc = e.scale, A = e.a * sc, B = e.b * sc;
    const ri = B * sh.iris, ix = e.x + e.gx * A * 0.4, iy = e.y + e.gy * B * 0.32;
    const pr = ri * (0.36 + 0.06 * Math.sin(t * 1.3 + e.pupil) + (finale && t > finale.look ? 0.1 : 0)); // gözbebeği nefes alır
    const c0 = Math.max(0, Math.floor((e.x - A) / CW)), c1 = Math.min(cols - 1, Math.ceil((e.x + A) / CW));
    const r0 = Math.max(0, Math.floor((e.y - B * 1.6) / CH)), r1 = Math.min(rows - 1, Math.ceil((e.y + B * 1.4) / CH));
    const ct = Math.cos(e.tilt), st = Math.sin(e.tilt);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const px = c * CW + CW / 2, py = r * CH + CH / 2, dx = px - e.x, dy = py - e.y;
      const u = (ct * dx + st * dy) / A;
      if (Math.abs(u) >= 1) continue;
      const v = (-st * dx + ct * dy) / B - sh.slant * u;
      const k = 1 - u * u;
      const top = -o * Math.pow(k, sh.top) * (1 - sh.hood), bot = o * Math.pow(k, sh.bot) * sh.low;
      const n = (hash(c, r) - 0.5) * 0.08; // kenar pürüzü
      if (o < 0.08) { // kapalı: kapak çizgisi ve aşağı kirpikler
        const lid = 0.12 * Math.pow(k, 0.9);
        if (Math.abs(v - lid) < 0.085) cell(c, r, "-", 3);
        else if (v > lid && v < lid + 0.34 && hash(c, r) < 0.28) lash(c, r, u < -0.3 ? 2 : u > 0.3 ? 0 : 1);
        continue;
      }
      if (v < top + n) {
        if (v > top - 0.34 && Math.abs(u) < 0.92 && hash(c * 3, r) < 0.4 * (1 - (top - v) / 0.34)) lash(c, r, u < -0.25 ? 0 : u > 0.25 ? 2 : 1, 2);
        else if (sh.hood && v > top - 0.12 && v < top && Math.abs(u) < 0.8) cell(c, r, "-", 1); // ağır kapak kıvrımı
        continue;
      }
      if (v > bot + n) {
        if (v < bot + 0.18 && Math.abs(u) < 0.75 && hash(c, r * 5) < 0.18) lash(c, r, u < 0 ? 2 : 0, 0); // seyrek alt kirpik
        continue;
      }
      const lidShade = Math.min(1, (v - top) / 0.28); // üst kapak gölgesi
      const d = Math.hypot(px - ix, (py - iy) * 1.05);
      if (d < ri) {
        const q = d / ri;
        // yansımalar
        if (Math.hypot(px - (ix - ri * 0.28), py - (iy - ri * 0.32)) < ri * 0.15) { cell(c, r, "@", 6); continue; }
        if (Math.hypot(px - (ix + ri * 0.22), py - (iy - ri * 0.2)) < ri * 0.07) { cell(c, r, "o", 5); continue; }
        if (d < pr) continue; // gözbebeği: karanlık
        const ang = Math.atan2(py - iy, px - ix);
        const streak = 0.5 + 0.5 * Math.sin(ang * 14 + hash(c, r) * 2); // ışınsal desen
        const limbal = q > 0.88 ? 0.35 : 1; // koyu dış halka
        const lum = (0.35 + 0.5 * streak) * (0.6 + 0.4 * Math.min(1, (q - pr / ri) / 0.25)) * limbal * (0.45 + 0.55 * lidShade);
        cell(c, r, streak > 0.75 ? "#" : streak > 0.45 ? "*" : "+", 1 + lum * 4.5);
      } else {
        const edge = Math.min(v - top, bot - v) / Math.max(0.01, bot - top);
        let lum = Math.min(1, edge * 3) * (0.5 + 0.5 * Math.pow(k, 0.5)) * (0.5 + 0.5 * lidShade) + Math.sin(c * 1.3 + r * 2.1 + t * 2.4) * 0.05;
        if (Math.abs(u) > 0.7 && hash(c, r) < 0.08) lum *= 0.4; // köşelerde damar gibi koyu noktalar
        cell(c, r, lumChar(lum), 1 + lum * 5);
      }
    }
  }

  // final: ekran gözlerle dolar, hepsi izleyiciye döner ve büyür, sonra kapanır
  function runFinale(t) {
    if (!finale && t > nextFinale) {
      finale = { t0: t, look: t + 3.2, grow: t + 3.4, end: t + 5.4 };
      for (const e of eyes) e.life = Math.min(e.life, t - e.t0 + 6);
    }
    if (!finale) return;
    if (t < finale.look && eyes.length < 26 && Math.random() < 0.5) spawn(t, null, rand(0.35, 0.75), finale.end - t + 0.4);
    if (t > finale.grow) for (const e of eyes) e.scale = 1 + 0.12 * Math.min(1, (t - finale.grow) / 0.4);
    if (t > finale.end) { finale = null; nextFinale = t + rand(24, 34); nextSpawn = t + 1.2; }
  }

  function draw(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    runFinale(t);
    if (!finale && t > nextSpawn && eyes.length < Math.max(3, Math.round((W * H) / 150000))) { spawn(t); nextSpawn = t + rand(1.2, 2.8); }
    eyes = eyes.filter((e) => t - e.t0 < e.life);
    for (const e of eyes) drawEye(e, t);
    if (!reduced && Math.random() < 0.02) glitch = 3;
    if (glitch > 0) {
      glitch--;
      const y = ((Math.random() * rows) | 0) * CH * dpr, h = CH * dpr * (1 + ((Math.random() * 3) | 0));
      ctx.drawImage(canvas, 0, y, canvas.width, h, (Math.random() < 0.5 ? -1 : 1) * CW * dpr * (1 + ((Math.random() * 3) | 0)), y, canvas.width, h);
    }
    gctx.clearRect(0, 0, glowC.width, glowC.height);
    gctx.filter = "blur(3px)";
    gctx.drawImage(canvas, 0, 0, glowC.width, glowC.height);
    gctx.filter = "none";
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.75;
    ctx.drawImage(glowC, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }

  function frame(ts) {
    const t = ts / 1000;
    if (t - last > 1 / 31) { draw(t); last = t; }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (!resize()) return; // gizli sekme: boyut gelince resize tetikler
    eyes = []; finale = null;
    const t = performance.now() / 1000;
    spawn(t); nextSpawn = t + 2; nextFinale = t + 18;
    if (reduced) { eyes.forEach((e) => (e.t0 = t - 1)); draw(t); } else raf = requestAnimationFrame(frame);
  }
  start();
  let to;
  // boyut değişince sahne sıfırlanmaz; sadece tuval yeniden boyutlanır, ekran dışına taşan gözler kapanır
  addEventListener("resize", () => {
    clearTimeout(to);
    to = setTimeout(() => {
      if (!atlas) return start();
      if (!resize()) return;
      eyes = eyes.filter((e) => e.x + e.a < W && e.y + e.b < H);
    }, 150);
  });
  if (!reduced) {
    addEventListener("pointermove", (e) => { mouse = [e.clientX, e.clientY]; });
    document.addEventListener("pointerleave", () => { mouse = null; });
    addEventListener("pointerdown", (e) => {
      const t = performance.now() / 1000;
      for (const ey of eyes) ey.blinkAt = t + rand(0, 0.15);
      spawn(t, [e.clientX, e.clientY]);
    });
  }
}
