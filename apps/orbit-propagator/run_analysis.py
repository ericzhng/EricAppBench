import argparse
import json
import math
from pathlib import Path

MU_EARTH = 398600.4418  # km^3 / s^2
R_EARTH = 6378.137    # km


def solve_kepler(mean_anomaly: float, ecc: float, tol: float = 1e-10) -> float:
    E = mean_anomaly
    for _ in range(50):
        f = E - ecc * math.sin(E) - mean_anomaly
        fp = 1.0 - ecc * math.cos(E)
        delta = f / fp
        E -= delta
        if abs(delta) < tol:
            break
    return E


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    sat_name = cfg.get("spacecraft_name", "Sat-Alpha")
    sma = float(cfg.get("sma_km", 6878.137))
    ecc = float(cfg.get("eccentricity", 0.015))
    inc_deg = float(cfg.get("inclination_deg", 51.6))
    force_model = cfg.get("force_model", "J2")
    duration_h = float(cfg.get("duration_hours", 3.0))
    step_s = float(cfg.get("step_sec", 60.0))

    n = math.sqrt(MU_EARTH / (sma ** 3))  # rad/s
    period_s = 2.0 * math.pi / n
    total_s = duration_h * 3600.0

    print(f"[OrbitPropagator] Spacecraft: {sat_name}")
    print(f"[OrbitPropagator] a={sma:.3f} km, e={ecc:.4f}, i={inc_deg:.2f} deg, model={force_model}")
    print(f"[OrbitPropagator] Orbital Period: {period_s / 60.0:.2f} min")

    samples = []
    t = 0.0
    while t <= total_s + 1e-6:
        M = (n * t) % (2.0 * math.pi)
        E = solve_kepler(M, ecc)
        r = sma * (1.0 - ecc * math.cos(E))
        if force_model == "J2":
            # Small illustrative J2 oblateness altitude oscillation
            r += -5.4 * (math.sin(math.radians(inc_deg)) ** 2) * math.cos(2.0 * E)
        alt = r - R_EARTH
        vel = math.sqrt(max(0.0, MU_EARTH * (2.0 / r - 1.0 / sma)))
        samples.append({"t_min": round(t / 60.0, 3), "alt_km": round(alt, 4), "vel_kms": round(vel, 5)})
        t += step_s

    raw_out = {
        "spacecraft": sat_name,
        "sma_km": sma,
        "eccentricity": ecc,
        "inclination_deg": inc_deg,
        "force_model": force_model,
        "period_min": round(period_s / 60.0, 3),
        "plot_color": cfg.get("plot_color", "#38bdf8"),
        "compute_velocity": bool(cfg.get("compute_velocity", True)),
        "samples": samples,
    }
    (out_dir / "trajectory.json").write_text(json.dumps(raw_out, indent=2), encoding="utf-8")
    print(f"[OrbitPropagator] Wrote {len(samples)} trajectory points to trajectory.json")


if __name__ == "__main__":
    main()
