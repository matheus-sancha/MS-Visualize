#!/usr/bin/env node
// Standalone HTML Studio builder for "token-bucket" (2D Tactile Conceptual Studio).
//
//   node build.mjs [--out <page.html>]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { studioPage } from "../../engine/src/studio/director.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
// Runs only from the build folder (~/.ms-visualize/builds/token-bucket); the engine is at /root/.ms-visualize/engine.
const REPO_ROOT = "/root/.ms-visualize/engine";
const { buildSync } = createRequire(new URL("../../engine/package.json", import.meta.url))("esbuild");

const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "token-bucket.html");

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


// Progressive reveal: the bucket and its refill first, then requests and the server, then the 429 outlet.
const REVEAL_BUCKET = ["bucket", "refill_valve"];
const REVEAL_FLOW = ["bucket", "refill_valve", "requests", "serve_path"];
const REVEAL_ALL = null;

const STEPS = [
  {
    step: 0,
    tab: "Bucket",
    title: "A bucket of tokens with a refill valve",
    narration:
      "A token bucket rate limiter keeps a small store of tokens. The bucket holds at most four tokens and starts full, and a refill valve adds one token every second.",
    focus: ["bucket", "refill_valve"],
    reveal: REVEAL_BUCKET,
    camera: { preset: "bucket_focus", zoom: 1.0 },
    sim: { second: 0 },
    callouts: [{ target: "bucket_bottom", label: "Holds up to capacity", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 1,
    tab: "Spend",
    title: "Every request spends one token",
    narration:
      "Every request must take one token to reach the server. At t1 a single request arrives, spends one token, and passes straight through to the server; that token is gone.",
    focus: ["requests", "serve_path", "bucket"],
    reveal: REVEAL_FLOW,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { second: 1 },
    callouts: [{ target: "sec_1_top", label: "One request, one token", place: "top" }],
    tryOut: null,
  },
  {
    step: 2,
    tab: "Refill",
    title: "Quiet seconds refill the bucket, never past the brim",
    narration:
      "At t2 no request comes, and the valve tops the bucket back up to four. A full bucket throws any extra token away, so idle time saves up a burst of at most four.",
    focus: ["refill_valve", "bucket"],
    reveal: REVEAL_FLOW,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { second: 2 },
    callouts: [{ target: "refill_bottom", label: "Fixed refill rate", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 3,
    tab: "Burst",
    title: "A burst drains the bucket at once",
    narration:
      "At t3 the bursty client sends five requests at once. The full bucket pays for four of them in the same second. The fifth finds it empty and is rejected with HTTP 429, Too Many Requests.",
    focus: ["requests", "bucket", "serve_path", "reject_path"],
    reveal: REVEAL_ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { second: 3 },
    callouts: [{ target: "reject_top", label: "Empty bucket → 429", place: "top" }],
    tryOut: null,
  },
  {
    step: 4,
    tab: "Rate limit",
    title: "After the burst, the refill rate sets the pace",
    narration:
      "With the bucket empty, requests pass only as fast as tokens drip in: one per second on average. By t7, nine of the twelve requests were served and three were rejected. Switch to Steady below: the same twelve requests, spread evenly, lose only one.",
    focus: ["serve_path", "reject_path", "refill_valve"],
    reveal: REVEAL_ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { second: 7 },
    callouts: [{ target: "server_bottom", label: "Paced by the refill", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 5,
    tab: "Now you try",
    title: "Size the bucket for the burst",
    narration:
      "Capacity decides the biggest burst the limiter lets through, and the refill rate decides the long-run pace. Tune both until the bursty client loses nothing.",
    focus: null,
    reveal: REVEAL_ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { second: 7 },
    callouts: [{ target: "bucket_bottom", label: "Burst ≤ capacity", place: "bottom" }],
    tryOut: {
      prompt:
        "Stay on Bursty traffic. Open Tune and pick a Capacity and a Refill rate that serve all twelve requests, so Rejected reads 0 at t7.",
      checkSrc: "(sim) => sim.variant === 'bursty' && sim.second === 7 && sim.rejectedTotal === 0",
      successText:
        "Verified! A bucket of five or more absorbs the five-request burst, and two or more tokens a second keep up with the requests that follow.",
    },
  },
];

const html = studioPage({
  title: "How a Token Bucket Rate Limiter Works",
  about: "Tokens refill at a fixed rate · each request spends one",
  hint: "",
  sceneId: "token-bucket",
  themeDefault: "light",
  variants: [
    { name: "bursty", label: "Bursty traffic", defaults: { capacity: 4, refillRate: 1 } },
    { name: "steady", label: "Steady traffic", defaults: { capacity: 4, refillRate: 1 } },
  ],
  controls: [
    { id: "capacity", label: "Capacity", min: 2, max: 6, step: 1, unit: " tokens" },
    { id: "refillRate", label: "Refill rate", min: 1, max: 3, step: 1, unit: "/s" },
    { id: "second", label: "Time", min: 0, max: 7, step: 1, unit: "s" },
  ],
  telemetry: [
    { id: "second", label: "CLOCK", formatSrc: "(s) => `t${s.second}`" },
    { id: "tokens", label: "TOKENS", formatSrc: "(s) => `${s.tokens}/${s.capacity}`" },
    { id: "servedTotal", label: "SERVED", formatSrc: "(s) => `${s.servedTotal}/${s.arrivedTotal}`" },
    { id: "rejectedTotal", label: "REJECTED", formatSrc: "(s) => String(s.rejectedTotal)" },
  ],
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
