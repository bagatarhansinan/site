// Tam ekran ASCII sahne: her hücrenin ortasından simit (torus) ışınlanır,
// parlaklık bir karakter şekline çevrilir. Yazı tipi dokusu yok, şekiller üretilir.
struct Params {
  time: f32,
  texel: vec2f,
  mouse: vec2f,
  cell: vec2f,
}
@group(0) @binding(0) var<uniform> params: Params;

fn rot(p: vec3f, a: f32, b: f32) -> vec3f {
  var q = p;
  q = vec3f(q.x, cos(a) * q.y - sin(a) * q.z, sin(a) * q.y + cos(a) * q.z);
  q = vec3f(cos(b) * q.x + sin(b) * q.z, q.y, -sin(b) * q.x + cos(b) * q.z);
  return q;
}

fn map(p: vec3f) -> f32 {
  let q = rot(p, params.time * 0.6 + params.mouse.y * 1.5, params.time * 0.35 + params.mouse.x * 1.5);
  let t = vec2f(length(q.xz) - 1.0, q.y);
  return length(t) - 0.4;
}

fn calcNormal(p: vec3f) -> vec3f {
  let e = vec2f(0.002, 0.0);
  return normalize(vec3f(
    map(p + e.xyy) - map(p - e.xyy),
    map(p + e.yxy) - map(p - e.yxy),
    map(p + e.yyx) - map(p - e.yyx)
  ));
}

// -1: ıskaladı, aksi halde 0..1 parlaklık
fn shade(p2: vec2f) -> f32 {
  let ro = vec3f(0.0, 0.0, -4.0);
  let rd = normalize(vec3f(p2, 1.7));
  var t = 0.0;
  for (var i = 0; i < 48; i = i + 1) {
    let d = map(ro + rd * t);
    if (d < 0.003) {
      let n = calcNormal(ro + rd * t);
      let l = normalize(vec3f(-0.5, 0.7, -0.6));
      return 0.1 + 0.9 * max(dot(n, l), 0.0);
    }
    t = t + d;
    if (t > 8.0) { break; }
  }
  return -1.0;
}

fn bar(v: f32, c: f32, h: f32) -> f32 { return 1.0 - step(h, abs(v - c)); }

// p: hücre içi 0..1, l: parlaklık
fn glyph(l: f32, p: vec2f) -> f32 {
  let lv = i32(floor(clamp(l, 0.0, 0.999) * 8.0));
  let c = p - vec2f(0.5);
  let col = bar(p.x, 0.5, 0.09);
  let row = bar(p.y, 0.5, 0.07);
  switch lv {
    case 0: { return 0.0; }
    case 1: { return 1.0 - step(0.12, length(c)); }
    case 2: { return max(1.0 - step(0.1, length(c - vec2f(0.0, -0.22))), 1.0 - step(0.1, length(c - vec2f(0.0, 0.22)))); }
    case 3: { return row * bar(p.x, 0.5, 0.3); }
    case 4: { return max(bar(p.y, 0.34, 0.06), bar(p.y, 0.66, 0.06)) * bar(p.x, 0.5, 0.3); }
    case 5: { return max(row * bar(p.x, 0.5, 0.3), col * bar(p.y, 0.5, 0.3)); }
    case 6: { return max(max(bar(p.y, 0.3, 0.06), bar(p.y, 0.7, 0.06)), max(bar(p.x, 0.3, 0.06), bar(p.x, 0.7, 0.06))) * bar(p.x, 0.5, 0.4) * bar(p.y, 0.5, 0.4); }
    default: { return bar(p.x, 0.5, 0.36) * bar(p.y, 0.5, 0.4) * (1.0 - 0.45 * (1.0 - step(0.14, length(c)))); }
  }
}

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let res = vec2f(1.0) / params.texel;
  let px = uv * res;
  let cellId = floor(px / params.cell);
  let local = fract(px / params.cell);
  let center = (cellId + vec2f(0.5)) * params.cell / res;
  let p2 = vec2f((center.x * 2.0 - 1.0) * res.x / res.y, 1.0 - center.y * 2.0);
  let l = shade(p2 * 0.75);
  let bg = vec3f(0.98, 0.961, 0.925);
  let ink = vec3f(0.54, 0.35, 0.24);
  if (l < 0.0) { return vec4f(bg, 1.0); }
  let a = glyph(l, local) * (0.25 + 0.4 * l);
  return vec4f(mix(bg, ink, a), 1.0);
}
