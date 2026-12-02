/**
 * Dial Louver: two hinged architectural bi-fold louver shutters gliding along
 * a curved bay-window sill with an illuminance dot scale and sliding dial
 * rider. Sweeping the pointer scrubs opening width; the slider sets max width;
 * clicking left or right on the stage orbits the camera in 45° steps around 360°.
 */
const {
  Cam, clamp, facing, fade, fillet, fit, flatDot, ghost, lerp, mk, open, place,
  pointer, prism, proj, put, rad, register, rings, seg, solid, spring, stepS,
  unproj, disposer,
} = HL;

const R_ARC = 104, R_SILL = 144, R_DIAL = 138, PHI = rad(32), PHI_D = rad(28);
const PANEL_W = 28.6, TK = 2.5, Z_SILL = 7, Z_SH0 = 8, Z_SH1 = 62, Z_TOP0 = 63, Z_TOP1 = 69;
const ND = 9, REST_L = 0.45, Y_BACK = -22, Y_TOP_B = -20, RAYS = [-3, -2, -1, 0, 1, 2, 3];

const arcPt = (r, phi) => [r * Math.sin(phi), r * Math.cos(phi) - R_ARC];

function toRing(raw) {
  const pts = [];
  for (const p of raw) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-3) pts.push(p);
  }
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-3) pts.pop();
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    const d1 = [b[0] - a[0], b[1] - a[1]], l1 = Math.hypot(d1[0], d1[1]) || 1;
    const d2 = [c[0] - b[0], c[1] - b[1]], l2 = Math.hypot(d2[0], d2[1]) || 1;
    const nx = d1[1] / l1 + d2[1] / l2, ny = -d1[0] / l1 - d2[0] / l2, nl = Math.hypot(nx, ny) || 1;
    out.push({ u: b[0], v: b[1], nu: nx / nl, nv: ny / nl });
  }
  return out;
}

function bayRings(rFront, phiMax, yBack, rCorner, inset) {
  const mkPts = (r, yb) => {
    const pts = [[-r * Math.sin(phiMax), yb], [r * Math.sin(phiMax), yb]];
    for (let i = 0; i <= 18; i++) pts.push(arcPt(r, lerp(phiMax, -phiMax, i / 18)));
    return fillet(pts, pts.map((_, k) => (k < 2 ? rCorner : k === 2 || k === pts.length - 1 ? rCorner * 0.7 : 0)), 4);
  };
  return [toRing(mkPts(rFront, yBack)), toRing(mkPts(rFront - inset, yBack + inset))];
}

function orientRings(baseR, baseI, cx, cy, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const rot = (ring) => ring.map((q) => ({
    u: cx + q.u * c - q.v * s, v: cy + q.u * s + q.v * c,
    nu: q.nu * c - q.nv * s, nv: q.nu * s + q.nv * c,
  }));
  return [rot(baseR), rot(baseI)];
}

