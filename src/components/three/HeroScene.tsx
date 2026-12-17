"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { CanvasErrorBoundary } from "@/components/three/CanvasErrorBoundary";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";

interface HeroSceneProps {
  enable3D?: boolean;
  enableSnow?: boolean;
  showcaseMode?: "character_and_rifle" | "rifle_only" | "monolith";
  snowCount?: number;
  redAccentIntensity?: number;
}

function ProceduralTacticalRifle({ position = [1.85, 0.25, 0.2] as [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.35;
      groupRef.current.rotation.z = Math.sin(t * 0.7) * 0.08 + 0.12;
    }
  });

  return (
    <Float speed={1.5} rotationIntensity={0.25} floatIntensity={0.55}>
      <group ref={groupRef} position={position} scale={0.9}>
        {/* Main Receiver */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[1.45, 0.24, 0.16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.22} />
        </mesh>
        {/* Glowing Frost Core */}
        <mesh position={[0.05, 0.02, 0]}>
          <boxGeometry args={[0.7, 0.08, 0.18]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#00e5ff"
            emissiveIntensity={1.2}
            metalness={0.4}
            roughness={0.2}
          />
        </mesh>
        {/* Barrel & Handguard */}
        <mesh position={[1.1, 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.055, 1.1, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.15} />
        </mesh>
        <mesh position={[0.85, 0.03, 0]}>
          <boxGeometry args={[0.65, 0.15, 0.13]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.28} />
        </mesh>
        {/* Muzzle Red Accent */}
        <mesh position={[1.66, 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.06, 0.12, 10]} />
          <meshStandardMaterial
            color="#ef4444"
            emissive="#ef4444"
            emissiveIntensity={0.9}
            metalness={0.8}
          />
        </mesh>
        {/* Tactical Optic Scope */}
        <mesh position={[0.05, 0.21, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.065, 0.5, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Curved Magazine */}
        <mesh position={[0.25, -0.32, 0]} rotation={[0, 0, 0.24]}>
          <boxGeometry args={[0.18, 0.48, 0.1]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
        </mesh>
        {/* Stock */}
        <mesh position={[-1.05, -0.04, 0]}>
          <boxGeometry args={[0.7, 0.2, 0.12]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
    </Float>
  );
}

function WinterVanguardFigure({ position = [1.45, -0.15, -0.6] as [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (ref.current) {
      ref.current.rotation.y = Math.sin(t * 0.45) * 0.35;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.4;
    }
  });

  return (
    <group position={position}>
      <group ref={ref}>
        {/* Armored Torso */}
        <mesh position={[0, 0.2, 0]}>
          <octahedronGeometry args={[0.62, 1]} />
          <meshStandardMaterial color="#111827" metalness={0.88} roughness={0.22} />
        </mesh>
        {/* Shoulder Armor */}
        <mesh position={[-0.65, 0.45, 0]}>
          <tetrahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.18} />
        </mesh>
        <mesh position={[0.65, 0.45, 0]}>
          <tetrahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.18} />
        </mesh>
        {/* Tactical Helmet & Glowing Visor */}
        <mesh position={[0, 0.95, 0]}>
          <icosahedronGeometry args={[0.32, 1]} />
          <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.96, 0.26]}>
          <boxGeometry args={[0.36, 0.1, 0.08]} />
          <meshStandardMaterial
            color="#00e5ff"
            emissive="#38bdf8"
            emissiveIntensity={1.6}
          />
        </mesh>
      </group>

      {/* Orbital Energy Halo */}
      <mesh ref={ringRef} rotation={[Math.PI / 2.3, 0, 0]} position={[0, -0.55, 0]}>
        <torusGeometry args={[1.45, 0.025, 12, 64]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={0.85}
        />
      </mesh>
    </group>
  );
}

function SnowyBattlefieldTerrain() {
  const geom = useMemo(() => {
    const plane = new THREE.PlaneGeometry(24, 14, 28, 16);
    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = Math.sin(x * 0.45) * 0.35 + Math.cos(y * 0.55) * 0.28;
      pos.setZ(i, z);
    }
    plane.computeVertexNormals();
    return plane;
  }, []);

  return (
    <mesh geometry={geom} rotation={[-Math.PI / 2.2, 0, 0]} position={[0, -2.35, -2]}>
      <meshStandardMaterial
        color="#0b1220"
        wireframe
        emissive="#1e3a5f"
        emissiveIntensity={0.55}
        transparent
        opacity={0.48}
      />
    </mesh>
  );
}

function SnowField({ count = 260 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points>(null);

  const [positions, speeds] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
      spd[i] = 0.4 + Math.random() * 0.9;
    }
    return [pos, spd];
  }, [count]);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const t = state.clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= delta * speeds[i];
      arr[i * 3] += Math.sin(t * 0.6 + i) * delta * 0.12;
      if (arr[i * 3 + 1] < -5.5) {
        arr[i * 3 + 1] = 5.5;
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.048}
        color="#e0f2fe"
        transparent
        opacity={0.8}
        sizeAttenuation
      />
    </points>
  );
}

export function HeroScene({
  enable3D = true,
  enableSnow = true,
  showcaseMode = "character_and_rifle",
  snowCount = 260,
  redAccentIntensity = 0.85,
}: HeroSceneProps) {
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) setWebglOk(false);
    } catch {
      setWebglOk(false);
    }
  }, []);

  const fallbackBackdrop = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(56,189,248,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(239,68,68,0.12),transparent_50%)]"
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(rgba(148,163,184,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.15) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
    </div>
  );

  if (!enable3D || liteMode || prefersReducedMotion || !webglOk) {
    return fallbackBackdrop;
  }

  return (
    <CanvasErrorBoundary fallback={fallbackBackdrop}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 opacity-95">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.2, 6.2], fov: 46 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        >
          <fog attach="fog" args={["#050608", 5, 16]} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[4, 5, 5]} intensity={1.8} color="#e0f2fe" />
          <pointLight position={[-3, 1, 3]} intensity={1.6} color="#38bdf8" />
          <pointLight position={[3, -1.5, 2]} intensity={redAccentIntensity} color="#ef4444" />

          <SnowyBattlefieldTerrain />

          {showcaseMode !== "rifle_only" && <WinterVanguardFigure position={[2.25, -0.2, -0.7]} />}
          {showcaseMode !== "monolith" && <ProceduralTacticalRifle position={[1.45, 0.3, 0.6]} />}

          {enableSnow && (
            <>
              <SnowField count={snowCount} />
              <Sparkles count={45} scale={10} size={1.8} speed={0.35} color="#7dd3fc" />
            </>
          )}
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
