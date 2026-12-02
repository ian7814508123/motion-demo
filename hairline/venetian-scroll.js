/**
 * Venetian Scroll: an upright horizontal Venetian blind with a top roller box,
 * twin vertical drop cords, a weighted bottom rail, and a dashed progress track
 * behind the slats. Scrub vertically to gather slats; slide for gather reach;
 * click left or right on the stage to orbit the camera in 45° steps around 360°.
 */
const {
  Cam, clamp, facing, fade, fillet, fit, ghost, lerp, mk, pointer, poly, prism,
  proj, put, rad, register, rings, seg, solid, spring, stepS, disposer,
} = HL;

const N = 10, W = 124, SLAT_D = 9.0, SLAT_T = 1.4, G = 8.0, G_PACK = 2.5;
const Z_BOT0 = 5, Z_BOT1 = 11.2, Z_BOT_SLAT = 18.0, Z_TOP = Z_BOT_SLAT + (N - 1) * G;
const Z_HEAD0 = Z_TOP + 6.0, Z_HEAD1 = Z_HEAD0 + 11.0;
const CORDS = [W * 0.26, W * 0.74], Y_TRACK = -6.6, REST_D = 0.35;
const ANG_CLOSED = 55, ANG_MARK = 14, ANG_OPEN = -12;

const restZ = (i) => Z_TOP - i * G;
const packZ = (i) => Z_HEAD0 - 2.8 - i * G_PACK;
const SLAT_SHAPE = fillet(
  [[0, -SLAT_D / 2], [W, -SLAT_D / 2], [W, SLAT_D / 2], [0, SLAT_D / 2]],
  [1.8, 1.8, 1.8, 1.8],
);

function targetPose(i, depth, amp) {
  const d = depth * (N - 1) - i;
  const markAng = lerp(ANG_CLOSED, ANG_MARK, 0.45 + 0.55 * amp);
  const openAng = lerp(ANG_MARK, ANG_OPEN, amp);
  let z = restZ(i), a = ANG_CLOSED;
  if (d > 0) {
    z = lerp(restZ(i), packZ(i), amp * (1 - Math.exp(-d / 0.85)));
    a = lerp(markAng, openAng, 1 - Math.exp(-d / 0.95));
  } else {
    const u = d / (0.65 + 0.55 * amp);
    a = lerp(ANG_CLOSED, markAng, Math.exp(-(u * u)));
  }
  const u2 = d / 0.8;
  return { z, a, y: 2.4 * amp * Math.exp(-(u2 * u2)) };
}

