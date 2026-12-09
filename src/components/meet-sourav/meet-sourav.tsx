"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { AvatarControls } from "./avatar-controls";
import { AvatarStage } from "./avatar-stage";
import { ChapterNavigation } from "./chapter-navigation";
import { ConversationPanel } from "./conversation-panel";
import type { AvatarManifest } from "./types";
import { useNarration } from "./use-narration";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(REDUCED_MOTION);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/**
 * Meet Sourav: a full-screen overlay with the avatar on one side and what it
 * is saying on the other. Like the screenshot viewer it is a native <dialog>,
 * so Escape, focus trapping and returning focus come from the browser.
 *
 * It mounts when opened and unmounts when closed, which releases the audio,
 * the WebGL context and every timer.
 */
export default function MeetSourav({
  manifest,
  name,
  onClose,
}: {
  manifest: AvatarManifest;
  name: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const narration = useNarration(manifest, reducedMotion);
  const [captions, setCaptions] = useState(true);
  // Glasses are off unless asked for, and the switch only appears if the model has a pair.
  const [glasses, setGlasses] = useState(false);
  const [hasGlasses, setHasGlasses] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (leaving.current) clearTimeout(leaving.current);
    if (!el.open) el.showModal();
    startButton.current?.focus({ preventScroll: true });
    // The page behind must not scroll while the overlay is open.
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
      // Next keeps a page it navigates away from mounted but hidden. If that happens with the
      // overlay open (the browser's back button, say), close it, so it is not waiting there on
      // return. The delay lets React's development-only remount cancel this.
      leaving.current = setTimeout(() => {
        if (el.open) el.close();
      }, 0);
    };
  }, []);

  const stageNote = !narration.started
    ? null
    : narration.status === "playing"
      ? !narration.voiced
        ? "Captions only"
        : narration.muted
          ? "Muted"
          : "Speaking"
      : narration.status === "paused"
        ? "Paused"
        : null;

  const { stop } = narration;
  const close = useCallback(() => {
    // Silence first: the audio must never outlive the overlay.
    stop();
    dialog.current?.close();
  }, [stop]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="meet-sourav-title"
      onClose={() => {
        stop();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-bg p-0 text-fg backdrop:bg-bg open:flex open:flex-col overlay-in"
    >
      <div className="flex shrink-0 items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <p className="t-label text-muted">Meet Sourav</p>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="inline-flex size-10 items-center justify-center rounded-full text-fg2 transition-colors hover:bg-surface hover:text-fg"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(11rem,36dvh)_minmax(0,1fr)] landscape:grid-cols-2 landscape:grid-rows-1">
        <div className="relative min-h-0">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(52%_58%_at_50%_52%,color-mix(in_oklab,var(--accent)_15%,transparent),transparent_72%)]"
          />
          {/* A soft pool of light where the character stands. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-[18%] bottom-[7%] h-[9%] rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_22%,transparent),transparent)] blur-md"
          />
          <AvatarStage
            manifest={manifest}
            signals={narration.signals}
            avatarState={narration.avatarState}
            name={name}
            glasses={glasses}
            onGlasses={setHasGlasses}
            onReady={narration.greet}
          />
          {stageNote ? (
            // Decorative: the play button and the captions already say this to assistive technology.
            // Beside the character on a tall screen, under it on a wide one, so it never covers it.
            <p
              aria-hidden
              data-stage-note
              className="t-meta pointer-events-none absolute right-5 top-1 inline-flex items-center landscape:bottom-3 landscape:left-1/2 landscape:right-auto landscape:top-auto landscape:-translate-x-1/2 gap-2 whitespace-nowrap rounded-full border border-line bg-bg/80 px-3 py-1.5 text-fg2 backdrop-blur-sm"
            >
              <span className="voice-bars text-accent" data-live={narration.status === "playing" && narration.voiced && !narration.muted}>
                <i />
                <i />
                <i />
              </span>
              {stageNote}
            </p>
          ) : null}
        </div>
        {/* Side by side whenever the screen is wider than tall, a phone on its side included. */}
        <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain px-5 pb-6 pt-4 sm:px-8 lg:px-12 xl:px-16">
          <div className="w-full landscape:my-auto">
            <ConversationPanel
              narration={narration}
              captions={captions}
              projects={manifest.projects}
              startButton={startButton}
              onClose={close}
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-bg">
        <div className="flex flex-col-reverse gap-x-6 gap-y-1 px-5 py-2.5 sm:px-8 landscape:flex-row landscape:items-center">
          <AvatarControls
            status={narration.status}
            muted={narration.muted}
            captions={captions}
            onToggle={narration.toggle}
            onReplay={narration.replay}
            onMuted={narration.setMuted}
            onCaptions={setCaptions}
            glasses={hasGlasses ? glasses : null}
            onGlasses={setGlasses}
          />
          <div className="min-w-0 flex-1">
            <ChapterNavigation
              index={narration.index}
              started={narration.started}
              onSelect={narration.select}
              progressRef={narration.setProgressEl}
            />
          </div>
        </div>
      </div>
    </dialog>
  );
}
