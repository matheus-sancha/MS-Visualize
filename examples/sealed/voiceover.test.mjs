// Each sealed example ships two pages: <slug>.sealed.html, byte for byte as the verifiers judged it,
// and <slug>.html, the same page after the Kokoro voiceover. These tests hold the voiced page to the
// seal: the voiceover is the only thing it adds, so review.json's verdicts still cover it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { verifyReviewFile } from "../../scripts/studio-review.mjs";
import { extractStudioConfigFromHtml } from "../../scripts/studio-voice.mjs";

const SEALED = fileURLToPath(new URL(".", import.meta.url));
const slugs = readdirSync(SEALED, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

test("there are sealed examples to check", () => {
  assert.ok(slugs.length >= 2, `expected the Engine A and Engine C examples, found ${slugs.join(", ")}`);
});

for (const slug of slugs) {
  const dir = join(SEALED, slug);
  const sealedPath = join(dir, `${slug}.sealed.html`);
  const voicedPath = join(dir, `${slug}.html`);

  test(`${slug}: review.json seals the pre-voice page`, () => {
    const res = verifyReviewFile({
      htmlPath: sealedPath,
      reviewPath: join(dir, "review.json"),
      modelPath: join(dir, "model.mjs"),
    });
    assert.deepEqual(res.errors, []);
    assert.equal(res.ok, true);
  });

  test(`${slug}: the voiced page is the sealed page plus its voiceover, nothing else`, () => {
    const sealed = readFileSync(sealedPath, "utf8");
    const voiced = readFileSync(voicedPath, "utf8");
    const parts = sealed.split('"voice":null');
    assert.equal(parts.length, 2, "the sealed page has exactly one empty voice slot");
    const [head, tail] = parts;
    assert.ok(voiced.startsWith(`${head}"voice":{`), "everything before the voice slot is unchanged");
    assert.ok(voiced.endsWith(tail), "everything after the voice slot is unchanged");
    // The slot must parse as one JSON object, so it cannot smuggle in other keys such as `},"steps":[...]`.
    const slot = voiced.slice(head.length + '"voice":'.length, voiced.length - tail.length);
    let voice;
    assert.doesNotThrow(() => (voice = JSON.parse(slot)), "the voice slot holds exactly one JSON value");
    assert.ok(voice && typeof voice === "object" && !Array.isArray(voice), "the voice slot holds an object");
    assert.ok(Object.keys(voice).length > 0, "the voice slot is not empty");
  });

  test(`${slug}: every step of every variant has a spoken clip`, () => {
    const config = extractStudioConfigFromHtml(readFileSync(voicedPath, "utf8"));
    assert.ok(config.voice, "the page embeds a voiceover");
    for (const { name } of config.variants) {
      const clips = config.voice.variants[name];
      assert.equal(clips?.length, config.steps.length, `variant ${name}: one clip per step`);
      clips.forEach((clip, k) => {
        assert.match(clip.type, /^audio\//, `variant ${name}, step ${k}: audio type`);
        assert.ok(clip.audio.length > 1000, `variant ${name}, step ${k}: audio data`);
        assert.ok(clip.duration > 1, `variant ${name}, step ${k}: duration`);
      });
    }
  });
}
