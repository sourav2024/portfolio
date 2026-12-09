import type { AvatarState } from "./types";
import type { VoiceClip } from "./voice-player";
import type { MouthCue } from "./lip-sync";

/**
 * Contract for a future "ask Sourav a question" mode. Nothing implements it
 * yet and the interface offers no way to ask: the MVP only plays the recorded
 * chapters. It exists so that adding conversation later means writing one
 * provider, not reworking the avatar.
 *
 * How it would plug in:
 *
 *   1. The visitor submits a question. The narration sets the avatar to
 *      "listening", then "thinking" while the request is in flight.
 *   2. A ConversationProvider sends the question to a server route on this
 *      site (for example POST /api/avatar/ask). The route holds the model API
 *      key, answers only from the verified content in src/content/site.ts, and
 *      returns text, with audio and mouth cues if it synthesises speech.
 *      A key must never be shipped to the browser, so there is deliberately
 *      no client-side provider that calls a model directly.
 *   3. The reply plays through the same VoiceClip and lip-sync engine as a
 *      chapter: the 3D scene only ever sees an avatar state and a mouth shape,
 *      and does not know whether the words were recorded or generated.
 */

export type ConversationTurn = { role: "visitor" | "avatar"; text: string };

export type ConversationReply = {
  text: string;
  /** Spoken version of the reply, if the provider produces one. */
  voice?: VoiceClip;
  /** Rhubarb-format cues for `voice`. Without them the mouth follows loudness. */
  mouthCues?: MouthCue[];
  /** Pages on this site that back the answer up. */
  sources?: { label: string; href: string }[];
};

export interface ConversationProvider {
  ask(
    question: string,
    context: { history: ConversationTurn[]; signal: AbortSignal },
  ): Promise<ConversationReply>;
}

/** The avatar state for each phase of a conversation turn. */
export const CONVERSATION_STATES = {
  awaitingQuestion: "listening",
  awaitingReply: "thinking",
  replying: "talking",
} as const satisfies Record<string, AvatarState>;
