import type { MouthShape } from "./types";

/**
 * Lip-sync engine. It knows about time and mouth shapes and nothing about
 * three.js or any particular character: a rig asks it for the shape at the
 * audio's current time and applies that however it can (morph targets, a jaw
 * bone, or the placeholder's drawn mouth).
 *
 * The cue format is Rhubarb Lip Sync's JSON export:
 *   { "mouthCues": [{ "start": 0.0, "end": 0.12, "value": "X" }, ...] }
 */

export type MouthCue = { start: number; end: number; value: MouthShape };

export const MOUTH_SHAPES: readonly MouthShape[] = ["A", "B", "C", "D", "E", "F", "G", "H", "X"];
const SHAPE_SET = new Set<string>(MOUTH_SHAPES);

/** Reads a Rhubarb JSON file. Resolves to null when it is missing or malformed, never throws. */
export async function loadMouthCues(url: string | null, signal?: AbortSignal): Promise<MouthCue[] | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    const raw = (data as { mouthCues?: unknown }).mouthCues;
    if (!Array.isArray(raw)) return null;
    const cues = raw.filter(
      (c): c is MouthCue =>
        typeof c?.start === "number" && typeof c?.end === "number" && c.end > c.start && SHAPE_SET.has(c?.value),
    );
    return cues.length ? cues.sort((a, b) => a.start - b.start) : null;
  } catch {
    return null;
  }
}

/** Answers "which mouth shape at time t" for one narration clip. */
export class LipSync {
  private index = 0;

  constructor(private readonly cues: MouthCue[]) {}

  shapeAt(time: number): MouthShape {
    const cues = this.cues;
    let i = this.index;
    // Playback moves forward a frame at a time, so the answer is nearly always this cue or the next.
    if (i >= cues.length || time < cues[i].start || time >= cues[i].end) {
      if (i + 1 < cues.length && time >= cues[i + 1].start && time < cues[i + 1].end) {
        i += 1;
      } else {
        // A seek, a replay or a new chapter: find the cue by binary search.
        let lo = 0;
        let hi = cues.length - 1;
        i = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (time < cues[mid].start) hi = mid - 1;
          else if (time >= cues[mid].end) lo = mid + 1;
          else {
            i = mid;
            break;
          }
        }
        if (i < 0) return "X"; // in a gap, or past the last cue
      }
      this.index = i;
    }
    return cues[i].value;
  }
}

/**
 * Fallback for a clip that has audio but no cue file: open the mouth with the
 * loudness of the voice. It tracks syllables, not phonemes, so lips will not
 * close on a "p" or round on an "oo". It is still driven by the audio; the
 * mouth never moves at random.
 */
export function shapeFromLevel(level: number): MouthShape {
  if (level < 0.06) return "X";
  if (level < 0.18) return "B";
  if (level < 0.38) return "C";
  return "D";
}

/**
 * How each shape looks, as three numbers any rig can use:
 * `open` (jaw), `wide` (corners pulled back), `round` (lips pushed forward).
 */
export const MOUTH_PARAMS: Record<MouthShape, { open: number; wide: number; round: number }> = {
  X: { open: 0, wide: 0, round: 0 },
  A: { open: 0, wide: 0.1, round: 0 }, // P, B, M: lips pressed together
  B: { open: 0.22, wide: 0.55, round: 0 }, // K, S, T and "ee": teeth close
  C: { open: 0.5, wide: 0.3, round: 0 }, // "eh", "ae"
  D: { open: 0.9, wide: 0.2, round: 0 }, // "ah": wide open
  E: { open: 0.5, wide: 0, round: 0.5 }, // "aw", "er": slightly rounded
  F: { open: 0.22, wide: 0, round: 1 }, // "oo", W: puckered
  G: { open: 0.16, wide: 0.25, round: 0 }, // F, V: teeth on the lower lip
  H: { open: 0.42, wide: 0.15, round: 0 }, // L: tongue raised behind the teeth
};

/**
 * Moves a set of per-shape weights (indexed like MOUTH_SHAPES) toward the
 * target shape. Call it once per frame; `rate` is how quickly the mouth moves.
 */
export function stepMouthWeights(weights: Float32Array, target: MouthShape, dt: number, rate = 22) {
  const k = 1 - Math.exp(-rate * dt);
  for (let i = 0; i < MOUTH_SHAPES.length; i++) {
    const goal = MOUTH_SHAPES[i] === target ? 1 : 0;
    weights[i] += (goal - weights[i]) * k;
  }
}

/** Blends the per-shape weights down to open / wide / round, written into `out`. */
export function mouthParams(weights: Float32Array, out: { open: number; wide: number; round: number }) {
  out.open = 0;
  out.wide = 0;
  out.round = 0;
  for (let i = 0; i < MOUTH_SHAPES.length; i++) {
    const p = MOUTH_PARAMS[MOUTH_SHAPES[i]];
    out.open += p.open * weights[i];
    out.wide += p.wide * weights[i];
    out.round += p.round * weights[i];
  }
  return out;
}

/**
 * Morph-target names to look for on a real model, per mouth shape, in order of
 * preference. The first set is the Oculus viseme set (Ready Player Me, VRoid
 * exports and most avatar tools); the second is a plain "mouth_A" naming that a
 * custom character can use to match Rhubarb directly.
 */
export const VISEME_TARGETS: Record<MouthShape, string[]> = {
  X: ["viseme_sil", "mouth_X"],
  A: ["viseme_PP", "mouth_A"],
  B: ["viseme_kk", "viseme_SS", "viseme_I", "mouth_B"],
  C: ["viseme_E", "mouth_C"],
  D: ["viseme_aa", "mouth_D"],
  E: ["viseme_O", "mouth_E"],
  F: ["viseme_U", "mouth_F"],
  G: ["viseme_FF", "mouth_G"],
  H: ["viseme_nn", "viseme_DD", "mouth_H"],
};
