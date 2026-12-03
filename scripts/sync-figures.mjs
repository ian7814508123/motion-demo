#!/usr/bin/env node
/**
 * Portfolio 自動同步與維護腳本（無外部套件依賴，僅需 Node.js）
 *
 * 支援模式：
 *   1. 標準同步（預設）：
 *        node scripts/sync-figures.mjs
 *      - 掃描 hairline/*.html 與獨立 hairline/*.js
 *      - 自動抽離共用核心 -> portfolio/kernel.js
 *      - 封裝隔離作用域與單檔複製範本 -> portfolio/figures.bundle.js
 *      - 自動偵測每件作品的可調維度（intensity、setView 視角、自訂 controls），非破壞性更新 portfolio/catalog.js
 *      - 自動同步 README.md 中 <!-- FIGURES:START --> ... <!-- FIGURES:END --> 區段的作品與維度總覽表
 *
 *   2. 同步狀態檢查（適合 CI / 提交前確認文件與設定未脫節）：
 *        node scripts/sync-figures.mjs --check
 *
 *   3. 快速建立新作品樣板：
 *        node scripts/sync-figures.mjs --scaffold <slug>
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const HAIRLINE_DIR = path.join(ROOT, "hairline");
const PORTFOLIO_DIR = path.join(ROOT, "portfolio");
const BENCH_TEMPLATE_PATH = path.join(ROOT, "skills", "hairline-create", "bench.html");

const KERNEL_OUT = path.join(PORTFOLIO_DIR, "kernel.js");
const BUNDLE_OUT = path.join(PORTFOLIO_DIR, "figures.bundle.js");
const CATALOG_OUT = path.join(PORTFOLIO_DIR, "catalog.js");
const README_PATH = path.join(ROOT, "README.md");

const KERNEL_PLACEHOLDER = "/*__PORTFOLIO_KERNEL__*/";
const README_START = "<!-- FIGURES:START -->";
const README_END = "<!-- FIGURES:END -->";

const args = process.argv.slice(2);
const CHECK_MODE = args.includes("--check");
const scaffoldIdx = args.indexOf("--scaffold");
const SCAFFOLD_NAME = scaffoldIdx >= 0 ? args[scaffoldIdx + 1] : null;

