import { createEditorialStage } from "../../engine/src/studio/engine-c.ts";

/**
 * Token bucket rate limiter — Engine C tactile instrument.
 *   Top:    `strip("arrivals")`, one key per second t0..t7, showing how many requests arrive.
 *   Middle: `track("bucket")`, one cavity per token of capacity; spent tokens slide off the right edge.
 *   Left:   the refill valve feeding the bucket. Right: the server (served) and 429 (rejected) outlets.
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
    const tile = (i, state, accent) => ({ id: `tok_${i}`, key: "T", sublabel: "token", state, accent });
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
      evictedTiles: Array.from({ length: before - tokens }, (_, k) => tile(tokens + k, "evicting", "cobalt")),
      evictEdge: true,
      leftTick: "",
      rightTick: "spend →|",
      evictLabel: "spent ↘",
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
      from: `sec_${second}`, to: [railX + railW / 2, RAIL_Y - 14],
      active: sim.arrivedNow > 0, rate: 0.6 + 0.15 * sim.arrivedNow, accent: "cobalt",
      group: "requests",
    });
    ids.add("req_flow");

    stage.stageNode("server", {
      x: OUTLET_X, y: midY - 96, w: 160, h: 60,
      value: "200 OK", sublabel: `${sim.servedTotal} served`,
      state: sim.servedNow > 0 ? "active" : "idle", accent: "teal", group: "serve_path",
    });
    stage.flowPipe("serve_flow", {
      from: [RAIL_RIGHT + SLOT_W + 64 - 4, midY - 12], to: [OUTLET_X - 8, midY - 66],
      active: sim.servedNow > 0, rate: 0.5 + 0.15 * sim.servedNow, accent: "teal",
      label: `+${sim.servedNow}`, group: "serve_path",
    });
    ids.add("serve_flow");

    stage.stageNode("reject", {
      x: OUTLET_X, y: midY + 36, w: 160, h: 60,
      value: "429", sublabel: `${sim.rejectedTotal} rejected`,
      state: sim.rejectedNow > 0 ? "active" : "idle", accent: "ember", group: "reject_path",
    });
    stage.flowPipe("reject_flow", {
      from: [RAIL_RIGHT + SLOT_W + 64 - 4, midY + 12], to: [OUTLET_X - 8, midY + 66],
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
