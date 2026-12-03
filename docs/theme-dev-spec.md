# 互動等角線稿作品集 — 主題開發規範

---

## 1. 主題美學與設計系統（Design Tokens）

### 1.1 頁面與容器識別規範
- **品牌化介面**：目前僅保留 `Portfolio` 字樣, 外部框架或第三方品牌識別(待)，聚焦於作品本身。
- **極簡線框版面**：採編輯文件式單欄主容器（`max-width: 840px`），以 `1px` 細線邊框與留白區隔資訊層級，不使用陰影、霓虹發光或裝飾性漸層。
- **作品列結構**：每件作品採雙層 `.figure-row` 卡片——上方為雙欄主體（左側標題、`Higher intensity` 說明、互動描述與 `play` / `copy file` / `standalone ↗` 工具列；右側 `5 / 4` 等比例互動畫布 `.tile`），**正下方為該作品專屬的可調維度控制列（`.figure-controls`）**，依作品實際宣告的維度動態呈現滑桿、開關或分段選項與 `reset`；頁尾統一呈現自動生成的 `intensity` 參數對照表（`Figure | Parameter | 0 | 0.5 | 1`）。

### 1.2 明暗雙主題調色盤（Palette）
所有頁面元件與 SVG 圖形皆嚴格遵守下列單色階層，不得私自引入額外色彩：

| Token / 角色 | Light（淺色） | Dark（深色） | 用途說明 |
| --- | --- | --- | --- |
| `--ground` / `plate` | `#ffffff` | `#08090a` | 頁面底色、實體不透明填色（遮蔽背後線段用） |
| `--surface` | `#fafafa` | `#0f1012` | 表頭、參數標籤底色 |
| `--ink` / `hi` | `#232327` | `#d0d6e0` | 主文字、**唯一高亮筆畫與亮點** |
| `--ink-soft` | `#4e4e56` | `#9fa4b0` | 內文說明 |
| `--muted` | `#6f6f78` | `#8a8c95` | 次要標籤、角標與按鈕靜止文字 |
| `edge`（`.sil`） | `#a4a4ac` | `#5b5d64` | 實體外輪廓線（Silhouette） |
| `mid`（預設 stroke） | `#c3c3c9` | `#3e3e44` | 一般結構線與倒影線 |
| `--line` / `lo` | `#e0e0e4` | `#29292d` | 介面分隔線、內部折線（Crease）、暗點 |

### 1.3 SVG 標準筆畫與 Class 語彙
所有線稿固定使用單一線寬（`--hairline-stroke: 0.9`、`vector-effect: non-scaling-stroke`、`round` 端點與轉角）。作品程式碼**禁止設定行內顏色、透明度、濾鏡、陰影或自訂線寬**，僅能使用下列標準 class：

| Class | 視覺效果 | 使用時機 |
| --- | --- | --- |
| （無 class） | `plate` 填色 + `mid` 線條 | 次要實體或中層面 |
| `sil` | `edge` 外輪廓線 | 實體主要外框 |
| `hi` | `hi` 亮色線條 | **全畫面唯一焦點高亮** |
| `lo` | `lo` 低對比線條 | 內部折線、細槽、輔助結構 |
| `nf` | 無填色（`fill: none`） | 開放線段、折線、軌跡 |
| `fo` | 無描邊（`stroke: none`） | 遮罩填色面 |
| `dash` | 虛線（`1 3`） | 背後隱藏軌跡、光束、參考線 |
| `dot` / `dot m` / `dot off` | 亮 / 中 / 暗實心點 | 狀態點陣、刻度指示 |
| `ghost` | 漸層淡出倒影 | 透過 `HL.reflect()` 產生 |

---

## 2. 構想與轉製規範（Concept & Source Adoption）

### 2.1 一句話構想公式（一作品、一核心概念）
動手寫程式前，必須能用**一行字**說清楚三個要素：
> **作品名.** 實體物件是什麼（可放在桌上的具象物，不是流程圖或抽象方框）＋ 指標對它做什麼 ＋ 角落讀數顯示什麼 ＋ 導覽路徑停在哪裡。

### 2.2 六種經典互動原型參考

