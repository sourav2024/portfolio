"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Box3, Vector3, type Material, type Mesh, type Object3D, type Texture } from "three";
import { AvatarAnimationController } from "./animation-controller";
import type { AvatarSignals } from "./types";

/** The character is scaled to this height, in scene units, whatever size it was exported at. */
const TARGET_HEIGHT = 1.72;

function disposeObject(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials as Material[]) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
      }
      material.dispose();
    }
  });
}

/**
 * The real character: public/avatar/sourav.glb, plus any clip files in
 * public/avatar/animations. This is the integration point for the rigged
 * model; see docs/meet-sourav.md for what the file needs to contain.
 *
 * Draco is off on purpose: its decoder would be fetched from a third-party
 * CDN. Compress the model with meshopt, which is decoded by code already in
 * this bundle.
 */
export function AvatarModel({
  url,
  animationUrls,
  signals,
  glasses,
  onGlasses,
}: {
  url: string;
  animationUrls: string[];
  signals: RefObject<AvatarSignals>;
  /** Whether to show the model's glasses, if it has any. */
  glasses: boolean;
  /** Called once the model is known to contain a mesh named "Glasses", so the interface can offer the switch. */
  onGlasses: (available: boolean) => void;
}) {
  const gltf = useGLTF(url, false, true);
  const extras = useGLTF(animationUrls, false, true);
  const controller = useRef<AvatarAnimationController | null>(null);

  // Stand the model on the ground, centred, at a known height, without editing the file's own transforms.
  const fit = useMemo(() => {
    const box = new Box3().setFromObject(gltf.scene);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const scale = size.y > 0 ? TARGET_HEIGHT / size.y : 1;
    return { scale, position: [-centre.x * scale, -box.min.y * scale, -centre.z * scale] as const };
  }, [gltf.scene]);

  useEffect(() => {
    const scene = gltf.scene;
    // A skinned mesh is culled by its rest-pose bounds, which an animation can leave.
    scene.traverse((o) => {
      if ((o as Mesh).isMesh) o.frustumCulled = false;
    });
    const rig = new AvatarAnimationController(scene);
    rig.addClips([...gltf.animations, ...extras.flatMap((e) => e.animations)]);
    controller.current = rig;
    if (process.env.NODE_ENV !== "production") {
      // Development only: what the model supports, and the rig itself for poking at in the console.
      console.info("[meet-sourav] model capabilities", JSON.stringify(rig.capabilities));
      (window as unknown as { __meetSouravRig?: AvatarAnimationController }).__meetSouravRig = rig;
    }
    return () => {
      controller.current = null;
      rig.dispose();
      // Frees the GPU memory. The parsed file stays in the loader's cache, so opening
      // Meet Sourav again does not download or parse it twice; three.js uploads it afresh.
      disposeObject(scene);
    };
  }, [gltf, extras]);

  // Glasses are an optional mesh in the model file, hidden until asked for.
  useEffect(() => {
    const frames = gltf.scene.getObjectByName("Glasses");
    if (frames) frames.visible = glasses;
  }, [gltf.scene, glasses]);
  useEffect(() => {
    onGlasses(Boolean(gltf.scene.getObjectByName("Glasses")));
    return () => onGlasses(false);
  }, [gltf.scene, onGlasses]);

  useFrame((frame, delta) => {
    controller.current?.update(Math.min(delta, 0.1), frame.clock.elapsedTime, signals.current);
  });

  return (
    <group position={fit.position} scale={fit.scale}>
      <primitive object={gltf.scene} />
    </group>
  );
}
