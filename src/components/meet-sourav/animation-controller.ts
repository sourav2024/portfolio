import {
  AnimationMixer,
  LoopRepeat,
  Quaternion,
  Euler,
  type AnimationAction,
  type AnimationClip,
  type Bone,
  type Mesh,
  type Object3D,
} from "three";
import { MOUTH_SHAPES, VISEME_TARGETS, mouthParams, stepMouthWeights } from "./lip-sync";
import { AVATAR_STATES, type AvatarSignals, type AvatarState, type MouthShape } from "./types";

/**
 * Animation control for the avatar.
 *
 * Two things live here:
 *   - the pose table the placeholder character animates from, and
 *   - AvatarAnimationController, which drives a rigged GLB with an
 *     AnimationMixer and fills in whatever the model lacks.
 */

/* ────────────────────────────── shared timing ────────────────────────────── */

/** Blinks at natural, uneven intervals. `value()` is 0 with eyes open and 1 with eyes shut. */
export class Blinker {
  private next = 1.2;
  private started = -1;

  value(elapsed: number): number {
    if (this.started < 0 && elapsed >= this.next) this.started = elapsed;
    if (this.started < 0) return 0;
    const t = (elapsed - this.started) / 0.15;
    if (t >= 1) {
      this.started = -1;
      // Usually a few seconds apart; now and then a quick double blink.
      this.next = elapsed + (Math.random() < 0.15 ? 0.22 : 2.2 + Math.random() * 3.4);
      return 0;
    }
    return Math.sin(t * Math.PI);
  }
}

/* ──────────────────────────── placeholder poses ──────────────────────────── */

/**
 * A pose for the placeholder character, in radians. Arm values are the same
 * for both sides; the character mirrors them. `raise` lifts an arm forward,
 * `out` lifts it sideways, `bend` folds the elbow and `turn` swings the
 * forearm outward.
 */
export type Pose = {
  headPitch: number;
  headYaw: number;
  headRoll: number;
  lean: number;
  brows: number;
  smile: number;
  /** Right arm, as the character sees it. */
  r: { raise: number; out: number; bend: number; turn: number };
  l: { raise: number; out: number; bend: number; turn: number };
};

const rest = { raise: 0.04, out: 0.13, bend: 0.22, turn: 0 };

export const POSES: Record<AvatarState, Pose> = {
  idle: { headPitch: 0, headYaw: 0, headRoll: 0, lean: 0, brows: 0, smile: 0.55, r: rest, l: rest },
  greeting: {
    headPitch: 0,
    headYaw: 0.04,
    headRoll: -0.09,
    lean: 0,
    brows: 0.5,
    smile: 1,
    r: { raise: 0.05, out: 1.38, bend: 0.1, turn: 1.5 },
    l: rest,
  },
  talking: {
    headPitch: 0.02,
    headYaw: 0,
    headRoll: 0,
    lean: 0.02,
    brows: 0.2,
    smile: 0.6,
    r: { raise: 0.34, out: 0.16, bend: 1.2, turn: 0.1 },
    l: { raise: 0.1, out: 0.14, bend: 0.5, turn: 0 },
  },
  listening: {
    headPitch: 0.07,
    headYaw: 0,
    headRoll: 0.13,
    lean: 0.05,
    brows: 0.6,
    smile: 0.7,
    r: rest,
    l: rest,
  },
  thinking: {
    headPitch: -0.1,
    headYaw: 0.24,
    headRoll: -0.12,
    lean: -0.02,
    brows: 0.75,
    smile: 0.2,
    r: { raise: 1.02, out: -0.12, bend: 2.2, turn: -0.6 },
    l: { raise: 0.16, out: 0.08, bend: 1.15, turn: -0.5 },
  },
  explaining: {
    headPitch: 0.02,
    headYaw: 0,
    headRoll: 0,
    lean: 0.04,
    brows: 0.35,
    smile: 0.6,
    r: { raise: 0.5, out: 0.3, bend: 1.3, turn: 0.2 },
    l: { raise: 0.5, out: 0.3, bend: 1.3, turn: 0.2 },
  },
  celebrating: {
    headPitch: -0.08,
    headYaw: 0,
    headRoll: 0,
    lean: -0.03,
    brows: 0.8,
    smile: 1,
    r: { raise: 0, out: 2.55, bend: 0.35, turn: 0.2 },
    l: { raise: 0, out: 2.55, bend: 0.35, turn: 0.2 },
  },
};

/* ───────────────────────────── rigged GLB model ───────────────────────────── */

