import * as THREE from "three";
import {
  ACCENT_TOKENS,
  baseMount,
  createStudioStage,
  flowRibbon,
  gasVolume,
  glbPart,
} from "../../src/studio/engine-a.ts";
// Inlined at build time (esbuild `binary` loader): no fetch, the page stays one offline file.
import VALVE_GLB from "./assets/gate-valve.glb";

/**
 * Subsea hydraulic gate valve, modelled in Blender (scripts/blender/gate-valve.py).
 *
 * VERIFIED_ARCHITECTURE: see model.mjs. Through-conduit slab gate across the bore,
 * bonnet and hydraulic actuator above it; control fluid above the piston opens the
 * valve, the spring under the piston closes it (fail-safe close).
 *
 * Page coordinates come straight from the .glb: Y-up, bore along X at y = 0, stem
 * along +Y. The front half (+Z) of every housing is cut away. Every node is drawn
 * closed; gate, stem and piston slide down by STROKE to open.
 */

const STROKE = 0.68; // gate travel in page units (scripts/blender/gate-valve.py)
const SPRING_LEN = 1.14; // spring length when the valve is closed
const PISTON_TOP = 2.97; // piston top face when closed
const CHAMBER_TOP = 3.03; // underside of the actuator cap

const CAMERA_PRESETS = {
  hero: { position: [6.4, 3.6, 9.6], target: [0, 0.85, 0], zoom: 0.8 },
  gate: { position: [4.2, 1.4, 10.4], target: [0, 0.55, 0], zoom: 0.86 },
  actuator: { position: [4.8, 3.6, 9.6], target: [0, 2.15, 0], zoom: 1.0 },
};

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4,
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "hero",
    pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: -1.22, radius: 2.8 }));

  const valve = glbPart(VALVE_GLB, {
    expectNodes: ["body", "bonnet", "gate", "stem", "actuator", "flange_in", "flange_out", "piston", "spring"],
    tones: {
      body: "clayLight",
      flange_in: "clayMid",
      flange_out: "clayMid",
      bonnet: "clayMid",
      actuator: "clayLight",
      gate: "clayDark",
      stem: "graphite",
      piston: "clayDark",
      spring: "clayMid",
    },
  });
  stage.root.add(valve.group);
  const n = valve.nodes;

  // The fixed housing: body, both flanges and the bonnet move and highlight together.
  const housing = new THREE.Group();
  housing.name = "housing";
  valve.group.add(housing);
  for (const id of ["body", "flange_in", "flange_out", "bonnet"]) housing.add(n[id]);

  // Hydraulic control fluid between the cap and the piston (cut away like the housing).
  const fluid = gasVolume({ height: 0.06, radius: 0.4, y0: 0, openDeg: 180, startDeg: 90, color: "orange", opacity: 0.62 });
  fluid.group.position.y = PISTON_TOP;

  // Well flow along the bore: upstream always pressurised, downstream only when the port lines up.
  const lane = (x0, x1) =>
    [[0, 0], [0.14, 0.1], [-0.14, 0.1], [0.12, -0.14], [-0.12, -0.14]].map(([dy, dz]) => [
      [x0, dy, dz],
      [(2 * x0 + x1) / 3, dy * 1.05, dz],
      [(x0 + 2 * x1) / 3, dy * 1.05, dz],
      [x1, dy, dz],
    ]);
  const upstream = flowRibbon({ curves: lane(-1.28, -0.1), radius: 0.035, color: "cobalt", speed: 0.7, particleCount: 18, opacity: 0.55 });
  const downstream = flowRibbon({ curves: lane(-0.1, 1.28), radius: 0.035, color: "cobalt", speed: 0.7, particleCount: 18, opacity: 0.55 });
  const flow = new THREE.Group();
  flow.name = "flow";
  flow.add(upstream.group, downstream.group);

  stage.registerPart("body", housing, { anchor: [-0.62, -0.85, 0.0], accent: "teal" });
  stage.registerPart("gate", n.gate, { anchor: [0.08, -0.1, 0.36], accent: "orange" });
  stage.registerPart("stem", n.stem, { anchor: [0.06, 1.38, 0.0], accent: "orange" });
  stage.registerPart("actuator", n.actuator, { anchor: [-0.46, 2.55, 0.0], accent: "gold" });
  stage.registerPart("piston", n.piston, { anchor: [0.3, 0.12, 0.2], accent: "orange" });
  stage.registerPart("spring", n.spring, { anchor: [0.3, 0.45, 0.0], accent: "gold" });
  stage.registerPart("fluid", fluid.group, { anchor: [0.2, 0.03, 0.2], accent: "orange" });
  stage.registerPart("flow", flow, { anchor: [1.35, 0.0, 0.14], accent: "cobalt" });

  // Moving parts ease toward the force balance so a step change reads as motion.
  let travel = 0;
  const base = { gate: n.gate.position.y, stem: n.stem.position.y, piston: n.piston.position.y };

  const place = (frac) => {
    const dy = -STROKE * frac;
    n.gate.position.y = base.gate + dy;
    n.stem.position.y = base.stem + dy;
    n.piston.position.y = base.piston + dy;
    n.spring.scale.y = (SPRING_LEN - STROKE * frac) / SPRING_LEN;
    const pistonTop = PISTON_TOP + dy;
    fluid.group.position.y = pistonTop;
    fluid.setHeight(Math.max(0.02, CHAMBER_TOP - pistonTop));
  };
  place(0);

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}) {
      const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      const target = Math.max(0, Math.min(1, Number(sim.travelFrac ?? 0)));
      travel += (target - travel) * Math.min(1, safeDt * 5);
      if (Math.abs(target - travel) < 1e-4) travel = target;
      place(travel);
      const flowFrac = Math.max(0, Math.min(1, Number(sim.flowPct ?? 0) / 100));
      upstream.update(safeDt, { speedScale: 0.25 + flowFrac, opacityScale: 1 });
      downstream.update(safeDt, { speedScale: 0.25 + flowFrac, opacityScale: flowFrac });
      const pressurised = Number(sim.controlPsi ?? 0) > 0;
      fluid.setColor(pressurised ? "orange" : ACCENT_TOKENS.gold);
      fluid.setOpacity(pressurised ? 0.62 : 0.3);
      stage.render(safeDt);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
