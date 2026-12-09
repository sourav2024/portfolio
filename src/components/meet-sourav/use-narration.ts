"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { chapters, type Chapter } from "@/data/avatarScripts";
import { LipSync, loadMouthCues, shapeFromLevel } from "./lip-sync";
import type { AvatarManifest, AvatarSignals, AvatarState, Caption } from "./types";
import { PrerecordedVoiceProvider, SilentClip, type VoiceClip, type VoiceProvider } from "./voice-player";

/**
 * idle     nothing opened yet: the welcome screen
 * loading  a chapter is being fetched
 * ready    a chapter is loaded and waits for the visitor to press play
 * playing / paused
 * ended    the current chapter has finished and nothing follows on its own
 */
export type NarrationStatus = "idle" | "loading" | "ready" | "playing" | "paused" | "ended";

/**
 * Splits a chapter into sentences and spreads them over its length by character count.
 * A sentence ends at a word that ends in . ! or ?, so "Node.js," does not split one.
 */
function estimateCaptions(text: string, duration: number): Caption[] {
  const sentences: string[] = [];
  let open: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    open.push(word);
    if (/[.!?]["')\]]*$/.test(word)) {
      sentences.push(open.join(" "));
      open = [];
    }
  }
  if (open.length) sentences.push(open.join(" "));
  const total = sentences.reduce((n, s) => n + s.length, 0);
  let t = 0;
  return sentences.map((s) => {
    const start = t;
    t += (s.length / total) * duration;
    return { start, end: t, text: s };
  });
}

/** Measured caption timings, written next to the audio. Null when missing or malformed. */
async function loadCaptions(url: string | null, signal: AbortSignal): Promise<Caption[] | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return null;
    const lines = data.filter(
      (c): c is Caption => typeof c?.start === "number" && typeof c?.end === "number" && typeof c?.text === "string",
    );
    return lines.length ? lines : null;
  } catch {
    return null;
  }
}

/** How long the avatar waves when the overlay opens, and celebrates when the last chapter ends. */
const GREETING_SECONDS = 2.6;
const CELEBRATION_SECONDS = 3.2;
/** The mouth is asked for its shape slightly ahead of the audio, to make up for the easing between shapes. */
const MOUTH_LEAD_SECONDS = 0.05;
/** The breath between two chapters in continuous playback. */
const CHAPTER_GAP_MS = 650;

/**
 * Owns playback: which chapter is open, the audio, the captions, and what the
 * avatar should be doing. It hands the 3D scene one small mutable object
 * (`signals`) and never re-renders React for a mouth movement or a progress tick.
 */
