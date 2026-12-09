"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshStandardMaterial, type Group, type Mesh } from "three";
import { Blinker, POSES, type Pose } from "./animation-controller";
import { MOUTH_SHAPES, mouthParams, stepMouthWeights } from "./lip-sync";
import { AVATAR_STATES, type AvatarSignals, type AvatarState } from "./types";

/**
 * Stand-in character, built from primitives in code: no model file, no
 * textures. It is here so the whole experience works before the rigged
 * character exists, and it is removed from the scene the moment
 * public/avatar/sourav.glb is present.
 *
 * It follows the same AvatarSignals as the real model: seven states, a mouth
 * driven by the lip-sync engine, and blinking. Its "skeleton" is a handful of
 * nested groups, animated from the pose table in animation-controller.ts.
 */

const SKIN = "#d39a6e";
const SKIN_SHADE = "#bd8358";
const HAIR = "#141518";
const HOODIE = "#2f8a74";
const HOODIE_DARK = "#256e5d";
const DENIM = "#3d4d6c";
const SHOE = "#f1efe9";
const MINT = "#7fd1b3";
const MOUTH = "#5a1d22";

/** Lumps that break up the quiff's outline: x, y, z, scale x/y/z, tilt back, lean. Relative to the head's centre. */
const QUIFF: [number, number, number, number, number, number, number, number][] = [
  [0, 0.33, 0.16, 0.2, 0.1, 0.11, 0.5, 0],
  [-0.1, 0.325, 0.12, 0.12, 0.09, 0.13, 0.4, 0.25],
  [0.11, 0.33, 0.11, 0.12, 0.095, 0.13, 0.4, -0.3],
  [0.02, 0.385, 0.04, 0.17, 0.075, 0.16, -0.1, -0.08],
  [-0.06, 0.37, -0.09, 0.15, 0.08, 0.15, -0.5, 0.15],
  [0.08, 0.36, -0.12, 0.14, 0.08, 0.14, -0.6, -0.2],
];

const clonePose = (p: Pose): Pose => ({ ...p, r: { ...p.r }, l: { ...p.l } });

function dampPose(current: Pose, target: Pose, k: number) {
  current.headPitch += (target.headPitch - current.headPitch) * k;
  current.headYaw += (target.headYaw - current.headYaw) * k;
  current.headRoll += (target.headRoll - current.headRoll) * k;
  current.lean += (target.lean - current.lean) * k;
  current.brows += (target.brows - current.brows) * k;
  current.smile += (target.smile - current.smile) * k;
  for (const side of ["r", "l"] as const) {
    const c = current[side];
    const t = target[side];
    c.raise += (t.raise - c.raise) * k;
    c.out += (t.out - c.out) * k;
    c.bend += (t.bend - c.bend) * k;
    c.turn += (t.turn - c.turn) * k;
  }
}

