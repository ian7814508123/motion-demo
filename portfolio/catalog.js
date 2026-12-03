/**
 * Portfolio 作品集設定清單（唯一需要手動維護的文案、維度與排序設定檔）
 *
 * 新增／更新作品流程：
 *   1. 將新的 {創作}.html（或獨立 .js）放入 hairline/ 資料夾
 *   2. 執行 `node scripts/sync-figures.mjs`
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
window.HAIRLINE_CATALOG = [
  {
    "name": "firecrawl-reader",
    "title": "Firecrawl Reader",
    "higherIntensity": "Each peeled strip takes longer to fly and settle onto the markdown sheet.",
    "description": "A cursor reads down a standing browser page. Every heading, line, list item, and image it passes peels off like tape, twists flat, and lands in order on a growing sheet.",
    "parameter": "fly",
    "unit": "ms",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-firecrawl-reader-plus.html",
    "controls": [
      {
        "key": "intensity",
        "label": "fly",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      }
    ]
  },
  {
    "name": "louver-track",
    "title": "Louver Track",
    "higherIntensity": "The wave stagger stretches longer from fin to fin along the sill.",
    "description": "Ten vertical architectural sunshade fins along a reading sill. Read fins swing open to reveal the dashed progress rail behind, while unread fins stay tightly shut.",
    "parameter": "stagger",
    "unit": "ms",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-louver-track.html",
    "controls": [
      {
        "key": "intensity",
        "label": "stagger",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      }
    ]
  },
  {
    "name": "shutter-toggle",
    "title": "Shutter Toggle",
    "higherIntensity": "The shutter wave ripples more slowly across the seven slats.",
    "description": "Seven vertical shutters over a sunbeam grille with a front mechanical toggle slider. Hovering the left half opens the slats to light; hovering the right half shuts them tight to dark.",
    "parameter": "stagger",
    "unit": "ms",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-shutter-toggle.html",
    "controls": [
      {
        "key": "intensity",
        "label": "stagger",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      }
    ]
  },
  {
    "name": "token-rack",
    "title": "Token Rack",
    "higherIntensity": "The neighbouring tokens react with a wider stagger delay.",
    "description": "A row of seven request tokens meets a ratchet gate. The token under the pointer lifts and advances while its neighbours lean aside to make room.",
    "parameter": "stagger",
    "unit": "ms",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-token-rack.html",
    "controls": [
      {
        "key": "intensity",
        "label": "stagger",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      }
    ]
  },
  {
    "name": "dial-louver",
    "title": "Dial Louver",
    "higherIntensity": "The paired bi-fold shutters open wider across the curved bay sill.",
    "description": "Two hinged architectural bi-fold louver shutters gliding along a curved bay-window sill with an illuminance dot scale. Scrub to open or seal the sunbeams; click left or right to orbit.",
    "parameter": "opening",
    "unit": "%",
    "unitSpace": false,
    "scale": 100,
    "orbitable": true,
    "sourceFile": "hairline/hairline-orbit-viewer.html",
    "controls": [
      {
        "key": "intensity",
        "label": "opening",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      },
      {
        "key": "azimuth",
        "label": "azimuth",
        "type": "range",
        "min": -180,
        "max": 180,
        "step": 1,
        "default": 45,
        "unit": "°",
        "unitSpace": false
      },
      {
        "key": "elevation",
        "label": "elevation",
        "type": "range",
        "min": 12,
        "max": 60,
        "step": 1,
        "default": 30,
        "unit": "°",
        "unitSpace": false
      }
    ]
  },
  {
    "name": "venetian-scroll",
    "title": "Venetian Scroll",
    "higherIntensity": "The slats gather tighter toward the headrail with stronger wave tilt.",
    "description": "An upright horizontal Venetian blind with twin drop cords and a dashed progress track behind the slats. Scrub vertically to gather slats above the bookmark; click left or right to orbit.",
    "parameter": "gather",
    "unit": "%",
    "unitSpace": false,
    "scale": 100,
    "orbitable": true,
    "sourceFile": "hairline/hairline-orbit-viewer.html",
    "controls": [
      {
        "key": "intensity",
        "label": "gather",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0.5
      },
      {
        "key": "azimuth",
        "label": "azimuth",
        "type": "range",
        "min": -180,
        "max": 180,
        "step": 1,
        "default": 45,
        "unit": "°",
        "unitSpace": false
      },
      {
        "key": "elevation",
        "label": "elevation",
        "type": "range",
        "min": 12,
        "max": 60,
        "step": 1,
        "default": 30,
        "unit": "°",
        "unitSpace": false
      }
    ]
  },
  {
    "name": "pin-matrix",
    "title": "Pin Matrix",
    "higherIntensity": "Packs more pins into the fixed isometric bed, stepping cleanly from 5×5 to 13×13.",
    "description": "An N×N pin-art bed rises into a topographic dome under the pointer while the slider sets matrix density.",
    "parameter": "density",
    "unit": "",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-pin-matrix.html",
    "controls": [
      {
        "key": "intensity",
        "label": "density",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.125,
        "default": 0.5
      }
    ]
  },
  {
    "name": "pin-matrix-plot",
    "title": "Pin Matrix Plot",
    "higherIntensity": "Increases voxel lattice resolution from 5 to 13 steps per axis across 1D, 2D, and 3D space.",
    "description": "A monochrome 1D/2D/3D voxel space plotter with dynamic quadrant planes, AST formula dimension validation, drag-orbit in 3D, and harmonic wave play mode.",
    "parameter": "density",
    "unit": "",
    "unitSpace": true,
    "sourceFile": "hairline/hairline-pin-matrix-plot.html",
    "controls": [
      {
        "key": "intensity",
        "label": "density",
        "type": "range",
        "min": 0,
        "max": 1,
        "step": 0.125,
        "default": 0.5
      },
      {
        "key": "dim",
        "label": "dimension",
        "type": "stepper",
        "min": 1,
        "max": 3,
        "step": 1,
        "default": 3,
        "labels": {
          "1": "1D (X)",
          "2": "2D (X,Y)",
          "3": "3D (X,Y,Z)"
        }
      },
      {
        "key": "preset",
        "label": "preset",
        "type": "select",
        "options": [
          "1d-wave",
          "2d-circle",
          "2d-sine",
          "3d-sphere",
          "3d-torus",
          "3d-ripple",
          "3d-saddle"
        ],
        "default": "3d-sphere"
      },
      {
        "key": "formula",
        "label": "f =",
        "type": "text",
        "default": "x^2 + y^2 + z^2 = 0.62",
        "placeholder": "x^2 + y^2 + z^2 = 0.62"
      }
    ]
  }
];