export function useNarration(manifest: AvatarManifest, reducedMotion: boolean) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<NarrationStatus>("idle");
  const [muted, setMutedState] = useState(false);
  const [lines, setLines] = useState<Caption[]>([]);
  const [activeLine, setActiveLine] = useState(-1);
  const [voiced, setVoiced] = useState(true);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");

  const signals = useRef<AvatarSignals>({ state: "idle", mouthShape: () => "X", reducedMotion });
  const provider = useRef<VoiceProvider | null>(null);
  const clip = useRef<VoiceClip | null>(null);
  const lipSync = useRef<LipSync | null>(null);
  /** "none" means the clip has audio but no cue file, so the mouth follows loudness instead. */
  const cues = useRef<"pending" | "loaded" | "none">("pending");
  const linesRef = useRef<Caption[]>([]);
  const mutedRef = useRef(false);
  /** True while narration is flowing; a chapter picked while this is true starts on its own. */
  const continuous = useRef(false);
  /** Bumped whenever a chapter is opened or playback stops, so late async work can tell it is stale. */
  const generation = useRef(0);
  const loads = useRef<AbortController | null>(null);
  const avatarTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressEl = useRef<HTMLElement | null>(null);
  const indexRef = useRef(0);
  /** The chapter opener, reachable from inside itself for the hand-over to the next chapter. */
  const openNext = useRef<((i: number, autoplay: boolean) => Promise<void>) | null>(null);

  const setAvatar = useCallback((state: AvatarState, then?: { state: AvatarState; after: number }) => {
    if (avatarTimer.current) clearTimeout(avatarTimer.current);
    avatarTimer.current = null;
    signals.current.state = state;
    setAvatarState(state);
    if (then) {
      avatarTimer.current = setTimeout(() => {
        avatarTimer.current = null;
        signals.current.state = then.state;
        setAvatarState(then.state);
      }, then.after * 1000);
    }
  }, []);

  const paintProgress = useCallback((fraction: number) => {
    const f = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
    if (progressEl.current) progressEl.current.style.transform = `scaleX(${f})`;
  }, []);

  /** The avatar's state while a chapter is being spoken. */
  const speak = useCallback(
    (chapter: Chapter, fromStart: boolean) => {
      if (fromStart && chapter.opening) {
        setAvatar(chapter.opening.gesture, { state: chapter.gesture, after: chapter.opening.seconds });
      } else {
        setAvatar(chapter.gesture);
      }
    },
    [setAvatar],
  );

  const openChapter = useCallback(
    async (i: number, autoplay: boolean) => {
      const gen = ++generation.current;
      const chapter = chapters[i];
      const files = manifest.chapters[chapter.id];
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
      loads.current?.abort();
      const abort = (loads.current = new AbortController());

      provider.current ??= new PrerecordedVoiceProvider(
        Object.fromEntries(Object.entries(manifest.chapters).map(([id, f]) => [id, f.audio])),
      );
      lipSync.current = null;
      cues.current = "pending";

      const attach = (c: VoiceClip) => {
        clip.current = c;
        c.setMuted(mutedRef.current);
        c.on("time", () => {
          if (gen !== generation.current) return;
          const t = c.currentTime;
          paintProgress(t / c.duration);
          setActiveLine(linesRef.current.findIndex((l) => t >= l.start && t < l.end));
        });
        c.on("ended", () => {
          if (gen !== generation.current) return;
          paintProgress(1);
          setActiveLine(-1);
          const last = i === chapters.length - 1;
          if (continuous.current && !last) {
            setAvatar("idle");
            advanceTimer.current = setTimeout(() => {
              advanceTimer.current = null;
              void openNext.current?.(i + 1, true);
            }, CHAPTER_GAP_MS);
          } else {
            continuous.current = false;
            setStatus("ended");
            if (last) setAvatar("celebrating", { state: "idle", after: CELEBRATION_SECONDS });
            else setAvatar("listening");
          }
        });
      };

      // Opening the clip and calling play() happen before any await, inside the visitor's click.
      let current = provider.current.open({ id: chapter.id, text: chapter.text });
      attach(current);
      let playing: Promise<void> | null = autoplay ? current.play() : null;
      playing?.catch(() => {});

      const estimated = estimateCaptions(chapter.text, current.duration);
      linesRef.current = estimated;
      indexRef.current = i;
      setIndex(i);
      setLines(estimated);
      setActiveLine(-1);
      setVoiced(current.hasAudio);
      setStatus("loading");
      setAvatar("thinking");

      const [mouthCues, captions, audioLoaded] = await Promise.all([
        loadMouthCues(files?.lipsync ?? null, abort.signal),
        loadCaptions(files?.captions ?? null, abort.signal),
        current.ready.then(
          () => true,
          () => false,
        ),
      ]);
      if (gen !== generation.current) return;

      if (!audioLoaded) {
        // The audio file is listed but would not load: carry on as timed captions.
        current.dispose();
        current = new SilentClip(chapter.text);
        attach(current);
        playing = autoplay ? current.play() : null;
        setVoiced(false);
      }

      if (current.hasAudio) {
        lipSync.current = mouthCues ? new LipSync(mouthCues) : null;
        cues.current = mouthCues ? "loaded" : "none";
      }
      // Measured timings only fit the recording they were made from.
      const timed = current.hasAudio && captions ? captions : estimateCaptions(chapter.text, current.duration);
      linesRef.current = timed;
      setLines(timed);

      let started = false;
      if (playing) {
        try {
          await playing;
          started = true;
        } catch {
          // The browser refused to start audio without a fresh click. Wait for the play button.
        }
        if (gen !== generation.current) return;
      }
      if (started) {
        setStatus("playing");
        speak(chapter, true);
      } else {
        continuous.current = false;
        setStatus("ready");
        setAvatar("listening");
      }
    },
    [manifest, paintProgress, setAvatar, speak],
  );

  useEffect(() => {
    openNext.current = openChapter;
  }, [openChapter]);

  /** "Start introduction": play from the first chapter and keep going. */
  const start = useCallback(() => {
    continuous.current = true;
    void openChapter(0, true);
  }, [openChapter]);

  /** Chapter navigation. Starts on its own only while narration is already flowing. */
  const select = useCallback(
    (i: number) => {
      void openChapter(i, continuous.current);
    },
    [openChapter],
  );

  /** The play / pause button. */
  const toggle = useCallback(() => {
    const c = clip.current;
    const i = indexRef.current;
    // Between two chapters: stop the hand-over.
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
      continuous.current = false;
      setStatus("ended");
      setAvatar("listening");
      return;
    }
    if (!c || status === "idle") {
      continuous.current = true;
      void openChapter(i, true);
      return;
    }
    if (status === "playing") {
      continuous.current = false;
      c.pause();
      setStatus("paused");
      setAvatar("listening");
      return;
    }
    if (status === "ended") {
      // After a chapter: carry on with the next one, or start over after the last.
      continuous.current = true;
      void openChapter(i === chapters.length - 1 ? 0 : i + 1, true);
      return;
    }
    if (status === "paused" || status === "ready") {
      const gen = generation.current;
      const fromStart = c.currentTime < 0.05;
      continuous.current = true;
      c.play().then(
        () => {
          if (gen !== generation.current) return;
          setStatus("playing");
          speak(chapters[i], fromStart);
        },
        () => {
          continuous.current = false;
        },
      );
    }
  }, [openChapter, setAvatar, speak, status]);

  /** Replays the current chapter from its first word. */
  const replay = useCallback(() => {
    continuous.current = true;
    void openChapter(indexRef.current, true);
  }, [openChapter]);

  const setMuted = useCallback((next: boolean) => {
    mutedRef.current = next;
    clip.current?.setMuted(next);
    setMutedState(next);
  }, []);

  /** Stops everything and releases the audio. Safe to call more than once. */
  const stop = useCallback(() => {
    generation.current += 1;
    continuous.current = false;
    loads.current?.abort();
    loads.current = null;
    if (avatarTimer.current) clearTimeout(avatarTimer.current);
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    avatarTimer.current = null;
    advanceTimer.current = null;
    provider.current?.dispose();
    provider.current = null;
    clip.current = null;
    lipSync.current = null;
  }, []);

  // The scene reads the mouth shape once per frame, straight from the audio clock.
  useEffect(() => {
    const s = signals.current;
    s.reducedMotion = reducedMotion;
    s.mouthShape = () => {
      const c = clip.current;
      if (!c || !c.hasAudio || c.paused) return "X";
      if (lipSync.current) return lipSync.current.shapeAt(c.currentTime + MOUTH_LEAD_SECONDS);
      if (cues.current !== "none") return "X";
      const level = c.level();
      return level === null ? "X" : shapeFromLevel(level);
    };
  }, [reducedMotion]);

  /** A wave once the avatar is on screen, then settle. Skipped if the visitor has already started a chapter. */
  const greet = useCallback(() => {
    if (clip.current) return;
    setAvatar("greeting", { state: "idle", after: GREETING_SECONDS });
  }, [setAvatar]);

  useEffect(() => stop, [stop]);

  // The progress bar belongs to a different element for each chapter: repaint it when the chapter changes.
  useLayoutEffect(() => {
    const c = clip.current;
    paintProgress(c ? c.currentTime / c.duration : 0);
  }, [index, paintProgress]);

  const setProgressEl = useCallback(
    (el: HTMLElement | null) => {
      progressEl.current = el;
      const c = clip.current;
      if (el) paintProgress(c ? c.currentTime / c.duration : 0);
    },
    [paintProgress],
  );

  return {
    chapter: chapters[index],
    index,
    status,
    started: status !== "idle",
    muted,
    lines,
    activeLine,
    /** False when the current chapter has no audio and runs as captions only. */
    voiced,
    avatarState,
    signals,
    setProgressEl,
    greet,
    start,
    select,
    toggle,
    replay,
    setMuted,
    stop,
  };
}

export type Narration = ReturnType<typeof useNarration>;
