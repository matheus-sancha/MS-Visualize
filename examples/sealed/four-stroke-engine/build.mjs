#!/usr/bin/env node
// Standalone HTML Studio builder for "four-stroke-engine" (3D Physical CAD Studio).
//
//   node build.mjs [--out <page.html>]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { studioPage } from "../../engine/src/studio/director.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
// Runs only from the build folder (~/.ms-visualize/builds/four-stroke-engine); the engine is at /root/.ms-visualize/engine.
const REPO_ROOT = "/root/.ms-visualize/engine";
const { buildSync } = createRequire(new URL("../../engine/package.json", import.meta.url))("esbuild");

const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "four-stroke-engine.html");

// Automatically embed offline Kokoro narration when voice.json exists beside build.mjs
const voicePath = join(HERE, "voice.json");
const VOICE = existsSync(voicePath) ? JSON.parse(readFileSync(voicePath, "utf8")) : null;

const modelSrc = readFileSync(join(HERE, "model.mjs"), "utf8");

const bundleRes = buildSync({
  entryPoints: [join(HERE, "scene.mjs")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  nodePaths: [join(REPO_ROOT, "node_modules")],
});
const engineBundle = bundleRes.outputFiles[0].text;

const BOTTOM_END = ["cylinder", "crankcase", "piston", "conrod", "crankshaft"];
const ALL_PARTS = null;

const STEPS = [
  {
    step: 0,
    tab: "Engine",
    title: "A piston, a rod and a crank turn pressure into rotation",
    narration:
      "A four-stroke engine turns the pressure of burning fuel into rotation. A piston slides in a cylinder, and a connecting rod links it to the crankshaft, so the piston's up and down motion turns the crank. Here the piston sits at the very top, called top dead center.",
    focus: ["piston", "conrod", "crankshaft"],
    reveal: BOTTOM_END,
    camera: { preset: "bottom", zoom: 1.25 },
    sim: { crankDeg: 0 },
    callouts: [
      { target: "piston", label: "Piston", place: "right" },
      { target: "crankshaft", label: "Crankshaft", place: "right" },
    ],
    tryOut: null,
  },
  {
    step: 1,
    tab: "Intake",
    title: "Stroke 1, intake: the piston draws in fuel and air",
    narration:
      "The cylinder head closes the top, with two valves and a spark plug. On the intake stroke the piston moves down, and the intake valve opens, so a fresh mix of fuel and air flows in at about one bar, the pressure of the outside air.",
    focus: ["intake_valve", "intake_flow", "charge"],
    accents: { intake_valve: "cobalt", intake_flow: "cobalt", charge: "cobalt" },
    reveal: ALL_PARTS,
    camera: { preset: "cylinder", zoom: 1.1 },
    sim: { crankDeg: 90 },
    callouts: [
      { target: "intake_valve", label: "Intake valve open", place: "left" },
      { target: "charge", label: "Fresh fuel and air", place: "right" },
    ],
    tryOut: null,
  },
  {
    step: 2,
    tab: "Compression",
    title: "Stroke 2, compression: both valves shut and the mixture is squeezed",
    narration:
      "Both valves close and the piston rises, squeezing the mixture into a smaller and smaller space. Partway up it is already at 7.7 bar. At the top, a ten to one engine has squeezed it to a tenth of its volume, at 25.1 bar.",
    focus: ["charge", "piston"],
    accents: { charge: "gold", piston: "gold" },
    reveal: ALL_PARTS,
    camera: { preset: "cylinder", zoom: 1.1 },
    sim: { crankDeg: 320 },
    callouts: [
      { target: "charge", label: "Mixture squeezed", place: "right" },
      { target: "intake_valve", label: "Both valves shut", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 3,
    tab: "Power",
    title: "Stroke 3, power: the spark lights the mixture and the gas drives the piston down",
    narration:
      "Just before the top, the spark plug fires. The mixture burns in an instant, and the pressure leaps to about 75 bar. That hot gas shoves the piston down, which turns the crankshaft. Forty degrees past the top it still pushes at 23.1 bar. This is the only stroke that makes power.",
    focus: ["spark_plug", "charge", "piston", "crankshaft"],
    accents: { spark_plug: "ember", charge: "ember", piston: "orange", crankshaft: "orange" },
    reveal: ALL_PARTS,
    camera: { preset: "hero", zoom: 1.0 },
    sim: { crankDeg: 400 },
    callouts: [
      { target: "spark_plug", label: "Spark plug", place: "right" },
      { target: "charge", label: "Burning gas pushes down", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 4,
    tab: "Exhaust",
    title: "Stroke 4, exhaust: the piston pushes the burnt gas out",
    narration:
      "At the bottom of the power stroke, the exhaust valve opens. The piston rises again and pushes the burnt gas out through the exhaust port. Then the intake valve opens and the four strokes start over.",
    focus: ["exhaust_valve", "exhaust_flow", "charge"],
    accents: { exhaust_valve: "ember", exhaust_flow: "ember", charge: "ember" },
    reveal: ALL_PARTS,
    camera: { preset: "cylinder", zoom: 1.1 },
    sim: { crankDeg: 630 },
    callouts: [
      { target: "exhaust_valve", label: "Exhaust valve open", place: "right" },
      { target: "charge", label: "Burnt gas out", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 5,
    tab: "Timing",
    title: "Two crank turns per cycle, one camshaft turn",
    narration:
      "Each stroke is half a turn of the crankshaft, so one full cycle takes two turns. The camshafts above the valves are driven from the crankshaft, by a belt or chain not drawn here, at half its speed, so they turn once per cycle and open each valve exactly once. Use Crank angle in Tune to turn the engine by hand.",
    focus: ["camshafts", "intake_valve", "exhaust_valve", "crankshaft"],
    accents: { camshafts: "gold", intake_valve: "gold", exhaust_valve: "gold", crankshaft: "orange" },
    reveal: ALL_PARTS,
    camera: { preset: "hero", zoom: 1.0 },
    sim: { crankDeg: 90 },
    callouts: [
      { target: "camshafts", label: "Camshafts: half crank speed", place: "top" },
      { target: "crankshaft", label: "Crankshaft: two turns per cycle", place: "right" },
    ],
    tryOut: null,
  },
  {
    step: 6,
    tab: "Now you try",
    title: "Squeeze harder, waste less heat",
    narration:
      "The harder the engine squeezes the mixture before it burns, the more of the fuel's heat becomes work. In the ideal cycle, ten to one turns 60.2% of the heat into work. Real engines lose much more to friction and cooling, and petrol engines stop near twelve to fourteen to one, because a harder squeeze makes the mixture knock.",
    focus: null,
    reveal: ALL_PARTS,
    camera: { preset: "hero", zoom: 1.0 },
    sim: { crankDeg: 400 },
    callouts: [{ target: "charge", label: "Compression ratio", place: "left" }],
    tryOut: {
      prompt: "Open Tune and raise the Compression ratio until the ideal efficiency reads at least 62%.",
      checkSrc: "(sim) => sim.idealEffPct >= 62",
      successText:
        "Verified! At 12:1 or more the ideal cycle turns at least 63% of the heat into work, and the piston crown now stops closer to the head.",
    },
  },
];

const html = studioPage({
  title: "How a Four-Stroke Engine Works",
  about: "One cylinder, cut open · ideal Otto cycle numbers",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "four-stroke-engine",
  themeDefault: "light",
  variants: [
    { name: "everyday", label: "Everyday car (10:1)", defaults: { compressionRatio: 10 } },
    { name: "high", label: "High compression (12:1)", defaults: { compressionRatio: 12 } },
  ],
  controls: [
    { id: "crankDeg", label: "Crank angle", min: 0, max: 715, step: 5, unit: "°" },
    { id: "compressionRatio", label: "Compression ratio", min: 6, max: 14, step: 1, unit: ":1" },
  ],
  telemetry: [
    { id: "strokeName", label: "STROKE", formatSrc: "(s) => s.strokeName" },
    { id: "crankDeg", label: "CRANK", formatSrc: "(s) => `${s.crankDeg}°`" },
    { id: "pressureBar", label: "PRESSURE", formatSrc: "(s) => `${s.pressureBar.toFixed(1)} bar`" },
    { id: "idealEffPct", label: "IDEAL EFF", formatSrc: "(s) => `${s.idealEffPct.toFixed(1)}%`" },
  ],
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
