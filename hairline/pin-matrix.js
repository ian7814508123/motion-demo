/**
 * Pin Matrix: an N×N pin-art relief bed on a rounded plinth. At rest the pins
 * rise into a central topographic dome, highest at the middle and tapering out
 * across engraved contour rings. Hovering draws the dome beneath the pointer,
 * lifting pins on dashed stems with deeper tone tiers; the slider sets matrix
 * density (5×5 to 13×13) within the fixed bed.
 */
const {
  Cam, circ, clamp, disposer, facing, fit, flatDot, mk, place, pointer,
  poly, prism, proj, put, register, ringAt, rings, rrect, seg, solid,
  spring, stepS, unproj,
} = HL;

const EXT = 132, PAD = 10, PB = 7, M = 11, SPAN = EXT - 2 * M, CX = EXT / 2, CY = EXT / 2;
const HMAX = 38, HREST = 31, RREST = 62, RHOVER = 64, S = 1.50;

/** Smooth topographic dome falloff: 1 at apex, 0 past 1.08 radii. */
const dome = (d, r, h) => {
  const u = d / r;
  if (u >= 1.08) return 0;
  return h * clamp((Math.exp(-2.35 * u * u) - 0.064) / 0.936, 0, 1);
};

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, S);
  fit(C, [
    [-PAD, -PAD, -PB], [EXT + PAD, EXT + PAD, -PB],
    [EXT + PAD, -PAD, -PB], [-PAD, EXT + PAD, -PB],
    [M, M, HMAX], [CX, CY, HMAX],
  ], 200, 166);
  const P = proj(C), front = facing(C);

  const root = mk("g", {}, svg);
  const [pr, pi] = rings(-PAD, -PAD, EXT + PAD, EXT + PAD, 11, 2.2);
  put(solid(root), prism(P, front, pr, pi, -PB, 0));

  // Recessed pin-bed frame and engraved contour rings on z = 0.
  mk("path", { class: "lo nf", d: poly(ringAt(P, rrect(0, 0, EXT, EXT, 5, 4), 0)) }, root);
  for (const r of [24, 48]) {
    const ring = circ(r, 36).map((q) => ({ u: q.u + CX, v: q.v + CY }));
    mk("path", { class: "lo nf", d: poly(ringAt(P, ring, 0)) }, root);
  }

  const doc = stage.ownerDocument;
  const slider = doc && doc.getElementById("intensity");
  const outEl = doc && doc.getElementById("value");
  if (slider) {
    const prevStep = slider.step;
    slider.step = "0.125";
    bag.add(() => { slider.step = prevStep; });
  }

  const pinsG = mk("g", {}, root);
  let N = 0, pins = [], byKey = new Map(), centerPin = null, activePin = null, over = null;
  let capUnit = circ(1, 14);

  function capPath(cx, cy, h, r) {
    const pts = capUnit.map((q) => P(cx + q.u * r, cy + q.v * r, h));
    return poly(pts);
  }

  function restHeight(cx, cy) {
    return dome(Math.hypot(cx - CX, cy - CY), RREST, HREST);
  }

  function drawPin(p, force) {
    const h = clamp(p.sp.x, 0, HMAX + 4);
    const isAct = p === activePin;
    const tier = isAct ? 3 : h >= 14 ? 2 : h >= 3 ? 1 : 0;
    if (!force && Math.abs(h - p.drawn) < 0.03 && tier === p.tier) return;
    p.drawn = h;
    p.tier = tier;
    const top = P(p.cx, p.cy, h);
    p.stem.setAttribute("d", h > 2 ? seg(p.base, top) : "");
    if (tier >= 1) {
      p.cap.setAttribute("d", capPath(p.cx, p.cy, h, p.capR));
      p.cap.setAttribute("class", tier === 3 ? "hi" : tier === 2 ? "" : "lo");
    } else {
      p.cap.setAttribute("d", "");
    }
    p.dot.setAttribute("class", tier === 3 ? "dot" : tier >= 1 ? "dot m" : "dot off");
    place(p.dot, top);
  }

  function buildGrid(nextN, initial) {
    N = nextN;
    pinsG.replaceChildren();
    pins = [];
    byKey = new Map();
    const step = SPAN / (N - 1);
    const capR = clamp(step * 0.31, 2.7, 5.6);
    const dotR = clamp(step * 0.145, 1.3, 2.6);
    for (let s = 0; s <= 2 * (N - 1); s++) {
      for (let i = 0; i < N; i++) {
        const j = s - i;
        if (j < 0 || j >= N) continue;
        const cx = M + i * step, cy = M + j * step;
        const h0 = restHeight(cx, cy);
        const pg = mk("g", {}, pinsG);
        const stem = mk("path", { class: "dash", d: "" }, pg);
        const cap = mk("path", { class: "lo", d: "" }, pg);
        const dot = flatDot(pg, C, dotR, "dot off");
        const p = {
          i, j, cx, cy, h0, capR, base: P(cx, cy, 0),
          sp: spring(initial ? h0 : h0 * 0.6, { eps: 0.04 }),
          stem, cap, dot, drawn: NaN, tier: -1,
        };
        pins.push(p);
        byKey.set(i + "," + j, p);
      }
    }
    centerPin = pins.reduce((a, b) => (b.h0 > a.h0 ? b : a));
    activePin = centerPin;
    for (const p of pins) drawPin(p, true);
  }

  const B = register(stage, (dt) => {
    let moving = false;
    for (const p of pins) {
      if (stepS(p.sp, dt)) moving = true;
      drawPin(p, false);
    }
    return moving;
  });
  bag.add(B.unregister);

  function retarget() {
    if (over) {
      const [ox, oy] = over;
      const step = SPAN / (N - 1);
      const ai = clamp(Math.round((ox - M) / step), 0, N - 1);
      const aj = clamp(Math.round((oy - M) / step), 0, N - 1);
      activePin = byKey.get(ai + "," + aj);
      for (const p of pins) p.sp.t = dome(Math.hypot(p.cx - ox, p.cy - oy), RHOVER, HMAX);
      read.textContent = `pin ${ai + 1}·${aj + 1}`;
    } else {
      activePin = centerPin;
      for (const p of pins) p.sp.t = p.h0;
      read.textContent = "rest";
    }
    for (const p of pins) drawPin(p, false);
    B.wake();
  }

  const initN = clamp(Math.round(value), 5, 13);
  buildGrid(initN, true);
  if (outEl) outEl.textContent = String(initN);

  bag.add(pointer(stage, {
    move: (pt) => { over = unproj(C, pt[0], pt[1], 0); retarget(); },
    leave: () => { over = null; retarget(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      const nextN = clamp(Math.round(v), 5, 13);
      if (outEl) outEl.textContent = String(nextN);
      if (nextN === N) return;
      buildGrid(nextN, false);
      retarget();
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "pin-matrix",
  means: "An N×N pin-art bed rises into a topographic dome under the pointer while the slider sets matrix density.",
  rules: [1, 3, 4, 5, 6, 9],
  range: [5, 9, 13],
  tour: [[142, 175], [200, 142], [258, 175], null],
  mount,
});