/**
 * Clip names searched for each state, case-insensitively, in order. A clip
 * matches when its name equals a candidate or contains it as a whole word, so
 * "Armature|Wave" and "wave_01" both count as a wave.
 */
export const CLIP_NAMES: Record<AvatarState, string[]> = {
  idle: ["idle", "breathing", "stand", "standing"],
  greeting: ["greeting", "wave", "waving", "hello"],
  talking: ["talking", "talk", "speaking"],
  listening: ["listening", "listen"],
  thinking: ["thinking", "think"],
  explaining: ["explaining", "explain", "presenting", "gesture"],
  celebrating: ["celebrating", "celebrate", "cheer", "victory", "clap"],
};

/** What to play when a state has no clip of its own. Every chain ends at idle. */
export const STATE_FALLBACK: Record<AvatarState, AvatarState | null> = {
  idle: null,
  greeting: "idle",
  talking: "idle",
  listening: "idle",
  thinking: "listening",
  explaining: "talking",
  celebrating: "greeting",
};

/** Head movement added on top of the clip for states that had to fall back, in radians. */
const HEAD_OFFSET: Record<AvatarState, { pitch: number; yaw: number; roll: number; nod: number }> = {
  idle: { pitch: 0, yaw: 0, roll: 0, nod: 0 },
  greeting: { pitch: 0, yaw: 0, roll: -0.08, nod: 0 },
  talking: { pitch: 0.02, yaw: 0, roll: 0, nod: 0.035 },
  listening: { pitch: 0.06, yaw: 0, roll: 0.11, nod: 0 },
  thinking: { pitch: -0.09, yaw: 0.2, roll: -0.1, nod: 0 },
  explaining: { pitch: 0.02, yaw: 0, roll: 0, nod: 0.045 },
  celebrating: { pitch: -0.08, yaw: 0, roll: 0, nod: 0.05 },
};

const CROSS_FADE_SECONDS = 0.4;

/**
 * Mouth shapes for a model with ARKit blendshapes and no viseme targets (MetaPerson, Avaturn
 * and most photo-based avatar tools). Each Rhubarb shape is a small recipe of ARKit targets;
 * a name given without Left/Right also drives both sides.
 */
const ARKIT_MOUTH: Record<MouthShape, Record<string, number>> = {
  X: {},
  A: { mouthPress: 0.55, mouthRollLower: 0.2, mouthRollUpper: 0.2 }, // P, B, M
  B: { jawOpen: 0.16, mouthStretch: 0.35, mouthSmile: 0.15 }, // K, S, T, "ee"
  C: { jawOpen: 0.3, mouthStretch: 0.22, mouthLowerDown: 0.3 }, // "eh"
  D: { jawOpen: 0.58, mouthLowerDown: 0.3, mouthUpperUp: 0.15 }, // "ah"
  E: { jawOpen: 0.36, mouthFunnel: 0.7 }, // "aw"
  F: { jawOpen: 0.12, mouthPucker: 0.85, mouthFunnel: 0.2 }, // "oo", W
  G: { jawOpen: 0.06, mouthRollLower: 0.7, mouthUpperUp: 0.3 }, // F, V
  H: { jawOpen: 0.26, mouthUpperUp: 0.15, mouthLowerDown: 0.15 }, // L
};
/** A slight, constant smile, so the face at rest is friendly and not blank. */
const ARKIT_REST: Record<string, number> = { mouthSmile: 0.22 };
const ARKIT_NAMES = [...new Set([...Object.values(ARKIT_MOUTH), ARKIT_REST].flatMap((r) => Object.keys(r)))];

/** What a loaded model turned out to support. Logged in development; useful when preparing a model. */
export type RigCapabilities = {
  /** The clip each state resolved to, or null when the model has no clip to play at all. */
  clips: Record<AvatarState, string | null>;
  /** States that play their own clip, not a fallback. */
  ownClips: AvatarState[];
  mouth: "visemes" | "arkit" | "jaw-bone" | "none";
  blink: boolean;
  headBone: boolean;
};

type MorphMesh = Mesh & { morphTargetDictionary: Record<string, number>; morphTargetInfluences: number[] };

function matchesClip(clipName: string, candidate: string) {
  const name = clipName.toLowerCase();
  if (name === candidate) return true;
  return new RegExp(`(^|[^a-z])${candidate}([^a-z]|$)`).test(name);
}

function findBone(root: Object3D, pattern: RegExp): Bone | null {
  let found: Bone | null = null;
  root.traverse((o) => {
    if (!found && (o as Bone).isBone && pattern.test(o.name)) found = o as Bone;
  });
  return found;
}

