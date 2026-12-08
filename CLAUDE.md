# MS-Visualize: repo rules

The `visualize` engine, seeded from Aaryan1524/Visualize v3.2.0 (see `README.md`). MS-Home's team rules and `docs/coding-standards.md` apply here too. `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` and `UPSTREAM-README.md` are upstream's: where they name upstream's issues, maintainers or process, the team's rules win.

## Rules

1. **Engine code lives here, never in MS-Skills.** Scripts, `src/`, templates, tests, examples and `package.json` belong in this repo. MS-Skills holds only the `visualize` skill's Markdown, which drives a clone of this repo.
2. **The parity checklist.** The README's parity checklist has one box per v3.2.0 capability. Tick a box only in the PR that shows that capability working here, and link the proof in the PR body. Never untick or remove a box without an issue that says so.
3. **Checks before a PR.** With Node 24 and pnpm 11, run what CI runs and get all four green:
   ```sh
   pnpm install --frozen-lockfile
   npm test
   npm run typecheck
   npm run check:studio
   npm run check:reproducible
   ```
4. **One browser setting.** Every script that opens a page finds Chrome through `CHROME_PATH`, which defaults to the cloud session's `/opt/pw-browsers/chromium` (see the README's "Browser"). Never add another browser lookup.
5. **Personal scope.** No example, fixture or test names Matheus's employer, its work, or any real finance amount. Fixtures and examples hold made-up values only.

## Working with upstream code

- Code stays as upstream wrote it unless an issue asks for the change; the legacy v2.0 2.5D engine and its examples stay for now.
- Pulling a later upstream release is its own issue.