export function PlaceholderAvatar({ signals }: { signals: RefObject<AvatarSignals> }) {
  const body = useRef<Group>(null);
  const chest = useRef<Group>(null);
  const head = useRef<Group>(null);
  const shoulderR = useRef<Group>(null);
  const shoulderL = useRef<Group>(null);
  const elbowR = useRef<Group>(null);
  const elbowL = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const pupils = useRef<Group>(null);
  const browR = useRef<Mesh>(null);
  const browL = useRef<Mesh>(null);
  const mouth = useRef<Mesh>(null);
  const teeth = useRef<Mesh>(null);

  // One material per colour, shared by every mesh that uses it.
  const mat = useMemo(() => {
    const make = (color: string, roughness = 0.72) => new MeshStandardMaterial({ color, roughness, metalness: 0 });
    return {
      skin: make(SKIN, 0.6),
      skinShade: make(SKIN_SHADE, 0.6),
      hair: make(HAIR, 0.5),
      hairFade: make("#2a2420", 0.9),
      beard: make("#262224", 1),
      iris: make("#4a2c1a", 0.35),
      hoodie: make(HOODIE, 0.85),
      hoodieDark: make(HOODIE_DARK, 0.85),
      denim: make(DENIM, 0.8),
      shoe: make(SHOE, 0.5),
      mint: make(MINT, 0.5),
      white: make("#ffffff", 0.3),
      dark: make("#17110e", 0.3),
      mouth: make(MOUTH, 0.6),
    };
  }, []);
  useEffect(
    () => () => {
      Object.values(mat).forEach((m) => m.dispose());
    },
    [mat],
  );

  // Animation state lives outside React: nothing here re-renders while it runs.
  const anim = useRef({
    pose: clonePose(POSES.idle),
    weight: Object.fromEntries(AVATAR_STATES.map((s) => [s, 0])) as Record<AvatarState, number>,
    mouth: new Float32Array(MOUTH_SHAPES.length),
    params: { open: 0, wide: 0, round: 0 },
    blinker: new Blinker(),
    lookX: 0,
    lookY: 0,
  });

  useFrame((frame, delta) => {
    const s = signals.current;
    const a = anim.current;
    const dt = Math.min(delta, 0.1);
    const t = frame.clock.elapsedTime;
    const motion = s.reducedMotion ? 0 : 1;
    const k = 1 - Math.exp(-(s.reducedMotion ? 14 : 7) * dt);

    dampPose(a.pose, POSES[s.state], k);
    for (const state of AVATAR_STATES) a.weight[state] += ((state === s.state ? 1 : 0) - a.weight[state]) * k;
    const w = a.weight;
    const p = a.pose;
    const speaking = w.talking + w.explaining;

    // Look gently toward the pointer while not busy with a gesture.
    const attention = motion * (0.35 + 0.65 * (w.idle + w.listening));
    a.lookX += (frame.pointer.x * attention - a.lookX) * (1 - Math.exp(-4 * dt));
    a.lookY += (frame.pointer.y * attention - a.lookY) * (1 - Math.exp(-4 * dt));

    if (body.current) {
      body.current.position.y = motion * Math.abs(Math.sin(t * 6.4)) * 0.05 * w.celebrating;
      body.current.rotation.x = p.lean;
      body.current.rotation.z = motion * Math.sin(t * 0.7) * 0.012;
    }
    if (chest.current) chest.current.scale.y = 1 + motion * Math.sin(t * 1.7) * 0.012;

    if (head.current) {
      head.current.rotation.x =
        p.headPitch - a.lookY * 0.1 + motion * Math.sin(t * 2.6) * 0.03 * speaking;
      head.current.rotation.y =
        p.headYaw + a.lookX * 0.24 + motion * (Math.sin(t * 1.7) * 0.045 * speaking + Math.sin(t * 0.8) * 0.03 * w.thinking);
      head.current.rotation.z = p.headRoll + motion * Math.sin(t * 9) * 0.03 * w.greeting;
    }

    // Arms. The right arm is on the character's right, which is -x.
    const wave = motion * Math.sin(t * 9) * 0.34 * w.greeting;
    const talkR = motion * Math.sin(t * 3.1) * 0.12 * w.talking;
    const explain = motion * Math.sin(t * 2.8) * 0.22 * w.explaining;
    const spread = motion * (Math.sin(t * 1.4) * 0.08 * w.explaining + Math.sin(t * 6.4) * 0.07 * w.celebrating);
    if (shoulderR.current && elbowR.current) {
      shoulderR.current.rotation.set(-(p.r.raise + motion * Math.sin(t * 2.3 + 1) * 0.05 * w.talking), 0, -(p.r.out + spread));
      elbowR.current.rotation.set(-(p.r.bend + talkR + explain), 0, -(p.r.turn + wave));
    }
    if (shoulderL.current && elbowL.current) {
      shoulderL.current.rotation.set(-p.l.raise, 0, p.l.out + spread);
      elbowL.current.rotation.set(-(p.l.bend - explain), 0, p.l.turn);
    }

    // Face.
    const blink = a.blinker.value(t);
    if (eyes.current) eyes.current.scale.y = 1 - blink * 0.92;
    if (pupils.current) pupils.current.position.set(a.lookX * 0.012, a.lookY * 0.008, 0);
    const browY = 0.128 + p.brows * 0.022;
    if (browR.current) browR.current.position.y = browY;
    if (browL.current) browL.current.position.y = browY;

    stepMouthWeights(a.mouth, s.mouthShape(), dt);
    const m = mouthParams(a.mouth, a.params);
    if (mouth.current) {
      // Closed, the half-disc flattens into a smile line; open, it is the mouth cavity.
      const width = (0.72 + 0.28 * p.smile) * (1 + 0.22 * m.wide - 0.52 * m.round);
      const height = 0.16 + 0.1 * p.smile * (1 - m.round) + m.open * 1.05;
      mouth.current.scale.set(width, height, 1);
    }
    if (teeth.current) {
      const show = Math.max(0, Math.min(1, (m.open - 0.16) * 4)) * (1 - m.round);
      teeth.current.scale.set(1 + 0.2 * m.wide, show, 1);
      teeth.current.visible = show > 0.02;
    }
  });

  const arm = (side: 1 | -1) => (
    <group ref={side === -1 ? shoulderR : shoulderL} position={[side * 0.3, 1.13, 0]}>
      <mesh material={mat.hoodie} position={[0, -0.15, 0]}>
        <capsuleGeometry args={[0.082, 0.2, 6, 14]} />
      </mesh>
      <group ref={side === -1 ? elbowR : elbowL} position={[0, -0.3, 0]}>
        <mesh material={mat.hoodie} position={[0, -0.11, 0]}>
          <capsuleGeometry args={[0.076, 0.15, 6, 14]} />
        </mesh>
        <mesh material={mat.hoodieDark} position={[0, -0.215, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.066, 0.024, 8, 20]} />
        </mesh>
        <mesh material={mat.skin} position={[0, -0.29, 0]} scale={[1, 1.12, 0.9]}>
          <sphereGeometry args={[0.07, 20, 16]} />
        </mesh>
      </group>
    </group>
  );

  const leg = (side: 1 | -1) => (
    <group position={[side * 0.125, 0, 0]}>
      <mesh material={mat.denim} position={[0, 0.34, 0]}>
        <capsuleGeometry args={[0.105, 0.34, 6, 14]} />
      </mesh>
      {/* Sneaker: a white upper on a mint sole. */}
      <mesh material={mat.mint} position={[0, 0.035, 0.05]} scale={[0.125, 0.04, 0.205]}>
        <sphereGeometry args={[1, 20, 12]} />
      </mesh>
      <mesh material={mat.shoe} position={[0, 0.085, 0.045]} scale={[0.115, 0.075, 0.19]}>
        <sphereGeometry args={[1, 20, 14]} />
      </mesh>
    </group>
  );

  const eye = (side: 1 | -1) => (
    <group position={[side * 0.108, 0.04, 0.262]}>
      <mesh material={mat.white} scale={[1, 1.12, 0.5]}>
        <sphereGeometry args={[0.049, 20, 16]} />
      </mesh>
    </group>
  );

  return (
    <group ref={body}>
      {leg(-1)}
      {leg(1)}

      <group ref={chest} position={[0, 0.56, 0]}>
        {/* Hoodie body, with its hem, pocket and drawstrings. */}
        <mesh material={mat.hoodie} position={[0, 0.37, 0]} scale={[1.1, 1, 0.8]}>
          <capsuleGeometry args={[0.25, 0.28, 8, 24]} />
        </mesh>
        <mesh material={mat.hoodieDark} position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.1, 0.8, 1]}>
          <torusGeometry args={[0.215, 0.05, 10, 32]} />
        </mesh>
        <mesh material={mat.hoodieDark} position={[0, 0.2, 0.17]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.45]}>
          <capsuleGeometry args={[0.07, 0.17, 6, 14]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mat.mint} position={[side * 0.05, 0.47, 0.205]} rotation={[0.12, 0, side * -0.06]}>
            <capsuleGeometry args={[0.008, 0.11, 4, 8]} />
          </mesh>
        ))}
        {/* The hood, resting behind the neck. */}
        <mesh material={mat.hoodieDark} position={[0, 0.63, -0.05]} rotation={[Math.PI / 2 - 0.35, 0, 0]} scale={[1, 0.9, 1]}>
          <torusGeometry args={[0.15, 0.072, 12, 28]} />
        </mesh>
      </group>

      {arm(-1)}
      {arm(1)}

      <mesh material={mat.skinShade} position={[0, 1.21, 0]}>
        <cylinderGeometry args={[0.075, 0.085, 0.12, 16]} />
      </mesh>

      {/* The head turns about the top of the neck. Everything below is relative to the head's centre. */}
      <group ref={head} position={[0, 1.24, 0]}>
        <group position={[0, 0.29, 0]}>
          <mesh material={mat.skin} scale={[1, 1.04, 0.96]}>
            <sphereGeometry args={[0.3, 40, 32]} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} material={mat.skin} position={[side * 0.298, -0.005, -0.01]} rotation={[0, side * -0.35, 0]} scale={[0.55, 1.15, 0.85]}>
              <sphereGeometry args={[0.062, 16, 12]} />
            </mesh>
          ))}

          {/* Hair: short at the sides, with a tall textured quiff swept up and back. */}
          <mesh material={mat.hairFade} rotation={[-0.55, 0, 0]} scale={[1.025, 1.04, 1.03]}>
            <sphereGeometry args={[0.31, 40, 20, 0, Math.PI * 2, 0, 1.45]} />
          </mesh>
          <mesh material={mat.hair} position={[0, 0.27, 0]} rotation={[-0.18, 0, 0]} scale={[0.245, 0.17, 0.285]}>
            <sphereGeometry args={[1, 28, 18]} />
          </mesh>
          {QUIFF.map(([x, y, z, sx, sy, sz, rx, rz], i) => (
            <mesh key={i} material={mat.hair} position={[x, y, z]} rotation={[rx, 0, rz]} scale={[sx, sy, sz]}>
              <sphereGeometry args={[1, 18, 12]} />
            </mesh>
          ))}

          {/* Beard: a shell over the jaw and chin, sideburns up to the ears, and a moustache joined to it. */}
          <mesh material={mat.beard} rotation={[0.34, 0, 0]} scale={[1.025, 1.05, 1.0]}>
            <sphereGeometry args={[0.3, 40, 20, -0.25, Math.PI + 0.5, 1.66, Math.PI - 1.66]} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh material={mat.beard} position={[side * 0.052, -0.082, 0.288]} rotation={[0.3, 0, Math.PI / 2 + side * -0.42]} scale={[1, 1, 0.6]}>
                <capsuleGeometry args={[0.017, 0.07, 6, 10]} />
              </mesh>
            </group>
          ))}

          <group ref={eyes} position={[0, 0, 0]}>
            {eye(-1)}
            {eye(1)}
            <group ref={pupils}>
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.108, 0.04, 0.283]}>
                  <mesh material={mat.iris} scale={[1, 1.1, 0.4]}>
                    <sphereGeometry args={[0.033, 16, 12]} />
                  </mesh>
                  <mesh material={mat.dark} position={[0, 0, 0.008]} scale={[1, 1.1, 0.4]}>
                    <sphereGeometry args={[0.018, 14, 10]} />
                  </mesh>
                  <mesh material={mat.white} position={[0.011, 0.014, 0.011]}>
                    <sphereGeometry args={[0.008, 8, 8]} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>

          <mesh ref={browR} material={mat.hair} position={[-0.108, 0.128, 0.272]} rotation={[0, 0, Math.PI / 2 + 0.16]}>
            <capsuleGeometry args={[0.017, 0.072, 4, 8]} />
          </mesh>
          <mesh ref={browL} material={mat.hair} position={[0.108, 0.128, 0.272]} rotation={[0, 0, Math.PI / 2 - 0.16]}>
            <capsuleGeometry args={[0.017, 0.072, 4, 8]} />
          </mesh>

          <mesh material={mat.skinShade} position={[0, -0.035, 0.288]}>
            <sphereGeometry args={[0.03, 14, 12]} />
          </mesh>

          {/* Mouth: a half-disc hanging from its top edge, tilted to follow the face. */}
          <group position={[0, -0.112, 0.292]} rotation={[0.4, 0, 0]}>
            <mesh ref={mouth} material={mat.mouth}>
              <circleGeometry args={[0.078, 32, Math.PI, Math.PI]} />
            </mesh>
            <mesh ref={teeth} material={mat.white} position={[0, -0.012, 0.002]} visible={false}>
              <planeGeometry args={[0.1, 0.02]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