/**
 * Drives a rigged GLB: one AnimationMixer for the body clips, plus the parts
 * no clip provides: lip-sync and blinking through morph targets, and small
 * head movements for states the model has no clip for.
 *
 * It is deliberately forgiving. A model with a single idle clip and no facial
 * morph targets still works; it just does less. `capabilities` reports exactly
 * what was found.
 */
export class AvatarAnimationController {
  readonly mixer: AnimationMixer;
  capabilities: RigCapabilities;

  private readonly clips = new Map<string, AnimationClip>();
  private readonly actions = new Map<string, AnimationAction>();
  private resolved: Record<AvatarState, string | null>;
  private own = new Set<AvatarState>();
  private current: AnimationAction | null = null;
  private currentState: AvatarState | null = null;

  private readonly morphMeshes: MorphMesh[] = [];
  /** Per mouth shape: the morph index on each mesh, or -1. */
  private visemes: number[][] = [];
  /** Per mesh, per ARKit name in ARKIT_NAMES: the morph indices it drives (both sides when the target is split). */
  private arkit: number[][][] = [];
  private readonly arkitTotals = new Float32Array(ARKIT_NAMES.length);
  private blinks: number[][] = [];
  private readonly jaw: Bone | null;
  private readonly head: Bone | null;
  private readonly jawRest = new Quaternion();
  private readonly headRest = new Quaternion();

  private readonly mouth = new Float32Array(MOUTH_SHAPES.length);
  private readonly params = { open: 0, wide: 0, round: 0 };
  private readonly blinker = new Blinker();
  private readonly offset = { pitch: 0, yaw: 0, roll: 0, nod: 0 };
  private readonly euler = new Euler();
  private readonly quat = new Quaternion();

  constructor(private readonly root: Object3D) {
    this.mixer = new AnimationMixer(root);
    root.traverse((o) => {
      const mesh = o as MorphMesh;
      if (mesh.isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) this.morphMeshes.push(mesh);
    });
    this.head = findBone(root, /head/i);
    this.jaw = findBone(root, /jaw/i);
    if (this.head) this.headRest.copy(this.head.quaternion);
    if (this.jaw) this.jawRest.copy(this.jaw.quaternion);
    this.mapMorphTargets();
    this.resolved = this.resolveClips();
    this.capabilities = this.describe();
  }

  /** Adds clips: the model's own, then any loaded from /avatar/animations. Later clips win on a name clash. */
  addClips(clips: AnimationClip[]) {
    for (const clip of clips) this.clips.set(clip.name, clip);
    this.resolved = this.resolveClips();
    this.capabilities = this.describe();
    // Re-evaluate the running state: a better clip for it may just have arrived.
    this.currentState = null;
  }

  private mapMorphTargets() {
    const find = (mesh: MorphMesh, names: string[]) => {
      const dict = mesh.morphTargetDictionary;
      const keys = Object.keys(dict);
      for (const name of names) {
        const key = keys.find((k) => k.toLowerCase() === name.toLowerCase());
        if (key !== undefined) return dict[key];
      }
      return -1;
    };
    this.visemes = MOUTH_SHAPES.map((shape) => this.morphMeshes.map((m) => find(m, VISEME_TARGETS[shape])));
    this.arkit = this.morphMeshes.map((m) =>
      ARKIT_NAMES.map((name) => [find(m, [name]), find(m, [`${name}Left`]), find(m, [`${name}Right`])].filter((i) => i >= 0)),
    );
    this.blinks = this.morphMeshes.map((m) =>
      [find(m, ["eyeBlinkLeft", "eyesClosed", "blink", "Blink"]), find(m, ["eyeBlinkRight"])].filter((i) => i >= 0),
    );
  }

  private hasVisemes() {
    // "X" is rest and optional; the model needs real mouth shapes to count.
    return this.visemes.some((perMesh, s) => MOUTH_SHAPES[s] !== "X" && perMesh.some((i) => i >= 0));
  }

  private resolveClips(): Record<AvatarState, string | null> {
    const names = [...this.clips.keys()];
    const direct = {} as Record<AvatarState, string | null>;
    for (const state of AVATAR_STATES) {
      let hit: string | null = null;
      for (const candidate of CLIP_NAMES[state]) {
        hit = names.find((n) => matchesClip(n, candidate)) ?? null;
        if (hit) break;
      }
      direct[state] = hit;
    }
    this.own = new Set(AVATAR_STATES.filter((s) => direct[s]));
    const resolved = {} as Record<AvatarState, string | null>;
    for (const state of AVATAR_STATES) {
      let s: AvatarState | null = state;
      while (s && !direct[s]) s = STATE_FALLBACK[s];
      // A model with clips but no recognisable idle still plays its first clip.
      resolved[state] = s ? direct[s] : (names[0] ?? null);
    }
    return resolved;
  }

