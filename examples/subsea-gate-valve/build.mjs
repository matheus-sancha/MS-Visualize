#!/usr/bin/env node
// Subsea gate valve: Engine A pilot whose solids come from a Blender .glb (MS-Visualize #11).
//
//   node examples/subsea-gate-valve/build.mjs [--out <page.html>]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { studioPage } from "../../src/studio/director.mjs";

const { buildSync } = createRequire(new URL("../../package.json", import.meta.url))("esbuild");
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(ROOT, "dist", "subsea-gate-valve.html");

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
  loader: { ".glb": "binary" },
});
const engineBundle = bundleRes.outputFiles[0].text;

const ALL = ["body", "gate", "stem", "actuator", "piston", "spring", "fluid", "flow"];

const STEPS = [
  {
    step: 0,
    tab: "Valve",
    title: "A gate valve on a subsea tree, held shut by a spring",
    narration:
      "This wing valve sits on the side of a subsea tree and holds back the well. A slab gate slides across the bore, and a hydraulic actuator on top moves it. With no control pressure, it stays shut.",
    focus: null,
    reveal: ALL,
    camera: { preset: "hero", zoom: 0.8 },
    sim: { controlPsi: 0 },
    callouts: [
      { target: "gate", label: "Slab gate", place: "left" },
      { target: "actuator", label: "Hydraulic actuator", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 1,
    tab: "Gate",
    title: "Closed: the solid part of the gate blocks the bore",
    narration:
      "The gate is a thick slab with a hole, called the port. Closed, the solid part sits across the bore and presses on the seats either side, so well pressure stays upstream.",
    focus: ["gate", "body", "flow"],
    reveal: ALL,
    camera: { preset: "gate", zoom: 0.86 },
    sim: { controlPsi: 0 },
    callouts: [
      { target: "gate", label: "Gate, port above the bore", place: "left" },
      { target: "flow", label: "Well pressure upstream", place: "right" },
    ],
    tryOut: null,
  },
  {
    step: 2,
    tab: "Pressure",
    title: "Control fluid above the piston pushes everything down",
    narration:
      "To open, the control system sends fluid at about 3,000 psi into the chamber above the piston. The piston, stem and gate move down together, squeezing the spring.",
    focus: ["fluid", "piston", "stem"],
    reveal: ALL,
    camera: { preset: "actuator", zoom: 0.95 },
    sim: { controlPsi: 3000 },
    callouts: [
      { target: "fluid", label: "Control fluid, 3,000 psi", place: "right" },
      { target: "piston", label: "Piston", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 3,
    tab: "Open",
    title: "Open: the port lines up with the bore",
    narration:
      "At the bottom of its stroke the port lines up with the bore, and the well flows straight through. The gate overlaps the seats first, so flow only starts partway down.",
    focus: ["gate", "flow"],
    reveal: ALL,
    camera: { preset: "gate", zoom: 0.86 },
    sim: { controlPsi: 3000 },
    callouts: [
      { target: "gate", label: "Port in line with the bore", place: "left" },
      { target: "flow", label: "Full-bore flow", place: "right" },
    ],
    tryOut: null,
  },
  {
    step: 4,
    tab: "Fail-safe",
    title: "Lose the pressure and the spring shuts the well",
    narration:
      "If control pressure is lost, nothing holds the piston down. The spring, helped by well pressure pushing up on the stem, drives the gate back up and the valve closes itself.",
    focus: ["spring", "stem", "gate"],
    reveal: ALL,
    camera: { preset: "hero", zoom: 0.8 },
    sim: { controlPsi: 0 },
    callouts: [
      { target: "spring", label: "Spring closes the valve", place: "right" },
      { target: "stem", label: "Well pressure pushes the stem up", place: "left" },
    ],
    tryOut: null,
  },
  {
    step: 5,
    tab: "Try it",
    title: "The spring alone is enough to close it",
    narration:
      "Switch to the 2,000 psi well and open Tune. The stem helps less here, so the valve opens at a lower pressure. Cut the control pressure and the spring closes it almost on its own.",
    focus: ["piston", "spring", "fluid"],
    reveal: ALL,
    camera: { preset: "hero", zoom: 0.8 },
    sim: { controlPsi: 3000 },
    callouts: [{ target: "spring", label: "Spring force", place: "right" }],
    tryOut: {
      prompt: "Switch to the 2,000 psi well, then drag Control pressure to 0 psi.",
      checkSrc: "(sim) => sim.variant === 'lp' && sim.controlPsi === 0 && sim.openPct === 0",
      successText: "Verified! With no control pressure the 45,000 lbf spring preload shuts the valve, even with little help from the well.",
    },
  },
];

const html = studioPage({
  title: "Subsea Gate Valve",
  about: "3D Physical CAD Studio · solids modelled in Blender",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "subsea-gate-valve",
  themeDefault: "light",
  variants: [
    { name: "hp", label: "10,000 psi well", defaults: { wellPsi: 10000 } },
    { name: "lp", label: "2,000 psi well", defaults: { wellPsi: 2000 } },
  ],
  controls: [{ id: "controlPsi", label: "Control pressure", min: 0, max: 5000, step: 25, unit: " psi" }],
  telemetry: [
    { id: "openPct", label: "Gate travel", formatSrc: "(s) => `${s.openPct}%`" },
    { id: "flowPct", label: "Bore open", formatSrc: "(s) => `${s.flowPct}%`" },
    { id: "fullOpenPsi", label: "Full open at", formatSrc: "(s) => `${s.fullOpenPsi} psi`" },
  ],
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
