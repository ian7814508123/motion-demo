/**
 * Pin Matrix Plot (1D / 2D / 3D Monochrome Voxel Space):
 * Dynamically unfolds axes, a rounded isometric plinth bed, and quadrant
 * reference planes across 1D (X), 2D (X,Y), and 3D (X,Y,Z) using a strict
 * orthonormal turntable camera (Z always strictly vertical), with AST dimension
 * validation, platform pin-lift (1D/2D), radial/normal outward expansion (3D),
 * 3D drag-orbit, and harmonic wave play mode.
 */
const {
  circ, clamp, disposer, lerp, poly, pointer, prism, register,
  ringAt, rings, rrect, spring, stepS,
} = HL;

const CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  min: Math.min, max: Math.max, hypot: Math.hypot, pow: Math.pow,
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  sinc: (u) => (Math.abs(u) < 1e-6 ? 1 : Math.sin(u) / u),
};

const DIM_DEFAULTS = {
  1: "sin(x*4)",
  2: "x^2 + y^2 = 0.6",
  3: "x^2 + y^2 + z^2 = 0.62",
};

const PRESET_MAP = {
  "1d-wave": { dim: 1, expr: "sin(x*4)" },
  "2d-circle": { dim: 2, expr: "x^2 + y^2 = 0.6" },
  "2d-sine": { dim: 2, expr: "y = 0.72 * sin(x*3.4)" },
  "3d-sphere": { dim: 3, expr: "x^2 + y^2 + z^2 = 0.62" },
  "3d-torus": { dim: 3, expr: "(sqrt(x^2 + y^2) - 0.56)^2 + z^2 = 0.085" },
  "3d-ripple": { dim: 3, expr: "z = 0.78 * cos(r*5) * exp(-r*0.95)" },
  "3d-saddle": { dim: 3, expr: "z = 0.75 * (x^2 - y^2)" },
};