| 原型 | 指標行為 | 時鐘模型 | Intensity 滑桿驅動 |
| --- | --- | --- | --- |
| **連續場域（Field）** | 指標落點決定地平面座標，周邊依距離衰減抬升 | `spring` | 影響半徑（`radius`） |
| **多選一（One of many）** | 選取單一項目，鄰近項目依距離交錯退讓 | `tween` + 交錯延遲 | 交錯步距（`stagger`） |
| **雙軸展開與挑選（Scrub & Pick）** | X 軸控制展開間距，Y 軸挑選高亮層 | `spring` | 最大間距（`gap`） |
| **塗抹與餘暉（Paint & Decay）** | 指標經過即點亮，隨時間衰減回待機迴圈 | 衰減計時 | 餘暉時間（`afterglow`） |
| **時間緩動（Dilate Time）** | 背景持續運作，懸停時放慢速度便於觀察 | `spring` | 減速倍率（`rate`） |
| **推轉視角（Push Camera）** | 滑動或點擊旋轉物件／視角並吸附至刻度 | 阻尼 / `spring` | 滑行慣性或開合度 |

### 2.3 空狀態（Empty State）與既有 SVG 轉製（Source Adoption）
- **空狀態作品**：描繪「承載物裡空無一物」的物理器具（例如空篩網、空衣架、白紙上的放大鏡），而非表情符號；靜止構圖必須本身完整且具層次，讀數指向各部件並計數為零（如 `row 4 · 0`）。
- **既有 SVG 轉製**：
  1. 先執行 `node skills/hairline-create/read.mjs <file.svg>` 產生視覺參考圖與幾何測量卡。
  2. **嚴禁直接描邊或複製原始 `<path>` 座標**；必須抽取「物件身份、2–3 個決定性部件、關鍵比例」，以核心的圓角實體（`rings` / `prism`）重新建構立體物件，並去除純裝飾性的陰影、發光與雙外框。
  3. 若來源為他方商標／標誌，須將標誌本身建構成可互動的實體（而非貼在方塊上），並在交付時註明版權歸屬提醒。

### 2.4 弱概念退件標準
凡出現以下情況，應先修改概念再開發：靜止畫面無構圖（死板平鋪）、沒加文字就看不懂、塞入兩個以上獨立互動、指標沒有存在理由（和純動畫無異）、做成框線箭頭圖表、依賴顏色區分語意、在 `240px` 寬度下糊成一團。

---

## 3. 十條核心開發鐵律（10 Core Rules）

以下十條為硬性驗收門檻，違反任一條即視為未完成：

| 編號 | 名稱 | 核心原則 | 實作對齊做法 | 退件條件 |
| --- | --- | --- | --- | --- |
| **01** | `hit` | 命中區域不可隨動畫移動 | 以靜止姿態（rest）或目標值（`.t`）做命中判定，如 `unproj(C, sx, sy, 0)` 或靜態區帶 | 滑鼠停在移動邊緣時來回閃爍震盪；直接讀 `.x` 或 DOM `:hover` / `getBoundingClientRect` |
| **02** | `order` | 依距離交錯擴散 | `delay = \|i - a\| × step`（建議 30–60ms），從指標處向外波散 | 固定依陣列順序執行；全部同步僵硬啟動；延遲過長斷裂成排隊感 |
| **03** | `reach` | 邊界與幅度必須箝制 | 對抬升、傾斜與開合使用 `clamp` 並設衰減底限；`fit()` 須納入 `intensity = 1` 最極端姿態 | 滑桿推到底時零件爆框、穿插崩解或超出 `400 × 320` 畫布 |
| **04** | `accent` | 筆畫是唯一高亮 | 僅用 `sil` 切換為 `hi`（或點陣 `dot / dot m / dot off`）；全圖同時間只高亮一處焦點 | 自訂填色、發光、陰影；同時亮兩處；互動時靜止亮點未讓出焦點 |
| **05** | `rest` | 靜止姿態必須經設計 | 靜止即縮圖，必須帶有不均勻構圖（傾斜、波形、微展開）與一處起始亮點 | 靜止畫面平坦空洞、完全等距對齊、看不出作品主題 |
| **06** | `honesty` | 結構遮蔽誠實繪製 | 實體以底色實心填滿，嚴格由遠到近（`x + y` 遞增）繪製；虛線導軌畫在遮擋板後方 | 遠方邊線穿透前方實體；導軌疊在所屬實體表面；動態換序未重排 DOM 節點（`a.after(b)`） |
| **07** | `cost` | 離屏自動休眠、零空轉 | 所有動畫統一透過 `register(stage, tick)`；靜止時回傳 `false`；數值未變即略過重繪 | 自建 `setInterval`、`requestAnimationFrame` 或 CSS animation；非待機動畫卻恆回傳 `true` |
| **08** | `clock` | 雙時鐘分離 | 離散選項切換用 `tween`（700ms `(.32, .72, 0, 1)`）；連續指標追蹤用 `spring`（預設 `k:100, c:18, m:1`） | 用 tween 追隨滑鼠位置；用 spring 做離散項目切換；使用線性補間 |
| **09** | `radius` | 全圓角＋極簡線條層次 | 實體以雙圓角環凸包建構（`rings` + `prism`），**不畫垂直稜線**；外輪廓 `sil`、頂緣內縮單條 `lo` 折線 | 畫出 12 條邊的方盒或垂直轉角線；出現銳利直角；內線與外框同亮 |
| **10** | `quiet` | 圖面內不放任何文字 | 以幾何造型與點陣表達資訊；名稱與數值僅輸出至角落 `read.textContent`（數個字元，靜止為 `rest`） | SVG 內出現 `<text>`、路徑拼字、數字、箭頭或裝飾圖示（除非字形／標誌本身即立體主角） |

