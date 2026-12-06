# MS-Visualize

The engine behind the team's `visualize` skill. From a one-line prompt it builds one standalone, offline HTML explainer: a 3D cutaway (Engine A) or a 2D tactile instrument (Engine C), driven by a tested model, checked in headless Chrome and signed off by two fresh-context reviewers. The skill that drives this engine lives in [MS-Skills](https://github.com/matheus-sancha/MS-Skills); this repo holds the engine code, its tests and its examples.

## Credit

MS-Visualize is seeded from [Aaryan1524/Visualize](https://github.com/Aaryan1524/Visualize) at commit [`4df453c54ea48ecc51a9f219ad4f1ceae07bcfe4`](https://github.com/Aaryan1524/Visualize/tree/4df453c54ea48ecc51a9f219ad4f1ceae07bcfe4) (v3.2.0), imported as a tree rather than a GitHub fork. Visualize is by Aaryan and is MIT licensed; its [`LICENSE`](LICENSE) is kept here unchanged. Upstream's own README is kept as [`UPSTREAM-README.md`](UPSTREAM-README.md), and its [`CONTRIBUTING.md`](CONTRIBUTING.md), [`SECURITY.md`](SECURITY.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) are upstream's too.

## Parity checklist

The bar is full parity with Visualize v3.2.0. A box is ticked only by the PR that shows that capability working in this repo.

- [ ] Engine A: 3D CAD with Three.js and volumetric shaders
- [ ] Engine C: 2D tactile instruments
- [ ] The director shell
- [ ] `simModel(params, variant, t?)` as the single source of truth
- [ ] "Now You Try" challenges
- [ ] Variants
- [ ] Tune sliders
- [ ] Dim & Illuminate
- [ ] Progressive Reveal
- [ ] The callout budget
- [ ] Light and dark themes
- [ ] The Kokoro offline voiceover
- [ ] `check-studio`
- [ ] The dual fresh-context verifiers
- [ ] The `studio-review` seal

## Develop

Upstream's toolchain: Node.js 24 or later and pnpm 11.

```sh
pnpm install --frozen-lockfile
npm test             # engine, part, script and example model tests
npm run typecheck    # tsc --noEmit
```

CI (`.github/workflows/ci.yml`) runs these two on every pull request and on `main`. The engine's npm scripts `check:studio`, `check:reproducible`, `studio-review` and `studio-voice` are inherited from upstream; see [`UPSTREAM-README.md`](UPSTREAM-README.md) for how they are used.