/** Safe recursive-descent math expression parser (zero eval / new Function). */
function parseSingleExpr(raw) {
  const src = String(raw || "").trim().replace(/\*\*/g, "^");
  if (!src) throw new Error("函式不可為空白");

  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      if (j < src.length && /[eE]/.test(src[j])) {
        j++;
        if (src[j] === "+" || src[j] === "-") j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      const num = Number(src.slice(i, j));
      if (!Number.isFinite(num)) throw new Error(`無效數值 "${src.slice(i, j)}"`);
      tokens.push({ t: "num", v: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j++;
      tokens.push({ t: "id", v: src.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/^(),".includes(c)) {
      tokens.push({ t: "op", v: c });
      i++;
      continue;
    }
    throw new Error(`不支援的字元 "${c}"`);
  }

  const toks = [];
  for (let k = 0; k < tokens.length; k++) {
    const cur = tokens[k];
    if (toks.length) {
      const prev = toks[toks.length - 1];
      const prevEnds = prev.t === "num" || prev.t === "id" || (prev.t === "op" && prev.v === ")");
      const curStarts = cur.t === "num" || cur.t === "id" || (cur.t === "op" && cur.v === "(");
      const isFnCall = prev.t === "id" && FUNCS[prev.v] && cur.t === "op" && cur.v === "(";
      if (prevEnds && curStarts && !isFnCall) toks.push({ t: "op", v: "*" });
    }
    toks.push(cur);
  }

  let pos = 0;
  const vars = new Set();
  const peek = () => toks[pos];
  const take = () => toks[pos++];

  function parseAdd() {
    let left = parseMul();
    while (peek()?.t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = take().v, right = parseMul();
      const l = left, r = right;
      left = op === "+" ? (v) => l(v) + r(v) : (v) => l(v) - r(v);
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (peek()?.t === "op" && (peek().v === "*" || peek().v === "/")) {
      const op = take().v, right = parseUnary();
      const l = left, r = right;
      left = op === "*" ? (v) => l(v) * r(v) : (v) => l(v) / r(v);
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = take().v, sub = parseUnary();
      return op === "-" ? (v) => -sub(v) : sub;
    }
    return parsePow();
  }

  function parsePow() {
    const base = parsePrimary();
    if (peek()?.t === "op" && peek().v === "^") {
      take();
      const exp = parseUnary();
      return (v) => Math.pow(base(v), exp(v));
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("表達式未完成");
    if (tok.t === "num") { take(); const n = tok.v; return () => n; }
    if (tok.t === "op" && tok.v === "(") {
      take();
      const inner = parseAdd();
      if (peek()?.t !== "op" || peek().v !== ")") throw new Error("缺少右括號 ')'");
      take();
      return inner;
    }
    if (tok.t === "id") {
      take();
      const name = tok.v;
      if (Object.prototype.hasOwnProperty.call(CONSTS, name)) {
        const c = CONSTS[name];
        return () => c;
      }
      if (name === "x") { vars.add("x"); return (v) => v.x; }
      if (name === "y") { vars.add("y"); return (v) => v.y; }
      if (name === "z") { vars.add("z"); return (v) => v.z; }
      if (name === "r") { vars.add("r"); return (v) => v.r; }
      if (name === "rho") { vars.add("rho"); return (v) => v.rho; }
      if (name === "a" || name === "theta") { vars.add("a"); return (v) => v.a; }
      if (name === "t") { vars.add("t"); return (v) => v.t; }
      const fn = FUNCS[name];
      if (fn) {
        if (peek()?.t !== "op" || peek().v !== "(") throw new Error(`函式 ${name} 後需接 '('`);
        take();
        const args = [];
        if (!(peek()?.t === "op" && peek().v === ")")) {
          args.push(parseAdd());
          while (peek()?.t === "op" && peek().v === ",") { take(); args.push(parseAdd()); }
        }
        if (peek()?.t !== "op" || peek().v !== ")") throw new Error(`函式 ${name}() 缺少 ')'`);
        take();
        return (v) => fn(...args.map((argFn) => argFn(v)));
      }
      throw new Error(`未知符號 "${name}"`);
    }
    throw new Error(`未預期的符號 "${tok.v}"`);
  }

  const fn = parseAdd();
  if (pos < toks.length) throw new Error(`未預期的符號 "${toks[pos].v}"`);
  return { fn, vars };
}

/** Compile formula and strictly validate compatibility with active dimension (1D / 2D / 3D). */
function compileForDimension(raw, dim) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) throw new Error("請輸入數學函式或方程式");
  const parts = cleaned.split("=");
  if (parts.length > 2) throw new Error("僅支援單一等號 '='");

  if (parts.length === 2) {
    const lhsRaw = parts[0].trim();
    const rhsRaw = parts[1].trim();
    const lhsId = lhsRaw.toLowerCase();

    if (lhsId === "y" || lhsId === "z") {
      const rhs = parseSingleExpr(rhsRaw);
      if (lhsId === "y") {
        if (dim < 2) throw new Error("目前為 1D，y = f(x) 需要至少 2D（請按 + 升維）");
        if (rhs.vars.has("z") || rhs.vars.has("rho")) {
          throw new Error(dim === 2 ? "目前為 2D，不可使用變數 z（請按 + 升至 3D）" : "顯式 y = ... 右側不可含 z；請改寫為等式");
        }
        if (dim === 2 && (rhs.vars.has("y") || rhs.vars.has("r") || rhs.vars.has("a"))) {
          throw new Error("2D 顯式 y = f(x) 右側不可含 y / r / a；請改寫為隱式等式如 x^2+y^2=0.6");
        }
        if (!rhs.vars.has("y")) {
          return { mode: dim === 2 ? "explicit2D" : "implicit", fn: (v) => v.y - rhs.fn(v), evalY: rhs.fn, usesT: rhs.vars.has("t") };
        }
      }
      if (lhsId === "z") {
        if (dim < 3) throw new Error(`目前為 ${dim}D，z = f(x, y) 需要 3D（請按 + 升至 3D）`);
        if (rhs.vars.has("z") || rhs.vars.has("rho")) {
          throw new Error("顯式 z = f(x, y) 右側不可含 z；請改寫為隱式等式如 x^2+y^2+z^2=0.62");
        }
        return { mode: "explicit3D", fn: (v) => v.z - rhs.fn(v), evalZ: rhs.fn, usesT: rhs.vars.has("t") };
      }
    }

    const lhs = parseSingleExpr(lhsRaw);
    const rhs = parseSingleExpr(rhsRaw);
    const allVars = new Set([...lhs.vars, ...rhs.vars]);
    if (dim === 1) {
      if (allVars.has("z") || allVars.has("rho")) throw new Error("目前為 1D，不可使用變數 z（請按 + 升至 3D）");
      if (allVars.has("y") || allVars.has("r") || allVars.has("a")) throw new Error("目前為 1D，不可使用變數 y / r / a（請按 + 升至 2D）");
    } else if (dim === 2) {
      if (allVars.has("z") || allVars.has("rho")) throw new Error("目前為 2D，不可使用變數 z（請按 + 升至 3D）");
    }
    return { mode: "implicit", fn: (v) => lhs.fn(v) - rhs.fn(v), usesT: allVars.has("t") };
  }

  // Bare expression (no '='): interpreted explicitly in current dimension.
  const expr = parseSingleExpr(cleaned);
  if (dim === 1) {
    if (expr.vars.has("z") || expr.vars.has("rho")) throw new Error("目前為 1D，不可使用變數 z（請按 + 升至 3D）");
    if (expr.vars.has("y") || expr.vars.has("r") || expr.vars.has("a")) throw new Error("目前為 1D，不可使用變數 y / r / a（請按 + 升至 2D）");
    return { mode: "explicit1D", fn: expr.fn, usesT: expr.vars.has("t") };
  }
  if (dim === 2) {
    if (expr.vars.has("z") || expr.vars.has("rho")) throw new Error("目前為 2D，不可使用變數 z（請按 + 升至 3D）");
    if (expr.vars.has("y") || expr.vars.has("r") || expr.vars.has("a")) {
      throw new Error("目前為 2D，偵測到變數 y / r / a；請改寫為等式（如 x^2+y^2=0.6）或按 + 升至 3D");
    }
    return { mode: "explicit2D", fn: (v) => v.y - expr.fn(v), evalY: expr.fn, usesT: expr.vars.has("t") };
  }
  if (expr.vars.has("z") || expr.vars.has("rho")) {
    throw new Error("3D 含變數 z 時請以等式輸入（例如 x^2 + y^2 + z^2 = 0.62）");
  }
  return { mode: "explicit3D", fn: (v) => v.z - expr.fn(v), evalZ: expr.fn, usesT: expr.vars.has("t") };
}

const R_BED = 54, EXT_P = 68, PB = 7;
const DEFAULT_AZ = Math.PI / 4, DEFAULT_EL = Math.PI / 6;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const doc = stage.ownerDocument;
  const win = doc.defaultView || window;

  // Keep svg sizing intact (5:4 aspect ratio), overlay a crisp HiDPI canvas inside stage.
  const prevPos = stage.style.position;
  if (win.getComputedStyle(stage).position === "static") stage.style.position = "relative";
  svg.replaceChildren();
  const canvas = doc.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";
  stage.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  bag.add(() => {
    canvas.remove();
    stage.style.position = prevPos;
  });

  // Precomputed plinth rings & cap unit circle
  const [pr, pi] = rings(-EXT_P, -EXT_P, EXT_P, EXT_P, 11, 2.2);
  const bedRing = rrect(-R_BED - 4, -R_BED - 4, R_BED + 4, R_BED + 4, 5, 4);
  const capUnit = circ(1, 14);

  // State
  let dim = 3;
  let N = clamp(Math.round(value || 9), 5, 13);
  let exprText = DIM_DEFAULTS[3];
  let compiled = compileForDimension(exprText, dim);
  let validFormula = true;
  let playing = false, phase = 0;
  let hoverPt = null, dragging = false, dragLast = null;

  // Springs for strict orthonormal turntable camera, plinth elevation, and axis unfolding
  const yVis = spring(1, { k: 90, c: 17, m: 1, eps: 0.004 });
  const zVis = spring(1, { k: 90, c: 17, m: 1, eps: 0.004 });
  const azS = spring(DEFAULT_AZ, { k: 95, c: 18, m: 1, eps: 0.002 });
  const elS = spring(DEFAULT_EL, { k: 95, c: 18, m: 1, eps: 0.002 });
  const scaleS = spring(1.18, { k: 85, c: 17, m: 1, eps: 0.003 });
  const cyS = spring(152, { k: 85, c: 17, m: 1, eps: 0.05 });
  const platZS = spring(-64, { k: 85, c: 17, m: 1, eps: 0.05 });
  const waveAmp = spring(0, { k: 60, c: 14, m: 1, eps: 0.005 });

  // Per-pin / per-voxel displacement springs (keyed by grid index; reset on dim/N change)
  const pinSprings = new Map();
  function getPinSpring(key, initVal = 0) {
    let sp = pinSprings.get(key);
    if (!sp) {
      sp = spring(initVal, { k: 110, c: 18, m: 1, eps: 0.02 });
      pinSprings.set(key, sp);
    }
    return sp;
  }

  let themeColors = { ground: "#ffffff", ink: "#232327", muted: "#6f6f78", line: "#e0e0e4" };
  function readTheme() {
    const cs = win.getComputedStyle(stage);
    const rs = win.getComputedStyle(doc.documentElement);
    const pick = (prop, fallback) => (cs.getPropertyValue(prop) || rs.getPropertyValue(prop) || "").trim() || fallback;
    themeColors = {
      ground: pick("--ground", "#ffffff"),
      ink: pick("--ink", "#232327"),
      muted: pick("--muted", "#6f6f78"),
      line: pick("--line", "#e0e0e4"),
    };
  }
  readTheme();

  let dirty = true;
  let lastW = 0, lastH = 0, lastDpr = 0;

  // Orthonormal turntable camera: Z axis always stays strictly vertical (Δsx = 0)
  function makeCam() {
    const cosP = Math.cos(azS.x), sinP = Math.sin(azS.x);
    const cosT = Math.cos(elS.x), sinT = Math.sin(elS.x);
    const s = scaleS.x, cx = 200, cy = cyS.x;
    const P = (wx, wy, wz) => [
      cx + (-wx * sinP + wy * cosP) * s,
      cy + (wx * cosP * sinT + wy * sinP * sinT - wz * cosT) * s,
    ];
    const depthOf = (wx, wy, wz) => wx * cosP * cosT + wy * sinP * cosT + wz * sinT;
    const front = (sample) => sample.nu * cosP + sample.nv * sinP > -1e-6;
    const unprojPlane = (sx, sy, zPlane) => {
      const dx = (sx - cx) / s;
      const q = ((sy - cy) / s + zPlane * cosT) / Math.max(sinT, 0.15);
      return [-dx * sinP + q * cosP, dx * cosP + q * sinP];
    };
    return { P, depthOf, front, unprojPlane };
  }

  const env = { x: 0, y: 0, z: 0, r: 0, rho: 0, a: 0, t: 0 };
  function evalField(x, y, z, t, amp) {
    let wx = x, wy = y, wz = z;
    if (amp > 0.002 && !compiled.usesT) {
      if (dim === 1) {
        wx = x + 0.14 * amp * Math.sin(t + x * 2.2);
      } else if (dim === 2) {
        wx = x + 0.10 * amp * Math.sin(t + y * 2.3);
        wy = y + 0.10 * amp * Math.cos(t * 0.9 + x * 2.3);
      } else {
        wx = x + 0.09 * amp * Math.sin(t + y * 2.4);
        wy = y + 0.09 * amp * Math.cos(t * 0.88 + z * 2.4);
        wz = z + 0.09 * amp * Math.sin(t * 1.08 + x * 2.4);
      }
    }
    env.x = wx;
    env.y = wy;
    env.z = wz;
    env.r = Math.hypot(wx, wy);
    env.rho = Math.hypot(wx, wy, wz);
    env.a = Math.atan2(wy, wx);
    env.t = amp > 0.002 ? t : 0;
    const raw = compiled.fn(env);
    return Number.isFinite(raw) ? raw : NaN;
  }

  function evalNormDist(x, y, z, t, amp) {
    const val = evalField(x, y, z, t, amp);
    if (!Number.isFinite(val)) return { val: NaN, dist: Infinity, gx: 0, gy: 0, gz: 1 };
    const eps = 0.025;
    let gx = 0, gy = 0, gz = 0;
    const dx = (evalField(x + eps, y, z, t, amp) - evalField(x - eps, y, z, t, amp)) / (2 * eps);
    if (Number.isFinite(dx)) gx = dx;
    if (dim >= 2) {
      const dy = (evalField(x, y + eps, z, t, amp) - evalField(x, y - eps, z, t, amp)) / (2 * eps);
      if (Number.isFinite(dy)) gy = dy;
    }
    if (dim >= 3) {
      const dz = (evalField(x, y, z + eps, t, amp) - evalField(x, y, z - eps, t, amp)) / (2 * eps);
      if (Number.isFinite(dz)) gz = dz;
    }
    const gMag = Math.hypot(gx, gy, gz);
    const grad = Math.max(gMag, 0.35);
    return { val, dist: Math.abs(val) / grad, gx, gy, gz, gMag };
  }

  let probed = null;

  function drawLine(a, b, color, width, dash = null) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
  }

  function drawDot(x, y, r, fillColor, strokeColor = null, strokeW = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.setLineDash([]);
      ctx.stroke();
    }
  }

  function drawIsoCap(P, wx, wy, wz, r, fillColor, strokeColor, strokeW) {
    const pts = capUnit.map((q) => P(wx + q.u * r, wy + q.v * r, wz));
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.setLineDash([]);
      ctx.stroke();
    }
  }

  function computeOutwardNormal(x, y, z, gx, gy, gz, gMag) {
    if (gMag > 1e-3) {
      let nx = gx / gMag, ny = gy / gMag, nz = gz / gMag;
      const dot = nx * x + ny * y + nz * z;
      if (dot < -0.02) {
        nx = -nx; ny = -ny; nz = -nz;
      } else if (Math.abs(dot) <= 0.02 && nz < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }
      return [nx, ny, nz];
    }
    const rLen = Math.hypot(x, y, z);
    if (rLen > 1e-3) return [x / rLen, y / rLen, z / rLen];
    return [0, 0, 1];
  }

  function render(dt = 0) {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const dpr = Math.min(win.devicePixelRatio || 1, 2);
    const cw = Math.round(rect.width * dpr);
    const ch = Math.round(rect.height * dpr);
    if (cw !== lastW || ch !== lastH || dpr !== lastDpr) {
      canvas.width = cw;
      canvas.height = ch;
      lastW = cw;
      lastH = ch;
      lastDpr = dpr;
    }

    const cam = makeCam();
    const { P, depthOf, front, unprojPlane } = cam;
    const { ground, ink, muted, line } = themeColors;
    const yv = clamp(yVis.x, 0, 1);
    const zv = clamp(zVis.x, 0, 1);
    const pz = platZS.x;
    const amp = waveAmp.x;
    const step = 2 / (N - 1);

    ctx.save();
    ctx.setTransform(cw / 400, 0, 0, ch / 320, 0, 0);
    ctx.clearRect(0, 0, 400, 320);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // 1. Rounded isometric plinth bed (consistent across 1D, 2D, and 3D)
    const { sil, crease } = prism(P, front, pr, pi, pz - PB, pz);
    const silPath = new Path2D(sil);
    ctx.fillStyle = ground;
    ctx.fill(silPath);
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1.05;
    ctx.setLineDash([]);
    ctx.stroke(silPath);

    ctx.strokeStyle = line;
    ctx.lineWidth = 0.8;
    ctx.stroke(new Path2D(crease));
    ctx.stroke(new Path2D(poly(ringAt(P, bedRing, pz))));

    // 2. Quadrant grids & coordinate axes
    const ticks = [-1, -0.5, 0.5, 1];
    if (yv > 0.04 && zv < 0.95) {
      // 2D four-quadrant grid lying on plinth top z = pz
      ctx.globalAlpha = yv * (1 - zv);
      for (const u of ticks) {
        drawLine(P(u * R_BED, -R_BED, pz), P(u * R_BED, R_BED, pz), line, 0.7);
        drawLine(P(-R_BED, u * R_BED, pz), P(R_BED, u * R_BED, pz), line, 0.7);
      }
      ctx.globalAlpha = 1;
    }

    if (zv > 0.04) {
      // 3D three-quadrant reference planes around world origin (0,0,0)
      ctx.globalAlpha = zv * 0.82;
      const qSteps = [0.25, 0.5, 0.75, 1];
      for (const u of qSteps) {
        drawLine(P(u * R_BED, 0, 0), P(u * R_BED, R_BED, 0), line, 0.65);
        drawLine(P(0, u * R_BED, 0), P(R_BED, u * R_BED, 0), line, 0.65);
        drawLine(P(0, u * R_BED, -R_BED), P(0, u * R_BED, R_BED), line, 0.65);
        drawLine(P(u * R_BED, 0, -R_BED), P(u * R_BED, 0, R_BED), line, 0.65);
      }
      for (const u of ticks) {
        drawLine(P(0, 0, u * R_BED), P(0, R_BED, u * R_BED), line, 0.65);
        drawLine(P(0, 0, u * R_BED), P(R_BED, 0, u * R_BED), line, 0.65);
      }
      ctx.globalAlpha = 1;
    }

    // Axes: in 1D/2D they sit on the plinth (z = pz); in 3D they sit at world z = 0
    const axZ = lerp(pz, 0, zv);
    const origin = P(0, 0, axZ);
    const axExt = R_BED * 1.07;

    // X axis
    drawLine(P(-axExt, 0, axZ), origin, muted, 1.0, [3, 3]);
    drawLine(origin, P(axExt, 0, axZ), ink, 1.15);
    drawDot(...P(axExt, 0, axZ), 1.9, ink);

    // Y axis
    if (yv > 0.03) {
      ctx.globalAlpha = yv;
      drawLine(P(0, -axExt, axZ), origin, muted, 1.0, [3, 3]);
      drawLine(origin, P(0, axExt, axZ), ink, 1.15);
      drawDot(...P(0, axExt, axZ), 1.9, ink);
      ctx.globalAlpha = 1;
    }

    // Z axis (strictly vertical; plus dashed plumb line down to plinth center)
    if (zv > 0.03) {
      ctx.globalAlpha = zv;
      drawLine(P(0, 0, pz), P(0, 0, -R_BED), line, 0.8, [2.5, 2.5]);
      drawLine(P(0, 0, -axExt), origin, ink, 1.1);
      drawLine(origin, P(0, 0, axExt), ink, 1.25);
      drawDot(...P(0, 0, axExt), 2.1, ink);
      ctx.globalAlpha = 1;
    }

    // 3. Build 1D / 2D / 3D sample items & update per-pin springs
    const items = [];
    let pinsMoving = false;
    const hoverWorld = hoverPt && !dragging && dim < 3 ? unprojPlane(hoverPt[0], hoverPt[1], pz) : null;
    const hx = hoverWorld ? hoverWorld[0] / R_BED : NaN;
    const hy = hoverWorld ? hoverWorld[1] / R_BED : NaN;
    const hoverOnBed = hoverWorld && Math.abs(hx) <= 1.25 && Math.abs(hy) <= 1.25;

    if (validFormula) {
      if (dim === 1) {
        const count = N * 2 - 1;
        const rawVals = [];
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < count; i++) {
          const x = (i / (count - 1)) * 2 - 1;
          const v = evalField(x, 0, 0, phase, amp);
          rawVals.push({ x, v });
          if (Number.isFinite(v)) {
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
        }
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = -1; hi = 1; }
        if (Math.abs(hi - lo) < 1e-4) { lo -= 1; hi += 1; }
        const step1 = 2 / (count - 1);

        for (let i = 0; i < count; i++) {
          const { x, v } = rawVals[i];
          if (!Number.isFinite(v)) continue;
          let baseH = 0;
          if (compiled.mode === "implicit") {
            const strength = clamp(1 - Math.abs(v) / (step1 * 1.1), 0, 1);
            baseH = strength * 26;
          } else {
            baseH = clamp((v - lo) / (hi - lo), 0, 1) * 26;
          }
          let lift = 0;
          if (hoverOnBed) {
            const d = Math.hypot(x - hx, hy);
            if (d < 0.56) lift = 16 * Math.exp(-2.6 * (d / 0.56) ** 2);
          }
          const sp = getPinSpring(`1:${i}`, baseH);
          sp.t = baseH + lift;
          if (dt > 0 && stepS(sp, dt)) pinsMoving = true;
          const wx = x * R_BED;
          const basePt = P(wx, 0, pz);
          const topPt = P(wx, 0, pz + sp.x);
          items.push({
            kind: "1d", x, y: 0, z: 0, val: v, wx, wy: 0, h: sp.x,
            basePt, topPt, sx: topPt[0], sy: topPt[1],
            depth: depthOf(wx, 0, pz + sp.x), active: clamp(sp.x / 28, 0, 1),
          });
        }
      } else if (dim === 2) {
        const band = step * 0.62;
        for (let i = 0; i < N; i++) {
          const x = i * step - 1;
          for (let j = 0; j < N; j++) {
            const y = j * step - 1;
            const { val, dist } = evalNormDist(x, y, 0, phase, amp);
            if (!Number.isFinite(val)) continue;
            const strength = clamp(1 - dist / band, 0, 1);
            const baseH = strength * 24;
            let lift = 0;
            if (hoverOnBed) {
              const d = Math.hypot(x - hx, y - hy);
              if (d < 0.58) lift = 18 * Math.exp(-2.5 * (d / 0.58) ** 2);
            }
            const sp = getPinSpring(`2:${i},${j}`, baseH);
            sp.t = baseH + lift;
            if (dt > 0 && stepS(sp, dt)) pinsMoving = true;
            const wx = x * R_BED, wy = y * R_BED;
            const basePt = P(wx, wy, pz);
            const topPt = P(wx, wy, pz + sp.x);
            items.push({
              kind: "2d", x, y, z: 0, val: compiled.evalY ? (y - val) : val,
              wx, wy, h: sp.x, basePt, topPt, sx: topPt[0], sy: topPt[1],
              depth: depthOf(wx, wy, pz + sp.x), active: strength,
            });
          }
        }
      } else {
        // 3D voxel space: radial / surface-normal outward expansion tested on static rest positions (Rule 01)
        const band = step * 0.62;
        for (let i = 0; i < N; i++) {
          const x = i * step - 1;
          for (let j = 0; j < N; j++) {
            const y = j * step - 1;
            for (let k = 0; k < N; k++) {
              const z = k * step - 1;
              const { val, dist, gx, gy, gz, gMag } = evalNormDist(x, y, z, phase, amp);
              if (!Number.isFinite(val)) continue;
              const strength = clamp(1 - dist / band, 0, 1);
              if (strength <= 0.04) continue;
              const [nx, ny, nz] = computeOutwardNormal(x, y, z, gx, gy, gz, gMag);
              const wx0 = x * R_BED, wy0 = y * R_BED, wz0 = z * R_BED;
              const p0 = P(wx0, wy0, wz0);
              let dispTarget = 0;
              if (hoverPt && !dragging) {
                const ds = Math.hypot(p0[0] - hoverPt[0], p0[1] - hoverPt[1]);
                if (ds < 52) dispTarget = 16 * Math.exp(-2.4 * (ds / 52) ** 2);
              }
              const sp = getPinSpring(`3:${i},${j},${k}`, 0);
              sp.t = dispTarget;
              if (dt > 0 && stepS(sp, dt)) pinsMoving = true;
              const wx = wx0 + nx * sp.x;
              const wy = wy0 + ny * sp.x;
              const wz = wz0 + nz * sp.x;
              const pt = P(wx, wy, wz);
              items.push({
                kind: "3d", x, y, z, val: compiled.evalZ ? (z - val) : val,
                wx, wy, wz, p0, pt, sx: pt[0], sy: pt[1],
                disp: sp.x, depth: depthOf(wx, wy, wz), active: strength,
              });
            }
          }
        }
      }
    }

    // 4. Find probed pin / voxel (using static position in 3D, bed projection in 1D/2D)
    probed = null;
    if (hoverPt && !dragging && items.length) {
      if (dim < 3 && hoverOnBed) {
        let bestD = Infinity;
        for (const it of items) {
          const d = Math.hypot(it.x - hx, it.y - hy);
          if (d < bestD) { bestD = d; probed = it; }
        }
      } else if (dim === 3) {
        let bestD = 24;
        for (const it of items) {
          const d = Math.hypot(it.p0[0] - hoverPt[0], it.p0[1] - hoverPt[1]);
          if (d < bestD) { bestD = d; probed = it; }
        }
      }
    }

    // 5. Update corner readout
    const fmt = (n) => (Math.abs(n) < 0.005 ? "0.00" : n.toFixed(2));
    if (!validFormula) {
      read.textContent = `${dim}D · invalid`;
    } else if (probed) {
      if (dim === 1) read.textContent = `1D (${fmt(probed.x)}) = ${fmt(probed.val)}`;
      else if (dim === 2) read.textContent = `2D (${fmt(probed.x)}, ${fmt(probed.y)})`;
      else read.textContent = `3D (${fmt(probed.x)}, ${fmt(probed.y)}, ${fmt(probed.z)})`;
    } else {
      read.textContent = playing ? `${dim}D · wave` : `${dim}D · rest`;
    }

    // 6. Subtle floor dots on the 3D plinth top z = pz
    if (dim === 3 && items.length) {
      ctx.globalAlpha = 0.48;
      for (const it of items) {
        if (it.active < 0.35) continue;
        const sh = P(it.wx, it.wy, pz);
        drawDot(sh[0], sh[1], 1.1, line);
      }
      ctx.globalAlpha = 1;
    }

    // 7. Draw back-to-front (Painter's algorithm)
    items.sort((a, b) => a.depth - b.depth);
    const pinScale = clamp(12 / (N - 1), 1.0, 2.2);
    const capR = clamp(pinScale * 2.1, 2.1, 4.4);
    const dotR = clamp(pinScale * 0.95, 1.0, 2.0);
    const baseCap3 = clamp((13 - N) * 0.25 + 2.6, 2.5, 4.8);

    for (const it of items) {
      const isHot = it === probed;
      if (it.kind === "1d" || it.kind === "2d") {
        if (it.h > 1.8) {
          drawLine(it.basePt, it.topPt, muted, 0.9, [2.2, 2.2]);
        }
        const high = it.h >= 12;
        if (it.h >= 2.2 || isHot) {
          const stroke = isHot ? ink : high ? ink : muted;
          const sw = isHot ? 1.45 : high ? 0.95 : 0.75;
          drawIsoCap(P, it.wx, it.wy, pz + it.h, isHot ? capR + 0.6 : capR, ground, stroke, sw);
        }
        const dCol = isHot ? ink : (it.h >= 2.2 || it.active > 0.25) ? muted : line;
        drawIsoCap(P, it.wx, it.wy, pz + it.h, isHot ? dotR + 0.3 : dotR, dCol, null, 0);
      } else {
        // 3D voxel node: outward stem when expanded, crisp monochrome ring
        if (it.disp > 1.0) {
          drawLine(it.p0, it.pt, muted, 0.95, [2.2, 2.2]);
        }
        const expandBoost = clamp(it.disp / 16, 0, 1);
        const rCap = isHot
          ? baseCap3 + 1.3
          : baseCap3 * (0.64 + 0.36 * it.active + 0.22 * expandBoost);
        const strong = isHot || it.active > 0.58 || expandBoost > 0.45;
        drawDot(it.sx, it.sy, rCap, ground, strong ? ink : muted, isHot ? 1.6 : strong ? 1.05 : 0.75);
        drawDot(it.sx, it.sy, rCap * 0.44, strong ? ink : muted);
      }
    }

    ctx.restore();
    dirty = false;
    return pinsMoving;
  }

  const B = register(stage, (dt) => {
    let moving = false;
    if (stepS(yVis, dt)) moving = true;
    if (stepS(zVis, dt)) moving = true;
    if (stepS(azS, dt)) moving = true;
    if (stepS(elS, dt)) moving = true;
    if (stepS(scaleS, dt)) moving = true;
    if (stepS(cyS, dt)) moving = true;
    if (stepS(platZS, dt)) moving = true;
    if (stepS(waveAmp, dt)) moving = true;
    if (playing || waveAmp.x > 0.004) {
      phase += dt * 2.3;
      moving = true;
    }
    if (moving || dirty) {
      if (render(dt)) moving = true;
    }
    return moving;
  });
  bag.add(B.unregister);

  // Observe theme & resize changes
  const mo = new MutationObserver(() => { readTheme(); dirty = true; B.wake(); });
  mo.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  bag.add(() => mo.disconnect());

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => { dirty = true; B.wake(); });
    ro.observe(stage);
    bag.add(() => ro.disconnect());
  }

  // Pointer probing + orthonormal 3D drag-orbit
  const onUp = () => {
    if (dragging) {
      dragging = false;
      dragLast = null;
      dirty = true;
      B.wake();
    }
  };
  win.addEventListener("pointerup", onUp);
  bag.add(() => win.removeEventListener("pointerup", onUp));

  bag.add(pointer(stage, {
    down: (pt) => {
      if (dim === 3) { dragging = true; dragLast = pt; }
      hoverPt = pt;
      dirty = true;
      B.wake();
    },
    move: (pt) => {
      if (dragging && dragLast && dim === 3) {
        azS.t -= (pt[0] - dragLast[0]) * 0.012;
        elS.t = clamp(elS.t + (pt[1] - dragLast[1]) * 0.009, 14 * Math.PI / 180, 62 * Math.PI / 180);
        dragLast = pt;
      }
      hoverPt = pt;
      dirty = true;
      B.wake();
    },
    leave: () => {
      dragging = false;
      dragLast = null;
      hoverPt = null;
      dirty = true;
      B.wake();
    },
  }));

  function syncCameraTargets() {
    yVis.t = dim >= 2 ? 1 : 0;
    zVis.t = dim >= 3 ? 1 : 0;
    scaleS.t = dim === 3 ? 1.18 : 1.46;
    cyS.t = dim === 3 ? 152 : 172;
    platZS.t = dim === 3 ? -64 : 0;
    if (dim < 3) {
      azS.t = DEFAULT_AZ;
      elS.t = DEFAULT_EL;
    }
  }

  function findMatchingPreset(expr) {
    const norm = String(expr || "").trim().replace(/\s+/g, " ");
    return Object.keys(PRESET_MAP).find(
      (k) => PRESET_MAP[k].dim === dim && PRESET_MAP[k].expr.replace(/\s+/g, " ") === norm
    ) || "";
  }

  function applyFormula(newExpr) {
    exprText = String(newExpr || "").trim();
    try {
      compiled = compileForDimension(exprText, dim);
      validFormula = true;
      dirty = true;
      B.wake();
      return { preset: findMatchingPreset(exprText) };
    } catch (err) {
      validFormula = false;
      dirty = true;
      B.wake();
      throw err;
    }
  }

  function setDimension(nextDim) {
    const clamped = clamp(Math.round(Number(nextDim)), 1, 3);
    if (clamped === dim) return { sync: { dim } };
    const wasPreset = Boolean(findMatchingPreset(exprText));
    dim = clamped;
    pinSprings.clear();
    syncCameraTargets();

    if (wasPreset) {
      exprText = DIM_DEFAULTS[dim];
      compiled = compileForDimension(exprText, dim);
      validFormula = true;
      dirty = true;
      B.wake();
      return { sync: { dim, formula: exprText, preset: findMatchingPreset(exprText) } };
    }

    try {
      compiled = compileForDimension(exprText, dim);
      validFormula = true;
      dirty = true;
      B.wake();
      return { sync: { dim, preset: findMatchingPreset(exprText) } };
    } catch (err) {
      validFormula = false;
      dirty = true;
      B.wake();
      const e = new Error(err.message);
      e.sync = { dim, preset: "" };
      throw e;
    }
  }

  function setPlaying(on) {
    playing = Boolean(on);
    waveAmp.t = playing ? 1 : 0;
    dirty = true;
    B.wake();
  }

  function resetView() {
    azS.t = DEFAULT_AZ;
    elS.t = DEFAULT_EL;
    dirty = true;
    B.wake();
  }

  syncCameraTargets();
  render(0);

  return {
    set(v) {
      const nextN = clamp(Math.round(v), 5, 13);
      if (nextN === N) return;
      N = nextN;
      pinSprings.clear();
      dirty = true;
      B.wake();
    },
    setParam(key, val) {
      if (key === "dim") return setDimension(val);
      if (key === "preset" && PRESET_MAP[val]) {
        const p = PRESET_MAP[val];
        const prevDim = dim;
        dim = p.dim;
        if (prevDim !== dim) pinSprings.clear();
        syncCameraTargets();
        exprText = p.expr;
        compiled = compileForDimension(exprText, dim);
        validFormula = true;
        dirty = true;
        B.wake();
        return { sync: { dim, formula: exprText } };
      }
      if (key === "formula") {
        const res = applyFormula(val);
        return { sync: { preset: res.preset } };
      }
      return null;
    },
    setPlaying,
    resetView,
    getState: () => ({ dim, expr: exprText, presets: PRESET_MAP, defaults: DIM_DEFAULTS }),
    destroy: bag.dispose,
  };
}

hairline({
  name: "pin-matrix-plot",
  means: "A monochrome 1D/2D/3D voxel space plotter with dynamic quadrant planes, formula dimension checks, and wave play mode.",
  rules: [1, 3, 4, 5, 6, 9],
  range: [5, 9, 13],
  tour: [[142, 175], [200, 142], [258, 175], null],
  controls: [
    { key: "intensity", label: "density", type: "range", min: 0, max: 1, step: 0.125, default: 0.5 },
    { key: "dim", label: "dimension", type: "stepper", min: 1, max: 3, step: 1, default: 3, labels: { 1: "1D (X)", 2: "2D (X,Y)", 3: "3D (X,Y,Z)" } },
    { key: "preset", label: "preset", type: "select", options: ["1d-wave", "2d-circle", "2d-sine", "3d-sphere", "3d-torus", "3d-ripple", "3d-saddle"], default: "3d-sphere" },
    { key: "formula", label: "f =", type: "text", default: "x^2 + y^2 + z^2 = 0.62", placeholder: "x^2 + y^2 + z^2 = 0.62" },
  ],
  mount,
});
