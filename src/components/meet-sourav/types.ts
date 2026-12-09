/**
 * Shared types for the Meet Sourav feature. Nothing in this file imports
 * three.js, so the interface, the narration and the 3D scene can each be
 * loaded on their own.
 */

/** Every state the avatar can be in. The animation controller maps each to a clip or a pose. */
export const AVATAR_STATES = [
  "idle",
  "greeting",
  "talking",
  "listening",
  "thinking",
  "explaining",
  "celebrating",
] as const;
export type AvatarState = (typeof AVATAR_STATES)[number];

/** Rhubarb Lip Sync mouth shapes: A to H, and X for a closed, resting mouth. */
export type MouthShape = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "X";

/**
 * What the narration tells the avatar, read once per rendered frame.
 * It is a plain mutable object so a new mouth shape never re-renders React.
 */
export type AvatarSignals = {
  state: AvatarState;
  /** The mouth shape for this instant. "X" whenever nothing is being said. */
  mouthShape: () => MouthShape;
  reducedMotion: boolean;
};

/** One caption line and when it is spoken, in seconds. */
export type Caption = { start: number; end: number; text: string };

/** A project the avatar can link to, resolved on the server from the portfolio's own project list. */
export type AvatarProjectLink = { slug: string; name: string; href: string };

/** Which avatar files are present in /public, resolved at build time in src/lib/avatar.ts. */
export type AvatarManifest = {
  /** The rigged character, or null while there is none and the placeholder stands in. */
  model: string | null;
  /** Extra animation clips kept outside the main model file. */
  animations: string[];
  /** Per chapter id: narration audio, mouth cues and timed captions. Null when the file is missing. */
  chapters: Record<string, { audio: string | null; lipsync: string | null; captions: string | null }>;
  projects: AvatarProjectLink[];
  /** The portrait, used by the static fallback when WebGL is unavailable. */
  photo: string | null;
};
