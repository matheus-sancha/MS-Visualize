import * as THREE from "three";
import {
  addArchitecturalEdges,
  baseMount,
  boxPlate,
  createClayMaterial,
  createStudioStage,
  cutawayCylinder,
  airVolume,
  flowRibbon,
  gasVolume,
  jetPlume,
  shaft,
  spring,
} from "../../engine/src/studio/engine-a.ts";

/*
 * VERIFIED_ARCHITECTURE (one cylinder of a spark-ignition four-stroke engine, sectioned on its
 * centre plane z = 0 and seen from the front; moving parts whole, housings cut away):
 * - Vertical cylinder; the piston slides in it and drives a connecting rod down to a crankshaft
 *   whose axis runs front to back below the cylinder (slider-crank, rod = 3.5 crank radii).
 * - Cylinder head on top: intake valve and port on one side, exhaust valve and port on the other
 *   (crossflow), poppet valves inclined in a pent-roof layout, spark plug in the middle between them.
 * - Double overhead camshafts, one above each valve, turning at half crankshaft speed: each valve
 *   opens once per 720° cycle. Intake, compression, power, exhaust = 180° of crank each.
 * - Typical petrol compression ratio about 10:1 (knock limits it near 12-14:1); ideal Otto
 *   efficiency 1 - r^(1 - 1.4), about 60% at 10:1; the spark fires shortly before top dead center.
 * Scene units: bore 1.0 = stroke 1.0 (a "square" engine).
 */

const R = 0.5; // crank radius (stroke 1.0)
const L = 1.75; // connecting rod, centre to centre
const YC = -1.45; // crankshaft axis
const DECK = 1.2; // underside of the cylinder head
const BORE_R = 0.5;
const PIN_TDC = YC + R + L;
const VALVE_X = 0.25;
const VALVE_TILT = (18 * Math.PI) / 180;
const MAX_LIFT = 0.14;
const CAM_Y = 0.88; // camshaft axis along the valve axis, from the valve seat
const DEG = Math.PI / 180;

const CAMERA_PRESETS = {
  hero: { position: [3.6, 2.6, 10.5], target: [0, -0.45, 0], zoom: 1.0 },
  bottom: { position: [3.2, 1.8, 10.5], target: [0, -1.0, 0], zoom: 1.25 },
  cylinder: { position: [3.4, 2.4, 10.5], target: [0, -0.3, 0], zoom: 1.1 },
};

function solid(geo, tone, opts = {}) {
  const mesh = new THREE.Mesh(geo, createClayMaterial(tone, opts));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  addArchitecturalEdges(mesh, 24);
  return mesh;
}

function zCylinder(r, length, tone, z = 0, segments = 32) {
  const geo = new THREE.CylinderGeometry(r, r, length, segments);
  geo.rotateX(Math.PI / 2);
  const mesh = solid(geo, tone, tone === "graphite" ? { metalness: 0.35, roughness: 0.42 } : {});
  mesh.position.z = z;
  return mesh;
}

function at(obj, x, y, z = 0) {
  obj.position.set(x, y, z);
  return obj;
}

// Cam lobe: base circle 0.1 plus a nose that lifts the valve by MAX_LIFT, nose pointing to local -Y.
function camLobe(tone) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2; // angle from local -Y
    const d = Math.atan2(Math.sin(a), Math.cos(a));
    const r = 0.1 + (Math.abs(d) <= Math.PI / 4 ? MAX_LIFT * Math.cos(2 * d) : 0);
    const x = r * Math.sin(a);
    const y = -r * Math.cos(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -0.07);
  return solid(geo, tone, { metalness: 0.3, roughness: 0.45 });
}

// A valve-train frame sits on the valve seat, tilted so local +Y runs up the valve stem.
function valveFrame(side) {
  const g = new THREE.Group();
  g.position.set(side * VALVE_X, DECK, 0);
  g.rotation.z = -side * VALVE_TILT;
  return g;
}

function buildValve(side) {
  const frame = valveFrame(side);
  const moving = new THREE.Group();
  frame.add(moving);
  const headGeo = new THREE.CylinderGeometry(0.155, 0.11, 0.05, 32);
  moving.add(at(solid(headGeo, "clayDark", { metalness: 0.25 }), 0, 0.025));
  moving.add(at(solid(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 16), "graphite"), 0, 0.4));
  moving.add(at(solid(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 24), "clayDark"), 0, 0.745)); // bucket
  moving.add(at(solid(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24), "graphite"), 0, 0.69)); // retainer
  const vSpring = spring({ r: 0.07, length: 0.26, turns: 5, wireR: 0.012, axis: "y", tone: "graphite" });
  vSpring.position.y = 0.42 + 0.13;
  frame.add(vSpring);
  return { frame, moving, vSpring };
}

