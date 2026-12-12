import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VARIANTS, simModel } from "./model.mjs";

// Expected values are worked by hand from the ideal Otto cycle (gamma 1.4, 1 bar, 300 K intake,
// a 1500 K constant-volume burn) and the slider-crank with a rod 3.5 crank radii long.
describe("four-stroke-engine model", () => {
  it("names the four strokes in order over 720 degrees, two crank turns", () => {
    const at = (deg) => simModel({ crankDeg: deg }, "everyday");
    assert.deepEqual([0, 179, 180, 359, 360, 539, 540, 719].map((d) => at(d).strokeName), [
      "Intake", "Intake", "Compression", "Compression", "Power", "Power", "Exhaust", "Exhaust",
    ]);
    assert.deepEqual([90, 270, 450, 630].map((d) => at(d).pistonMoving), ["down", "up", "down", "up"]);
    assert.deepEqual([90, 270, 450, 630].map((d) => at(d).crankTurn), [1, 1, 2, 2]);
    assert.equal(at(540).camDeg, 270);
  });

  it("moves the piston as a slider-crank: past mid-stroke at 90 degrees, full stroke at 180", () => {
    assert.equal(simModel({ crankDeg: 0 }, "everyday").pistonFrac, 0);
    assert.equal(simModel({ crankDeg: 90 }, "everyday").pistonFrac, 0.5729);
    assert.equal(simModel({ crankDeg: 180 }, "everyday").pistonFrac, 1);
    assert.equal(simModel({ crankDeg: 360 }, "everyday").pistonFrac, 0);
    assert.equal(simModel({ crankDeg: 90 }, "everyday").rodAngleDeg, 16.6);
  });

  it("opens only the intake valve on intake and only the exhaust valve on exhaust", () => {
    const intake = simModel({ crankDeg: 90 }, "everyday");
    assert.equal(intake.intakeLift, 1);
    assert.equal(intake.exhaustLift, 0);
    for (const deg of [200, 330, 400, 500]) {
      const s = simModel({ crankDeg: deg }, "everyday");
      assert.equal(s.intakeOpen || s.exhaustOpen, false, `a valve is open at ${deg}`);
    }
    const exhaust = simModel({ crankDeg: 630 }, "everyday");
    assert.equal(exhaust.exhaustLift, 1);
    assert.equal(exhaust.intakeLift, 0);
  });

  it("fires the spark just before top dead center at the end of compression, and only then", () => {
    const fired = [];
    for (let d = 0; d < 720; d += 5) if (simModel({ crankDeg: d }, "everyday").sparkOn) fired.push(d);
    assert.deepEqual(fired, [345, 350, 355]);
  });

  it("follows the ideal Otto pressures at 10:1", () => {
    const at = (deg) => simModel({ crankDeg: deg }, "everyday").pressureBar;
    assert.equal(at(90), 1);
    assert.equal(at(359), 25.1); // 10^1.4
    assert.equal(at(360), 75.1); // 25.1 x (1 + 1500 / 753.6 K)
    assert.equal(at(539), 3); // expanded back to full volume: 75.1 / 10^1.4
    assert.equal(at(630), 1);
    const s = simModel({}, "everyday");
    assert.equal(s.topBar, 25.1);
    assert.equal(s.peakBar, 75.1);
  });

  it("raises pressure through compression and lowers it through the power stroke", () => {
    let prev = 0;
    for (let d = 180; d < 360; d += 10) {
      const p = simModel({ crankDeg: d }, "everyday").pressureBar;
      assert.ok(p >= prev, `compression pressure fell at ${d}`);
      prev = p;
    }
    prev = Infinity;
    for (let d = 360; d < 540; d += 10) {
      const p = simModel({ crankDeg: d }, "everyday").pressureBar;
      assert.ok(p <= prev, `power pressure rose at ${d}`);
      prev = p;
    }
  });

  it("gives the ideal efficiency 1 - r^-0.4 for each compression ratio", () => {
    assert.equal(simModel({}, "everyday").idealEffPct, 60.2);
    assert.equal(simModel({}, "high").idealEffPct, 63);
    assert.equal(simModel({ compressionRatio: 11 }, "everyday").idealEffPct, 61.7);
    assert.equal(simModel({ compressionRatio: 8 }, "everyday").idealEffPct, 56.5);
    const high = simModel({}, "high");
    assert.equal(high.topBar, 32.4);
    assert.equal(high.peakBar, 92.4);
    assert.equal(VARIANTS.high.compressionRatio, 12);
  });

  it("solves the challenge exactly when the compression ratio is 12:1 or more", () => {
    const check = (sim) => sim.idealEffPct >= 62;
    const solved = [];
    for (let cr = 6; cr <= 14; cr++) if (check(simModel({ compressionRatio: cr }, "everyday"))) solved.push(cr);
    assert.deepEqual(solved, [12, 13, 14]);
  });

  it("clamps bad input and never returns a non-finite number", () => {
    for (const params of [{}, null, { crankDeg: -50, compressionRatio: 2 }, { crankDeg: 9999, compressionRatio: 99 }, { crankDeg: NaN, compressionRatio: Infinity }]) {
      for (const v of ["everyday", "high", "nope"]) {
        const s = simModel(params, v);
        for (const [k, val] of Object.entries(s)) {
          if (typeof val === "number") assert.ok(Number.isFinite(val), `${k} = ${val}`);
        }
        assert.ok(s.compressionRatio >= 6 && s.compressionRatio <= 14);
        assert.ok(s.crankDeg >= 0 && s.crankDeg <= 719);
      }
    }
    assert.equal(simModel({ compressionRatio: 2 }, "everyday").compressionRatio, 6);
    assert.equal(simModel({}, "nope").variant, "everyday");
  });
  it("matches every number the narration quotes for the Everyday car", () => {
    const at = (deg) => simModel({ crankDeg: deg }, "everyday");
    assert.equal(at(90).pressureBar, 1); // intake: about one bar
    assert.equal(at(320).pressureBar, 7.7); // compression step: "partway up, 7.7 bar"
    assert.equal(at(359).pressureBar, 25.1); // "at the top ... 25.1 bar"
    assert.equal(Math.round(at(360).pressureBar), 75); // "leaps to about 75 bar"
    assert.equal(at(400).pressureBar, 23.1); // "forty degrees past the top ... 23.1 bar"
    assert.equal(at(400).strokeName, "Power");
    assert.equal(at(630).strokeName, "Exhaust");
    assert.equal(simModel({}, "everyday").idealEffPct, 60.2); // "ten to one turns 60.2%"
  });
});
