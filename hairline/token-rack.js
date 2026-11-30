const {
  Cam, clamp, facing, fit, hull, open, poly, proj, rad, ringAt, rings, rrect, circ,
  tdone, tset, tval, tween, disposer, mk, pointer, register,
} = HL;

const N = 7, STEP = 25, R = 10, THICK = 4.5;
const X0 = -23, X1 = (N - 1) * STEP + 23, Y0 = -24, Y1 = 24;
const REST = -8, BACK = -18, FWD = 17, LIFT = 12;
const GATE_X = X1 - 7;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stagger = value;
  const C = Cam(45, 0.5, 1.8);
  fit(C, [[X0, Y0, 0], [X1, Y1, 0], [X0, Y0, THICK + LIFT], [X1, Y1, THICK + LIFT + 5]], 200, 166);
  const P = proj(C), front = facing(C);
  const trayOut = rrect(X0, Y0, X1, Y1, 9, 6), trayIn = rrect(X0 + 2.4, Y0 + 2.4, X1 - 2.4, Y1 - 2.4, 6.6, 6);
  const g = mk("g", {}, svg);

  const trayTop = ringAt(P, trayOut, 9), trayBottom = ringAt(P, trayOut, 0);
  mk("path", { d: poly(hull(trayTop.concat(trayBottom))), class: "sil" }, g);
  mk("path", { d: poly(ringAt(P, trayIn, 9)), class: "nf" }, g);
  mk("path", { d: open(ringAt(P, trayIn, 9)), class: "nf lo" }, g);
  const inFront = ringAt(P, trayIn, 9).filter(front).map((q) => P(q.u, q.v, 9));
  const outFront = ringAt(P, trayOut, 9).filter(front).map((q) => P(q.u, q.v, 9));
  const outLow = ringAt(P, trayOut, 0).filter(front).map((q) => P(q.u, q.v, 0));
  if (inFront.length && outFront.length && outLow.length) {
    mk("path", { d: open(outFront), class: "nf lo" }, g);
    mk("path", { d: open(outLow), class: "nf sil" }, g);
  }

  // The gate is cut into the rack surface, so it closes the lane without a raised end piece.
  const teeth = [-15, -12, -9, -6, -3, 0, 3, 6, 9, 12, 15]
    .map((y, i) => P(GATE_X + (i % 2 ? -2.2 : 0), y, 9.15));
  mk("path", { d: open(teeth), class: "nf" }, g);

  const coins = [];
  for (let i = 0; i < N; i++) {
    const grp = mk("g", {}, g);
    const sil = mk("path", { class: i === 2 ? "hi" : "" }, grp);
    const crease = mk("path", { class: "nf" }, grp);
    const bore = mk("path", { class: i === 2 ? "hi" : "nf" }, grp);
    const cut = mk("path", { class: "nf" }, grp);
    coins.push({ sil, crease, bore, cut, a: tween(REST), x: tween(i * STEP), z: tween(0) });
  }

  function draw(i, tilt, travel, lift) {
    const centerX = i * STEP + travel, y0 = 0;
    const w = (x, y, z) => P(x, y * Math.cos(rad(tilt)), z + y * Math.sin(rad(tilt)) + lift);
    const base = circ(R, 12), inner = circ(R - 1.5, 12);
    const bottom = base.map((q) => w(centerX + q.u, q.v, 1));
    const top = base.map((q) => w(centerX + q.u, q.v, THICK));
    const topInner = inner.map((q) => w(centerX + q.u, q.v, THICK));
    const cd = coins[i];
    cd.sil.setAttribute("d", poly(hull(bottom.concat(top))));
    cd.crease.setAttribute("d", open(top));
    cd.bore.setAttribute("d", open(topInner));
    const notch = [w(centerX - 1.5, -R + 2, THICK + 0.1), w(centerX, -R + 4.5, THICK + 0.1), w(centerX + 1.5, -R + 2, THICK + 0.1)];
    cd.cut.setAttribute("d", open(notch));
  }

  let active = -1;
  const mid = (i) => P(i * STEP, 0, THICK)[0];
  function hit([x, y]) {
    const idx = clamp(Math.round((x - mid(0)) / (mid(1) - mid(0))), 0, N - 1);
    const q = P(idx * STEP, 0, THICK);
    return Math.hypot(x - q[0], y - q[1]) < 24 ? idx : -1;
  }
  const B = register(stage, (_dt, now) => {
    let moving = false;
    coins.forEach((cd, i) => {
      draw(i, tval(cd.a, now), tval(cd.x, now) - i * STEP, tval(cd.z, now));
      if (!tdone(cd.a, now) || !tdone(cd.x, now) || !tdone(cd.z, now)) moving = true;
    });
    return moving;
  });
  bag.add(B.unregister);

  function setActive(a) {
    if (a === active) return;
    const now = performance.now(), from = a >= 0 ? a : active;
    active = a;
    coins.forEach((cd, i) => {
      const delay = Math.abs(i - from) * stagger;
      tset(cd.a, a < 0 ? REST : i < a ? BACK : i > a ? FWD : 0, now, delay);
      tset(cd.x, i * STEP + (a >= 0 && i !== a ? Math.sign(i - a) * Math.min(5, Math.abs(i - a) * 1.2) : 0), now, delay);
      tset(cd.z, a === i ? LIFT : 0, now, delay);
      cd.sil.classList.toggle("hi", i === a);
      cd.bore.classList.toggle("hi", i === a);
    });
    read.textContent = a < 0 ? "rest" : `req ${a + 1}`;
    B.wake();
  }
  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { stagger = v; }, destroy: bag.dispose };
}

hairline({
  name: "token-rack",
  means: "A row of request tokens meets a ratchet gate; the chosen token advances and its neighbours make room.",
  rules: [1, 2, 4, 8, 9, 10],
  range: [0, 35, 75],
  tour: [[168, 155], [232, 187], [295, 219], null],
  mount,
});