---

## 4. 畫布規格與程式碼介面規範（Code Contract）

### 4.1 固定畫布與攝影機
- **ViewBox**：一律 `400 × 320`，以 `fit(C, extremePoints, 200, 166)` 置中。
- **預設攝影機**：`Cam(45, 0.5, S)`（標準 2:1 等角視角），透過調整縮放 `S` 控制留白；除非「視角旋轉」本身是作品概念（如 `dial-louver`、`venetian-scroll`），否則不更改角度。
- **縮圖可讀性**：在 `240px` 寬度下輪廓必須清晰，零件數避免超過百個、單一零件避免小於 10 viewBox 單位。
- **程式碼精簡度**：單一作品建議控制在 **200 行以內**；超出通常代表混入了兩個概念。
- **禁止更動核心**：不得修改 `skills/hairline-create/kernel.js`、`bench.html` 或 `portfolio/kernel.js`。

### 4.2 作品模組標準簽章
每件作品撰寫為 `<name>.js`（或組裝為 `hairline/hairline-<name>.html`），末尾呼叫註冊函式：

```js
function mount({ stage, svg, read }, value) {
  const bag = HL.disposer();
  // 1. 建構幾何、註冊 register(stage, tick) 與 pointer(stage, handlers)
  // 2. 所有監聽與 SVG 清理都交給 bag.add(...)
  bag.add(() => svg.replaceChildren());

  return {
    set(nextValue) { /* 接收已透過 range 映射後的實體參數值（對應 key: "intensity"） */ },
    // 選填：若作品支援 3D 軌道旋轉，提供 setView / getView 讓同步腳本自動補上 azimuth / elevation 滑桿並雙向同步
    // setView(az, el) {},
    // getView() { return [az, el]; },
    // 選填：通用多維度接收介面，接收 controls 中除 intensity / azimuth / elevation 以外的所有自訂維度
    // setParam(key, value) {},
    // 選填：若作品具備連續掃描模式，提供 sweep(progress) 供作品集 play 按鈕驅動
    // sweep(progress) {},
    destroy: bag.dispose,
  };
}

hairline({
  name: "my-figure",          // 小寫英文與連字號
  means: "一句不超過 140 字元的英文描述，說明物件與互動。",
  rules: [1, 2, 4, 6, 8, 9],  // 最核心依賴的規則編號
  range: [0, 40, 90],         // 對應 intensity = 0 / 0.5 / 1 的單調數值
  // 選填：宣告此作品預覽下方的可調維度（不寫則自動推斷 intensity；有 setView 時自動補 azimuth / elevation）
  controls: [
    { key: "intensity", label: "stagger", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
    // { key: "snap", label: "snap", type: "toggle", default: true },
    // { key: "mode", label: "mode", type: "select", options: ["calm", "wave"], default: "wave" },
  ],
  tour: [[140, 140], [200, 170], [260, 200], null], // 3–6 個 viewBox 座標並以 null 結束回 rest
  mount,
});
```