function slatPaths(P, vy, cy, cz, th) {
  const s = Math.sin(rad(th)), c = Math.cos(rad(th));
  const w = (u, v) => P(u, cy + v * c, cz - v * s);
  const wb = (u, v) => P(u, cy + v * c - SLAT_T * s, cz - v * s - SLAT_T * c);
  const near = 0.866 * vy * s + 0.5 * c >= 0 ? w : wb, far = near === w ? wb : w;
  return { back: poly(SLAT_SHAPE.map((q) => far(q[0], q[1]))), face: poly(SLAT_SHAPE.map((q) => near(q[0], q[1]))) };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let amp = value, depth = REST_D, active = false, C, P, front, vx = 0.707, vy = 0.707;

  const g = mk("g", {}, svg);
  const [botR, botI] = rings(0, -4.5, W, 4.5, 2.2, 1.1);
  const [headR, headI] = rings(-4, -7.5, W + 4, 7.5, 2.8, 1.3);
  const [capR, capI] = rings(W + 3.2, -4.2, W + 7.4, 4.2, 1.6, 0.8);

  const refl = mk("path", { class: "nf lo", mask: fade(svg, 215, 295, 0.28) }, g);
  const trackEl = mk("path", { class: "dash" }, g);
  const blind = mk("g", {}, g), botBody = solid(blind);

  const slats = new Array(N);
  for (let i = N - 1; i >= 0; i--) {
    const p0 = targetPose(i, REST_D, amp), grp = mk("g", {}, blind);
    slats[i] = {
      cords: mk("path", { class: "nf" }, grp), back: mk("path", { class: "lo" }, grp), face: mk("path", { class: "sil" }, grp),
      sz: spring(p0.z, { eps: 0.03 }), sa: spring(p0.a, { eps: 0.05 }), sy: spring(p0.y, { eps: 0.02 }),
      lz: NaN, la: NaN, ly: NaN, lbz: NaN, lbz2: NaN,
    };
  }
  const topCords = mk("path", { class: "nf" }, blind), headBody = solid(blind), capBody = solid(blind);
  let lastTopZ = NaN, lastAz = NaN, trackFront = null, capFront = null;

  function setCam(az) {
    C = Cam(az, 0.5, 1.7);
    fit(C, [[W / 2, 0, Z_BOT0 - 10], [W / 2, 0, Z_HEAD1]], 200, 165);
    P = proj(C); front = facing(C);
    const o = P(0, 0, 0), dx = P(1, 0, 0)[1] - o[1], dy = P(0, 1, 0)[1] - o[1], l = Math.hypot(dx, dy) || 1;
    vx = dx / l; vy = dy / l;
  }

  function paintAccent() {
    const idx = clamp(Math.round(depth * (N - 1)), 0, N - 1);
    for (let i = 0; i < N; i++) slats[i].face.classList.toggle("hi", i === idx);
    read.textContent = active ? `slat ${String(idx + 1).padStart(2, "0")} · ${Math.round(depth * 100)}%` : "rest";
  }

  const spAz = spring(45, { eps: 0.06 });

  function drawAll(az) {
    const camChg = !(Math.abs(az - lastAz) < 1e-3);
    if (camChg) {
      lastAz = az; setCam(az);
      refl.setAttribute("d", ghost(P, front, botR, Z_BOT0, 12).d);
      const tx0 = 14, tx1 = W - 14;
      let trackD = seg(P(tx0, Y_TRACK, Z_BOT_SLAT), P(tx0, Y_TRACK, Z_TOP + 2))
        + seg(P(tx1, Y_TRACK, Z_BOT_SLAT), P(tx1, Y_TRACK, Z_TOP + 2));
      for (let i = 0; i < N; i++) trackD += seg(P(tx0, Y_TRACK, restZ(i)), P(tx1, Y_TRACK, restZ(i)));
      trackEl.setAttribute("d", trackD);
      put(botBody, prism(P, front, botR, botI, Z_BOT0, Z_BOT1));
      put(headBody, prism(P, front, headR, headI, Z_HEAD0, Z_HEAD1));
      put(capBody, prism(P, front, capR, capI, Z_HEAD0 + 2.2, Z_HEAD1 - 2.2));
      const tf = vy < 0, cf = vx >= 0;
      if (tf !== trackFront) { trackFront = tf; if (tf) blind.after(trackEl); else blind.before(trackEl); }
      if (cf !== capFront) { capFront = cf; if (cf) headBody.g.after(capBody.g); else headBody.g.before(capBody.g); }
    }
    for (let i = N - 1; i >= 0; i--) {
      const s = slats[i], z = s.sz.x, a = s.sa.x, y = s.sy.x, bz = i === N - 1 ? Z_BOT1 : slats[i + 1].sz.x;
      if (camChg || z !== s.lz || a !== s.la || y !== s.ly) {
        const q = slatPaths(P, vy, y, z, a);
        s.back.setAttribute("d", q.back); s.face.setAttribute("d", q.face);
        s.lz = z; s.la = a; s.ly = y;
      }
      if (camChg || z !== s.lbz || bz !== s.lbz2) {
        s.cords.setAttribute("d", CORDS.map((cx) => seg(P(cx, 0, bz), P(cx, 0, z))).join(""));
        s.lbz = z; s.lbz2 = bz;
      }
    }
    const tz = slats[0].sz.x;
    if (camChg || tz !== lastTopZ) {
      topCords.setAttribute("d", CORDS.map((cx) => seg(P(cx, 0, tz), P(cx, 0, Z_HEAD0))).join(""));
      lastTopZ = tz;
    }
  }

  paintAccent(); drawAll(spAz.x);

  const B = register(stage, (dt) => {
    let moving = stepS(spAz, dt);
    for (let i = 0; i < N; i++) {
      const s = slats[i];
      if (stepS(s.sz, dt) | stepS(s.sa, dt) | stepS(s.sy, dt)) moving = true;
    }
    drawAll(spAz.x);
    return moving;
  });
  bag.add(B.unregister);

  function retarget() {
    for (let i = 0; i < N; i++) {
      const t = targetPose(i, depth, amp);
      slats[i].sz.t = t.z; slats[i].sa.t = t.a; slats[i].sy.t = t.y;
    }
    paintAccent(); B.wake();
  }

  function hit([sx, sy]) {
    const o = P(0, 0, Z_TOP), px = P(1, 0, Z_TOP), pz = P(0, 0, Z_TOP - 1);
    const ex = px[0] - o[0], ey = px[1] - o[1], ezY = pz[1] - o[1];
    let z;
    if (Math.abs(ex) > 0.25) {
      const x = (sx - o[0]) / ex;
      if (x < -12 || x > W + 12) return null;
      z = Z_TOP - (sy - (o[1] + x * ey)) / ezY;
    } else {
      const cTop = P(W / 2, 0, Z_TOP);
      if (Math.abs(sx - cTop[0]) > 36) return null;
      z = Z_TOP - (sy - cTop[1]) / ezY;
    }
    return z > Z_HEAD1 + 8 || z < Z_BOT0 - 10 ? null : clamp((Z_TOP - z) / (Z_TOP - Z_BOT_SLAT), 0, 1);
  }

  const leave = () => { if (!active) return; active = false; depth = REST_D; retarget(); };
  bag.add(pointer(stage, {
    move: (p) => { const d = hit(p); if (d === null) leave(); else { active = true; depth = d; retarget(); } },
    down: ([sx]) => { spAz.t += sx >= 200 ? 45 : -45; B.wake(); },
    leave,
  }));
  bag.add(() => svg.replaceChildren());

  return { set: (v) => { amp = v; retarget(); }, destroy: bag.dispose };
}

hairline({
  name: "venetian-scroll",
  means: "An upright Venetian blind: scrub vertically to gather slats above the bookmark; click left or right to orbit.",
  rules: [1, 3, 4, 5, 6, 8, 9],
  range: [0.3, 0.72, 1],
  tour: [[200, 108], [200, 166], [200, 213], null],
  mount,
});
