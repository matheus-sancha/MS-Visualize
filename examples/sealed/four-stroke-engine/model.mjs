// Single source of truth for "four-stroke-engine": one cylinder of a spark-ignition
// four-stroke engine, turned by hand through one 720° cycle.
// Imported by model.test.mjs and embedded verbatim into the standalone HTML by build.mjs.
//
// Kinematics: an exact slider-crank (crank radius R, connecting rod L = 3.5 R).
// Pressure: the ideal air-standard Otto cycle (gamma 1.4, intake at 1 bar and 300 K,
// isentropic compression and expansion, the burn adds heat at constant volume at top dead center).

export const GAMMA = 1.4;
export const INTAKE_BAR = 1.0;
export const INTAKE_K = 300;
// Temperature rise of the charge when it burns at constant volume (sets the peak pressure).
export const BURN_RISE_K = 1500;
export const ROD_RATIO = 3.5;

export const VARIANTS = {
  everyday: { label: "Everyday car (10:1)", compressionRatio: 10 },
  high: { label: "High compression (12:1)", compressionRatio: 12 },
};

export const BASE_VARIANT = "everyday";

export const STROKES = ["Intake", "Compression", "Power", "Exhaust"];

function clampInt(v, lo, hi, fallback) {
  if (v === undefined || v === null) return fallback;
  const n = Number(v);
  if (Number.isNaN(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function round(n, digits) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/**
 * @param {{ crankDeg?: number, compressionRatio?: number }} params
 * @param {string} variant
 */
export function simModel(params, variant) {
  const p = params || {};
  const name = variant in VARIANTS ? variant : BASE_VARIANT;
  const spec = VARIANTS[name];
  const compressionRatio = clampInt(p.compressionRatio, 6, 14, spec.compressionRatio);
  const crankDeg = clampInt(p.crankDeg, 0, 719, 0);

  const strokeIndex = Math.floor(crankDeg / 180);
  const strokeName = STROKES[strokeIndex];
  const strokeDeg = crankDeg - strokeIndex * 180;

  // Slider-crank: piston travel from top dead center, as a fraction of the full stroke (0..1).
  const theta = (crankDeg * Math.PI) / 180;
  const sinT = Math.sin(theta);
  const travel = 1 - Math.cos(theta) + ROD_RATIO - Math.sqrt(ROD_RATIO ** 2 - sinT ** 2);
  const pistonFrac = round(travel / 2, 4);
  const rodAngleDeg = round((Math.asin(sinT / ROD_RATIO) * 180) / Math.PI, 1);

  // Cylinder volume over the clearance volume: 1 at top dead center, compressionRatio at bottom.
  const volumeRatio = 1 + (compressionRatio - 1) * pistonFrac;

  // Ideal Otto cycle.
  const topBar = INTAKE_BAR * compressionRatio ** GAMMA; // end of compression
  const topK = INTAKE_K * compressionRatio ** (GAMMA - 1);
  const peakBar = topBar * (1 + BURN_RISE_K / topK); // just after the burn at top dead center
  let pressure = INTAKE_BAR;
  if (strokeIndex === 1) pressure = INTAKE_BAR * (compressionRatio / volumeRatio) ** GAMMA;
  else if (strokeIndex === 2) pressure = peakBar * (1 / volumeRatio) ** GAMMA;
  const pressureBar = round(pressure, 1);
  const idealEffPct = round(100 * (1 - compressionRatio ** (1 - GAMMA)), 1);

  // Valves: each poppet valve opens for its whole stroke, lifting most at mid-stroke.
  const lift = Math.sin((strokeDeg * Math.PI) / 180);
  const intakeLift = strokeIndex === 0 ? round(lift, 3) : 0;
  const exhaustLift = strokeIndex === 3 ? round(lift, 3) : 0;

  return {
    variant: name,
    compressionRatio,
    crankDeg,
    camDeg: crankDeg / 2,
    crankTurn: strokeIndex < 2 ? 1 : 2,
    strokeIndex,
    strokeName,
    pistonMoving: strokeIndex % 2 === 0 ? "down" : "up",
    pistonFrac,
    rodAngleDeg,
    volumeRatio: round(volumeRatio, 3),
    pressureBar,
    topBar: round(topBar, 1),
    peakBar: round(peakBar, 1),
    idealEffPct,
    intakeLift,
    exhaustLift,
    intakeOpen: intakeLift > 0,
    exhaustOpen: exhaustLift > 0,
    // The spark fires in the last 15° before top dead center, at the end of compression.
    sparkOn: crankDeg >= 345 && crankDeg < 360,
    gasPhase: ["fresh", "compressed", "burning", "spent"][strokeIndex],
  };
}
