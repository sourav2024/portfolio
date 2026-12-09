"use client";

import { Captions, CaptionsOff, Glasses, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { NarrationStatus } from "./use-narration";

const iconButton =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-fg2 transition-colors hover:bg-surface hover:text-fg disabled:pointer-events-none disabled:opacity-40";

/** Playback controls: play or pause, replay, mute and captions, plus the character's glasses when it has a pair. */
export function AvatarControls({
  status,
  muted,
  captions,
  onToggle,
  onReplay,
  onMuted,
  onCaptions,
  glasses,
  onGlasses,
}: {
  status: NarrationStatus;
  muted: boolean;
  captions: boolean;
  onToggle: () => void;
  onReplay: () => void;
  onMuted: (muted: boolean) => void;
  onCaptions: (on: boolean) => void;
  /** Null when the character has no glasses to show. */
  glasses: boolean | null;
  onGlasses: (on: boolean) => void;
}) {
  const playing = status === "playing" || status === "loading";
  const playLabel =
    status === "idle"
      ? "Start introduction"
      : playing
        ? "Pause"
        : status === "paused"
          ? "Resume"
          : status === "ended"
            ? "Continue"
            : "Play";

  return (
    <div role="group" aria-label="Playback" className="flex items-center gap-1">
      <button
        type="button"
        onClick={onToggle}
        disabled={status === "loading"}
        aria-label={playLabel}
        title={playLabel}
        className="mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5 translate-x-px" aria-hidden />}
      </button>
      <button
        type="button"
        onClick={onReplay}
        disabled={status === "idle"}
        aria-label="Replay this chapter"
        title="Replay this chapter"
        className={iconButton}
      >
        <RotateCcw className="size-[1.125rem]" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => onMuted(!muted)}
        aria-pressed={muted}
        aria-label="Mute"
        title={muted ? "Unmute" : "Mute"}
        className={iconButton}
      >
        {muted ? <VolumeX className="size-[1.125rem]" aria-hidden /> : <Volume2 className="size-[1.125rem]" aria-hidden />}
      </button>
      <button
        type="button"
        onClick={() => onCaptions(!captions)}
        aria-pressed={captions}
        aria-label="Captions"
        title={captions ? "Hide captions" : "Show captions"}
        className={iconButton}
      >
        {captions ? <Captions className="size-[1.125rem]" aria-hidden /> : <CaptionsOff className="size-[1.125rem]" aria-hidden />}
      </button>
      {glasses === null ? null : (
        <button
          type="button"
          onClick={() => onGlasses(!glasses)}
          aria-pressed={glasses}
          aria-label="Glasses"
          title={glasses ? "Take glasses off" : "Put glasses on"}
          className={`${iconButton} ${glasses ? "bg-surface text-fg" : ""}`}
        >
          <Glasses className="size-[1.125rem]" aria-hidden />
        </button>
      )}
    </div>
  );
}
