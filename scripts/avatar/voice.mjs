#!/usr/bin/env node
/**
 * Builds the avatar's narration files from src/data/avatarScripts.ts:
 *
 *   public/avatar/audio/<id>.mp3      the voice
 *   public/avatar/lipsync/<id>.json   mouth cues, in Rhubarb Lip Sync's JSON format
 *   public/avatar/captions/<id>.json  caption lines with measured timings
 *
 * Usage:
 *   npm run avatar:voice                             synthesise every chapter with Kokoro (local, offline)
 *   npm run avatar:voice -- --only skills,projects   only these chapters
 *   npm run avatar:voice -- --voice am_puck          another Kokoro voice
 *   npm run avatar:voice -- --recordings ~/takes     use your own recordings (<id>.wav, .mp3 or .m4a)
 *                                                    and only generate cues and captions for them
 *
 * Needs Node 23.6 or newer (it imports the TypeScript data file directly),
 * ffmpeg, whisper-cli (whisper.cpp) for word timings, and the Python
 * environment created by scripts/avatar/setup.sh. Details: docs/meet-sourav.md.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chapters, pronunciations } from "../../src/data/avatarScripts.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const only = option("only")?.split(",");
const unknown = only?.filter((id) => !chapters.some((c) => c.id === id));
if (unknown?.length) {
  console.error(`No chapter called: ${unknown.join(", ")}. Chapters: ${chapters.map((c) => c.id).join(", ")}`);
  process.exit(1);
}

const kokoroHome = process.env.KOKORO_HOME ?? path.join(homedir(), ".cache", "kokoro");
const python = path.join(kokoroHome, ".venv", "bin", "python");
if (!existsSync(python)) {
  console.error(`No Python environment at ${python}. Run scripts/avatar/setup.sh once, then try again.`);
  process.exit(1);
}

const recordings = option("recordings");
const work = mkdtempSync(path.join(tmpdir(), "avatar-voice-"));
const job = {
  chapters: chapters.filter((c) => !only || only.includes(c.id)).map((c) => ({ id: c.id, text: c.text })),
  pronunciations,
  voice: option("voice") ?? "am_michael",
  speed: Number(option("speed") ?? 1),
  tempo: Number(option("tempo") ?? 1),
  body: Number(option("body") ?? 0),
  recordings: recordings ? path.resolve(recordings.replace(/^~(?=\/)/, homedir())) : null,
  models: path.join(kokoroHome, "models"),
  whisperModel: process.env.WHISPER_MODEL ?? path.join(homedir(), ".cache", "whisper", "ggml-base.en.bin"),
  out: path.join(root, "public", "avatar"),
  work,
};
const jobFile = path.join(work, "job.json");
writeFileSync(jobFile, JSON.stringify(job, null, 2));

const result = spawnSync(python, [path.join(here, "voice.py"), jobFile], { stdio: "inherit" });
rmSync(work, { recursive: true, force: true });
process.exit(result.status ?? 1);
