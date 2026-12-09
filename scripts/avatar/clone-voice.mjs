#!/usr/bin/env node
/**
 * Speaks every chapter of src/data/avatarScripts.ts in a voice cloned from a
 * reference recording, on this machine, with nothing uploaded.
 *
 *   npm run avatar:clone -- --reference ~/voice/me.wav --out ~/voice/takes
 *   npm run avatar:voice -- --recordings ~/voice/takes
 *
 * The first command writes <id>.wav takes; the second is the normal pipeline
 * and turns them into the MP3s, mouth cues and captions the site serves.
 * Because the hand-over is just a folder of WAV files, any other source of
 * takes (a microphone, a different model, a hosted provider) fits the same way.
 *
 * Options: --only intro,skills   --takes 3   --exaggeration 0.5   --cfg 0.5   --seed 7
 *          --say "Kashyap=Kash-yap"  try another respelling of a word (empty = as written)
 *          --compare <other.wav>  score likeness against a second recording of
 *                                 the same person instead of the reference
 *
 * The reference should be 10 to 20 seconds of one person speaking clearly,
 * with no music. Keep it, and the takes, OUTSIDE the repository: public/ is
 * published to the web.
 *
 * Needs a Python environment with chatterbox-tts at $CHATTERBOX_HOME
 * (default ~/.cache/chatterbox/.venv). See docs/meet-sourav.md.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chapters, clonePronunciations } from "../../src/data/avatarScripts.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const expand = (p) => path.resolve(p.replace(/^~(?=\/)/, homedir()));

const reference = option("reference");
const out = option("out");
if (!reference || !out) {
  console.error("Usage: npm run avatar:clone -- --reference <voice.wav> --out <folder for takes>");
  process.exit(1);
}
if (!existsSync(expand(reference))) {
  console.error(`No reference recording at ${expand(reference)}`);
  process.exit(1);
}

const home = process.env.CHATTERBOX_HOME ?? path.join(homedir(), ".cache", "chatterbox");
const python = path.join(home, ".venv", "bin", "python");
if (!existsSync(python)) {
  console.error(`No Python environment at ${python}. Create it first; see docs/meet-sourav.md.`);
  process.exit(1);
}

const only = option("only")?.split(",");
// --say "Kashyap=Kash-yap,Sourav=" overrides the respellings for this run; an empty value means "as written".
const said = { ...clonePronunciations };
for (const pair of option("say")?.split(",") ?? []) {
  const [written, spoken] = pair.split("=");
  if (spoken) said[written] = spoken;
  else delete said[written];
}
const work = mkdtempSync(path.join(tmpdir(), "avatar-clone-"));
const jobFile = path.join(work, "job.json");
writeFileSync(
  jobFile,
  JSON.stringify({
    chapters: chapters.filter((c) => !only || only.includes(c.id)).map((c) => ({ id: c.id, text: c.text })),
    pronunciations: said,
    reference: expand(reference),
    compare: option("compare") ? expand(option("compare")) : null,
    out: expand(out),
    takes: Number(option("takes") ?? 3),
    exaggeration: Number(option("exaggeration") ?? 0.5),
    cfgWeight: Number(option("cfg") ?? 0.5),
    seed: Number(option("seed") ?? 7),
    whisperModel: process.env.WHISPER_MODEL ?? path.join(homedir(), ".cache", "whisper", "ggml-large-v3-turbo-q5_0.bin"),
  }),
);
const result = spawnSync(python, [path.join(here, "clone-voice.py"), jobFile], { stdio: "inherit" });
rmSync(work, { recursive: true, force: true });
process.exit(result.status ?? 1);
