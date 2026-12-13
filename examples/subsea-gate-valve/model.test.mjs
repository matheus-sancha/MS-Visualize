import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GEOMETRY, VARIANTS, simModel } from "./model.mjs";

describe("subsea gate valve force balance", () => {
  it("is closed with no control pressure, on either well", () => {
    for (const v of Object.keys(VARIANTS)) {
      const s = simModel({ controlPsi: 0 }, v);
      assert.equal(s.openPct, 0);
      assert.equal(s.flowPct, 0);
      assert.equal(s.state, "closed");
    }
  });

  it("is fully open at the 3,000 psi control supply, on either well", () => {
    for (const v of Object.keys(VARIANTS)) {
      const s = simModel({ controlPsi: 3000 }, v);
      assert.equal(s.openPct, 100);
      assert.equal(s.flowPct, 100);
      assert.equal(s.state, "open");
    }
  });

  it("needs more control pressure to open on a higher-pressure well (stem-assist)", () => {
    const hp = simModel({ controlPsi: 0 }, "hp");
    const lp = simModel({ controlPsi: 0 }, "lp");
    assert.ok(hp.crackPsi > lp.crackPsi);
    assert.ok(hp.fullOpenPsi > lp.fullOpenPsi);
    assert.equal(hp.crackPsi, 1247);
    assert.equal(hp.fullOpenPsi, 1705);
    assert.equal(lp.fullOpenPsi, 1424);
    assert.equal(hp.stemKlbf, 17.7);
  });

  it("travels before it flows: the gate overlaps the seats first", () => {
    const s = simModel({ controlPsi: 1280 }, "hp");
    assert.ok(s.openPct > 0 && s.openPct < 10);
    assert.equal(s.flowPct, 0);
    assert.equal(s.state, "moving, sealed");
    const mid = simModel({ controlPsi: 1500 }, "hp");
    assert.ok(mid.flowPct > 0 && mid.flowPct < 100);
  });

  it("is monotonic in control pressure", () => {
    let last = -1;
    for (let p = 0; p <= 5000; p += 50) {
      const s = simModel({ controlPsi: p }, "hp");
      assert.ok(s.travelFrac >= last);
      last = s.travelFrac;
    }
  });

  it("spring force grows with travel", () => {
    const closed = simModel({ controlPsi: 0 });
    const open = simModel({ controlPsi: 3000 });
    assert.equal(closed.springKlbf, GEOMETRY.springPreloadLbf / 1000);
    assert.equal(open.springKlbf, 68);
  });

  it("clamps bad inputs to finite values", () => {
    for (const s of [simModel({ controlPsi: NaN }, "x"), simModel({ controlPsi: 1e9, wellPsi: -5 })]) {
      for (const [k, val] of Object.entries(s)) if (typeof val === "number") assert.ok(Number.isFinite(val), k);
    }
  });
});

describe("named pressures", () => {
  it("is fully open exactly at fullOpenPsi and moving exactly above crackPsi", () => {
    for (const v of Object.keys(VARIANTS)) {
      const s = simModel({}, v);
      assert.equal(simModel({ controlPsi: s.fullOpenPsi }, v).state, "open");
      assert.notEqual(simModel({ controlPsi: s.fullOpenPsi - 1 }, v).state, "open");
      assert.equal(simModel({ controlPsi: s.crackPsi - 1 }, v).openPct, 0);
    }
  });
});
