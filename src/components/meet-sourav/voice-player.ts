/**
 * Voice playback. The interface talks to a VoiceProvider and never to an
 * <audio> element, so the prerecorded files used today can be replaced by a
 * different source (a streamed text-to-speech reply, for instance) without
 * touching the narration logic or the 3D scene.
 */

export type VoiceRequest = { id: string; text: string };

export interface VoiceClip {
  /** False for a silent clip: the captions still advance, on a clock. */
  readonly hasAudio: boolean;
  /** Resolves once the length is known; rejects if the audio cannot be loaded. */
  readonly ready: Promise<void>;
  /** Seconds. An estimate until `ready` resolves. */
  readonly duration: number;
  readonly currentTime: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  setMuted(muted: boolean): void;
  /** Loudness right now, 0 to 1, or null when it cannot be measured. Used only when a clip has no mouth cues. */
  level(): number | null;
  on(event: "time" | "ended", listener: () => void): () => void;
  dispose(): void;
}

export interface VoiceProvider {
  /**
   * Returns immediately, before anything has loaded, so the caller can call
   * play() inside the visitor's click. Browsers refuse audio that starts later.
   */
  open(request: VoiceRequest): VoiceClip;
  dispose(): void;
}

class Listeners {
  private readonly map = { time: new Set<() => void>(), ended: new Set<() => void>() };
  on(event: "time" | "ended", listener: () => void) {
    this.map[event].add(listener);
    return () => {
      this.map[event].delete(listener);
    };
  }
  emit(event: "time" | "ended") {
    this.map[event].forEach((l) => l());
  }
  clear() {
    this.map.time.clear();
    this.map.ended.clear();
  }
}

/** About 160 words a minute: the pace of the recorded narration. */
export function estimateSeconds(text: string) {
  const words = text.trim().split(/\s+/).length;
  return Math.max(3, words / 2.65);
}

/**
 * A clip with no sound. Used when a chapter has no audio file, so the
 * experience still runs as timed captions instead of breaking.
 */
export class SilentClip implements VoiceClip {
  readonly hasAudio = false;
  readonly ready = Promise.resolve();
  readonly duration: number;
  private readonly listeners = new Listeners();
  private elapsed = 0;
  private startedAt: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(text: string) {
    this.duration = estimateSeconds(text);
  }

  get paused() {
    return this.startedAt === null;
  }
  get currentTime() {
    const running = this.startedAt === null ? 0 : (performance.now() - this.startedAt) / 1000;
    return Math.min(this.duration, this.elapsed + running);
  }
  async play() {
    if (this.startedAt !== null) return;
    if (this.elapsed >= this.duration) this.elapsed = 0;
    this.startedAt = performance.now();
    this.timer = setInterval(() => {
      this.listeners.emit("time");
      if (this.currentTime >= this.duration) {
        this.pause();
        this.listeners.emit("ended");
      }
    }, 120);
  }
  pause() {
    if (this.startedAt === null) return;
    this.elapsed = this.currentTime;
    this.startedAt = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
  seek(seconds: number) {
    const playing = this.startedAt !== null;
    this.elapsed = Math.max(0, Math.min(this.duration, seconds));
    if (playing) this.startedAt = performance.now();
    this.listeners.emit("time");
  }
  setMuted() {}
  level() {
    return null;
  }
  on(event: "time" | "ended", listener: () => void) {
    return this.listeners.on(event, listener);
  }
  dispose() {
    this.pause();
    this.listeners.clear();
  }
}

/**
 * Plays the prerecorded files in /public/avatar/audio. One <audio> element is
 * shared by every chapter: once the visitor has started it with a click, the
 * browser lets later chapters follow on without another click.
 * Nothing is downloaded until a chapter is opened.
 */
export class PrerecordedVoiceProvider implements VoiceProvider {
  private audio: HTMLAudioElement | null = null;
  private muted = false;
  private current: VoiceClip | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private samples: Uint8Array<ArrayBuffer> | null = null;

  /** `sources` maps a chapter id to its audio URL, or null when there is no file. */
  constructor(private readonly sources: Record<string, string | null | undefined>) {}

  open(request: VoiceRequest): VoiceClip {
    this.current?.dispose();
    const src = this.sources[request.id];
    const clip = src ? this.audioClip(src, request.text) : new SilentClip(request.text);
    this.current = clip;
    return clip;
  }

  private audioClip(src: string, text: string): VoiceClip {
    const audio = (this.audio ??= new Audio());
    const listeners = new Listeners();
    const estimate = estimateSeconds(text);
    let disposed = false;

    audio.preload = "auto";
    audio.muted = this.muted;
    audio.src = src;

    const onTime = () => listeners.emit("time");
    const onEnded = () => listeners.emit("ended");
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);

    const ready = new Promise<void>((resolve, reject) => {
      const done = () => {
        audio.removeEventListener("loadedmetadata", ok);
        audio.removeEventListener("error", fail);
      };
      const ok = () => {
        done();
        resolve();
      };
      const fail = () => {
        done();
        reject(new Error(`Could not load ${src}`));
      };
      audio.addEventListener("loadedmetadata", ok);
      audio.addEventListener("error", fail);
    });
    // The narration handles a failed load; this only stops an "unhandled rejection" report.
    ready.catch(() => {});

    return {
      hasAudio: true,
      ready,
      get duration() {
        return Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : estimate;
      },
      get currentTime() {
        return disposed ? 0 : audio.currentTime;
      },
      get paused() {
        return disposed || audio.paused;
      },
      play: () => (disposed ? Promise.resolve() : audio.play()),
      pause: () => {
        if (!disposed) audio.pause();
      },
      seek: (seconds) => {
        if (disposed) return;
        audio.currentTime = seconds;
        listeners.emit("time");
      },
      setMuted: (muted) => {
        this.muted = muted;
        if (!disposed) audio.muted = muted;
      },
      level: () => (disposed || audio.paused ? null : this.measure(audio)),
      on: (event, listener) => listeners.on(event, listener),
      dispose: () => {
        if (disposed) return;
        disposed = true;
        audio.pause();
        audio.removeEventListener("timeupdate", onTime);
        audio.removeEventListener("ended", onEnded);
        listeners.clear();
      },
    };
  }

  /** Loudness of the playing audio. The Web Audio graph is only built if a clip ever needs it. */
  private measure(audio: HTMLAudioElement): number | null {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 512;
        this.samples = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
        this.context.createMediaElementSource(audio).connect(this.analyser);
        this.analyser.connect(this.context.destination);
      }
      if (this.context.state === "suspended") void this.context.resume();
      if (!this.analyser || !this.samples) return null;
      this.analyser.getByteTimeDomainData(this.samples);
      let sum = 0;
      for (const v of this.samples) {
        const s = (v - 128) / 128;
        sum += s * s;
      }
      return Math.min(1, Math.sqrt(sum / this.samples.length) * 3.2);
    } catch {
      return null;
    }
  }

  dispose() {
    this.current?.dispose();
    this.current = null;
    if (this.audio) {
      this.audio.pause();
      // Dropping the source releases the download and the decoder.
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = null;
    }
    void this.context?.close().catch(() => {});
    this.context = null;
    this.analyser = null;
    this.samples = null;
  }
}
