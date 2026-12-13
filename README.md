# MS-Visualize

The engine behind the team's `visualize` skill. From a one-line prompt it builds one standalone, offline HTML explainer: a 3D cutaway (Engine A) or a 2D tactile instrument (Engine C), driven by a tested model, checked in headless Chrome and signed off by two fresh-context reviewers. The skill that drives this engine lives in [MS-Skills](https://github.com/matheus-sancha/MS-Skills); this repo holds the engine code, its tests and its examples.

## Credit

MS-Visualize is seeded from [Aaryan1524/Visualize](https://github.com/Aaryan1524/Visualize) at commit [`4df453c54ea48ecc51a9f219ad4f1ceae07bcfe4`](https://github.com/Aaryan1524/Visualize/tree/4df453c54ea48ecc51a9f219ad4f1ceae07bcfe4) (v3.2.0), imported as a tree rather than a GitHub fork. Visualize is by Aaryan and is MIT licensed; its [`LICENSE`](LICENSE) is kept here unchanged. Upstream's own README is kept as [`UPSTREAM-README.md`](UPSTREAM-README.md), and its [`CONTRIBUTING.md`](CONTRIBUTING.md), [`SECURITY.md`](SECURITY.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) are upstream's too.

## Parity checklist

The bar is full parity with Visualize v3.2.0. A box is ticked only by the PR that shows that capability working in this repo.

- [x] Engine A: 3D CAD with Three.js and volumetric shaders
- [x] Engine C: 2D tactile instruments
- [x] The director shell
- [x] `simModel(params, variant, t?)` as the single source of truth
- [x] "Now You Try" challenges
- [x] Variants
- [x] Tune sliders
- [x] Dim & Illuminate
- [x] Progressive Reveal
- [x] The callout budget
- [x] Light and dark themes
- [x] The Kokoro offline voiceover
- [x] `check-studio`
- [x] The dual fresh-context verifiers
- [x] The `studio-review` seal

## Sealed examples

[`examples/sealed/`](examples/sealed/) holds the explainers the `visualize` skill built end to end from a one-line prompt, one folder per page, as the proof behind the parity boxes. Each folder holds:

- `<slug>.html`: the explainer as the skill delivers it, with its Kokoro voiceover. The Sound button (or the M key) turns the voice off.
- `<slug>.sealed.html`: the same page before voiceover, kept byte for byte as the two verifiers judged it.
- `review.json`: both verifier verdicts, bound to the sealed page's SHA-256.
- The build sources the skill wrote: `model.mjs`, `model.test.mjs`, `scene.mjs` and `build.mjs`. `build.mjs` is the skill's copy, which runs from the skill's build folder (`~/.ms-visualize/builds/<slug>`), not from here.

The skill seals the page first and records the voiceover after (its steps 7 and 8), so the voice never changes what the verifiers judged. `npm test` runs each folder's model tests and `examples/sealed/voiceover.test.mjs`, which checks that `review.json` still seals the sealed page and that the voiced page is that page with its voiceover filled in and nothing else changed.

| Page | Engine | Prompt |
|---|---|---|
| [`token-bucket`](examples/sealed/token-bucket/) | C, 2D tactile instrument | "explain how a token bucket rate limiter works" |
| [`four-stroke-engine`](examples/sealed/four-stroke-engine/) | A, 3D cutaway | "explain how a four-stroke piston engine works" |

To check a seal again: `node scripts/studio-review.mjs verify examples/sealed/<slug>/<slug>.sealed.html --review examples/sealed/<slug>/review.json --model examples/sealed/<slug>/model.mjs`. It checks the page's and the model's SHA-256 against `review.json` and that no blocker is open; the screenshots the verifiers judged stay in the build folder, so their hashes are checked only at sealing time, with `--shots`.

## Blender models

Engine A's primitives build every solid from cylinders, boxes and tubes in code. For a part they can't shape well (a valve body with a bore through it, a bonnet with studs, a flanged actuator), model it in Blender and load it with `glbPart`; the page stays interactive and offline. The pilot is [`examples/subsea-gate-valve/`](examples/subsea-gate-valve/), from MS-Visualize #11.

- **Script, not hand modelling.** Each model is a Python script under [`scripts/blender/`](scripts/blender/) that builds the part and exports a `.glb`. Commit both the script and the `.glb`: CI has no Blender.
- **Pinned version: Blender 5.3.1** (Linux x64 build, `https://download.blender.org/release/Blender5.3/blender-5.3.1-linux-x64.tar.xz`). It runs headless in a cloud session with no install beyond unpacking the tarball:
  ```sh
  blender --background --factory-startup --python scripts/blender/gate-valve.py -- \
      --out examples/subsea-gate-valve/assets/gate-valve.glb
  ```
  Two runs on this version write byte-identical files.
- **Units and axes.** Model in the page's units, Z-up in Blender; the export turns it Y-up. Name every object the page will address: the name becomes the node name `glbPart` returns. Draw moving parts in one position and set their origins where the page moves or scales them.
- **Size budget: at most 1 MB per `.glb`.** It is inlined as base64, about a third larger. No textures or materials (`glbPart` replaces them with clay), no UVs, and no Draco or meshopt compression: `glbPart` refuses them, since their decoders would have to be inlined too. The gate valve is 0.27 MB as `.glb`, about 0.36 MB of its 1.06 MB sealed page.
- **Booleans.** Use the `MANIFOLD` solver and check each result is still closed (the gate valve script raises on a non-manifold edge): the `EXACT` solver produced broken shapes on touching faces.

The pilot also holds `compare/`: the same camera on the Blender model and on a valve built only from primitives.

## Develop

Upstream's toolchain: Node.js 24 or later and pnpm 11.

```sh
pnpm install --frozen-lockfile
npm test             # engine, part, script and example model tests
npm run typecheck    # tsc --noEmit
npm run check:studio        # builds three Studio examples and checks each in headless Chrome
npm run check:reproducible  # builds every example twice and requires byte-identical pages
```

CI (`.github/workflows/ci.yml`) runs all four on every pull request and on `main`. The engine's npm scripts `studio-review` and `studio-voice` are inherited from upstream; see [`UPSTREAM-README.md`](UPSTREAM-README.md) for how they and the checks are used.

### Browser

`check-studio`, the screenshot tooling (`shoot`, `verify`, the export and drawing checks) and every other script that opens a page find Chrome through one setting: the **`CHROME_PATH`** environment variable, the path of a Chrome or Chromium executable. Unset, it defaults to `/opt/pw-browsers/chromium`, the Chromium pre-installed in a Claude Code cloud session, so the checks run there with no install step. Anywhere else, set it, for example `CHROME_PATH=/usr/bin/google-chrome` on Linux or `CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` on macOS. When it names a file that does not exist, the checks stop at once with an error that names `CHROME_PATH`. Nothing else in the repo picks a browser: the lookup lives in `scripts/lib/browser.mjs`. Upstream's own docs no longer hold on this point: Chrome is not auto-detected here, whatever `UPSTREAM-README.md` and `CONTRIBUTING.md` say, and `CHROME_PATH` is needed anywhere but a cloud session.
