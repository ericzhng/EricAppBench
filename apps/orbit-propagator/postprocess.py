import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True)
    args = parser.parse_args()

    out_dir = Path(args.dir)
    traj = json.loads((out_dir / "trajectory.json").read_text(encoding="utf-8"))
    samples = traj["samples"]

    alts = [s["alt_km"] for s in samples]
    vels = [s["vel_kms"] for s in samples]
    perigee = min(alts)
    apogee = max(alts)

    chart = {
        "xLabel": "Mission Elapsed Time (min)",
        "yLabel": "Altitude (km)",
        "series": [
            {
                "name": f"{traj['spacecraft']} Altitude (km)",
                "color": traj.get("plot_color", "#38bdf8"),
                "points": [{"x": s["t_min"], "y": s["alt_km"]} for s in samples],
            }
        ],
    }
    (out_dir / "altitude_chart.json").write_text(json.dumps(chart), encoding="utf-8")

    summary = {
        "columns": ["Metric", "Value", "Units"],
        "rows": [
            ["Spacecraft", traj["spacecraft"], "-"],
            ["Force Model", traj["force_model"], "-"],
            ["Orbital Period", traj["period_min"], "min"],
            ["Perigee Altitude", round(perigee, 2), "km"],
            ["Apogee Altitude", round(apogee, 2), "km"],
            ["Max Velocity", round(max(vels), 4), "km/s"],
            ["Min Velocity", round(min(vels), 4), "km/s"],
            ["Samples Computed", len(samples), "pts"],
        ],
    }
    (out_dir / "summary_table.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    report = (
        f"# Flight Dynamics Report: {traj['spacecraft']}\n\n"
        f"- **Force Model**: `{traj['force_model']}`\n"
        f"- **Semi-Major Axis**: `{traj['sma_km']} km`\n"
        f"- **Eccentricity**: `{traj['eccentricity']}`\n"
        f"- **Inclination**: `{traj['inclination_deg']} deg`\n"
        f"- **Altitude Range**: `{perigee:.2f} km` to `{apogee:.2f} km`\n"
    )
    (out_dir / "report.md").write_text(report, encoding="utf-8")
    print("[Postprocess] Generated altitude_chart.json, summary_table.json, and report.md")


if __name__ == "__main__":
    main()
