// VERIFIED_ARCHITECTURE: subsea tree hydraulic gate valve, fail-safe close.
//   - Through-conduit slab gate with a port, sliding across a 5-1/8 in bore between two
//     seats; open when the port lines up with the bore (API 6A / 17D gate valve layout).
//   - Control fluid above the actuator piston pushes piston, stem and gate down to open;
//     a spring under the piston closes the valve when pressure is lost (US6041804A).
//   - Subsea control supply is about 3,000 psi above hydrostatic head (US6041804A);
//     the valve's rated working pressure here is 10,000 psi, a common subsea tree class.
//   - Well pressure acts on the stem's cross-section and pushes the stem outward, which
//     helps the spring close the valve (stem-assist).
// Sizes below are illustrative made-up values of the right order, not a vendor's data.

export const VARIANTS = {
  hp: { label: "10,000 psi well", wellPsi: 10000 },
  lp: { label: "2,000 psi well", wellPsi: 2000 },
};

export const BASE_VARIANT = "hp";

export const GEOMETRY = {
  boreIn: 5.125, // bore diameter, in
  strokeIn: 5.75, // gate travel closed -> open, in (bore plus seal overlap)
  pistonIn: 8, // actuator piston diameter, in
  stemIn: 1.5, // stem diameter, in
  springPreloadLbf: 45000, // spring force with the valve closed
  springRateLbfIn: 4000, // spring stiffness
};

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

const area = (d) => (Math.PI / 4) * d * d;

/** Overlap area of two equal circles of radius r whose centres are d apart. */
function lensArea(r, d) {
  if (d >= 2 * r) return 0;
  if (d <= 0) return Math.PI * r * r;
  return 2 * r * r * Math.acos(d / (2 * r)) - (d / 2) * Math.sqrt(4 * r * r - d * d);
}

/**
 * Static force balance on the piston, stem and gate.
 * Down (opening): control pressure on the piston. Up (closing): spring + well pressure on the stem.
 * @param {{ controlPsi?: number, wellPsi?: number }} [params]
 * @param {string} [variant]
 */
export function simModel(params = {}, variant = BASE_VARIANT) {
  const v = variant in VARIANTS ? variant : BASE_VARIANT;
  const spec = VARIANTS[v];
  const g = GEOMETRY;
  const controlPsi = Math.round(clamp(params.controlPsi ?? 0, 0, 5000));
  const wellPsi = Math.round(clamp(params.wellPsi ?? spec.wellPsi, 0, 15000));

  const openForce = controlPsi * area(g.pistonIn);
  const stemForce = wellPsi * area(g.stemIn);
  const travelIn = clamp((openForce - g.springPreloadLbf - stemForce) / g.springRateLbfIn, 0, g.strokeIn);
  const springLbf = g.springPreloadLbf + g.springRateLbfIn * travelIn;
  const travelFrac = travelIn / g.strokeIn;
  const r = g.boreIn / 2;
  const flowFrac = lensArea(r, g.strokeIn - travelIn) / (Math.PI * r * r);
  const crackPsi = Math.ceil((g.springPreloadLbf + stemForce) / area(g.pistonIn));
  const fullOpenPsi = Math.ceil((g.springPreloadLbf + stemForce + g.springRateLbfIn * g.strokeIn) / area(g.pistonIn));

  return {
    variant: v,
    controlPsi,
    wellPsi,
    travelFrac: Number(travelFrac.toFixed(4)),
    openPct: Math.round(travelFrac * 100),
    flowPct: Math.round(flowFrac * 100),
    springKlbf: Number((springLbf / 1000).toFixed(1)),
    stemKlbf: Number((stemForce / 1000).toFixed(1)),
    crackPsi,
    fullOpenPsi,
    state: travelFrac >= 1 ? "open" : flowFrac > 0 ? "partly open" : travelFrac > 0 ? "moving, sealed" : "closed",
  };
}