### 4.3 多維度控制列宣告規格（`controls`）
每個作品皆可於程式碼宣告或於 `portfolio/catalog.js` 客製自己的可調維度，作品集引擎會自動渲染於該作品預覽正下方：

| `type` | 必填欄位 | 選填欄位 | 渲染樣式 |
| --- | --- | --- | --- |
| `"range"` | `key`, `label`, `min`, `max`, `step`, `default` | `unit`, `unitSpace`, `scale` | 單色細線滑桿＋等寬即時讀數 |
| `"toggle"` | `key`, `label`, `default`（布林） | — | `on` / `off` 切換鈕 |
| `"select"` | `key`, `label`, `options`（字串陣列）, `default` | — | 分段選項按鈕組 |

**內建鍵名分派規則**：
- `key: "intensity"`：經由作品 `range` 映射後呼叫 `handle.set(mappedValue)`，並與頂部全域 `intensity` 主控滑桿連動。
- `key: "azimuth"` / `"elevation"`：呼叫 `handle.setView(az, el)`；若作品支援點擊畫布旋轉且提供 `getView()`，點擊旋轉後會自動反向更新下方滑桿。
- 其他自訂 `key`：直接呼叫 `handle.setParam(key, value)`，新增任意維度都不需修改 `portfolio/app.js`。

> **重要**：`mount` 內部不可在函式外部保留可變狀態，確保同一頁同時掛載多個作品或反覆 `destroy()` / 重掛載時完全無副作用。

---

## 5. 驗證與視覺檢核流程（Validation & Visual QA）

### 5.1 單作品建置與自動化驗證
在作品開發階段，使用 `skills/hairline-create/` 提供的工具鏈檢驗：

```bash
# 1. 組裝獨立單頁 HTML
node skills/hairline-create/build.mjs hairline/<name>.js hairline/hairline-<name>.html

# 2. 靜態規則檢查（未通過前不得交付）
node skills/hairline-create/validate.mjs hairline/hairline-<name>.html

# 3. 八宮格視覺快照與自動邊界／閃爍／讀數／Console 檢查（需本機 Chrome / Playwright）
node skills/hairline-create/look.mjs hairline/<name>.js --answer x,y,z --edge x,y,z
```

### 5.2 八種標準檢視狀態（`look.md`）
| 畫面 | 檢核重點 |
| --- | --- |
| `rest` / `answer` | 靜止構圖完整、互動後焦點轉移明確且讀數正確 |
| `small` / `small-answer`（`?w=240`） | 縮至 `240px` 仍一眼辨識物件特徵部件 |
| `low` / `high`（`?intensity=0` 與 `1`） | 滑桿兩端配合邊緣指標不爆框、不崩解 |
| `light` / `dark`（`?theme=light` 與 `dark`） | 雙主題下皆無消失線段或錯色殘留 |

### 5.3 14 項人工目視驗收清單（全數須為 Yes）
1. `240px` 縮圖下可直接辨識核心部件輪廓。
2. 靜止姿態具設計感與單一起始亮點（Rule 05）。
3. 互動具距離衰減或波散延遲，非全體同步或單點僵動（Rule 02、03）。
4. 指標靜置於移動邊緣時畫面能完全收斂不閃爍（Rule 01）。
5. 外輪廓清晰、內部折線柔和、無垂直稜線與銳角（Rule 09）。
6. 遠處線段與導軌皆被前方實體正確遮蔽（Rule 06）。
7. 全畫面同時僅有一處高亮（Rule 04）。
8. 讀數簡潔命名當前部位，離手回 `rest`（Rule 10）。
9. 全強度範圍內所有幾何與線寬均留在 `400 × 320` 框內（Rule 03）。
10. 淺色與深色主題皆對比清晰。
11. 圖面內無文字、數字、箭頭與多餘圖示（Rule 10）。
12. Console 無任何 error / warning，畫面無錯誤提示。
13. （僅空狀態）無需讀數即可一眼看出「缺少內容」。
14. （僅 SVG 轉製）與原圖並排仍保有辨識度與核心比例。