function buildCam(side) {
  const frame = valveFrame(side);
  const cam = new THREE.Group();
  cam.position.y = CAM_Y;
  frame.add(cam);
  cam.add(camLobe("clayDark"));
  cam.add(zCylinder(0.055, 0.8, "graphite", -0.28));
  return { frame, cam };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 7.6,
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "hero",
    pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: -2.42, radius: 2.6 }));

  // Cylinder: bore wall from the crankcase deck to the head.
  const cylinder = cutawayCylinder({ x0: -0.62, length: DECK + 0.62, rOuter: 0.82, rInner: BORE_R + 0.01, openDeg: 160, axis: "y", tone: "clayLight" });
  stage.registerPart("cylinder", cylinder, { anchor: [-0.8, 0.3, 0.3], accent: "cobalt" });

  // Crankcase, sectioned: back wall, sump floor, side walls and the deck that carries the cylinder.
  const crankcase = new THREE.Group();
  crankcase.add(at(boxPlate({ w: 2.3, h: 1.8, d: 0.12, tone: "clayMid" }), 0, YC - 0.05, -0.62));
  crankcase.add(at(boxPlate({ w: 2.3, h: 0.12, d: 0.7, tone: "clayMid" }), 0, -2.36, -0.32));
  for (const s of [-1, 1]) {
    crankcase.add(at(boxPlate({ w: 0.12, h: 1.8, d: 0.7, tone: "clayMid" }), s * 1.09, YC - 0.05, -0.32));
    crankcase.add(at(boxPlate({ w: 0.42, h: 0.12, d: 0.7, tone: "clayMid" }), s * 0.94, -0.6, -0.32));
  }
  crankcase.add(at(zCylinder(0.2, 0.16, "clayDark", -0.5), 0, YC)); // main bearing boss
  stage.registerPart("crankcase", crankcase, { anchor: [1.09, -2.0, 0.05], accent: "cobalt" });

  // Cylinder head, sectioned behind the valve plane, with the two ports and the cam bearings.
  const head = new THREE.Group();
  head.add(at(boxPlate({ w: 2.3, h: 0.44, d: 0.62, tone: "clayLight" }), 0, DECK + 0.22, -0.37));
  for (const s of [-1, 1]) {
    const port = cutawayCylinder({ x0: 0, length: 1.05, rOuter: 0.2, rInner: 0.13, openDeg: 180, startDeg: 90, tone: "clayLight" });
    port.position.set(s * 0.22, DECK + 0.14, 0);
    port.rotation.z = s > 0 ? 0.32 : Math.PI - 0.32; // PORT_TILT
    head.add(port);
    const cx = s * (VALVE_X + CAM_Y * Math.sin(VALVE_TILT));
    const cy = DECK + CAM_Y * Math.cos(VALVE_TILT);
    head.add(at(boxPlate({ w: 0.3, h: cy - DECK - 0.4, d: 0.16, tone: "clayMid" }), cx, (cy + DECK + 0.44) / 2, -0.5));
  }
  stage.registerPart("head", head, { anchor: [-1.0, DECK + 0.44, -0.1], accent: "cobalt" });

  // Piston with its rings and wrist pin; its crown height sets the compression ratio.
  const piston = new THREE.Group();
  const pistonBody = new THREE.Group();
  piston.add(pistonBody);
  pistonBody.add(at(solid(new THREE.CylinderGeometry(0.485, 0.485, 0.42, 40), "clayDark", { metalness: 0.22 }), 0, -0.21));
  for (const y of [-0.06, -0.12]) {
    pistonBody.add(at(solid(new THREE.CylinderGeometry(0.492, 0.492, 0.025, 40), "graphite"), 0, y));
  }
  piston.add(zCylinder(0.07, 0.62, "graphite"));
  stage.registerPart("piston", piston, { anchor: [0.46, 0.15, 0.2], accent: "orange" });

  // Connecting rod: small end on the wrist pin, big end on the crank pin.
  const conrod = new THREE.Group();
  conrod.add(at(solid(new THREE.BoxGeometry(0.13, L - 0.2, 0.08), "graphite", { metalness: 0.35, roughness: 0.42 }), 0, -L / 2));
  conrod.add(zCylinder(0.1, 0.1, "graphite"));
  conrod.add(at(zCylinder(0.17, 0.12, "graphite"), 0, -L));
  stage.registerPart("conrod", conrod, { anchor: [0, -L * 0.45, 0.06], accent: "orange" });

  // Crankshaft: main journal, two webs with counterweights, and the crank pin.
  const crank = new THREE.Group();
  crank.position.set(0, YC, 0);
  const journal = shaft({ length: 1.2, r: 0.12, x0: -0.75, collars: 0, tone: "graphite" });
  journal.rotation.y = Math.PI / 2;
  crank.add(journal);
  for (const z of [-0.14, 0.14]) {
    crank.add(at(boxPlate({ w: 0.3, h: 0.62, d: 0.08, tone: "clayDark" }), 0, 0.25, z));
    const cw = new THREE.CylinderGeometry(0.44, 0.44, 0.08, 40, 1, false, -Math.PI / 2, Math.PI);
    cw.rotateX(Math.PI / 2); // half disc below the axis, opposite the crank pin
    crank.add(at(solid(cw, "clayDark"), 0, -0.02, z));
  }
  crank.add(at(zCylinder(0.1, 0.36, "graphite"), 0, R));
  stage.registerPart("crankshaft", crank, { anchor: [0.42, -0.32, 0.18], accent: "orange" });

  // Valves and camshafts (intake on the left, exhaust on the right).
  const intake = buildValve(-1);
  const exhaust = buildValve(1);
  stage.registerPart("intake_valve", intake.frame, { anchor: [0, 0.3, 0.05], accent: "cobalt" });
  stage.registerPart("exhaust_valve", exhaust.frame, { anchor: [0, 0.3, 0.05], accent: "ember" });
  const camIn = buildCam(-1);
  const camEx = buildCam(1);
  const camshafts = new THREE.Group();
  camshafts.add(camIn.frame, camEx.frame);
  stage.registerPart("camshafts", camshafts, { anchor: [-0.52, 2.12, 0.08], accent: "gold" });

  // Spark plug in the middle of the head, with the spark gap at its tip.
  const plug = new THREE.Group();
  plug.add(at(solid(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 20), "graphite"), 0, DECK + 0.21));
  plug.add(at(solid(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 6), "graphite"), 0, DECK + 0.5));
  plug.add(at(solid(new THREE.CylinderGeometry(0.05, 0.065, 0.34, 20), "clayLight"), 0, DECK + 0.71));
  const sparkMat = new THREE.MeshStandardMaterial({ color: 0xfff1c2, emissive: 0xef4444, emissiveIntensity: 2.2, transparent: true, opacity: 0.95, depthWrite: false });
  sparkMat.userData.isFlame = true;
  sparkMat.userData.baseOpacity = 0.95;
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), sparkMat);
  spark.userData.isFlame = true;
  spark.position.set(0, DECK - 0.04, 0.02);
  plug.add(spark);
  stage.registerPart("spark_plug", plug, { anchor: [0, DECK + 0.62, 0.08], accent: "ember" });

  // The gas in the cylinder, between the piston crown and the head.
  const charge = gasVolume({ height: 0.5, radius: BORE_R - 0.01, openDeg: 160, color: "cobalt", opacity: 0.4 });
  stage.registerPart("charge", charge.group, { anchor: [-0.22, 0.06, 0.38], accent: "cobalt" });

  // Gas flows through the open valves.
  const lane = (pts) => [-0.05, 0.05].map((dz) => pts.map(([x, y]) => [x, y, dz]));
  const intakeFlow = flowRibbon({
    curves: lane([[-1.2, DECK + 0.46], [-0.75, DECK + 0.32], [-0.32, DECK + 0.06], [-0.18, DECK - 0.3], [-0.05, DECK - 0.62]]),
    radius: 0.05, color: "cobalt", speed: 0.7, particleCount: 26, opacity: 0.55,
  });
  const exhaustFlow = flowRibbon({
    curves: lane([[0.05, DECK - 0.62], [0.18, DECK - 0.3], [0.32, DECK + 0.06], [0.75, DECK + 0.32], [1.2, DECK + 0.46]]),
    radius: 0.05, color: "ember", speed: 0.7, particleCount: 26, opacity: 0.55,
  });

  // Outside the port mouths: volumetric air drawn in, and the hot exhaust jet leaving.
  const PORT_TILT = 0.32;
  const mouth = (s) => [s * (0.22 + 1.05 * Math.cos(PORT_TILT)), DECK + 0.14 + 1.05 * Math.sin(PORT_TILT)];
  const intakeAir = airVolume({
    x0: -0.85, length: 0.85, rInner: 0.02, rOuter: 0.16, rOuterEnd: 0.12, intakeFlare: 0.12,
    color: "cobalt", opacity: 0.5, speed: 0.8, puffCount: 26, swirl: 0.6,
  });
  const intakeAirFrame = at(new THREE.Group(), ...mouth(-1));
  intakeAirFrame.rotation.z = -PORT_TILT;
  intakeAirFrame.add(intakeAir.group);
  intakeFlow.group.add(intakeAirFrame);
  const exhaustJet = jetPlume({ x0: 0, length: 0.85, rStart: 0.12, rEnd: 0.2, speed: 0.9, intensity: 0.7, opacity: 0.8, sparkCount: 10, machDiamonds: 0 });
  const exhaustJetFrame = at(new THREE.Group(), ...mouth(1));
  exhaustJetFrame.rotation.z = PORT_TILT;
  exhaustJetFrame.add(exhaustJet.group);
  exhaustFlow.group.add(exhaustJetFrame);

  stage.registerPart("intake_flow", intakeFlow.group, { anchor: [-0.9, DECK + 0.36, 0.05], accent: "cobalt" });
  stage.registerPart("exhaust_flow", exhaustFlow.group, { anchor: [0.9, DECK + 0.36, 0.05], accent: "ember" });

  const GAS = {
    fresh: ["cobalt", 0.34],
    compressed: ["gold", 0.5],
    burning: ["ember", 0.72],
    spent: ["ember", 0.26],
  };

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
      const cr = Number(sim.compressionRatio ?? 10);
      const crownTDC = DECK - (2 * R) / (cr - 1); // clearance = stroke / (r - 1)
      const pinY = PIN_TDC - 2 * R * Number(sim.pistonFrac ?? 0);
      const crownY = pinY + (crownTDC - PIN_TDC);

      // Slider-crank, every position from the model; the crank turns clockwise seen from the front.
      crank.rotation.z = -Number(sim.crankDeg ?? 0) * DEG;
      piston.position.y = pinY;
      pistonBody.position.y = crownTDC - PIN_TDC;
      conrod.position.y = pinY;
      conrod.rotation.z = Number(sim.rodAngleDeg ?? 0) * DEG;

      charge.group.position.y = crownY;
      charge.setHeight(Math.max(0.02, DECK - crownY));
      const [gasColor, gasOpacity] = GAS[sim.gasPhase] || GAS.fresh;
      charge.setColor(gasColor);
      charge.setOpacity(gasOpacity);

      // Valves open down into the cylinder; the cam noses face their valves at peak lift.
      for (const [v, lift] of [[intake, sim.intakeLift], [exhaust, sim.exhaustLift]]) {
        v.moving.position.y = -MAX_LIFT * Number(lift ?? 0);
        const len = 0.26 + v.moving.position.y;
        v.vSpring.scale.y = len / 0.26;
        v.vSpring.position.y = 0.42 + len / 2;
      }
      const camDeg = Number(sim.camDeg ?? 0);
      camIn.cam.rotation.z = -(camDeg - 45) * DEG;
      camEx.cam.rotation.z = -(camDeg - 315) * DEG;

      spark.visible = Boolean(sim.sparkOn);
      const inLift = Number(sim.intakeLift ?? 0);
      const exLift = Number(sim.exhaustLift ?? 0);
      intakeFlow.update(safeDt, { opacityScale: inLift });
      exhaustFlow.update(safeDt, { opacityScale: exLift });
      intakeAirFrame.visible = inLift > 0;
      exhaustJetFrame.visible = exLift > 0;
      intakeAir.update(safeDt, { opacityScale: inLift, speedScale: 0.6 + inLift });
      exhaustJet.update(safeDt, { opacityScale: exLift, intensity: 0.5 + 0.4 * exLift, speedScale: 0.6 + exLift });
      stage.render(safeDt);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
