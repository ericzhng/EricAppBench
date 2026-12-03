# Orbit Propagator (GMAT-Style Mission Tool)

Welcome to the **Orbit Propagator** knowledge page. This tool demonstrates how AppBench mirrors GMAT's tree-based mission configuration workflow:

1. **Spacecraft & Initial Orbit**: Configure classical Keplerian elements ($a, e, i$) and force model (`kepler` vs `J2`).
2. **Propagator & Solver**: Set propagation duration, integration step size, and postprocessing plot options.
3. **Run & Postprocess**: Executes `run_analysis.py` to propagate the state vector, followed by `postprocess.py` to generate interactive altitude charts, summary tables, and a flight dynamics report.

## Physics Model

- Standard gravitational parameter of Earth: $\mu = 398600.4418\text{ km}^3/\text{s}^2$
- Mean Earth equatorial radius: $R_E = 6378.137\text{ km}$
- Orbital period:
  $$T = 2\pi \sqrt{\frac{a^3}{\mu}}$$
