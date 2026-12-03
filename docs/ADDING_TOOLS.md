# AppBench — Adding Tools, Apps & Custom UI Controls

AppBench is a cross-platform, VS Code-style engineering & analysis hub. Every tool or application in the left Explorer tree is defined by a single declarative JSON file: `apps/<app-id>/appbench.json`.

---

## 1. Directory Rule

Create a folder under `apps/` with a kebab-case ID:

```text
apps/
└── my-tool/
    ├── appbench.json      # Required: App manifest, UI plugins, execution & postprocessing
    ├── README.md          # Optional: Knowledge page shown in the middle pane
    └── ...                # Your Python, C++, MATLAB, Julia, or CLI scripts/binaries
```

AppBench automatically discovers every valid `apps/*/appbench.json` on startup (and when you click **Refresh** in the Explorer).

---

## 2. Manifest Structure (`appbench.json`)

```json
{
  "$schema": "../../schemas/appbench.schema.json",
  "id": "my-tool",
  "name": "My Analysis Tool",
  "version": "1.0.0",
  "category": "Simulation",
  "icon": "cpu",
  "knowledge": {
    "title": "My Tool Documentation",
    "file": "README.md"
  },
  "plugins": [
    {
      "id": "model-inputs",
      "name": "Model Inputs",
      "description": "Primary physical & numerical parameters",
      "controls": [
        { "id": "gain", "label": "Gain", "type": "slider", "default": 1.5, "min": 0, "max": 10, "step": 0.1 },
        { "id": "mode", "label": "Solver Mode", "type": "select", "default": "fast", "options": [
          { "label": "Fast Explicit", "value": "fast" },
          { "label": "High-Accuracy Implicit", "value": "implicit" }
        ]}
      ]
    }
  ],
  "execution": {
    "language": "python",
    "command": "python",
    "args": ["solve.py", "--config", "{{configFile}}", "--output", "{{outputDir}}"],
    "workingDir": "."
  },
  "postprocessing": {
    "command": "python",
    "args": ["post.py", "--dir", "{{outputDir}}"],
    "outputs": [
      { "type": "chart", "title": "Response Curve", "file": "curve.json" },
      { "type": "table", "title": "Summary", "file": "summary.json" },
      { "type": "markdown", "title": "Report", "file": "report.md" }
    ]
  }
}
```

---

## 3. Supported UI Control Types

Inside any plugin's `"controls"` array, you can add or customize UI controls without writing frontend code:

| `type` | Description | Extra Properties |
| :--- | :--- | :--- |
| `text` | Single-line text input | `placeholder`, `default`, `unit` |
| `textarea` | Multi-line text / script / JSON | `placeholder`, `default` |
| `number` | Numeric input | `min`, `max`, `step`, `unit` |
| `slider` | Interactive range slider + readout | `min`, `max`, `step`, `unit` |
| `select` | Dropdown menu | `options: [{ label, value }]` |
| `checkbox` | Boolean toggle switch | `default: true \| false` |
| `color` | Color picker | `default: "#3b82f6"` |
| `file` | File / path input | `placeholder` |
| `section` | Visual section header / divider | `label`, `description` |

All control values are collected into a single JSON object (`params.json`) organized both flat by `control.id` and nested by `plugin.id -> control.id`.

---

## 4. Hooking Up Any Language

AppBench executes your tool via `execution.command` and `execution.args`. Available template variables:

- `{{configFile}}` — Absolute path to the generated `params.json` for this run.
- `{{outputDir}}` — Absolute path to a unique run output directory.
- `{{appDir}}` — Absolute path to `apps/<app-id>/`.
- `{{params.<id>}}` — Direct value of any control by its `id`.

### Examples by Language

- **Python**: `"command": "python", "args": ["run.py", "--config", "{{configFile}}", "--out", "{{outputDir}}"]`
- **C++ (Compiled Binary)**: `"command": "./build/solver", "args": ["{{configFile}}", "{{outputDir}}"]` (or `"build/solver.exe"` on Windows)
- **MATLAB (Batch Mode)**: `"command": "matlab", "args": ["-batch", "run_analysis('{{configFile}}', '{{outputDir}}')"]`
- **Julia**: `"command": "julia", "args": ["sim.jl", "{{configFile}}", "{{outputDir}}"]`

---

## 5. Postprocessing Output Formats

- **`chart`** (`*.json`): `{ "xLabel": "Time (s)", "yLabel": "Alt (km)", "series": [{ "name": "Orbit", "color": "#38bdf8", "points": [{ "x": 0, "y": 500 }] }] }`
- **`table`** (`*.json`): `{ "columns": ["Metric", "Value"], "rows": [["Apogee", "512.4 km"]] }`
- **`markdown`** (`*.md`): Standard Markdown rendered in the Results panel.
- **`image`** (`*.png` / `*.svg`): Rendered directly as an image.
- **`json`** (`*.json`): Pretty-printed JSON inspector.
