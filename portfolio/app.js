(() => {
  if (typeof HL === "undefined") {
    console.error("[portfolio] Core kernel not loaded.");
    return;
  }

  HL.inject(document);

  const root = document.documentElement;
  const params = new URLSearchParams(location.search);

  const listEl = document.getElementById("figure-list");
  const tbodyEl = document.getElementById("intensity-tbody");
  const countEl = document.getElementById("figure-count");
  const sliderEl = document.getElementById("global-intensity");
  const sliderValEl = document.getElementById("global-intensity-val");
  const tourAllBtn = document.getElementById("tour-all-btn");
  const themeBtn = document.getElementById("theme-btn");

  /* === 1. 主題切換 === */
  const isDark = () =>
    root.dataset.theme
      ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;

  const syncThemeLabel = () => {
    themeBtn.textContent = isDark() ? "dark" : "light";
  };

  themeBtn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("portfolio-theme", next);
    } catch {
      // file:// 或無痕模式下忽略儲存錯誤
    }
    syncThemeLabel();
  });

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (!root.dataset.theme) syncThemeLabel();
  });
  syncThemeLabel();

  /* === 2. 強度對映與數值格式化 === */
  function mapRange(range, t) {
    const [lo, mid, hi] = Array.isArray(range) && range.length === 3 ? range : [0, 0.5, 1];
    const v = t <= 0.5 ? lo + (t / 0.5) * (mid - lo) : mid + ((t - 0.5) / 0.5) * (hi - mid);
    return Math.round(v * 1000) / 1000;
  }

  function formatParamValue(raw, meta = {}) {
    const scale = typeof meta.scale === "number" ? meta.scale : 1;
    const scaled = Math.round(raw * scale * 100) / 100;
    const numStr = String(scaled);
    if (!meta.unit) return numStr;
    const sep = meta.unitSpace === false ? "" : " ";
    return `${numStr}${sep}${meta.unit}`;
  }

  function toTitleCase(slug) {
    return String(slug)
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  /* === 3. 複製個別作品獨立 HTML 檔案內容（同時相容 https / localhost / file://） === */
  function buildStandaloneHtml(def) {
    if (!def || !def.htmlTemplate) return null;
    const placeholder = window.__HL_KERNEL_PLACEHOLDER;
    const kernelSrc = window.__HL_KERNEL_SOURCE;
    if (placeholder && kernelSrc && def.htmlTemplate.includes(placeholder)) {
      return def.htmlTemplate.replace(placeholder, () => kernelSrc);
    }
    return def.htmlTemplate;
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // 往下走 textarea fallback（例如 file:// 協定）
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function createCopyFileButton(def, title) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-btn";
    btn.title = `Copy standalone HTML file (${def.copyFilename || `${def.name}.html`})`;
    btn.setAttribute("aria-label", `Copy standalone HTML file for ${title}`);
    btn.innerHTML = `
      <svg class="icopy-a" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="5.5" y="5.5" width="8" height="8.5" rx="1.5"></rect>
        <path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2"></path>
      </svg>
      <svg class="icopy-b" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3.5 8.5l3 3 6-7"></path>
      </svg>
      <span class="copy-label">copy file</span>
      <span class="sr-only" aria-live="polite"></span>
    `;

    let timer = 0;
    const labelEl = btn.querySelector(".copy-label");
    const liveEl = btn.querySelector(".sr-only");

    btn.addEventListener("click", async () => {
      const content = buildStandaloneHtml(def);
      if (!content) return;
      const ok = await copyTextToClipboard(content);
      btn.classList.add("copied");
      if (labelEl) labelEl.textContent = ok ? "copied" : "copy failed";
      if (liveEl) liveEl.textContent = ok ? `${title} HTML copied` : "Copy failed";
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        btn.classList.remove("copied");
        if (labelEl) labelEl.textContent = "copy file";
        if (liveEl) liveEl.textContent = "";
      }, 1600);
    });

    return btn;
  }

  /* === 4. 解析初始全域強度 === */
  const qIntensity = (params.get("intensity") || "").trim();
  if (qIntensity && Number.isFinite(Number(qIntensity))) {
    sliderEl.value = String(Math.min(1, Math.max(0, Number(qIntensity))));
  }
  const getGlobalIntensity = () => Number(sliderEl.value);
  const syncIntensityReadout = () => {
    sliderValEl.textContent = getGlobalIntensity().toFixed(2);
  };
  syncIntensityReadout();

  /* === 5. 整合 catalog.js 與 figures.bundle.js === */
  const registry = window.__HL_FIGURES instanceof Map ? window.__HL_FIGURES : new Map();
  const catalog = Array.isArray(window.HAIRLINE_CATALOG) ? window.HAIRLINE_CATALOG : [];

  const items = [];
  const used = new Set();

  for (const meta of catalog) {
    if (!meta || !meta.name || meta.hidden) continue;
    const def = registry.get(meta.name);
    if (!def) continue;
    used.add(meta.name);
    items.push({ meta, def });
  }

  // 防呆：若 bundle 裡有尚未寫進 catalog.js 的新作品，仍自動呈現
  for (const [name, def] of registry.entries()) {
    if (used.has(name)) continue;
    items.push({
      meta: {
        name,
        title: toTitleCase(name),
        higherIntensity: "Increases the figure's primary response parameter.",
        description: def.means || "",
        parameter: "intensity",
        unit: "",
        unitSpace: true,
        sourceFile: def.sourceFile || "",
        controls: Array.isArray(def.controls) ? def.controls : null,
      },
      def,
    });
  }

  countEl.textContent = `${items.length} ${items.length === 1 ? "figure" : "figures"}`;

  /* === 6. 相容性橋接（例如 firecrawl-reader 呼叫 window.hairline.stopAutoplay?.()） === */
  const sweepStoppers = new Set();
  window.hairline = window.hairline || {};
  window.hairline.stopAutoplay = () => {
    sweepStoppers.forEach((fn) => fn());
  };

  /* === 7. 依作品設定解析該作品的可調維度清單 === */
  function resolveControls(meta, def, handle) {
    const raw =
      Array.isArray(meta.controls) && meta.controls.length > 0
        ? meta.controls
        : Array.isArray(def.controls) && def.controls.length > 0
          ? def.controls
          : null;

    if (raw) return raw;

    const list = [
      {
        key: "intensity",
        label: meta.parameter || "intensity",
        type: "range",
        min: 0,
        max: 1,
        step: 0.01,
        default: 0.5,
      },
    ];
    if (handle && typeof handle.setView === "function") {
      list.push(
        { key: "azimuth", label: "azimuth", type: "range", min: -180, max: 180, step: 1, default: 45, unit: "°", unitSpace: false },
        { key: "elevation", label: "elevation", type: "range", min: 12, max: 60, step: 1, default: 30, unit: "°", unitSpace: false },
      );
    }
    return list;
  }

  /* === 8. 渲染每個 figure-row、專屬可調維度列與強度對照表 === */
  const mountedEntries = [];

  function syncTourAllButton() {
    const anyPlaying = mountedEntries.some((e) => e.isPlaying());
    tourAllBtn.setAttribute("aria-pressed", String(anyPlaying));
    tourAllBtn.textContent = anyPlaying ? "stop tour" : "tour";
  }

  for (const { meta, def } of items) {
    const range = Array.isArray(def.range) && def.range.length === 3 ? def.range : [0, 0.5, 1];
    const title = meta.title || toTitleCase(def.name);
    const description = meta.description || def.means || "";
    const higherIntensity = meta.higherIntensity || "Increases the figure's primary response parameter.";
    const paramName = meta.parameter || "intensity";
    const rowId = `figure-${def.name}`;

    // --- 建立 <li class="figure-row"> ---
    const li = document.createElement("li");
    li.className = "figure-row";
    li.dataset.row = def.name;
    li.id = rowId;

    const mainRow = document.createElement("div");
    mainRow.className = "figure-main";

    // 左欄：文字說明與操作列
    const copyCol = document.createElement("div");
    copyCol.className = "figure-copy";

    const titleRow = document.createElement("div");
    titleRow.className = "figure-title-row";

    const h3 = document.createElement("h3");
    h3.className = "figure-name";
    h3.textContent = title;
    titleRow.appendChild(h3);
    copyCol.appendChild(titleRow);

    const pHigh = document.createElement("p");
    pHigh.className = "figure-text";
    const bHigh = document.createElement("b");
    bHigh.textContent = "Higher intensity:";
    pHigh.appendChild(bHigh);
    pHigh.appendChild(document.createTextNode(` ${higherIntensity}`));
    copyCol.appendChild(pHigh);

    const pDesc = document.createElement("p");
    pDesc.className = "figure-text";
    pDesc.textContent = description;
    copyCol.appendChild(pDesc);

    const metaBar = document.createElement("div");
    metaBar.className = "figure-meta";

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "mini-btn";
    playBtn.setAttribute("aria-pressed", "false");
    playBtn.textContent = "play";
    actions.appendChild(playBtn);

    if (def.htmlTemplate) {
      actions.appendChild(createCopyFileButton(def, title));
    }

    const sourceFile = meta.sourceFile || def.sourceFile;
    if (sourceFile) {
      const link = document.createElement("a");
      link.className = "mini-link";
      link.href = `./${sourceFile}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "standalone ↗";
      actions.appendChild(link);
    }

    metaBar.appendChild(actions);
    copyCol.appendChild(metaBar);
    mainRow.appendChild(copyCol);

    // 右欄：互動式線稿畫布 (.tile)
    const tile = document.createElement("div");
    tile.className = "tile";

    const hud = document.createElement("div");
    hud.className = "tile-hud";
    const slugTag = document.createElement("span");
    slugTag.className = "tile-slug";
    slugTag.textContent = def.name;
    const readTag = document.createElement("span");
    readTag.className = "tile-read";
    readTag.textContent = "rest";
    hud.appendChild(slugTag);
    hud.appendChild(readTag);
    tile.appendChild(hud);

    const stage = document.createElement("div");
    stage.style.aspectRatio = "5 / 4";
    stage.setAttribute("data-hairline", def.name);
    stage.setAttribute("role", "img");
    stage.setAttribute("aria-label", description || def.means || title);
    tile.appendChild(stage);

    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);

    mainRow.appendChild(tile);
    li.appendChild(mainRow);
    listEl.appendChild(li);

    // 掛載作品
    let textState = null;
    const readHandle = {
      get textContent() {
        return textState;
      },
      set textContent(v) {
        textState = v == null ? "" : String(v);
        readTag.textContent = textState;
      },
    };

    const initIntensity = getGlobalIntensity();
    let handle = null;
    try {
      handle = def.mount({ stage, svg, read: readHandle }, mapRange(range, initIntensity));
      if (textState === null) readHandle.textContent = "rest";
    } catch (err) {
      const errEl = document.createElement("p");
      errEl.className = "tile-error";
      errEl.setAttribute("role", "alert");
      errEl.textContent = `Failed to mount ${def.name}: ${err?.message || err}`;
      tile.replaceChildren(errEl);
      continue;
    }

    const hasOrbit = Boolean(meta.orbitable || (handle && typeof handle.setView === "function"));
    if (hasOrbit) {
      const hint = document.createElement("span");
      hint.className = "tile-hint";
      hint.textContent = "click left / right to orbit";
      tile.appendChild(hint);
    }

    // --- 下方專屬可調維度控制列 (.figure-controls) ---
    const controlsSpec = resolveControls(meta, def, handle);
    const controlValues = new Map();
    const controlUpdaters = new Map();

    const controlsBar = document.createElement("div");
    controlsBar.className = "figure-controls";
    controlsBar.setAttribute("role", "group");
    controlsBar.setAttribute("aria-label", `${title} controls`);

    const controlsGrid = document.createElement("div");
    controlsGrid.className = "figure-controls-grid";
    controlsBar.appendChild(controlsGrid);

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "mini-btn dim-reset";
    resetBtn.textContent = "reset";
    resetBtn.title = `Reset ${title} controls to defaults`;

    const checkDirty = () => {
      let dirty = false;
      for (const spec of controlsSpec) {
        const defVal = spec.key === "intensity" ? (spec.default ?? 0.5) : spec.default;
        const curVal = controlValues.get(spec.key);
        if (typeof defVal === "number" ? Math.abs(curVal - defVal) > 1e-4 : curVal !== defVal) {
          dirty = true;
          break;
        }
      }
      resetBtn.classList.toggle("is-dirty", dirty);
    };

    const controlErrorSetters = new Map();

    const applyControlValue = (spec, value, { silent = false } = {}) => {
      controlValues.set(spec.key, value);
      if (!silent) {
        if (spec.key === "intensity") {
          handle?.set?.(mapRange(range, Number(value)));
        } else if (spec.key === "azimuth" || spec.key === "elevation") {
          const az = Number(controlValues.get("azimuth") ?? 45);
          const el = Number(controlValues.get("elevation") ?? 30);
          handle?.setView?.(az, el);
        } else if (typeof handle?.setParam === "function") {
          try {
            const res = handle.setParam(spec.key, value);
            if (spec.key === "dim" || spec.key === "preset") {
              controlErrorSetters.get("formula")?.("");
            }
            if (res && res.sync && typeof res.sync === "object") {
              for (const [syncKey, syncVal] of Object.entries(res.sync)) {
                const syncUpdater = controlUpdaters.get(syncKey);
                if (syncUpdater) syncUpdater(syncVal, { silent: true });
              }
            }
          } catch (err) {
            if (err && err.sync && typeof err.sync === "object") {
              for (const [syncKey, syncVal] of Object.entries(err.sync)) {
                const syncUpdater = controlUpdaters.get(syncKey);
                if (syncUpdater) syncUpdater(syncVal, { silent: true });
              }
            }
            if (spec.key !== "formula" && controlErrorSetters.has("formula")) {
              controlErrorSetters.get("formula")(err?.message || String(err));
            } else {
              throw err;
            }
          }
        }
      }
      checkDirty();
    };

    for (const spec of controlsSpec) {
      const type = spec.type || "range";
      const key = spec.key;
      const labelText = spec.label || key;
      const ctrlId = `ctrl-${def.name}-${key}`;

      if (type === "range") {
        const min = spec.min ?? 0;
        const max = spec.max ?? 1;
        const step = spec.step ?? 0.01;
        const initVal = key === "intensity" ? initIntensity : (spec.default ?? min);

        const itemEl = document.createElement("div");
        itemEl.className = "dim-item";

        const labelEl = document.createElement("label");
        labelEl.className = "dim-label";
        labelEl.htmlFor = ctrlId;
        labelEl.textContent = labelText;

        const inputEl = document.createElement("input");
        inputEl.type = "range";
        inputEl.id = ctrlId;
        inputEl.min = String(min);
        inputEl.max = String(max);
        inputEl.step = String(step);
        inputEl.value = String(initVal);

        const outEl = document.createElement("output");
        outEl.className = "dim-val";
        outEl.htmlFor = ctrlId;

        const renderReadout = (val) => {
          if (key === "intensity") {
            outEl.textContent = formatParamValue(mapRange(range, val), meta);
          } else {
            outEl.textContent = formatParamValue(val, spec);
          }
        };

        renderReadout(initVal);
        controlValues.set(key, initVal);

        inputEl.addEventListener("input", () => {
          const v = Number(inputEl.value);
          renderReadout(v);
          applyControlValue(spec, v);
        });

        controlUpdaters.set(key, (v, opts) => {
          inputEl.value = String(v);
          const snapped = Number(inputEl.value);
          renderReadout(snapped);
          applyControlValue(spec, snapped, opts);
        });

        itemEl.appendChild(labelEl);
        itemEl.appendChild(inputEl);
        itemEl.appendChild(outEl);
        controlsGrid.appendChild(itemEl);
      } else if (type === "toggle") {
        const initVal = Boolean(spec.default);
        controlValues.set(key, initVal);

        const itemEl = document.createElement("div");
        itemEl.className = "dim-item dim-item--toggle";

        const labelEl = document.createElement("span");
        labelEl.className = "dim-label";
        labelEl.textContent = labelText;

        const toggleWrap = document.createElement("div");
        toggleWrap.className = "dim-seg";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-btn";
        const paint = (on) => {
          btn.setAttribute("aria-pressed", String(on));
          btn.textContent = on ? "on" : "off";
        };
        paint(initVal);

        btn.addEventListener("click", () => {
          const next = !controlValues.get(key);
          paint(next);
          applyControlValue(spec, next);
        });

        controlUpdaters.set(key, (v, opts) => {
          const on = Boolean(v);
          paint(on);
          applyControlValue(spec, on, opts);
        });

        toggleWrap.appendChild(btn);
        itemEl.appendChild(labelEl);
        itemEl.appendChild(toggleWrap);
        controlsGrid.appendChild(itemEl);
      } else if (type === "select" && Array.isArray(spec.options) && spec.options.length > 0) {
        const initVal = spec.default ?? spec.options[0];
        controlValues.set(key, initVal);

        const itemEl = document.createElement("div");
        itemEl.className = "dim-item dim-item--select";

        const labelEl = document.createElement("span");
        labelEl.className = "dim-label";
        labelEl.textContent = labelText;

        const segWrap = document.createElement("div");
        segWrap.className = "dim-seg";

        const btns = spec.options.map((opt) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mini-btn";
          b.textContent = String(opt);
          b.setAttribute("aria-pressed", String(opt === initVal));
          b.addEventListener("click", () => {
            btns.forEach((other, idx) => other.setAttribute("aria-pressed", String(spec.options[idx] === opt)));
            applyControlValue(spec, opt);
          });
          segWrap.appendChild(b);
          return b;
        });

        controlUpdaters.set(key, (v, opts) => {
          btns.forEach((other, idx) => other.setAttribute("aria-pressed", String(spec.options[idx] === v)));
          applyControlValue(spec, v, opts);
        });

        itemEl.appendChild(labelEl);
        itemEl.appendChild(segWrap);
        controlsGrid.appendChild(itemEl);
      } else if (type === "stepper") {
        const min = spec.min ?? 1;
        const max = spec.max ?? 3;
        const step = spec.step ?? 1;
        const initVal = spec.default ?? max;
        const labelsMap = spec.labels && typeof spec.labels === "object" ? spec.labels : null;
        controlValues.set(key, initVal);

        const itemEl = document.createElement("div");
        itemEl.className = "dim-item dim-item--stepper";

        const labelEl = document.createElement("span");
        labelEl.className = "dim-label";
        labelEl.textContent = labelText;

        const stepWrap = document.createElement("div");
        stepWrap.className = "dim-stepper";

        const decBtn = document.createElement("button");
        decBtn.type = "button";
        decBtn.className = "mini-btn dim-step-btn";
        decBtn.textContent = "−";
        decBtn.setAttribute("aria-label", `Decrease ${labelText}`);

        const valEl = document.createElement("span");
        valEl.className = "dim-step-val";

        const incBtn = document.createElement("button");
        incBtn.type = "button";
        incBtn.className = "mini-btn dim-step-btn";
        incBtn.textContent = "+";
        incBtn.setAttribute("aria-label", `Increase ${labelText}`);

        const paint = (v) => {
          valEl.textContent = labelsMap && labelsMap[v] ? String(labelsMap[v]) : String(v);
          decBtn.disabled = v <= min;
          incBtn.disabled = v >= max;
        };
        paint(initVal);

        const nudge = (delta) => {
          const cur = Number(controlValues.get(key) ?? initVal);
          const next = Math.min(max, Math.max(min, cur + delta * step));
          if (next === cur) return;
          paint(next);
          applyControlValue(spec, next);
        };
        decBtn.addEventListener("click", () => nudge(-1));
        incBtn.addEventListener("click", () => nudge(1));

        controlUpdaters.set(key, (v, opts) => {
          const next = Math.min(max, Math.max(min, Number(v)));
          paint(next);
          applyControlValue(spec, next, opts);
        });

        stepWrap.appendChild(decBtn);
        stepWrap.appendChild(valEl);
        stepWrap.appendChild(incBtn);
        itemEl.appendChild(labelEl);
        itemEl.appendChild(stepWrap);
        controlsGrid.appendChild(itemEl);
      } else if (type === "text") {
        const initVal = String(spec.default ?? "");
        controlValues.set(key, initVal);

        const itemEl = document.createElement("div");
        itemEl.className = "dim-item dim-item--text";

        const labelEl = document.createElement("label");
        labelEl.className = "dim-label";
        labelEl.htmlFor = ctrlId;
        labelEl.textContent = labelText;

        const inputEl = document.createElement("input");
        inputEl.type = "text";
        inputEl.className = "dim-text";
        inputEl.id = ctrlId;
        inputEl.spellcheck = false;
        inputEl.autocomplete = "off";
        inputEl.value = initVal;
        if (spec.placeholder) inputEl.placeholder = String(spec.placeholder);

        const errEl = document.createElement("span");
        errEl.className = "dim-err";
        errEl.setAttribute("role", "alert");
        errEl.hidden = true;

        const setErr = (msg) => {
          if (msg) {
            errEl.hidden = false;
            errEl.textContent = msg;
            inputEl.setAttribute("aria-invalid", "true");
          } else {
            errEl.hidden = true;
            errEl.textContent = "";
            inputEl.removeAttribute("aria-invalid");
          }
        };
        controlErrorSetters.set(key, setErr);

        const commit = (val, opts) => {
          try {
            applyControlValue(spec, val, opts);
            setErr("");
          } catch (err) {
            setErr(err?.message || String(err));
          }
        };

        let debounceTimer = 0;
        inputEl.addEventListener("input", () => {
          clearTimeout(debounceTimer);
          debounceTimer = window.setTimeout(() => commit(inputEl.value), 180);
        });
        inputEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            clearTimeout(debounceTimer);
            commit(inputEl.value);
          }
        });

        controlUpdaters.set(key, (v, opts) => {
          clearTimeout(debounceTimer);
          const str = String(v ?? "");
          inputEl.value = str;
          commit(str, opts);
        });

        itemEl.appendChild(labelEl);
        itemEl.appendChild(inputEl);
        itemEl.appendChild(errEl);
        controlsGrid.appendChild(itemEl);
      }
    }

    resetBtn.addEventListener("click", () => {
      for (const spec of controlsSpec) {
        const updater = controlUpdaters.get(spec.key);
        const defVal = spec.key === "intensity" ? (spec.default ?? 0.5) : spec.default;
        if (updater && defVal !== undefined) updater(defVal);
      }
      handle?.resetView?.();
    });

    controlsBar.appendChild(resetBtn);
    li.appendChild(controlsBar);
    checkDirty();

    // 若點擊畫布觸發 3D 旋轉（如 dial-louver / venetian-scroll），雙向同步下方 azimuth 滑桿
    if (typeof handle.getView === "function" && controlUpdaters.has("azimuth")) {
      stage.addEventListener("pointerdown", () => {
        requestAnimationFrame(() => {
          const view = handle.getView();
          if (!Array.isArray(view)) return;
          let az = ((view[0] + 180) % 360 + 360) % 360 - 180;
          controlUpdaters.get("azimuth")(Math.round(az), { silent: true });
        });
      });
    }

    // 單作品播放 / 自動導覽控制
    let tourCtrl = null;
    let sweepBoard = null;
    let sweepPhase = 0;
    let customPlaying = false;

    const stopPlay = () => {
      if (customPlaying) {
        handle?.setPlaying?.(false);
        customPlaying = false;
      }
      if (tourCtrl) {
        tourCtrl.stop();
        tourCtrl = null;
      }
      if (sweepBoard) {
        sweepBoard.unregister();
        sweepBoard = null;
      }
      playBtn.setAttribute("aria-pressed", "false");
      playBtn.textContent = "play";
      syncTourAllButton();
    };

    if (typeof handle.sweep === "function") {
      sweepStoppers.add(stopPlay);
    }

    const startPlay = () => {
      if (customPlaying || tourCtrl || sweepBoard) return;
      if (typeof handle.setPlaying === "function") {
        handle.setPlaying(true);
        customPlaying = true;
      } else if (typeof handle.sweep === "function") {
        sweepPhase = 0;
        sweepBoard = HL.register(stage, (dt) => {
          const curIntensity = Number(controlValues.get("intensity") ?? getGlobalIntensity());
          const val = mapRange(range, curIntensity);
          const cycle = Math.max(2.5, (8 * val) / 700);
          sweepPhase = (sweepPhase + dt / cycle) % 1;
          handle.sweep(0.5 - 0.5 * Math.cos(sweepPhase * Math.PI * 2));
          return true;
        });
      } else {
        tourCtrl = HL.tour(stage, def.tour || HL.LAP);
      }
      playBtn.setAttribute("aria-pressed", "true");
      playBtn.textContent = "stop";
      syncTourAllButton();
    };

    playBtn.addEventListener("click", () => {
      if (customPlaying || tourCtrl || sweepBoard) stopPlay();
      else startPlay();
    });

    mountedEntries.push({
      name: def.name,
      meta,
      range,
      handle,
      setIntensity: (t) => {
        const updater = controlUpdaters.get("intensity");
        if (updater) updater(t);
        else handle?.set?.(mapRange(range, t));
      },
      startPlay,
      stopPlay,
      isPlaying: () => Boolean(customPlaying || tourCtrl || sweepBoard),
    });

    // --- 同步寫入強度參數對照表 ---
    const tr = document.createElement("tr");
    tr.title = `Jump to ${title}`;
    tr.innerHTML = `
      <td>${title}</td>
      <td><code>${paramName}</code></td>
      <td><code>${formatParamValue(range[0], meta)}</code></td>
      <td><code>${formatParamValue(range[1], meta)}</code></td>
      <td><code>${formatParamValue(range[2], meta)}</code></td>
    `;
    tr.addEventListener("click", () => {
      li.scrollIntoView({ behavior: "smooth", block: "center" });
      li.classList.add("is-flash");
      window.setTimeout(() => li.classList.remove("is-flash"), 900);
    });
    tbodyEl.appendChild(tr);
  }

  /* === 9. 全域 Intensity 主控滑桿（同步連動每件作品下方的 intensity 維度）與 Tour All === */
  sliderEl.addEventListener("input", () => {
    const t = getGlobalIntensity();
    syncIntensityReadout();
    for (const entry of mountedEntries) {
      entry.setIntensity(t);
    }
  });

  tourAllBtn.addEventListener("click", () => {
    const anyPlaying = mountedEntries.some((e) => e.isPlaying());
    for (const entry of mountedEntries) {
      if (anyPlaying) entry.stopPlay();
      else entry.startPlay();
    }
    syncTourAllButton();
  });

  if (params.get("tour") === "1" || params.get("play") === "1") {
    tourAllBtn.click();
  }
})();
