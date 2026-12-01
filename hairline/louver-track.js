/**
 * Louver Track: an architectural gallery of ten vertical sunshade fins along a
 * reading sill. Read fins swing open to reveal the dashed progress rail behind
 * them; the active fin holds a proud half-turn with a bright edge and sill dot;
 * unread fins stay tightly shut. The slider sets the stagger in ms.
 */
const {
  Cam, clamp, facing, fit, flatDot, mk, place, pointer, prism, proj, put, rad,
  reflect, register, rings, seg, solid, tdone, tset, tval, tween, disposer,
} = HL;

const N = 10, G = 13, R = 6.2, TK = 2.6;
const Z0 = 8, ZB = 9.5, ZT = 62, ZC = 65, ZH = 71;
const X0 = -12, X1 = (N - 1) * G + 12, Y0 = -11, Y1 = 15;
const OPEN = 50, MARK = 22, SHUT = -9, REST_IDX = 3;

function rot(ring, cx, cy, th) {
  const c = Math.cos(rad(th)), s = Math.sin(rad(th));
  return ring.map((q) => ({
    u: cx + q.u * c - q.v * s,
    v: cy + q.u * s + q.v * c,
    nu: q.nu * c - q.nv * s,
    nv: q.nu * s + q.nv * c,
  }));
}

function targetAngle(i, a) {
  const idx = a < 0 ? REST_IDX : a;
  return i < idx ? OPEN : i === idx ? MARK : SHUT;
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;

  const C = Cam(45, 0.5, 1.82);
  fit(C, [
    [X0 - 1, Y0, 0], [X1 + 1, Y1, -6], [X1 + 1, Y0, 0], [X0 - 1, Y1, 0],
    [X0 - 1, Y0, ZH], [X1 + 1, Y1, ZH],
  ], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [baseR, baseI] = rings(X0, Y0, X1, Y1, 3.6, 1.3);
  reflect(svg, g, P, front, baseR, 0, 13);

  // base plinth and terrace channel
  put(solid(g), prism(P, front, baseR, baseI, 0, Z0));
  mk("path", { d: seg(P(X0 + 4, 8, Z0), P(X1 - 4, 8, Z0)), class: "nf lo" }, g);

  // rear dashed progress rails (hidden by shut fins, revealed by open fins)
  const railD = [22, 36, 50].map((z) => seg(P(-5, -7, z), P((N - 1) * G + 5, -7, z))).join("");
  mk("path", { d: railD, class: "dash" }, g);

  // far architectural pier
  const [pFarR, pFarI] = rings(-11, -9, -6, 7, 1.6, 0.8);
  put(solid(g), prism(P, front, pFarR, pFarI, Z0, ZC));

  // vertical louver fins, painted back-to-front (ascending x)
  const [finR, finI] = rings(-R, -TK / 2, R, TK / 2, 1.1, 0.65);
  const fins = [];
  for (let i = 0; i < N; i++) {
    const cx = i * G, init = targetAngle(i, -1);
    const grp = mk("g", {}, g);
    const body = solid(grp);
    mk("path", { d: seg(P(cx, 0, ZT), P(cx, 0, ZC)), class: "nf lo" }, grp);
    fins.push({ cx, body, a: tween(init), last: NaN });
  }

  // near architectural pier and top cornice beam
  const nx = (N - 1) * G;
  const [pNearR, pNearI] = rings(nx + 6, -9, nx + 11, 7, 1.6, 0.8);
  put(solid(g), prism(P, front, pNearR, pNearI, Z0, ZC));

  const [topR, topI] = rings(X0 - 1, -10, X1 + 1, 9, 3.2, 1.2);
  put(solid(g), prism(P, front, topR, topI, ZC, ZH));

  // foreground sill progress dots (one per fin)
  const dots = [];
  for (let i = 0; i < N; i++) {
    const d = flatDot(g, C, 1.55, "dot off");
    place(d, P(i * G, 11.6, Z0));
    dots.push(d);
  }

  // static hit bands along the resting fin centers (rule 01)
  const zm = (ZB + ZT) / 2;
  const c0 = P(0, 0, zm), c1 = P(G, 0, zm);
  const dx = c1[0] - c0[0], dy = c1[1] - c0[1];
  const topY = P(0, 0, ZH)[1] - c0[1] - 6;
  const botY = P(0, 12, Z0)[1] - c0[1] + 10;

  function hit([sx, sy]) {
    const s = (sx - c0[0]) / dx;
    if (s < -0.55 || s > N - 0.45) return -1;
    const offY = sy - (c0[1] + s * dy);
    if (offY < topY || offY > botY) return -1;
    return clamp(Math.round(s), 0, N - 1);
  }

  function paintAccent(a) {
    const idx = a < 0 ? REST_IDX : a;
    for (let i = 0; i < N; i++) {
      fins[i].body.sil.classList.toggle("hi", i === idx);
      dots[i].setAttribute("class", i === idx ? "dot" : i < idx ? "dot m" : "dot off");
    }
  }

  function drawFin(f, ang) {
    if (Math.abs(ang - f.last) < 1e-4) return;
    f.last = ang;
    put(f.body, prism(P, front, rot(finR, f.cx, 0, ang), rot(finI, f.cx, 0, ang), ZB, ZT));
  }

  paintAccent(-1);
  fins.forEach((f) => drawFin(f, tval(f.a, performance.now())));

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (let i = 0; i < N; i++) {
      const f = fins[i];
      drawFin(f, tval(f.a, now));
      if (!tdone(f.a, now)) moving = true;
    }
    return moving;
  });
  bag.add(B.unregister);

  let act = -1;
  const caption = (a) => (a < 0 ? "rest" : `fin ${String(a + 1).padStart(2, "0")} / ${N}`);

  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    for (let i = 0; i < N; i++) {
      tset(fins[i].a, targetAngle(i, a), now, Math.abs(i - from) * stag);
    }
    paintAccent(a);
    read.textContent = caption(a);
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { stag = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "louver-track",
  means: "Ten vertical architectural fins along a sill: read fins swing open to reveal the track behind, while unread fins stay shut.",
  rules: [1, 2, 4, 6, 8, 9],
  range: [0, 42, 95],
  tour: [[144, 130], [228, 172], [278, 197], null],
  mount,
});