---

## 6. 併入作品集前端與長期維護流程（Portfolio Alignment）

本專案採用「**單一來源（`hairline/`）→ 自動同步腳本（`scripts/sync-figures.mjs`）→ 唯一文案設定檔（`portfolio/catalog.js`）＋ 自動更新文件（`README.md`）**」的四層維護架構，避免程式碼、前台與文件脫節：

### 6.1 新增與維護指令一覽
```bash
# 1. 快速建立符合規範的新作品樣板（可選）
node scripts/sync-figures.mjs --scaffold my-figure

# 2. 建置並驗證單作品（於 hairline/ 產出可獨立開啟的 HTML）
node skills/hairline-create/build.mjs hairline/my-figure.js hairline/hairline-my-figure.html
node skills/hairline-create/validate.mjs hairline/hairline-my-figure.html

# 3. 一鍵同步前端 bundle、catalog.js 與 README.md 作品總覽表
node scripts/sync-figures.mjs

# 4. 檢查所有產出與文件是否已同步（未同步會回傳非 0 exit code，適合提交前檢查）
node scripts/sync-figures.mjs --check
```

### 6.2 各層檔案的維護權責
| 檔案 | 維護方式 | 說明 |
| --- | --- | --- |
| `hairline/*.html`（或 `.js`） | 手動創作／更新 | 作品原始單一來源，保持可獨立開啟 |
| `portfolio/catalog.js` | **唯一手動編輯設定檔** | 管理順序、標題、`Higher intensity` 文案、參數單位、`controls` 維度覆寫與 `hidden` |
| `portfolio/kernel.js` / `figures.bundle.js` | **自動產出（勿手改）** | 由 `sync-figures.mjs` 自動重建，含單檔複製範本 |
| `README.md` 作品總覽表 | **自動同步（勿手改標記區）** | `<!-- FIGURES:START -->` 至 `<!-- FIGURES:END -->` 之間由腳本自動刷新 |
| `docs/theme-dev-spec.md` | 規範版本異動時更新 | 設計語言、十條鐵律與介面契約基準 |

### 6.3 前台回歸確認
1. 執行 `node scripts/sync-figures.mjs --check` 與 `node --check portfolio/kernel.js portfolio/figures.bundle.js portfolio/catalog.js portfolio/app.js`。
2. 開啟 `index.html` 確認：Header 僅顯示 `Portfolio`、每件作品預覽下方皆正確渲染專屬可調維度與 `reset`、3D 旋轉作品點擊畫布能雙向同步 `azimuth` 滑桿、全域 `intensity` / `tour` / `theme` / 單作品 `play` / `copy file` / `standalone ↗` 皆運作正常。

---

## 7. 常見誤區速查（Anti-Patterns）

| 若發現自己正在做這件事 | 請改為這樣做 |
| --- | --- |
| 在 SVG 裡加文字、數字或標籤 | 用幾何特徵或點陣表達（Rule 10）；文字一律送到 `read.textContent` |
| 想用彩色、漸層填色或陰影凸顯焦點 | 將單一目標的外框從 `sil` 切換為 `hi`（Rule 04） |
| 自己寫 `setTimeout` / `requestAnimationFrame` / CSS animation | 改用 `register(stage, tick)` 搭配 `spring` 或 `tween`（Rule 07、08） |
| 用畫面當前座標做滑鼠命中判定 | 改以靜止姿態（rest）或目標值 `.t` 判定（Rule 01） |
| 畫 12 條邊的方塊或補垂直稜線 | 改用 `rings` + `prism` 產出圓角外輪廓與單條頂部折線（Rule 09） |
| 為了省事把靜止狀態設成平坦或空白 | 精心設計靜止構圖與起始亮點，把它當成縮圖看待（Rule 05） |
| 直接修改 `kernel.js` 或 `bench.html` 來遷就作品 | 修正作品本身，核心與測試台保持唯讀 |
| `tour` 機械式依序拜訪每一個零件 | 精選 3–4 個能展示不同反應的停靠點後以 `null` 歸位 |
| 直接修改 `portfolio/figures.bundle.js` | 改原始 `hairline/*.html` 後重新執行 `node scripts/sync-figures.mjs` |
