/**
 * Shutter Toggle: an architectural louvered window box with a front mechanical
 * toggle slider. Hovering the left half opens the slats in a wave to reveal the
 * sunbeam grille behind (`light`); hovering the right half shuts them tight to
 * block the light (`dark`). The slider sets the wave stagger in ms.
 */
const {
  Cam, facing, fit, flatDot, mk, place, pointer, poly, prism, proj, put, rad,
  reflect, register, ringAt, rings, rrect, seg, solid, tdone, tset, tval, tween,
  disposer,
} = HL;

const N = 7, G = 13.5, R = 6.5, TK = 2.6;
const X0 = -15, X1 = (N - 1) * G + 15, Y0 = -16, Y1 = 26;
const Z0 = 11, ZB = 12.5, ZT = 73, ZC = 76, ZH = 83;
const OPEN = 50, SHUT = -10, MID = 28;
const KX_L = 17, KX_M = 40.5, KX_R = 64, KY = 18;

function rot(ring, cx, cy, th) {
  const c = Math.cos(rad(th)), s = Math.sin(rad(th));
  return ring.map((q) => ({
    u: cx + q.u * c - q.v * s,
    v: cy + q.u * s + q.v * c,
    nu: q.nu * c - q.nv * s,
    nv: q.nu * s + q.nv * c,
  }));
}

