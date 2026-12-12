// Deterministic Single Source of Truth simulation model for "token-bucket" (2D Tactile Conceptual Studio).
// Imported by model.test.mjs and embedded verbatim into the standalone HTML via build.mjs.
//
// A token bucket rate limiter, ticked once per second over an 8-second request trace:
//   1. The bucket starts full (tokens = capacity) at t = 0.
//   2. At every later second the refill adds `refillRate` tokens, capped at `capacity`;
//      tokens past the brim are lost.
//   3. Then each request arriving in that second spends one token and is served.
//      A request that finds the bucket empty is rejected (HTTP 429 Too Many Requests).

// The same twelve requests, in two shapes.
const TRACES = {
  bursty: [0, 1, 0, 5, 1, 0, 3, 2],
  steady: [2, 1, 2, 1, 2, 1, 2, 1],
};

const DEFAULT_VARIANT = "bursty";
const DEFAULTS = { capacity: 4, refillRate: 1, second: 0 };

function clampInt(v, lo, hi, fallback) {
  if (v == null) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/**
 * Pure deterministic simulation model.
 * @param {{ capacity?: number, refillRate?: number, second?: number }} [params]
 * @param {string} [variant] "bursty" | "steady"
 */
export function simModel(params, variant) {
  const p = params || {};
  const v = Object.prototype.hasOwnProperty.call(TRACES, variant) ? variant : DEFAULT_VARIANT;
  const arrivals = TRACES[v];
  const capacity = clampInt(p.capacity, 2, 6, DEFAULTS.capacity);
  const refillRate = clampInt(p.refillRate, 1, 3, DEFAULTS.refillRate);
  const second = clampInt(p.second, 0, arrivals.length - 1, DEFAULTS.second);

  let tokens = capacity;
  let tokensBefore = capacity;
  let refilledNow = 0;
  let wastedNow = 0;
  let servedNow = 0;
  let rejectedNow = 0;
  let arrivedTotal = 0;
  let servedTotal = 0;
  let rejectedTotal = 0;

  for (let t = 0; t <= second; t++) {
    refilledNow = t > 0 ? Math.min(refillRate, capacity - tokens) : 0;
    wastedNow = t > 0 ? refillRate - refilledNow : 0;
    tokens += refilledNow;
    tokensBefore = tokens;
    servedNow = Math.min(arrivals[t], tokens);
    rejectedNow = arrivals[t] - servedNow;
    tokens -= servedNow;
    arrivedTotal += arrivals[t];
    servedTotal += servedNow;
    rejectedTotal += rejectedNow;
  }

  return {
    variant: v,
    capacity,
    refillRate,
    second,
    totalSeconds: arrivals.length,
    arrivals: arrivals.slice(),
    burstMax: Math.max(...arrivals),
    arrivedNow: arrivals[second],
    tokensBefore,
    tokens,
    refilledNow,
    wastedNow,
    servedNow,
    rejectedNow,
    arrivedTotal,
    servedTotal,
    rejectedTotal,
  };
}
