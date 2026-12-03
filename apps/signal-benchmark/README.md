# Signal & Harmonic Analyzer

This example tool demonstrates how easy it is to wire up custom sliders, dropdowns, and numeric controls to a Python (or C++/MATLAB) backend and visualize the resulting waveform in AppBench's Results panel.

To replace the backend with a **C++ binary** or **MATLAB script**, simply update the `"execution"` block in `appbench.json`:

```json
"execution": {
  "language": "cpp",
  "command": "./build/signal_solver",
  "args": ["{{configFile}}", "{{outputDir}}"]
}
```