function slatTarget(i, mode) {
  if (mode === 0) return OPEN;
  if (mode === 1) return SHUT;
  return i < 3 ? OPEN : i === 3 ? MID : SHUT;
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;

  const C = Cam(45, 0.5, 1.88);
  fit(C, [
    [X0 - 1, Y0, 0], [X1 + 1, Y1, -6], [X1 + 1, Y0, 0], [X0 - 1, Y1, 0],
    [X0 - 1, Y0, ZH], [X1 + 1, Y1, ZH],
  ], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [baseR, baseI] = rings(X0, Y0, X1, Y1, 4.2, 1.4);
  reflect(svg, g, P, front, baseR, 0, 14);

  // base plinth and front switch apron seam
  put(solid(g), prism(P, front, baseR, baseI, 0, Z0));
  mk("path", { d: seg(P(X0 + 4, 10, Z0), P(X1 - 4, 10, Z0)), class: "nf lo" }, g);

  // rear sunbeam grille and inner sill light slits (painted behind the slats)
  const rays = [];
  for (let k = -1; k < 5; k++) {
    const xA = -4 + k * 19, xB = xA + 28;
    const cA = Math.max(-6, xA), cB = Math.min((N - 1) * G + 6, xB);
    const zA = ZT - 3 - ((cA - xA) / 28) * 52;
    const zB = ZT - 3 - ((cB - xA) / 28) * 52;
    if (cB > cA + 2) rays.push(seg(P(cA, -13, zA), P(cB, -13, zB)));
  }
  for (let i = 0; i < N - 1; i++) {
    const sx = i * G + G / 2;
    rays.push(seg(P(sx, -13, Z0), P(sx, -2, Z0)));
  }
  mk("path", { d: rays.join(""), class: "dash" }, g);

  // far deep architectural jamb
  const [jFarR, jFarI] = rings(X0 + 1, -14, -7.5, 9, 1.8, 0.85);
  put(solid(g), prism(P, front, jFarR, jFarI, Z0, ZC));

  // vertical louver slats, back to front
  const [finR, finI] = rings(-R, -TK / 2, R, TK / 2, 1.1, 0.65);
  const slats = [];
  for (let i = 0; i < N; i++) {
    const cx = i * G;
    const grp = mk("g", {}, g);
    const body = solid(grp);
    mk("path", { d: seg(P(cx, 0, ZT), P(cx, 0, ZC)), class: "nf lo" }, grp);
    slats.push({ cx, body, a: tween(slatTarget(i, -1)), last: NaN });
  }

  // near deep architectural jamb and overhanging top hood
  const nx = (N - 1) * G;
  const [jNearR, jNearI] = rings(nx + 7.5, -14, X1 - 1, 9, 1.8, 0.85);
  put(solid(g), prism(P, front, jNearR, jNearI, Z0, ZC));

  const [topR, topI] = rings(X0 - 1, -15, X1 + 1, 10, 3.6, 1.3);
  put(solid(g), prism(P, front, topR, topI, ZC, ZH));

  // front recessed toggle rail, flanking state dots, and sliding mechanical knob
  const slot = rrect(KX_L - 10, KY - 4.2, KX_R + 10, KY + 4.2, 4.1, 6);
  mk("path", { d: poly(ringAt(P, slot, Z0)), class: "nf lo" }, g);
  const dotL = flatDot(g, C, 1.9, "dot m");
  const dotR = flatDot(g, C, 1.9, "dot off");
  place(dotL, P(-2, KY, Z0));
  place(dotR, P(nx + 2, KY, Z0));

  const [knobR, knobI] = rings(-8, -4.4, 8, 4.4, 3.2, 1.1);
  const knob = solid(g);
  const knobRib = mk("path", { class: "nf lo" }, knob.g);
  const kx = tween(KX_M);
  let lastK = NaN;

  // static hit area over the window box and front switch apron (rule 01)
  const p0 = P(X0, 4, 42), p1 = P(X1, 4, 42);
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const topOff = P(X0, 4, ZH)[1] - p0[1] - 8;
  const botOff = P(X0, Y1, Z0)[1] - p0[1] + 10;

  function hit([sx, sy]) {
    const u = (sx - p0[0]) / dx;
    if (u < -0.05 || u > 1.05) return -1;
    const offY = sy - (p0[1] + u * dy);
    if (offY < topOff || offY > botOff) return -1;
    return u < 0.5 ? 0 : 1;
  }

  function paintAccent(m) {
    knob.sil.classList.toggle("hi", true);
    dotL.setAttribute("class", m === 0 ? "dot" : m < 0 ? "dot m" : "dot off");
    dotR.setAttribute("class", m === 1 ? "dot" : "dot off");
  }

  function drawSlat(s, ang) {
    if (Math.abs(ang - s.last) < 1e-4) return;
    s.last = ang;
    put(s.body, prism(P, front, rot(finR, s.cx, 0, ang), rot(finI, s.cx, 0, ang), ZB, ZT));
  }

  function drawKnob(x) {
    if (Math.abs(x - lastK) < 1e-4) return;
    lastK = x;
    const kr = knobR.map((q) => ({ u: q.u + x, v: q.v + KY, nu: q.nu, nv: q.nv }));
    const ki = knobI.map((q) => ({ u: q.u + x, v: q.v + KY, nu: q.nu, nv: q.nv }));
    put(knob, prism(P, front, kr, ki, Z0, Z0 + 6.4));
    knobRib.setAttribute("d", seg(P(x, KY - 2.3, Z0 + 6.4), P(x, KY + 2.3, Z0 + 6.4)));
  }

  const t0 = performance.now();
  paintAccent(-1);
  slats.forEach((s) => drawSlat(s, tval(s.a, t0)));
  drawKnob(tval(kx, t0));

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (let i = 0; i < N; i++) {
      const s = slats[i];
      drawSlat(s, tval(s.a, now));
      if (!tdone(s.a, now)) moving = true;
    }
    drawKnob(tval(kx, now));
    if (!tdone(kx, now)) moving = true;
    return moving;
  });
  bag.add(B.unregister);

  let mode = -1;
  function setMode(m) {
    if (m === mode) return;
    const now = performance.now();
    const from = m === 0 ? 0 : m === 1 ? N - 1 : (N - 1) / 2;
    mode = m;
    for (let i = 0; i < N; i++) {
      tset(slats[i].a, slatTarget(i, m), now, Math.abs(i - from) * stag);
    }
    tset(kx, m === 0 ? KX_L : m === 1 ? KX_R : KX_M, now, 0);
    paintAccent(m);
    read.textContent = m < 0 ? "rest" : m === 0 ? "light" : "dark";
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setMode(hit(p)), leave: () => setMode(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { stag = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "shutter-toggle",
  means: "Seven vertical shutters over a sunbeam grille with a front toggle: left opens to light, right shuts to dark.",
  rules: [1, 2, 4, 6, 8, 9],
  range: [0, 42, 95],
  tour: [[171, 139], [254, 181], [171, 139], null],
  mount,
});