/** 將 kebab-case 轉為 Title Case，例如 token-rack -> Token Rack */
function toTitleCase(slug) {
  return String(slug)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** 數值格式化（對齊前台顯示規則） */
function formatValue(raw, { unit = "", unitSpace = true, scale = 1 } = {}) {
  const scaled = Math.round(raw * scale * 100) / 100;
  const numStr = String(scaled);
  if (!unit) return numStr;
  return `${numStr}${unitSpace === false ? "" : " "}${unit}`;
}

/** 掃描 JS 字串中成對括號，回傳匹配的結束索引（略過字串與註解） */
function findMatchingDelim(src, openIdx, openChar, closeChar) {
  let depth = 0;
  let i = openIdx;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len - 1 && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      i++;
      while (i < len) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

/** 擷取 hairline({...}) 或 registerFigure({...}) 中的物件字面值區塊 */
function extractDeclBlock(code) {
  const matches = [...code.matchAll(/\b(?:hairline|registerFigure)\s*\(\s*\{/g)];
  const last = matches.at(-1);
  if (!last) return "";
  const openBrace = code.indexOf("{", last.index);
  const closeBrace = findMatchingDelim(code, openBrace, "{", "}");
  return closeBrace > openBrace ? code.slice(openBrace, closeBrace + 1) : "";
}

/** 若作品在宣告物件內主動撰寫 controls: [...]，嘗試靜態解析該陣列 */
function extractDeclaredControls(declBlock) {
  const m = declBlock.match(/\bcontrols\s*:\s*\[/);
  if (!m) return null;
  const openBracket = declBlock.indexOf("[", m.index);
  const closeBracket = findMatchingDelim(declBlock, openBracket, "[", "]");
  if (closeBracket === -1) return null;
  const arrText = declBlock.slice(openBracket, closeBracket + 1);
  try {
    const parsed = vm.runInNewContext(`(${arrText})`, {});
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 從程式碼中解析作品 metadata 與可調維度能力 */
function extractMetadata(code) {
  const decl = extractDeclBlock(code);
  const nameMatch = decl.match(/\bname\s*:\s*["'`]([^"'`]+)["'`]/);
  const meansMatch = decl.match(/\bmeans\s*:\s*["'`]([^"'`]+)["'`]/);
  const rangeMatch = decl.match(/\brange\s*:\s*\[\s*([^\]]+)\]/);
  const rulesMatch = decl.match(/\brules\s*:\s*\[\s*([^\]]+)\]/);

  const range = rangeMatch
    ? rangeMatch[1].split(",").map((n) => Number(n.trim())).filter(Number.isFinite)
    : [0, 0.5, 1];
  const rules = rulesMatch
    ? rulesMatch[1].split(",").map((n) => Number(n.trim())).filter(Number.isFinite)
    : [];

  const hasSetView = /\bsetView\s*[:(]/.test(code);
  const hasSweep = /\bsweep\s*[:(]/.test(code);
  const declaredControls = extractDeclaredControls(decl);

  return {
    name: nameMatch ? nameMatch[1].trim() : null,
    means: meansMatch ? meansMatch[1].trim() : "",
    range: range.length === 3 ? range : [0, 0.5, 1],
    rules,
    hasSetView,
    hasSweep,
    declaredControls,
  };
}

/** 依作品能力與設定建立標準預設可調維度清單 */
function buildDefaultControls(fig, existingItem = null) {
  // 若程式碼本身已明確宣告 controls，優先採用（仍保留 catalog 既有覆寫）
  if (Array.isArray(fig.declaredControls) && fig.declaredControls.length > 0) {
    return fig.declaredControls;
  }

  const paramLabel = existingItem?.parameter || "intensity";
  const controls = [
    {
      key: "intensity",
      label: paramLabel,
      type: "range",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.5,
    },
  ];

  if (fig.hasSetView || existingItem?.orbitable) {
    controls.push(
      {
        key: "azimuth",
        label: "azimuth",
        type: "range",
        min: -180,
        max: 180,
        step: 1,
        default: 45,
        unit: "°",
        unitSpace: false,
      },
      {
        key: "elevation",
        label: "elevation",
        type: "range",
        min: 12,
        max: 60,
        step: 1,
        default: 30,
        unit: "°",
        unitSpace: false,
      },
    );
  }

  return controls;
}

const KERNEL_REGEX = /\/\*\s*hairline kernel[\s\S]*?\/\*\s*\/hairline kernel\s*\*\//;

function extractKernel(html) {
  const m = html.match(KERNEL_REGEX);
  return m ? m[0].replace(/\r\n/g, "\n").trim() : null;
}

function loadBenchTemplate() {
  if (!fs.existsSync(BENCH_TEMPLATE_PATH)) return null;
  return fs.readFileSync(BENCH_TEMPLATE_PATH, "utf8").replace(/\r\n/g, "\n");
}

function buildStandaloneTemplate(benchHtml, figureCode) {
  if (!benchHtml) return null;
  return benchHtml
    .replace("/*KERNEL*/", () => `\n${KERNEL_PLACEHOLDER}\n`)
    .replace("/*FIGURE*/", () => `\n${figureCode.replace(/\r\n/g, "\n").trim()}\n`);
}

function extractFiguresFromHtml(html, relSource, benchHtml, jsByName) {
  const results = [];
  const normalizedHtml = html.replace(/\r\n/g, "\n");

  // 格式 1：標準單作品格式 <script ... id="hl-figure">...</script>
  const singleMatch = normalizedHtml.match(/<script\b[^>]*\bid=["']hl-figure["'][^>]*>([\s\S]*?)<\/script>/i);
  if (singleMatch) {
    const code = singleMatch[1].trim();
    const meta = extractMetadata(code);
    if (meta.name) {
      const htmlTemplate = normalizedHtml.replace(KERNEL_REGEX, () => KERNEL_PLACEHOLDER);
      results.push({ ...meta, code, sourceFile: relSource, htmlTemplate });
      return results;
    }
  }

  // 格式 2：多作品 viewer 格式（例如 hairline-orbit-viewer.html 內含多個 IIFE + registerFigure({...})）
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let sm;
  while ((sm = scriptRegex.exec(normalizedHtml)) !== null) {
    const scriptBody = sm[1];
    if (!scriptBody.includes("registerFigure(")) continue;

    const iifeStartRegex = /\(\s*\(\s*\)\s*=>\s*\{/g;
    let im;
    while ((im = iifeStartRegex.exec(scriptBody)) !== null) {
      const startIdx = im.index;
      const openBraceIdx = scriptBody.indexOf("{", startIdx);
      const closeBraceIdx = findMatchingDelim(scriptBody, openBraceIdx, "{", "}");
      if (closeBraceIdx === -1) continue;

      const tail = scriptBody.slice(closeBraceIdx + 1, closeBraceIdx + 16);
      const tailMatch = tail.match(/^\s*\)\s*\(\s*\)\s*;?/);
      const endIdx = tailMatch ? closeBraceIdx + 1 + tailMatch[0].length : closeBraceIdx + 1;

      const block = scriptBody.slice(startIdx, endIdx).trim();
      if (!block.includes("registerFigure(")) continue;

      const meta = extractMetadata(block);
      if (meta.name) {
        const standaloneJs = jsByName.get(meta.name) || block.replace(/\bregisterFigure\s*\(/g, "hairline(");
        const htmlTemplate =
          buildStandaloneTemplate(benchHtml, standaloneJs) ||
          normalizedHtml.replace(KERNEL_REGEX, () => KERNEL_PLACEHOLDER);
        results.push({ ...meta, code: block, sourceFile: relSource, htmlTemplate });
      }
      iifeStartRegex.lastIndex = endIdx;
    }
  }

  return results;
}

function readExistingCatalog() {
  if (!fs.existsSync(CATALOG_OUT)) return [];
  const raw = fs.readFileSync(CATALOG_OUT, "utf8");
  const sandbox = { window: {} };
  try {
    vm.runInNewContext(raw, sandbox);
    return Array.isArray(sandbox.window.HAIRLINE_CATALOG) ? sandbox.window.HAIRLINE_CATALOG : [];
  } catch (err) {
    console.warn("[sync-figures] 無法解析既有 catalog.js，將以空清單重建：", err.message);
    return [];
  }
}

function serializeCatalog(entries) {
  const body = JSON.stringify(entries, null, 2);
  return `/**
 * Portfolio 作品集設定清單（唯一需要手動維護的文案、維度與排序設定檔）
 *
 * 新增／更新作品流程：
 *   1. 將新的 {創作}.html（或獨立 .js）放入 hairline/ 資料夾
 *   2. 執行 \`node scripts/sync-figures.mjs\`
 *   3. 新作品與偵測到的可調維度會自動補入此清單，同時自動更新 README.md 作品總覽表
 *   4. 可隨時於此調整顯示順序、標題、文案、參數單位、controls 可調維度，或設定 hidden: true
 *
 * controls 維度定義格式（陣列，將顯示於該作品預覽下方）：
 *   - range  : { key, label, type: "range", min, max, step, default, unit?, unitSpace?, scale? }
 *   - toggle : { key, label, type: "toggle", default: true | false }
 *   - select : { key, label, type: "select", options: ["a", "b"], default: "a" }
 *   內建 key：
 *     - "intensity" -> 呼叫 handle.set(mappedRangeValue)（並連動頂部全域 intensity 主控滑桿）
 *     - "azimuth" / "elevation" -> 呼叫 handle.setView(azimuth, elevation)
 *     - 其他自訂 key -> 呼叫 handle.setParam(key, value)
 */
window.HAIRLINE_CATALOG = ${body};
`;
}

/** 產生 README.md 內自動維護的作品與維度總覽表 */
function buildReadmeInventory(catalogEntries, discoveredMap) {
  const rows = catalogEntries
    .filter((item) => !item.hidden)
    .map((item) => {
      const fig = discoveredMap.get(item.name);
      const range = fig?.range || [0, 0.5, 1];
      const rangeText = range.map((v) => formatValue(v, item)).join(" / ");
      const dims = (item.controls || [{ key: "intensity", label: item.parameter || "intensity" }])
        .map((c) => `\`${c.label || c.key}\``)
        .join("、");
      const src = item.sourceFile ? `\`${item.sourceFile}\`` : "—";
      return `| **${item.title || toTitleCase(item.name)}** (\`${item.name}\`) | ${dims} | \`${item.parameter || "intensity"}\` (${rangeText}) | ${src} |`;
    });

  return [
    README_START,
    "<!-- 由 `node scripts/sync-figures.mjs` 自動產生，請勿手動編輯此區塊 -->",
    "| 作品 | 可調維度（預覽下方） | 主參數 (`0 / 0.5 / 1`) | 來源檔案 |",
    "| --- | --- | --- | --- |",
    ...rows,
    README_END,
  ].join("\n");
}

function updateReadmeContent(currentReadme, inventoryBlock) {
  const startIdx = currentReadme.indexOf(README_START);
  const endIdx = currentReadme.indexOf(README_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return null;
  return (
    currentReadme.slice(0, startIdx) +
    inventoryBlock +
    currentReadme.slice(endIdx + README_END.length)
  );
}

/** --scaffold <slug>：產生符合主題開發規範的新作品起手式 */
function runScaffold(slug) {
  if (!slug || !/^[a-z][a-z0-9-]*$/.test(slug)) {
    console.error("[sync-figures] 請提供小寫英文與連字號的作品代號，例如：node scripts/sync-figures.mjs --scaffold wave-grid");
    process.exit(1);
  }
  const outJs = path.join(HAIRLINE_DIR, `${slug}.js`);
  if (fs.existsSync(outJs)) {
    console.error(`[sync-figures] 檔案已存在：${outJs}`);
    process.exit(1);
  }

  const starter = `/**
 * ${toTitleCase(slug)}: 一句話描述物件、指標互動與讀數。
 * 開發規範請參閱 docs/theme-dev-spec.md。
 */
const {
  Cam, clamp, facing, fit, mk, pointer, prism, proj, put, register, rings, solid,
  spring, stepS, disposer,
} = HL;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let reach = value;
  const C = Cam(45, 0.5, 1.8);
  fit(C, [[-40, -40, 0], [40, 40, 40]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [r0, i0] = rings(-28, -28, 28, 28, 6, 1.5);
  const body = solid(g);
  const lift = spring(8);
  let lastZ = NaN;

  function draw(z) {
    if (Math.abs(z - lastZ) < 1e-3) return;
    lastZ = z;
    put(body, prism(P, front, r0, i0, 0, z));
  }
  draw(lift.x);

  const B = register(stage, (dt) => {
    const moving = stepS(lift, dt);
    draw(lift.x);
    return moving;
  });
  bag.add(B.unregister);

  bag.add(pointer(stage, {
    move: () => {
      lift.t = clamp(8 + reach, 8, 42);
      body.sil.classList.add("hi");
      read.textContent = "active";
      B.wake();
    },
    leave: () => {
      lift.t = 8;
      body.sil.classList.remove("hi");
      read.textContent = "rest";
      B.wake();
    },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { reach = v; },
    // 若有自訂可調維度（range / toggle / select），於此接收：
    setParam: (_key, _val) => {},
    destroy: bag.dispose,
  };
}

hairline({
  name: "${slug}",
  means: "Describe the object and how it answers the pointer in one sentence.",
  rules: [1, 3, 4, 5, 7, 8, 9, 10],
  range: [8, 18, 30],
  controls: [
    { key: "intensity", label: "lift", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  tour: [[170, 150], [200, 166], [230, 182], null],
  mount,
});
`;
  fs.writeFileSync(outJs, starter, "utf8");
  console.log(`[sync-figures] 已建立新作品樣板：hairline/${slug}.js`);
  console.log(`[sync-figures] 接下來可執行：`);
  console.log(`  1. node skills/hairline-create/build.mjs hairline/${slug}.js hairline/hairline-${slug}.html`);
  console.log(`  2. node skills/hairline-create/validate.mjs hairline/hairline-${slug}.html`);
  console.log(`  3. node scripts/sync-figures.mjs`);
}

if (SCAFFOLD_NAME !== null) {
  runScaffold(SCAFFOLD_NAME);
  process.exit(0);
}

// === 主同步流程 ===
if (!fs.existsSync(HAIRLINE_DIR)) {
  console.error(`找不到目錄：${HAIRLINE_DIR}`);
  process.exit(1);
}

fs.mkdirSync(PORTFOLIO_DIR, { recursive: true });

const files = fs.readdirSync(HAIRLINE_DIR).sort((a, b) => a.localeCompare(b));
const htmlFiles = files.filter((f) => f.toLowerCase().endsWith(".html"));
const jsFiles = files.filter((f) => f.toLowerCase().endsWith(".js"));
const benchHtml = loadBenchTemplate();

const jsByName = new Map();
const jsRecords = [];
for (const file of jsFiles) {
  const fullPath = path.join(HAIRLINE_DIR, file);
  const relSource = `hairline/${file}`;
  const code = fs.readFileSync(fullPath, "utf8").replace(/\r\n/g, "\n").trim();
  const meta = extractMetadata(code);
  if (meta.name) {
    jsByName.set(meta.name, code);
    jsRecords.push({ ...meta, code, sourceFile: relSource });
  }
}

let kernelCode = null;
const discovered = [];
const seenNames = new Set();

for (const file of htmlFiles) {
  const fullPath = path.join(HAIRLINE_DIR, file);
  const relSource = `hairline/${file}`;
  const html = fs.readFileSync(fullPath, "utf8");

  if (!kernelCode) {
    kernelCode = extractKernel(html);
  }

  const figs = extractFiguresFromHtml(html, relSource, benchHtml, jsByName);
  for (const fig of figs) {
    if (seenNames.has(fig.name)) continue;
    seenNames.add(fig.name);
    discovered.push(fig);
  }
}

for (const rec of jsRecords) {
  if (seenNames.has(rec.name)) continue;
  seenNames.add(rec.name);
  discovered.push({
    ...rec,
    htmlTemplate: buildStandaloneTemplate(benchHtml, rec.code) || rec.code,
  });
}

if (!kernelCode) {
  console.error("[sync-figures] 在 hairline/*.html 中找不到共用核心程式碼。");
  process.exit(1);
}

const nextKernel = `/* Auto-extracted by scripts/sync-figures.mjs — do not edit manually */\n${kernelCode}\n`;

const bundleSections = discovered.map((fig) => {
  const extra = {
    sourceFile: fig.sourceFile,
    copyFilename: `${fig.name}.html`,
    htmlTemplate: fig.htmlTemplate,
  };
  return `/* === Figure: ${fig.name} (from ${fig.sourceFile}) === */
(() => {
  const __extra = ${JSON.stringify(extra)};
  const __register = (def) => window.__hlRegister({ ...def, ...__extra });
  const hairline = __register;
  const registerFigure = __register;
${fig.code}
})();`;
});

const nextBundle = `/**
 * Auto-generated by scripts/sync-figures.mjs
 * 請勿手動編輯此檔；新增或修改 hairline/*.html 後，請重新執行：
 *   node scripts/sync-figures.mjs
 */
(() => {
  window.__HL_KERNEL_PLACEHOLDER = ${JSON.stringify(KERNEL_PLACEHOLDER)};
  window.__HL_KERNEL_SOURCE = ${JSON.stringify(kernelCode)};
  window.__HL_FIGURES = window.__HL_FIGURES || new Map();
  window.__hlRegister = (def) => {
    if (!def || !def.name || typeof def.mount !== "function") return;
    window.__HL_FIGURES.set(def.name, def);
  };
})();

${bundleSections.join("\n\n")}
`;

const existing = readExistingCatalog();
const byName = new Map(existing.map((item) => [item.name, item]));
const discoveredMap = new Map(discovered.map((f) => [f.name, f]));

const nextCatalog = [];
for (const item of existing) {
  const found = discoveredMap.get(item.name);
  if (!found) continue;
  const hasExistingControls = Array.isArray(item.controls) && item.controls.length > 0;
  nextCatalog.push({
    ...item,
    sourceFile: item.sourceFile || found.sourceFile,
    controls: hasExistingControls ? item.controls : buildDefaultControls(found, item),
  });
}

const newlyAdded = [];
for (const fig of discovered) {
  if (byName.has(fig.name)) continue;
  const defaultControls = buildDefaultControls(fig);
  const firstIntensity = defaultControls.find((c) => c.key === "intensity");
  const entry = {
    name: fig.name,
    title: toTitleCase(fig.name),
    higherIntensity: "Increases the figure's primary response parameter.",
    description: fig.means || "",
    parameter: firstIntensity?.label || "intensity",
    unit: "",
    unitSpace: true,
    ...(fig.hasSetView ? { orbitable: true } : {}),
    sourceFile: fig.sourceFile,
    controls: defaultControls,
  };
  nextCatalog.push(entry);
  newlyAdded.push(fig.name);
}

const nextCatalogText = serializeCatalog(nextCatalog);

let nextReadmeText = null;
if (fs.existsSync(README_PATH)) {
  const currentReadme = fs.readFileSync(README_PATH, "utf8");
  const inventoryBlock = buildReadmeInventory(nextCatalog, discoveredMap);
  nextReadmeText = updateReadmeContent(currentReadme, inventoryBlock);
}

const normalizeEol = (s) => String(s ?? "").replace(/\r\n/g, "\n");
const readOrEmpty = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");

if (CHECK_MODE) {
  const diffs = [];
  if (normalizeEol(readOrEmpty(KERNEL_OUT)) !== normalizeEol(nextKernel)) diffs.push("portfolio/kernel.js");
  if (normalizeEol(readOrEmpty(BUNDLE_OUT)) !== normalizeEol(nextBundle)) diffs.push("portfolio/figures.bundle.js");
  if (normalizeEol(readOrEmpty(CATALOG_OUT)) !== normalizeEol(nextCatalogText)) diffs.push("portfolio/catalog.js");
  if (nextReadmeText !== null && normalizeEol(readOrEmpty(README_PATH)) !== normalizeEol(nextReadmeText)) {
    diffs.push("README.md");
  }
  if (diffs.length) {
    console.error(`[sync-figures] 偵測到以下檔案尚未同步：${diffs.join(", ")}`);
    console.error(`[sync-figures] 請執行 \`node scripts/sync-figures.mjs\` 更新。`);
    process.exit(1);
  }
  console.log(`[sync-figures] 檢查通過：${discovered.length} 件作品、設定檔與 README.md 皆為最新同步狀態。`);
  process.exit(0);
}

fs.writeFileSync(KERNEL_OUT, nextKernel, "utf8");
fs.writeFileSync(BUNDLE_OUT, nextBundle, "utf8");
fs.writeFileSync(CATALOG_OUT, nextCatalogText, "utf8");
if (nextReadmeText !== null) {
  fs.writeFileSync(README_PATH, nextReadmeText, "utf8");
}

console.log(`[sync-figures] 已同步 ${discovered.length} 件作品：`);
for (const item of nextCatalog) {
  const dims = (item.controls || []).map((c) => c.label || c.key).join(", ");
  console.log(`  - ${item.name.padEnd(20)} [${dims}] <- ${item.sourceFile}`);
}
if (newlyAdded.length) {
  console.log(`[sync-figures] 新增至 portfolio/catalog.js：${newlyAdded.join(", ")}`);
}
console.log(
  `[sync-figures] 輸出完成：portfolio/kernel.js, portfolio/figures.bundle.js, portfolio/catalog.js${nextReadmeText !== null ? ", README.md" : ""}`,
);