function hinge(A, C) {
  const mx = (A[0] + C[0]) / 2, my = (A[1] + C[1]) / 2;
  const dx = C[0] - A[0], dy = C[1] - A[1], dist = Math.hypot(dx, dy) || 1;
  const fold = Math.sqrt(Math.max(0.25, PANEL_W * PANEL_W - (dist / 2) ** 2));
  let nx = -dy / dist, ny = dx / dist;
  if (ny < 0) { nx = -nx; ny = -ny; }
  return [mx + fold * nx, my + fold * ny];
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let maxOpen = value, level = REST_L, active = false, C, P, front, vx = 0.707, vy = 0.707;

  const g = mk("g", {}, svg);
  const [sillR, sillI] = bayRings(R_SILL, PHI, Y_BACK, 5.5, 1.5);
  const [topR, topI] = bayRings(R_ARC + 6, PHI, Y_TOP_B, 4.5, 1.4);
  const A_L = arcPt(R_ARC, -PHI), A_R = arcPt(R_ARC, PHI);
  const [pLR, pLI] = rings(A_L[0] - 3.6, A_L[1] - 3.6, A_L[0] + 2.2, A_L[1] + 2.6, 1.6, 0.75);
  const [pRR, pRI] = rings(A_R[0] - 2.2, A_R[1] - 3.6, A_R[0] + 3.6, A_R[1] + 2.6, 1.6, 0.75);
  const [panR, panI] = rings(-PANEL_W / 2, -TK / 2, PANEL_W / 2, TK / 2, 1.0, 0.6);
  const [knobR, knobI] = rings(-3.6, -2.2, 3.6, 2.2, 1.3, 0.65);

  const refl = mk("path", { class: "nf lo", mask: fade(svg, 215, 295, 0.28) }, g);
  const sillBody = solid(g), trkArc = mk("path", { class: "nf lo" }, g), dialArc = mk("path", { class: "nf lo" }, g);
  const C0 = Cam(45, 0.5, 1.56), dots = Array.from({ length: ND }, () => flatDot(g, C0, 1.55, "dot off"));
  const mid = mk("g", {}, g), pierL = solid(mid), pierR = solid(mid);
  const mkPanel = () => { const grp = mk("g", {}, mid); return { g: grp, body: solid(grp), slats: mk("path", { class: "nf lo" }, grp) }; };
  const pL0 = mkPanel(), pL1 = mkPanel(), pR1 = mkPanel(), pR0 = mkPanel(), knob = solid(mid);
  knob.sil.classList.add("hi");
  const rayEls = RAYS.map(() => mk("path", { class: "dash" }, mid)), topBody = solid(g);

  function setCam(az) {
    C = Cam(az, 0.5, 1.58);
    fit(C, [[0, 4, -10], [0, 4, Z_TOP1]], 200, 166);
    P = proj(C); front = facing(C);
    const o = P(0, 0, 0), dx = P(1, 0, 0)[1] - o[1], dy = P(0, 1, 0)[1] - o[1], l = Math.hypot(dx, dy) || 1;
    vx = dx / l; vy = dy / l;
  }

  function drawPanel(pan, a, b) {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const [r, ri] = orientRings(panR, panI, cx, cy, Math.atan2(dy, dx));
    put(pan.body, prism(P, front, r, ri, Z_SH0, Z_SH1));
    let nx = -dy / len, ny = dx / len, dot = nx * vx + ny * vy;
    if (dot < 0) { nx = -nx; ny = -ny; dot = -dot; }
    if (dot < 0.2) { pan.slats.setAttribute("d", ""); return; }
    const ux = dx / len, uy = dy / len, pad = 4.2, off = TK / 2;
    const x0 = a[0] + ux * pad + nx * off, y0 = a[1] + uy * pad + ny * off;
    const x1 = b[0] - ux * pad + nx * off, y1 = b[1] - uy * pad + ny * off;
    pan.slats.setAttribute("d", [17, 26, 35, 44, 53].map((z) => seg(P(x0, y0, z), P(x1, y1, z))).join(""));
  }

  const spD = spring(REST_L, { eps: 0.0015 }), spO = spring(REST_L * maxOpen, { eps: 0.0015 }), spAz = spring(45, { eps: 0.06 });
  let dD = NaN, dO = NaN, dAz = NaN;

  function draw(dv, op, az) {
    const cChg = !(Math.abs(az - dAz) < 1e-3), oChg = !(Math.abs(op - dO) < 1e-4), dChg = !(Math.abs(dv - dD) < 1e-4);
    if (!cChg && !oChg && !dChg) return;
    dD = dv; dO = op; dAz = az;
    if (cChg) {
      setCam(az);
      refl.setAttribute("d", ghost(P, front, sillR, 0, 12).d);
      put(sillBody, prism(P, front, sillR, sillI, 0, Z_SILL));
      put(topBody, prism(P, front, topR, topI, Z_TOP0, Z_TOP1));
      put(pierL, prism(P, front, pLR, pLI, Z_SILL, Z_TOP0));
      put(pierR, prism(P, front, pRR, pRI, Z_SILL, Z_TOP0));
      const arcPath = (r, pm) => open(Array.from({ length: 25 }, (_, i) => P(...arcPt(r, lerp(-pm, pm, i / 24)), Z_SILL)));
      trkArc.setAttribute("d", arcPath(R_ARC, PHI));
      dialArc.setAttribute("d", arcPath(R_DIAL, PHI_D));
      dots.forEach((d, i) => place(d, P(...arcPt(R_DIAL, lerp(-PHI_D, PHI_D, i / (ND - 1))), Z_SILL)));
      RAYS.forEach((k, i) => rayEls[i].setAttribute("d", seg(P(k * 13 - 10, Y_BACK + 1, Z_SH1 - 2), P(k * 13 + 8, Y_BACK + 8, Z_SILL))));
    }
    const cu = clamp(dv, 0, 1), phiLead = lerp(rad(0.6), rad(22.5), clamp(op, 0, 1));
    const C_L = arcPt(R_ARC, -phiLead), C_R = arcPt(R_ARC, phiLead);
    const H_L = hinge(A_L, C_L), H_R = hinge(A_R, C_R);
    if (cChg || oChg) {
      drawPanel(pL0, A_L, H_L); drawPanel(pL1, H_L, C_L);
      drawPanel(pR1, C_R, H_R); drawPanel(pR0, H_R, A_R);
    }
    const kPhi = lerp(-PHI_D, PHI_D, cu), [kx, ky] = arcPt(R_DIAL, kPhi);
    if (cChg || dChg) {
      const [kr, ki] = orientRings(knobR, knobI, kx, ky, -kPhi);
      put(knob, prism(P, front, kr, ki, Z_SILL, Z_SILL + 3.8));
      for (let i = 0; i < ND; i++) dots[i].setAttribute("class", i / (ND - 1) <= cu + 0.02 ? "dot m" : "dot off");
    }
    const dep = (x, y) => x * vx + y * vy;
    const order = [
      { el: pierL.g, d: dep(A_L[0], A_L[1]) }, { el: pierR.g, d: dep(A_R[0], A_R[1]) },
      { el: pL0.g, d: dep((A_L[0] + H_L[0]) / 2, (A_L[1] + H_L[1]) / 2) },
      { el: pL1.g, d: dep((H_L[0] + C_L[0]) / 2, (H_L[1] + C_L[1]) / 2) },
      { el: pR1.g, d: dep((C_R[0] + H_R[0]) / 2, (C_R[1] + H_R[1]) / 2) },
      { el: pR0.g, d: dep((H_R[0] + A_R[0]) / 2, (H_R[1] + A_R[1]) / 2) },
      { el: knob.g, d: dep(kx, ky) },
      ...RAYS.map((k, i) => ({ el: rayEls[i], d: dep(k * 13 - 1, Y_BACK + 4.5) })),
    ].sort((a, b) => a.d - b.d);
    for (let i = 1; i < order.length; i++) if (order[i - 1].el.nextSibling !== order[i].el) order[i - 1].el.after(order[i].el);
  }

  function updateRead() {
    const pct = Math.round(clamp(level, 0, 1) * 100);
    read.textContent = !active ? "rest" : pct >= 50 ? `light ${pct}%` : `dark ${pct}%`;
  }
  draw(spD.x, spO.x, spAz.x); updateRead();
  const B = register(stage, (dt) => { const m = stepS(spD, dt) | stepS(spO, dt) | stepS(spAz, dt); draw(spD.x, spO.x, spAz.x); return !!m; });
  bag.add(B.unregister);
  function retarget() { spD.t = clamp(level, 0, 1); spO.t = clamp(level * maxOpen, 0, 1); updateRead(); B.wake(); }

  function hit([sx, sy]) {
    const [ux, uy] = unproj(C, sx, sy, Z_SILL);
    if (uy >= Y_BACK - 6) {
      const r = Math.hypot(ux, uy + R_ARC), phi = Math.atan2(ux, uy + R_ARC);
      if (r <= R_SILL + 22 && Math.abs(phi) <= PHI + rad(14)) return clamp((phi + PHI_D) / (2 * PHI_D), 0, 1);
    }
    const oV = P(0, -12, Z_SILL), ex = P(1, -12, Z_SILL)[0] - oV[0], ey = P(1, -12, Z_SILL)[1] - oV[1];
    const ez = P(0, -12, Z_SILL + 1)[1] - oV[1];
    if (Math.abs(ex) > 0.25) {
      const wx = (sx - oV[0]) / ex, wz = Z_SILL + (sy - (oV[1] + wx * ey)) / ez;
      if (Math.abs(wx) <= 72 && wz >= Z_SILL - 10 && wz <= Z_TOP1 + 14) return clamp((wx + 52) / 104, 0, 1);
    }
    const [mx, my] = unproj(C, sx, sy, 35);
    return Math.abs(mx) <= 72 && my >= Y_BACK - 10 && my <= R_SILL - R_ARC + 10 ? clamp((mx + 52) / 104, 0, 1) : null;
  }

  const leave = () => { if (!active) return; active = false; level = REST_L; retarget(); };
  bag.add(pointer(stage, {
    move: (p) => { const t = hit(p); if (t === null) leave(); else { active = true; level = t; retarget(); } },
    down: ([sx]) => { spAz.t += sx >= 200 ? 45 : -45; B.wake(); },
    leave,
  }));
  bag.add(() => svg.replaceChildren());

  return { set: (v) => { maxOpen = v; retarget(); }, destroy: bag.dispose };
}

hairline({
  name: "dial-louver",
  means: "Paired bi-fold louver shutters on a curved bay sill: scrub to open or seal the sunbeams; click left or right to orbit.",
  rules: [1, 3, 4, 5, 6, 8, 9],
  range: [0.42, 0.82, 1],
  tour: [[110, 165], [185, 215], [258, 239], null],
  mount,
});
