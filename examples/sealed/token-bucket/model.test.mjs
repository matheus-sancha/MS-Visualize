import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

// Hand-worked traces: [tokens after refill, arrived, served, rejected, tokens left] per second.
const BURSTY_C4_R1 = [
  [4, 0, 0, 0, 4],
  [4, 1, 1, 0, 3],
  [4, 0, 0, 0, 4],
  [4, 5, 4, 1, 0],
  [1, 1, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [2, 3, 2, 1, 0],
  [1, 2, 1, 1, 0],
];
const STEADY_C4_R1 = [
  [4, 2, 2, 0, 2],
  [3, 1, 1, 0, 2],
  [3, 2, 2, 0, 1],
  [2, 1, 1, 0, 1],
  [2, 2, 2, 0, 0],
  [1, 1, 1, 0, 0],
  [1, 2, 1, 1, 0],
  [1, 1, 1, 0, 0],
];

const row = (s) => [s.tokensBefore, s.arrivedNow, s.servedNow, s.rejectedNow, s.tokens];

describe("token-bucket simulation model", () => {
  it("steps the bursty trace second by second at the default bucket", () => {
    BURSTY_C4_R1.forEach((expected, second) => {
      assert.deepEqual(row(simModel({ capacity: 4, refillRate: 1, second }, "bursty")), expected, `bursty t=${second}`);
    });
  });

  it("steps the steady trace second by second at the default bucket", () => {
    STEADY_C4_R1.forEach((expected, second) => {
      assert.deepEqual(row(simModel({ capacity: 4, refillRate: 1, second }, "steady")), expected, `steady t=${second}`);
    });
  });

  it("keeps the numbers the narration cites", () => {
    const burst = simModel({ capacity: 4, refillRate: 1, second: 3 }, "bursty");
    assert.deepEqual([burst.arrivedNow, burst.servedNow, burst.rejectedNow, burst.wastedNow], [5, 4, 1, 1]);
    assert.equal(burst.burstMax, 5);
    const end = simModel({ capacity: 4, refillRate: 1, second: 7 }, "bursty");
    assert.deepEqual([end.arrivedTotal, end.servedTotal, end.rejectedTotal], [12, 9, 3]);
    const steadyEnd = simModel({ capacity: 4, refillRate: 1, second: 7 }, "steady");
    assert.deepEqual([steadyEnd.arrivedTotal, steadyEnd.servedTotal, steadyEnd.rejectedTotal], [12, 11, 1]);
  });

  it("never holds more tokens than the capacity and accounts for every request and refill", () => {
    for (const variant of ["bursty", "steady"]) {
      for (let capacity = 2; capacity <= 6; capacity++) {
        for (let refillRate = 1; refillRate <= 3; refillRate++) {
          for (let second = 0; second <= 7; second++) {
            const s = simModel({ capacity, refillRate, second }, variant);
            assert.ok(s.tokens >= 0 && s.tokensBefore <= capacity);
            assert.equal(s.servedTotal + s.rejectedTotal, s.arrivedTotal);
            assert.equal(s.refilledNow + s.wastedNow, second === 0 ? 0 : refillRate);
          }
        }
      }
    }
  });

  it("rejects no more requests with a bigger bucket or a faster refill", () => {
    const rejected = (capacity, refillRate, variant) => simModel({ capacity, refillRate, second: 7 }, variant).rejectedTotal;
    for (const variant of ["bursty", "steady"]) {
      for (let capacity = 2; capacity <= 6; capacity++) {
        for (let refillRate = 1; refillRate <= 3; refillRate++) {
          const r = rejected(capacity, refillRate, variant);
          if (capacity < 6) assert.ok(rejected(capacity + 1, refillRate, variant) <= r);
          if (refillRate < 3) assert.ok(rejected(capacity, refillRate + 1, variant) <= r);
        }
      }
    }
  });

  it("clamps invalid inputs to the slider ranges and the default trace", () => {
    const low = simModel({ capacity: -5, refillRate: 0, second: -3 }, "bursty");
    assert.deepEqual([low.capacity, low.refillRate, low.second], [2, 1, 0]);
    const high = simModel({ capacity: 99, refillRate: 99, second: 99 }, "steady");
    assert.deepEqual([high.capacity, high.refillRate, high.second], [6, 3, 7]);
    const bad = simModel({ capacity: Number.NaN, refillRate: Infinity }, "unknown");
    assert.deepEqual([bad.variant, bad.capacity, bad.refillRate, bad.second], ["bursty", 4, 1, 0]);
    assert.deepEqual(simModel(), bad);
  });

  it("solves the Now You Try challenge only with room for the burst and a fast enough refill", () => {
    const challenge = (sim) => sim.variant === "bursty" && sim.second === 7 && sim.rejectedTotal === 0;
    for (let capacity = 2; capacity <= 6; capacity++) {
      for (let refillRate = 1; refillRate <= 3; refillRate++) {
        const solved = challenge(simModel({ capacity, refillRate, second: 7 }, "bursty"));
        assert.equal(solved, capacity >= 5 && refillRate >= 2, `capacity ${capacity}, refill ${refillRate}/s`);
      }
    }
  });
});
