// Last Light, drawn. Flat two-tone shapes with an ink outline on a 4 by 3 isometric grid (the reasons are in
// research/design-references/last-light/README.md). Everything is built from boxes in tile units, drawn once at the
// size it's needed and kept, so a full camp is about a hundred stamps a frame.
(function (root) {
"use strict";
const INK = "#0a0f26", N = 13;
const GROUND = {
  day: { sky: "#0b1433", a: "#4a7a58", b: "#52855f", rim: "#6d9d74", soil: ["#6d5238", "#4a3626"], shade: "rgba(16,44,36,.32)", pool: null },
  dusk: { sky: "#0b1433", a: "#23494a", b: "#295456", rim: "#417070", soil: ["#5b4330", "#36271f"], shade: "rgba(6,14,28,.38)", pool: ["rgba(255,158,74,.13)", "rgba(255,158,74,.16)"] },
  night: { sky: "#0b1433", a: "#183a44", b: "#1d444e", rim: "#35626a", soil: ["#46342a", "#291e1c"], shade: "rgba(4,8,20,.42)", pool: ["rgba(255,158,74,.15)", "rgba(255,158,74,.19)"] },
};
// [top, left, right] for each material, near a light and away from one.
const MAT = {
  wood: [["#d9a066", "#6b4527", "#a8703c"], ["#9f7c5c", "#4a3630", "#6a5040"]],
  tin: [["#a3b6c5", "#40536a", "#6c8297"], ["#8295a6", "#31435a", "#4c6076"]],
  brick: [["#dd9577", "#8a4633", "#c46a4e"], ["#a8705c", "#63372f", "#8a5042"]],
  soil: [["#6d5038", "#3d2b20", "#4e3828"], ["#5b4330", "#36271f", "#443226"]],
  leaf: [["#9ccd7f", "#4f7f4b", "#6ba35d"], ["#7fb56a", "#3f6a44", "#55874f"]],
  vis: [["#eef28a", "#a9ae3c", "#dde36a"], ["#d3d86c", "#8f9438", "#b9be54"]],
  glass: [["#ffe9b8", "#c99a5a", "#ffd58a"], ["#b9d3d6", "#5d7f8c", "#8fb0b8"]],
};
const TALL = { hq: 2.1, tower: 1.95, wall: 0.55, trap: 0.4, plot: 0.4, fire: 1.05, decoy: 1.25, light: 1.6 };
const stageOf = (l) => Math.min(3, (l - 1) >> 1);

function stage(TW, dpr = Math.min(3, root.devicePixelRatio || 1)) {
  const TH = TW * 0.75, lw = Math.max(1, TW / 26), kept = new Map();
  const pt = (u, v, z = 0) => [((u - v) * TW) / 2, ((u + v) * TH) / 2 - z * TH];
  function poly(c, pts, fill, line = true) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = "round"; c.stroke(); } }
  function box(c, u0, v0, u1, v1, z0, z1, m) {
    poly(c, [pt(u0, v1, z0), pt(u1, v1, z0), pt(u1, v1, z1), pt(u0, v1, z1)], m[1]);
    poly(c, [pt(u1, v1, z0), pt(u1, v0, z0), pt(u1, v0, z1), pt(u1, v1, z1)], m[2]);
    poly(c, [pt(u0, v0, z1), pt(u1, v0, z1), pt(u1, v1, z1), pt(u0, v1, z1)], m[0]);
  }
  const line = (c, a, b, w = lw * 1.6, col = INK) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.stroke(); };
  const oval = (c, x, y, rx, ry, fill, l = true) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (l) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } };

  const PAINT = {
    wall(c, s, m, mask) { // mask: neighbours at 1 u+, 2 u-, 4 v+, 8 v-
      const M = m(["wood", "wood", "tin", "brick"][s]), h = [0.4, 0.46, 0.5, 0.52][s], t = s === 3 ? 0.13 : 0.08, p = s === 3 ? 0.17 : 0.13;
      if (mask & 2) box(c, -0.5, -t, 0, t, 0, h, M); if (mask & 8) box(c, -t, -0.5, t, 0, 0, h, M);
      const front = () => { if (mask & 1) box(c, 0, -t, 0.5, t, 0, h, M); if (mask & 4) box(c, -t, 0, t, 0.5, 0, h, M); };
      box(c, -p, -p, p, p, 0, h + 0.1, M); front();
      if (s === 0 && mask & 1) line(c, pt(0.17, t, h * 0.5), pt(0.5, t, h * 0.5), lw * 0.8); if (s === 0 && mask & 4) line(c, pt(t, 0.17, h * 0.5), pt(t, 0.5, h * 0.5), lw * 0.8);
    },
    tower(c, s, m) {
      const W = m("wood"), top = s >= 2 ? m("tin") : W, roof = m(s >= 2 ? "brick" : "tin");
      if (s === 3) box(c, -0.3, -0.3, 0.3, 0.3, 0, 0.95, m("brick"));
      else { for (const [u, v] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) box(c, u - 0.045, v - 0.045, u + 0.045, v + 0.045, 0, 1, W);
        if (s >= 1) { line(c, pt(-0.27, 0.3, 0.15), pt(0.27, 0.3, 0.9), lw * 2.4); line(c, pt(-0.27, 0.3, 0.15), pt(0.27, 0.3, 0.9), lw * 1.2, W[0]); line(c, pt(0.3, 0.27, 0.15), pt(0.3, -0.27, 0.9), lw * 2.4); line(c, pt(0.3, 0.27, 0.15), pt(0.3, -0.27, 0.9), lw * 1.2, W[0]); } }
      box(c, -0.33, -0.33, 0.33, 0.33, 0.95, 1.28, top);
      const b = 0.4, z = 1.3, a = pt(0, 0, 1.92); poly(c, [pt(-b, b, z), pt(b, b, z), a], roof[1]); poly(c, [pt(b, b, z), pt(b, -b, z), a], roof[2]);
    },
    trap(c, s, m) { for (const [u, v] of [[-0.2, -0.2], [0.18, -0.24], [-0.26, 0.12], [0.02, 0], [0.26, 0.14], [-0.02, 0.3], [0.3, -0.02]].slice(0, 5 + Math.min(2, s))) { const a = pt(u, v), h = TH * (0.3 + s * 0.04), w = TW * 0.055; poly(c, [[a[0] - w, a[1]], [a[0] + w, a[1]], [a[0], a[1] - h]], "#c9d6e2"); }
      if (s === 3) { const f = 0.42; poly(c, [pt(-f, -f), pt(f, -f), pt(f, f), pt(-f, f)], null); } },
    plot(c, s, m) { box(c, -0.44, -0.44, 0.44, 0.44, 0, 0.07, m("soil")); const L = m("leaf"), h = [0.1, 0.18, 0.28, 0.2][s]; for (const v of [-0.27, 0, 0.27]) { if (s === 2) for (const u of [-0.25, 0, 0.25]) line(c, pt(u, v, 0.07), pt(u, v, 0.45), lw); box(c, -0.36, v - 0.07, 0.36, v + 0.07, 0.07, 0.07 + h, L); }
      if (s === 3) { const p = pt(0.12, 0.2, 0.36); oval(c, p[0], p[1], TW * 0.2, TH * 0.17, "#e58b3a"); oval(c, p[0], p[1], TW * 0.08, TH * 0.17, null); } },
    fire(c, s, m, f) {
      const drum = (u, v, z, r) => { const T = m("tin"), a = pt(u, v, 0), rx = TW * r, ry = TH * r; c.beginPath(); c.ellipse(a[0], a[1], rx, ry, 0, 0, Math.PI); c.lineTo(a[0] - rx, a[1] - z * TH); c.ellipse(a[0], a[1] - z * TH, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fillStyle = s === 3 ? m("brick")[2] : T[2]; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); oval(c, a[0], a[1] - z * TH, rx, ry, "#3a1d14");
        const y = a[1] - z * TH + ry * 0.4, h = TH * (0.52 + 0.05 * (f % 3)), k = [-0.12, 0.1, 0][f % 3] * rx; for (const [q, col] of [[1, "#ff9e4a"], [0.55, "#ffe1a0"]]) { c.beginPath(); c.moveTo(a[0] - rx * 0.72 * q, y); c.quadraticCurveTo(a[0] - rx * 0.9 * q, y - h * 0.45 * q, a[0] - rx * 0.25 * q + k, y - h * 0.75 * q); c.lineTo(a[0] - rx * 0.05 * q, y - h * 0.5 * q); c.lineTo(a[0] + k, y - h * q); c.quadraticCurveTo(a[0] + rx * 0.95 * q, y - h * 0.5 * q, a[0] + rx * 0.72 * q, y); c.closePath(); c.fillStyle = col; c.fill(); if (q === 1) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } } };
      if (s === 2) { drum(-0.18, -0.12, 0.4, 0.19); drum(0.17, 0.13, 0.34, 0.19); } else drum(0, 0, [0.36, 0.52, 0, 0.4][s], s === 3 ? 0.34 : 0.24);
    },
    decoy(c, s, m) { const V = m("vis"), W = m("wood"); box(c, -0.04, -0.04, 0.04, 0.04, 0, 0.5, W); const a = pt(0, 0, 0.72), w = TW * 0.3, h = TH * 0.17; poly(c, [[a[0] - w, a[1] - h], [a[0] + w, a[1] - h], [a[0] + w, a[1] + h * 0.2], [a[0] + w * 0.45, a[1] + h * 0.2], [a[0] + w * 0.4, a[1] + h * 1.7], [a[0] - w * 0.4, a[1] + h * 1.7], [a[0] - w * 0.45, a[1] + h * 0.2], [a[0] - w, a[1] + h * 0.2]], V[2]);
      line(c, [a[0] - w * 0.4, a[1] + h * 0.8], [a[0] + w * 0.4, a[1] + h * 0.8], lw * 1.4, "#f4e9d2"); oval(c, a[0], a[1] - h - TH * 0.15, TW * 0.11, TW * 0.11, "#d9a066"); const k = 0.1 + s * 0.025; box(c, 0.2, 0.05, 0.2 + k * 2, 0.05 + k * 1.4, 0, k * 2.4, m(s ? "brick" : "tin")); if (s > 1) line(c, pt(0.24, 0.1, k * 2.4), pt(0.12, 0.1, k * 2.4 + 0.35), lw); },
    light(c, s, m) { const T = m("tin"); if (s === 3) box(c, -0.18, -0.18, 0.18, 0.18, 0, 0.2, m("brick")); box(c, -0.045, -0.045, 0.045, 0.045, 0, 1.2, T); for (const [u, z] of [[[0, 1.2]], [[-0.14, 1.2], [0.14, 1.2]], [[-0.14, 1.1], [0.14, 1.1], [-0.14, 1.36], [0.14, 1.36]], [[-0.14, 1.1], [0.14, 1.1], [-0.14, 1.36], [0.14, 1.36]]][s]) box(c, u - 0.12, -0.1, u + 0.12, 0.1, z, z + 0.24, ["#f4f1e2", "#ffe9b8", "#fff6d8"]); },
    hq(c, s, m, f) {
      const W = m(s >= 2 ? "brick" : "wood"), R = m("tin"), b = 0.47, z = 0.95, r = 1.62;
      box(c, -b, -b, b, b, 0, z, W); poly(c, [pt(b, b, z), pt(b, -b, z), pt(b, 0, r)], W[2]);
      const o = 0.55; if (s >= 1) box(c, -0.3, -0.34, -0.14, -0.18, 1, 1.85, m("brick"));
      if (s === 3) poly(c, [pt(-o, o, z - 0.08), pt(o, o, z - 0.08), pt(o, 0, r), pt(-o, 0, r)], m("glass")[0]); else poly(c, [pt(-o, o, z - 0.08), pt(o, o, z - 0.08), pt(o, 0, r), pt(-o, 0, r)], R[2]);
      for (const u of s === 3 ? [-0.28, 0, 0.28] : [-0.18, 0.2]) line(c, pt(u, o, z - 0.08), pt(u, 0, r), lw * 0.8);
      const lit = f ? "#ffe1a0" : "#ff9e4a"; poly(c, [pt(-0.3, b, 0.4), pt(-0.02, b, 0.4), pt(-0.02, b, 0.72), pt(-0.3, b, 0.72)], lit); line(c, pt(-0.16, b, 0.4), pt(-0.16, b, 0.72), lw * 0.8); poly(c, [pt(0.12, b, 0), pt(0.36, b, 0), pt(0.36, b, 0.5), pt(0.12, b, 0.5)], W[1]); poly(c, [pt(b, 0.14, 0.42), pt(b, -0.14, 0.42), pt(b, -0.14, 0.76), pt(b, 0.14, 0.76)], lit);
      const p = pt(o, 0, r), q = [p[0], p[1] - TH * 0.5]; line(c, p, q, lw * 1.6); poly(c, [q, [q[0] + TW * 0.24, q[1] + TH * 0.12], [q[0], q[1] + TH * 0.24]], "#ff9e4a");
    },
    down(c, s, m, k) { const M = m("wood"); for (const [u, v, a] of [[-0.12, 0.05, 0.3], [0.1, -0.1, -0.25], [0.02, 0.18, 0.1]].slice(0, k === "wall" ? 2 : 3)) { const d = 0.26; poly(c, [pt(u - d, v - a * d), pt(u + d, v + a * d), pt(u + d, v + a * d + 0.12), pt(u - d, v - a * d + 0.12)], M[2]); } },
  };
  // One picture per thing, drawn the first time it's wanted. x, y inside it is the middle of its square, on the ground.
  function pic(key, paint, w = 1.5, up = 2.3, down = 0.8) {
    let p = kept.get(key); if (p) return p;
    p = sheet(document.createElement("canvas"), paint, w, up, down); kept.set(key, p); return p;
  }
  function sheet(el, paint, w, up, down) {
    const W = Math.ceil(TW * w), H = Math.ceil(TH * (up + down)); el.width = W * dpr; el.height = H * dpr;
    const c = el.getContext("2d"); c.scale(dpr, dpr); c.translate(W / 2, TH * up); paint(c);
    return { el, w: W, h: H, x: W / 2, y: TH * up };
  }
  // Phones cap how much canvas a page may hold, and a ground is board-sized. Only the last three are kept, and the
  // oldest one's canvas is painted over for the next.
  const grounds = new Map();
  function slab(key, paint, ...at) {
    let p = grounds.get(key); if (p) { grounds.delete(key); grounds.set(key, p); return p; }
    let el; if (grounds.size >= 3) { const [k, old] = grounds.entries().next().value; el = old.el; grounds.delete(k); }
    p = sheet(el || document.createElement("canvas"), paint, ...at); grounds.set(key, p); return p;
  }
  const free = () => { for (const m of [kept, grounds]) { for (const p of m.values()) p.el.width = p.el.height = 0; m.clear(); } };
  const thing = (t, l, lit, extra = 0) => { const s = stageOf(l), m = (k) => MAT[k][lit ? 0 : 1]; return pic(`${t}${t === "down" ? "" : s}${lit ? "+" : "-"}${extra}`, (c) => PAINT[t](c, s, m, extra)); };

  // The dead, in what they were wearing. o: 0 to 3, whose wardrobe. sash: they're yours, on a raid.
  const CLOTHES = [["#40536a", "#f4e9d2", "#c8283d"], ["#7a4b6b", "#7a4b6b", null], ["#3d6b8c", "#dfe7ef", null], ["#8a5a3a", "#8a5a3a", null]];
  function zombie(kind, o, step, flip, sash, lit) {
    return pic(`z${kind}${o}${step}${flip}${sash}${lit}`, (c) => {
      if (flip) c.scale(-1, 1);
      const big = kind === "brute", k = big ? 1.4 : 1, w = TW * 0.13 * (big ? 2 : 1), h = TH * 0.42 * k, leg = TH * 0.22 * k, [coat, shirt, tie] = CLOTHES[o], skin = big ? "#c3d59b" : "#a9c27a", lean = kind === "runner" ? TW * 0.1 : TW * 0.03;
      const sw = step ? 1 : -1; line(c, [-w * 0.4, -leg], [-w * 0.5 + sw * w * 0.45, 0], lw * 3.2 * k); line(c, [w * 0.4, -leg], [w * 0.5 - sw * w * 0.45, 0], lw * 3.2 * k);
      poly(c, [[-w, -leg], [w, -leg], [w + lean, -leg - h], [-w + lean, -leg - h]], coat); if (tie) { poly(c, [[w * 0.1, -leg - h * 0.35], [w + lean * 0.8, -leg - h * 0.7], [w + lean, -leg - h], [lean, -leg - h]], shirt, false); line(c, [w * 0.55 + lean, -leg - h], [w * 0.5, -leg - h * 0.45], lw * 1.3, tie); }
      if (sash) { line(c, [-w + lean, -leg - h * 0.95], [w, -leg - h * 0.1], lw * 4); line(c, [-w + lean, -leg - h * 0.95], [w, -leg - h * 0.1], lw * 2.6, "#dde36a"); }
      const ay = -leg - h * 0.78, ax = w + lean; for (const d of [0.12, -0.05]) { line(c, [lean, ay + h * d], [ax + TW * 0.17 * k, ay + h * d - sw * TH * 0.02], lw * 3.4); line(c, [lean, ay + h * d], [ax + TW * 0.17 * k, ay + h * d - sw * TH * 0.02], lw * 1.8, skin); }
      const r = TW * 0.115 * (big ? 1.35 : 1), hx = lean * 1.5, hy = -leg - h - r * 0.75; oval(c, hx, hy, r, r, skin); c.fillStyle = INK; c.fillRect(hx + r * 0.35, hy - r * 0.3, r * 0.3, r * 0.35); if (o === 3) { line(c, [hx - r, hy - r * 0.25], [hx + r, hy - r * 0.4], lw * 2, "#c8283d"); } if (o === 1) for (const q of [-0.6, 0, 0.6]) oval(c, hx + q * r, hy - r * 0.95, r * 0.34, r * 0.3, "#ff9ab0");
    }, 1.6, big2(kind) ? 1.7 : 1.3, 0.3);
  }
  const big2 = (k) => k === "brute";

  // The ground: a slab with a checked top, then flat pools of light with hard edges.
  function ground(mode, lights) {
    return slab(`${mode}${lights.map((l) => l.join()).join("|")}`, (c) => {
      const G = GROUND[mode], z = 0.62, f = (x, y) => { const p = pt(x - N / 2, y - N / 2); return [p[0], p[1]]; }, dn = (p) => [p[0], p[1] + TH * z];
      poly(c, [f(0, N), f(N, N), dn(f(N, N)), dn(f(0, N))], G.soil[0]); poly(c, [f(N, N), f(N, 0), dn(f(N, 0)), dn(f(N, N))], G.soil[1]);
      poly(c, [f(0, 0), f(N, 0), f(N, N), f(0, N)], G.a);
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if ((x + y) % 2) poly(c, [f(x, y), f(x + 1, y), f(x + 1, y + 1), f(x, y + 1)], G.b, false);
      c.save(); c.beginPath(); [f(0, 0), f(N, 0), f(N, N), f(0, N)].forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.clip();
      const disc = (x, y, r, fill) => { const p = f(x + 0.5, y + 0.5); c.beginPath(); c.ellipse(p[0], p[1], (r * TW) / Math.SQRT2, (r * TH) / Math.SQRT2, 0, 0, 7); c.fillStyle = fill; c.fill(); };
      if (G.pool) for (const k of [0, 1]) for (const [x, y, r, white] of lights) disc(x, y, k ? r * 0.62 : r, white ? (k ? "rgba(255,246,216,.05)" : "rgba(255,246,216,.09)") : G.pool[k]);
      c.restore();
      c.strokeStyle = G.rim; c.lineWidth = lw; c.beginPath(); c.moveTo(...f(0, N)); c.lineTo(...f(0, 0)); c.lineTo(...f(N, 0)); c.stroke();
    }, N + 0.2, N / 2 + 0.1, N / 2 + 0.8);
  }

  // Everything on the board, back to front. o: { B, Z, mode, x, y (where the top corner of the board goes), … }
  function draw(c, o) {
    const at = (x, y, z = 0) => { const p = pt(x, y, z); return [o.x + p[0], o.y + p[1]]; }, stamp = (p, a, s = 1) => c.drawImage(p.el, a[0] - p.x * s, a[1] - p.y * s, p.w * s, p.h * s);
    const mode = o.mode || "dusk", B = o.B, up = B.filter((b) => b.on !== false), lights = up.filter((b) => !b.ghost && (b.t === "hq" || b.t === "fire" || b.t === "light")).map((b) => [b.x, b.y, b.t === "hq" ? 2.3 : b.t === "fire" ? 2.2 : 3, b.t === "light" ? 1 : 0]);
    const warm = lights.filter((l) => !l[3]), lit = (x, y) => mode === "day" || warm.some((l) => (l[0] - x) ** 2 + (l[1] - y) ** 2 <= 5);
    stamp(ground(mode, lights), at(N / 2, N / 2));
    for (const s of o.squares || []) { const f = 0.03, q = [at(s.x + f, s.y + f), at(s.x + 1 - f, s.y + f), at(s.x + 1 - f, s.y + 1 - f), at(s.x + f, s.y + 1 - f)]; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); if (s.fill) { c.fillStyle = s.fill; c.fill(); } if (s.no) { c.save(); c.clip(); c.strokeStyle = s.no; c.lineWidth = lw * 1.5; for (let k = -1; k <= 1; k += 0.4) { c.beginPath(); c.moveTo(q[3][0] + k * TW, q[2][1]); c.lineTo(q[3][0] + k * TW + TW * 0.6, q[0][1]); c.stroke(); } c.restore(); } if (s.edge) { c.strokeStyle = s.edge; c.lineWidth = lw * 1.8; c.stroke(); } }
    if (o.ring) { const p = at(o.ring.x + 0.5, o.ring.y + 0.5); c.beginPath(); c.ellipse(p[0], p[1], (o.ring.r * TW) / Math.SQRT2, (o.ring.r * TH) / Math.SQRT2, 0, 0, 7); c.fillStyle = "rgba(244,233,210,.08)"; c.fill(); c.setLineDash([TW / 8, TW / 8]); c.strokeStyle = "rgba(244,233,210,.75)"; c.lineWidth = lw; c.stroke(); c.setLineDash([]); }
    const walls = new Set(up.filter((b) => b.t === "wall").map((b) => b.y * N + b.x)), nb = (x, y) => (walls.has(y * N + x + 1) ? 1 : 0) | (walls.has(y * N + x - 1) ? 2 : 0) | (walls.has((y + 1) * N + x) ? 4 : 0) | (walls.has((y - 1) * N + x) ? 8 : 0);
    const G = GROUND[mode], list = [];
    for (const b of B) { if (b.t === "plot" || b.t === "trap" || b.on === false) continue; const p = at(b.x + 0.5, b.y + 0.5), r = b.t === "wall" ? 0.3 : b.t === "hq" ? 0.62 : 0.4; c.beginPath(); c.ellipse(p[0] - TW * 0.08, p[1] + TH * 0.03, TW * r, TH * r, 0, 0, 7); c.fillStyle = G.shade; c.fill(); }
    for (const b of B) list.push([b.x + b.y + 1, 0, b]);
    for (const z of o.Z || []) list.push([z.x + z.y, 1, z]);
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const flick = Math.floor((o.time || 0) / 160), hide = o.see, bars = [];
    for (const [, kind, b] of list) {
      if (kind) { const p = at(b.x, b.y); c.globalAlpha = b.fade ?? 1; if (b.lie) { c.save(); c.translate(...p); c.rotate((b.flip ? -1 : 1) * Math.min(1, (1 - b.fade) * 3) * 1.4); stamp(zombie(b.t, b.o, 0, b.flip, b.sash, 0), [0, 0]); c.restore(); } else stamp(zombie(b.t, b.o, b.step, b.flip, b.sash, 0), p); c.globalAlpha = 1; continue; }
      const p = at(b.x + 0.5, b.y + 0.5); if (b.lift) p[1] -= b.lift;
      if (b.ghost) c.globalAlpha = 0.85; else if (hide && b.on !== false && TALL[b.t] > 1 && b.x >= hide.x && b.y >= hide.y && b.x - hide.x <= 2 && b.y - hide.y <= 2 && (b.x !== hide.x || b.y !== hide.y)) c.globalAlpha = 0.35;
      if (b.on === false) { if (b.t !== "trap" || b.spent) stamp(thing("down", 1, lit(b.x, b.y), b.t === "trap" ? "wall" : b.t), p); }
      else { stamp(thing(b.t, b.l, lit(b.x, b.y), b.t === "wall" ? nb(b.x, b.y) : b.t === "fire" ? (flick + b.x) % 3 : b.t === "hq" ? (mode === "night" ? 1 : 0) : 0), p); if (b.flash) { c.globalCompositeOperation = "lighter"; c.globalAlpha = b.flash * 0.5; stamp(thing(b.t, b.l, true, b.t === "wall" ? nb(b.x, b.y) : b.t === "fire" ? 0 : b.t === "hq" ? 1 : 0), p); c.globalCompositeOperation = "source-over"; } if (b.t === "hq" && o.hero) { const h = TH * 1.25, w = (h * o.hero.width) / o.hero.height, r = at(b.x + 0.5, b.y + 0.5, 1.55); c.drawImage(o.hero, r[0] - w / 2, r[1] - h * 0.93, w, h); } if (b.bar != null) bars.push([p[0], p[1] - TALL[b.t] * TH - TH * 0.22, b.bar]); }
      c.globalAlpha = 1;
    }
    for (const s of o.shots || []) { const a = at(...s.a), b = at(...s.b), k = s.k, q = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * TH * 0.35], k2 = Math.max(0, k - 0.25), r = [a[0] + (b[0] - a[0]) * k2, a[1] + (b[1] - a[1]) * k2 - Math.sin(k2 * Math.PI) * TH * 0.35]; line(c, r, q, lw * 3); line(c, r, q, lw * 1.7, s.hero ? "#ffe1a0" : "#f4e9d2"); }
    for (const [x, y, v] of bars) { const w = TW * 0.6, h = Math.max(3, TH * 0.14); c.fillStyle = INK; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); c.fillStyle = v > 0.35 ? "#7fd99a" : "#ff8a7d"; c.fillRect(x - w / 2, y, w * v, h); }
  }
  // Which square a point on the screen is over.
  const pick = (px, py, ox, oy) => { const a = ((px - ox) * 2) / TW, b = ((py - oy) * 2) / TH; return [Math.floor((a + b) / 2), Math.floor((b - a) / 2)]; };
  return { TW, TH, dpr, pt, draw, pick, thing, zombie, free, wide: N * TW, high: N * TH };
}
const stages = new Map();
// Least recently used goes first, so nothing on screen now is ever the one freed.
const get = (TW) => { const k = Math.round(TW); let S = stages.get(k); if (S) stages.delete(k); else { S = stage(k); if (stages.size > 6) { const [old, gone] = stages.entries().next().value; stages.delete(old); gone.free(); } } stages.set(k, S); return S; };
// A single building or pack for a card. Sits in the middle of the canvas.
function icon(el, what, l = 1) {
  const S = what.startsWith("z:") ? get(el.clientWidth * (what === "z:brute" ? 0.8 : 1.15)) : get(el.clientWidth * (what === "hq" ? 0.62 : TALL[what] > 1.4 ? 0.62 : TALL[what] < 0.6 ? 0.9 : 0.8)), dpr = S.dpr, W = el.clientWidth, H = el.clientHeight; if (!W) return;
  el.width = W * dpr; el.height = H * dpr; const c = el.getContext("2d"); c.scale(dpr, dpr);
  if (what.startsWith("z:")) { const k = what.slice(2), p = S.zombie(k, k === "brute" ? 2 : k === "runner" ? 3 : 0, 1, false, true, 1); c.drawImage(p.el, W / 2 - p.x - W * 0.06, H * 0.9 - p.y, p.w, p.h); return; }
  const p = S.thing(what, l, true, what === "wall" ? 3 : 0), base = H / 2 + (TALL[what] * S.TH) / 2 - (what === "trap" || what === "plot" ? 0 : S.TH * 0.1); c.drawImage(p.el, W / 2 - p.x, base - p.y, p.w, p.h);
}
root.CampArt = { get, icon, TALL, stageOf };
})(window);