  private describe(): RigCapabilities {
    return {
      clips: { ...this.resolved },
      ownClips: [...this.own],
      mouth: this.hasVisemes()
        ? "visemes"
        : this.arkit.some((perName) => perName[ARKIT_NAMES.indexOf("jawOpen")].length > 0)
          ? "arkit"
          : this.jaw
            ? "jaw-bone"
            : "none",
      blink: this.blinks.some((b) => b.length > 0),
      headBone: this.head !== null,
    };
  }

  private play(state: AvatarState) {
    this.currentState = state;
    const name = this.resolved[state];
    if (!name) return;
    let action = this.actions.get(name);
    if (!action) {
      action = this.mixer.clipAction(this.clips.get(name)!);
      action.setLoop(LoopRepeat, Infinity);
      this.actions.set(name, action);
    }
    if (action === this.current) return;
    action.reset().setEffectiveWeight(1).fadeIn(this.current ? CROSS_FADE_SECONDS : 0).play();
    this.current?.fadeOut(CROSS_FADE_SECONDS);
    this.current = action;
  }

  /** Call once per rendered frame. */
  update(dt: number, elapsed: number, signals: AvatarSignals) {
    if (signals.state !== this.currentState) this.play(signals.state);

    // The mixer only writes bones its clip has tracks for. Reset the ones adjusted below,
    // so an adjustment never piles up frame after frame.
    if (this.head) this.head.quaternion.copy(this.headRest);
    if (this.jaw) this.jaw.quaternion.copy(this.jawRest);
    this.mixer.update(dt);

    // Head: only for states that are borrowing another state's clip.
    const target = this.own.has(signals.state) ? HEAD_OFFSET.idle : HEAD_OFFSET[signals.state];
    const k = 1 - Math.exp(-6 * dt);
    this.offset.pitch += (target.pitch - this.offset.pitch) * k;
    this.offset.yaw += (target.yaw - this.offset.yaw) * k;
    this.offset.roll += (target.roll - this.offset.roll) * k;
    this.offset.nod += (target.nod - this.offset.nod) * k;
    if (this.head) {
      const nod = signals.reducedMotion ? 0 : Math.sin(elapsed * 2.3) * this.offset.nod;
      this.euler.set(this.offset.pitch + nod, this.offset.yaw, this.offset.roll);
      this.head.quaternion.multiply(this.quat.setFromEuler(this.euler));
    }

    // Mouth.
    stepMouthWeights(this.mouth, signals.mouthShape(), dt);
    const mode = this.capabilities.mouth;
    if (mode === "visemes") {
      for (let s = 0; s < MOUTH_SHAPES.length; s++) {
        for (let m = 0; m < this.morphMeshes.length; m++) {
          const i = this.visemes[s][m];
          if (i >= 0) this.morphMeshes[m].morphTargetInfluences[i] = this.mouth[s];
        }
      }
    } else if (mode === "arkit") {
      const totals = this.arkitTotals;
      for (let n = 0; n < ARKIT_NAMES.length; n++) totals[n] = ARKIT_REST[ARKIT_NAMES[n]] ?? 0;
      for (let sIdx = 0; sIdx < MOUTH_SHAPES.length; sIdx++) {
        const recipe = ARKIT_MOUTH[MOUTH_SHAPES[sIdx]];
        for (let n = 0; n < ARKIT_NAMES.length; n++) totals[n] += (recipe[ARKIT_NAMES[n]] ?? 0) * this.mouth[sIdx];
      }
      for (let m = 0; m < this.morphMeshes.length; m++) {
        const inf = this.morphMeshes[m].morphTargetInfluences;
        for (let n = 0; n < ARKIT_NAMES.length; n++) {
          for (const i of this.arkit[m][n]) inf[i] = Math.min(1, totals[n]);
        }
      }
    } else if (mode === "jaw-bone" && this.jaw) {
      const p = mouthParams(this.mouth, this.params);
      this.euler.set(p.open * 0.32, 0, 0);
      this.jaw.quaternion.multiply(this.quat.setFromEuler(this.euler));
    }

    // Blink.
    const blink = this.blinker.value(elapsed);
    for (let m = 0; m < this.morphMeshes.length; m++) {
      for (const i of this.blinks[m]) this.morphMeshes[m].morphTargetInfluences[i] = blink;
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.clips.clear();
    this.current = null;
  }
}
