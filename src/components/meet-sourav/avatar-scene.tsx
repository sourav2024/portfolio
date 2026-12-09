"use client";

import { Component, memo, Suspense, useEffect, useMemo, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { CanvasTexture, Vector3 } from "three";
import { AvatarModel } from "./avatar-model";
import { PlaceholderAvatar } from "./placeholder-avatar";
import type { AvatarManifest, AvatarSignals } from "./types";

/**
 * The 3D stage. This module and everything it imports (three.js, React Three
 * Fiber, drei) is loaded with a dynamic import from avatar-stage.tsx, only
 * after a visitor opens Meet Sourav.
 */

/** If the model file fails to load or parse, the placeholder takes its place instead of an empty stage. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[meet-sourav] The avatar model could not be loaded; showing the placeholder.", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const look = new Vector3();
const goal = new Vector3();

/**
 * Frames the character. The placeholder has a large head and is shown whole. The real model has
 * human proportions, so it is framed from the knees up (closer still on a short stage, as on a
 * phone): at full length its face, and the lip-sync, would be too small to read.
 */
function Framing({ model }: { model: boolean }) {
  useFrame(({ camera, size }, delta) => {
    const aspect = size.width / size.height;
    const close = size.height < 400;
    // A narrow stage needs the camera further back to keep raised arms in view.
    const back = Math.max(1, 0.86 / aspect);
    if (model) {
      if (close) goal.set(0, 1.5, 1.95 * back);
      else goal.set(0, 1.36, 3.0 * back);
      look.set(0, close ? 1.47 : 1.3, 0);
    } else {
      if (close) goal.set(0, 1.36, 2.75 * back);
      else goal.set(0, 0.96, 4.25 * back);
      look.set(0, close ? 1.3 : 0.9, 0);
    }
    const k = 1 - Math.exp(-5 * Math.min(delta, 0.1));
    camera.position.lerp(goal, k);
    camera.lookAt(look);
  });
  return null;
}

/** A soft blob under the feet. Cheaper than a shadow map and enough to ground the character. */
function GroundShadow() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(0,0,0,0.42)");
      g.addColorStop(0.55, "rgba(0,0,0,0.14)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0.03]} scale={[1.25, 0.8, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

function AvatarScene({
  manifest,
  signals,
  active,
  lowPower,
  glasses,
  onGlasses,
  onReady,
}: {
  manifest: AvatarManifest;
  signals: RefObject<AvatarSignals>;
  /** False while the stage is off screen or the tab is hidden: rendering stops completely. */
  active: boolean;
  /** Phones and tablets: render fewer pixels. */
  lowPower: boolean;
  glasses: boolean;
  onGlasses: (available: boolean) => void;
  /** Called once the renderer exists and the first frame is about to draw. */
  onReady: () => void;
}) {
  const placeholder = <PlaceholderAvatar signals={signals} />;
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={lowPower ? [1, 1.5] : [1, 2]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ fov: 28, near: 0.1, far: 40, position: [0, 0.96, 4.25] }}
      onCreated={onReady}
      // The character is described in text beside the stage; the canvas itself is decoration.
      aria-hidden
    >
      {/* Neutral three-point light: a warm key, a soft cool fill, and a rim from behind to lift the hair and shoulders. */}
      <hemisphereLight args={["#ffffff", "#4b4f57", 0.85]} />
      <directionalLight position={[2.2, 3.2, 4.2]} intensity={2.2} color="#fff4e8" />
      <directionalLight position={[-3.5, 1.2, 3]} intensity={0.7} color="#dfe8ff" />
      <directionalLight position={[-2.2, 3, -3.6]} intensity={1.6} />
      <Framing model={Boolean(manifest.model)} />
      <GroundShadow />
      {manifest.model ? (
        <ModelBoundary fallback={placeholder}>
          <Suspense fallback={null}>
            <AvatarModel
              url={manifest.model}
              animationUrls={manifest.animations}
              signals={signals}
              glasses={glasses}
              onGlasses={onGlasses}
            />
          </Suspense>
        </ModelBoundary>
      ) : (
        placeholder
      )}
    </Canvas>
  );
}

// Memoised: the overlay re-renders as chapters and captions change, and none of that concerns the canvas.
export default memo(AvatarScene);
