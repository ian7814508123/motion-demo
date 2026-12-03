# Figures Portfolio

極簡單色互動式等角線稿作品集前端，將 `hairline/` 內的創作整合於同一頁中即時互動預覽，每件作品預覽下方皆獨立呈現其專屬可調維度，並透過自動化腳本維持程式碼、設定檔與維護文件完全對齊。

> 完整設計系統、十條核心鐵律、多維度介面契約與視覺驗收清單，請參閱 [docs/theme-dev-spec.md](./docs/theme-dev-spec.md)。

## 目前收錄作品與可調維度

<!-- FIGURES:START -->
<!-- 由 `node scripts/sync-figures.mjs` 自動產生，請勿手動編輯此區塊 -->
| 作品 | 可調維度（預覽下方） | 主參數 (`0 / 0.5 / 1`) | 來源檔案 |
| --- | --- | --- | --- |
| **Firecrawl Reader** (`firecrawl-reader`) | `fly` | `fly` (400 ms / 700 ms / 1000 ms) | `hairline/hairline-firecrawl-reader-plus.html` |
| **Louver Track** (`louver-track`) | `stagger` | `stagger` (0 ms / 42 ms / 95 ms) | `hairline/hairline-louver-track.html` |
| **Shutter Toggle** (`shutter-toggle`) | `stagger` | `stagger` (0 ms / 42 ms / 95 ms) | `hairline/hairline-shutter-toggle.html` |
| **Token Rack** (`token-rack`) | `stagger` | `stagger` (0 ms / 35 ms / 75 ms) | `hairline/hairline-token-rack.html` |
| **Dial Louver** (`dial-louver`) | `opening`、`azimuth`、`elevation` | `opening` (42% / 82% / 100%) | `hairline/hairline-orbit-viewer.html` |
| **Venetian Scroll** (`venetian-scroll`) | `gather`、`azimuth`、`elevation` | `gather` (30% / 72% / 100%) | `hairline/hairline-orbit-viewer.html` |
| **Pin Matrix** (`pin-matrix`) | `density` | `density` (5 / 9 / 13) | `hairline/hairline-pin-matrix.html` |
| **Pin Matrix Plot** (`pin-matrix-plot`) | `density`、`dimension`、`preset`、`f =` | `density` (5 / 9 / 13) | `hairline/hairline-pin-matrix-plot.html` |
<!-- FIGURES:END -->

## 目錄與維護權責

| 路徑 | 維護方式 | 用途 |
| --- | --- | --- |
| `index.html` | 固定主頁 | 作品集入口（支援直接雙擊 `file://` 開啟或靜態部署） |
| `hairline/` | 手動新增／修改 | 原始 `{創作}.html` 與 `.js` 單一來源（保持原貌可獨立開啟） |
| `portfolio/catalog.js` | **唯一手動維護設定檔** | 調整顯示順序、標題、文案、參數單位、`controls` 可調維度與 `hidden` |
| `portfolio/kernel.js`、`portfolio/figures.bundle.js` | **自動產出（勿手改）** | 由同步腳本自動萃取與封裝，內含 `copy file` 單檔範本 |
| `portfolio/app.js`、`portfolio/styles.css` | 作品集框架 | 動態渲染作品卡片、下方專屬多維度控制列、參數表與主題切換 |
| `scripts/sync-figures.mjs` | 自動化維護工具 | 同步作品、自動偵測維度、更新本文件總覽表、建立樣板與狀態檢查 |
| `docs/theme-dev-spec.md` | 開發規範基準 | 對齊 `skills/` 的設計系統、十條鐵律與驗收標準 |

## 維護工作流（指令速查）

### 1. 新增作品
```bash
# （選填）建立符合規範的新作品起手樣板 hairline/<slug>.js
node scripts/sync-figures.mjs --scaffold my-figure

# 建置與靜態規則檢查
node skills/hairline-create/build.mjs hairline/my-figure.js hairline/hairline-my-figure.html
node skills/hairline-create/validate.mjs hairline/hairline-my-figure.html

# 一鍵同步至作品集前端、catalog.js 與本文件作品總覽表
node scripts/sync-figures.mjs
```
同步後，新作品與系統自動偵測到的可調維度（`intensity`、具 `setView` 時自動補上 `azimuth` / `elevation`，或作品宣告的自訂 `controls`）會立即出現在 `index.html` 與 `portfolio/catalog.js` 中，只需視需求微調 `portfolio/catalog.js` 的文案與排序即可。

### 2. 修改既有作品或客製可調維度
- 修改 `hairline/{創作}.html` 後，執行 `node scripts/sync-figures.mjs` 即可同步更新前台、複製原檔範本與本文件總覽表。
- 若想為作品調整或新增預覽下方的維度（支援 `range` 滑桿、`toggle` 開關、`select` 分段選擇），可直接於作品宣告或 `portfolio/catalog.js` 的 `controls` 陣列中編輯，並在 `mount()` 回傳 `setParam(key, value)` 接收數值，無需修改 `portfolio/app.js`。

### 3. 提交前同步狀態檢查
```bash
node scripts/sync-figures.mjs --check
```
若 `portfolio/kernel.js`、`portfolio/figures.bundle.js`、`portfolio/catalog.js` 或 `README.md` 任一項目與 `hairline/` 不一致，會回傳非 0 狀態碼並列出待同步檔案。

## 預覽與操作

- **直接開啟**：在檔案總管雙擊 `index.html` 即可瀏覽（無 CORS 限制，且支援離線複製作品 HTML）。
- **每件作品專屬工具列**：`play / stop`（單獨導覽）、`copy file`（一鍵複製完整可執行的單作品 HTML）、`standalone ↗`（新分頁開啟原檔）；預覽下方提供該作品專屬的可調維度與 `reset`。
- **頂部全域控制列**：`intensity`（同步連動全部作品的主強度維度）、`tour`（全體導覽）、`light / dark`（主題切換）。
- **網址參數**：`?theme=dark` / `?theme=light`、`?intensity=0.8`、`?tour=1`。
