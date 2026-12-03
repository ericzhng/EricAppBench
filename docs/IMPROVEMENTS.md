# AppBench — Bug Tracker & Improvement Roadmap

This document tracks identified bugs, imperfections, and future improvement ideas for AppBench.

---

## High-Impact Bugs & Imperfections

- [x] **Theme CSS variables in components**: Replace hardcoded dark-mode hex colors (`#ffffff`, `#181818`, `#252526`, `#1e1e1e`, `#3c3c3c`, `#cccccc`) in `ResultsPanel.tsx`, `ManifestEditorPanel.tsx`, `PluginPanel.tsx`, `AddAppModal.tsx`, `KnowledgePanel.tsx`, and `index.html` with theme CSS variables so Light Modern and Light+ render cleanly.
- [x] **Number input clearing behavior**: Allow clearing `type="number"` inputs in `PluginPanel.tsx` without forcing `0` on every keystroke.
- [x] **SVG Chart precision & large-array safety**: Format chart axis ticks dynamically based on data span (avoid `0.0` for small ranges) and avoid `Math.min(...xs)` / `Math.max(...xs)` stack overflow on large point arrays.
- [x] **Windows process-tree cleanup on timeout**: Kill the full process tree (`taskkill /pid <pid> /T /F` on Windows, process group kill on POSIX) when `timeoutSec` expires so child processes (Python/C++/MATLAB) are not orphaned.
- [x] **Path boundary & conflict checks**: Validate that `knowledge.file`, `execution.workingDir`, and `postprocessing.outputs[].file` stay within `appDir` / `outputDir`, and return `409 Conflict` in `POST /api/apps` if an app ID already exists.
- [x] **Output WebSocket reconnect & knowledge cache invalidation**: Automatically reconnect the `/ws?channel=output` WebSocket if the backend restarts, and invalidate `knowledgeCache` on refresh or manifest save.
- [x] **App-scoped workspace tabs & simplified chrome**: Remove unused titlebar run controls and left-panel buttons (`Hub Guide`, `Add New App`, `Terminal`, `Refresh`), and add an app switcher bar so each app's inner tabs are isolated and preserved when switching.
- [x] **Markdown HTML sanitization**: Sanitize `marked.parse(...)` output before rendering via `dangerouslySetInnerHTML`.
- [x] **Shell argument quoting**: Avoid `shell: true` injection/quoting issues when interpolating `{{params.<key>}}` or paths with spaces.

---

## Improvement Ideas

### Execution & Run Management
- [x] **Stop / Cancel Running Job**: Track active runs on the server (`POST /api/apps/:id/cancel`) and show a **Stop** button in `PluginPanel.tsx` while running.
- [x] **Async Run Lifecycle (202 Accepted)**: Return `{ runId }` immediately from `POST /api/apps/:id/run` and stream completion/artifacts over WebSocket.
- [x] **Run History & Comparison Browser**: Add `GET /api/apps/:id/runs` and `GET /api/apps/:id/runs/:runId` to list/load past runs from `.runs/` and compare two runs side-by-side in `ResultsPanel.tsx`.

### UI Controls & Manifest Editor
- [x] **Implement Unused Schema Features (`group`, `required`, `visibleWhen`)**: Support collapsible parameter groups (`group`), required-field validation (`required`), and conditional visibility (`visibleWhen`) in `PluginPanel.tsx`.
- [x] **File Picker / Path Autocomplete**: Add a server-backed file picker modal (`GET /api/fs/list` + `FilePickerModal`) for `type: "file"` controls.
- [x] **Persist Parameter Presets**: Save `paramsState` per app and named presets per plugin in `localStorage`.
- [x] **Live JSON Schema Validation**: Validate `appbench.json` edits live in `ManifestEditorPanel.tsx` against `appbench.schema.json` rules before saving.

### Visualization & Terminal
- [x] **Interactive Charts & Export**: Add hover crosshairs/readouts on `SvgChart` and **Export CSV / PNG** buttons on chart and table cards in `ResultsPanel.tsx`.
- [x] **Native PTY Terminal (`node-pty`)**: Replace the line-buffered stdio pipe in `server/index.ts` and `BottomPanel.tsx` with `node-pty`, auto-discover system shells (`PowerShell`, `cmd`, `Git Bash`, `WSL`, `bash`/`zsh`), and forward `FitAddon` resize events (`cols`, `rows`).
- [x] **Draggable & Reorderable Middle Tabs**: Support drag-and-drop reordering for both the top-level app switcher tabs and the second-layer inner tabs.
