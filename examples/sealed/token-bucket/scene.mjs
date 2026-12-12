import { createEditorialStage } from "../../engine/src/studio/engine-c.ts";

/**
 * Token bucket rate limiter — Engine C tactile instrument.
 *   Top:    `strip("arrivals")`, one key per second t0..t7, showing how many requests arrive.
 *   Middle: `track("bucket")`, one cavity per token of capacity; spent tokens slide past the dashed gate.
 *   Left:   the refill valve feeding the bucket.
 *   Right:  a served request leaves with its spent token for 200 OK; a request that finds no token
 *           branches off the incoming request line to 429 and never touches the bucket.
 * Every number on the stage comes from `sim` (simModel).
 */

const W = 1120;
const H = 640;
const CAMERA_PRESETS = {
  hero: { x: 560, y: 300, zoom: 1.0 },
  overview: { x: 560, y: 300, zoom: 1.0 },
  bucket_focus: { x: 500, y: 316, zoom: 1.06 },
};

const SLOT_W = 64;
const SLOT_H = 62;
const SLOT_GAP = 10;
const RAIL_RIGHT = 700; // the bucket's spending edge stays put; capacity grows it to the left
const RAIL_Y = 300;
const OUTLET_X = 930;
const INLET_X = RAIL_RIGHT - SLOT_W / 2; // requests land on the spend end of the bucket
// Spent tokens rest on the engine's drop spot right of the gate (railW + 40, 20), scaled 0.96 and tilted 7.5°.
const SPENT_RIGHT_EDGE = [RAIL_RIGHT + 40 + SLOT_W - 4, RAIL_Y + 20 + SLOT_H / 2 + 4];

export function mount(canvas, ctx = {}) {
  const stage = createEditorialStage(canvas, {
    width: W,
    height: H,
    grid: 16,
    theme: ctx.theme === "dark" ? "dark" : "light",
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "overview",
  });

  function syncScene(sim) {
    const arrivals = Array.isArray(sim.arrivals) ? sim.arrivals : [];
    const capacity = Number(sim.capacity) || 4;
    const second = Number(sim.second) || 0;
    const tokens = Number(sim.tokens) || 0;
    const before = Number(sim.tokensBefore) || 0;
    const refilled = Number(sim.refilledNow) || 0;
    const ids = new Set(["arrivals", "bucket", "refill", "server", "reject"]);

    stage.strip("arrivals", {
      x: 330,
      y: 116,
      eyebrow: "REQUESTS ARRIVING · t0 → t7",
      itemW: 58,
      itemH: 44,
      gap: 12,
      group: "requests",
      items: arrivals.map((n, t) => ({
        id: `sec_${t}`,
        key: String(n),
        active: t === second,
        occupied: t <= second,
        dimmed: t > second,
        accent: t === second ? (sim.rejectedNow > 0 ? "ember" : "cobalt") : null,
      })),
    });

    const railW = capacity * SLOT_W + (capacity - 1) * SLOT_GAP;
    const railX = RAIL_RIGHT - railW;
    const tile = (i, state, accent, sublabel = "token") => ({ id: `tok_${i}`, key: "T", sublabel, state, accent });
    const spent = Math.max(0, before - tokens);
    stage.track("bucket", {
      x: railX,
      y: RAIL_Y,
      eyebrow: "TOKEN BUCKET",
      slots: capacity,
      slotW: SLOT_W,
      slotH: SLOT_H,
      gap: SLOT_GAP,
      tiles: Array.from({ length: tokens }, (_, i) =>
        i >= before - refilled ? tile(i, "active", "teal") : tile(i, "idle", null),
      ),
      // Every spent token lands on the same spot, so each one carries the count. The tile names
      // itself "spent": a separate label above the gate would sit in the incoming request line's path.
      evictedTiles: Array.from({ length: spent }, (_, k) =>
        tile(tokens + k, "evicting", "cobalt", spent > 1 ? `spent ×${spent}` : "spent"),
      ),
      evictEdge: true,
      leftTick: "",
      rightTick: "",
      evictLabel: "",
      showLinks: false,
      group: "bucket",
    });

    const midY = RAIL_Y + SLOT_H / 2;
    stage.stageNode("refill", {
      x: 28, y: midY - 40, r: 40, shape: "circle",
      value: `+${sim.refillRate}/s`, sublabel: "refill",
      state: refilled > 0 ? "active" : "idle", accent: "teal", group: "refill_valve",
    });
    stage.flowPipe("refill_flow", {
      from: [112, midY + 20], to: [railX - 10, midY + 20],
      active: refilled > 0, rate: 0.5, accent: "teal", group: "refill_valve",
    });
    ids.add("refill_flow");

    stage.flowPipe("req_flow", {
      from: `sec_${second}`, to: [INLET_X, RAIL_Y - 14],
      active: sim.arrivedNow > 0, rate: 0.6 + 0.15 * sim.arrivedNow, accent: "cobalt",
      group: "requests",
    });
    ids.add("req_flow");

    // Served: the request leaves with its token, so the 200 OK line starts on the spent-token tile.
    stage.stageNode("server", {
      x: OUTLET_X, y: midY - 30, w: 160, h: 60,
      value: "200 OK", sublabel: `${sim.servedTotal} served`,
      state: sim.servedNow > 0 ? "active" : "idle", accent: "teal", group: "serve_path",
    });
    stage.flowPipe("serve_flow", {
      from: SPENT_RIGHT_EDGE, to: [OUTLET_X - 8, midY],
      active: sim.servedNow > 0, rate: 0.5 + 0.15 * sim.servedNow, accent: "teal",
      label: `+${sim.servedNow}`, group: "serve_path", visible: spent > 0,
    });
    ids.add("serve_flow");

    // Rejected: the request finds no token, so the 429 line forks off the incoming request line
    // and never touches the bucket or the spent tokens.
    stage.stageNode("reject", {
      x: OUTLET_X, y: 172, w: 160, h: 60,
      value: "429", sublabel: `${sim.rejectedTotal} rejected`,
      state: sim.rejectedNow > 0 ? "active" : "idle", accent: "ember", group: "reject_path",
    });
    stage.flowPipe("reject_flow", {
      from: "req_flow", to: [OUTLET_X - 8, 202],
      active: sim.rejectedNow > 0, rate: 0.5 + 0.15 * sim.rejectedNow, accent: "ember",
      label: `+${sim.rejectedNow}`, group: "reject_path",
    });
    ids.add("reject_flow");

    stage.removeMissing(ids);
  }

  return {
    engineKind: "C",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids, accents),
    setReveal: (ids) => stage.setReveal(ids),
    setCamera: (preset, zoom) => stage.setCamera(preset || "overview", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}) {
      syncScene(sim);
      stage.render(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0.016);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
