"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AvatarFallback, StageLoading } from "./avatar-fallback";
import type { AvatarManifest, AvatarSignals, AvatarState } from "./types";

// three.js, React Three Fiber and drei are only downloaded when this renders.
const AvatarScene = dynamic(() => import("./avatar-scene"), { ssr: false, loading: StageLoading });

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    // Hand the probe context straight back; browsers cap how many a page may hold.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** A scene that throws while starting (a lost context, a driver problem) falls back to the portrait. */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[meet-sourav] The 3D scene failed; showing the static portrait.", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * The avatar's place on the page. Decides between the 3D scene and the static
 * fallback, and stops the render loop whenever the stage cannot be seen.
 */
export function AvatarStage({
  manifest,
  signals,
  avatarState,
  name,
  glasses,
  onGlasses,
  onReady,
}: {
  manifest: AvatarManifest;
  signals: RefObject<AvatarSignals>;
  avatarState: AvatarState;
  name: string;
  glasses: boolean;
  onGlasses: (available: boolean) => void;
  onReady: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  // This component only ever renders in the browser (the overlay is loaded with ssr: false).
  const [webgl] = useState(webglAvailable);
  const [lowPower] = useState(
    () => window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4,
  );
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState === "visible");

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(el);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const fallback = <AvatarFallback photo={manifest.photo} name={name} />;

  return (
    <div
      ref={stage}
      data-avatar-state={avatarState}
      data-renderer={webgl ? "webgl" : "static"}
      className="relative size-full"
    >
      {webgl ? (
        <SceneBoundary fallback={fallback}>
          <AvatarScene
            manifest={manifest}
            signals={signals}
            active={onScreen && tabVisible}
            lowPower={lowPower}
            glasses={glasses}
            onGlasses={onGlasses}
            onReady={onReady}
          />
        </SceneBoundary>
      ) : (
        fallback
      )}
    </div>
  );
}
