import argparse
import json
import math
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    f0 = float(cfg.get("freq_hz", 5))
    h3 = float(cfg.get("harmonic_amp", 0.35))
    damp = float(cfg.get("damping", 0.8))
    win = cfg.get("window_type", "hann")

    n_pts = 200
    duration = 1.0
    points = []
    values = []

    for i in range(n_pts):
        t = (i / (n_pts - 1)) * duration
        w = 0.5 * (1.0 - math.cos(2.0 * math.pi * i / (n_pts - 1))) if win == "hann" else 1.0
        y = w * math.exp(-damp * t) * (math.sin(2.0 * math.pi * f0 * t) + h3 * math.sin(2.0 * math.pi * 3 * f0 * t))
        points.append({"x": round(t, 4), "y": round(y, 5)})
        values.append(y)

    rms = math.sqrt(sum(v * v for v in values) / len(values))
    peak = max(abs(v) for v in values)

    chart = {
        "xLabel": "Time (s)",
        "yLabel": "Amplitude",
        "series": [{"name": f"{f0} Hz + 3rd Harmonic ({win})", "color": "#4ec9b0", "points": points}],
    }
    stats = {
        "columns": ["Metric", "Value"],
        "rows": [
            ["Fundamental Frequency", f"{f0} Hz"],
            ["Window", win],
            ["Damping Factor", damp],
            ["Peak Amplitude", round(peak, 4)],
            ["RMS Amplitude", round(rms, 4)],
        ],
    }

    (out_dir / "waveform.json").write_text(json.dumps(chart), encoding="utf-8")
    (out_dir / "stats.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(f"[SignalBenchmark] Generated {n_pts} samples (RMS={rms:.4f}, Peak={peak:.4f})")


if __name__ == "__main__":
    main()
