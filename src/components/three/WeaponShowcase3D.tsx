"use client";

import React, { useRef, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Float } from "@react-three/drei";
import * as THREE from "three";
import { Crosshair, Shield, Sparkles } from "lucide-react";
import { CanvasErrorBoundary } from "@/components/three/CanvasErrorBoundary";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";

export type WeaponVariant = "assault_rifle" | "sniper_rifle" | "tactical_smg";

function WeaponMesh({
  variant,
  accentColor,
}: {
  variant: WeaponVariant;
  accentColor: string;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.55;
    }
  });

  const isSniper = variant === "sniper_rifle";
  const isSmg = variant === "tactical_smg";

  return (
    <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.4}>
      <group ref={groupRef} scale={isSniper ? 0.88 : isSmg ? 1.1 : 0.98}>
        {/* Main Chassis */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[isSmg ? 1.05 : 1.5, 0.25, 0.16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.92} roughness={0.2} />
        </mesh>

        {/* Energy Core Strip */}
        <mesh position={[0.05, 0.02, 0]}>
          <boxGeometry args={[isSmg ? 0.55 : 0.85, 0.075, 0.18]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={1.25}
          />
        </mesh>

        {/* Barrel */}
        <mesh
          position={[isSniper ? 1.45 : isSmg ? 0.78 : 1.15, 0.04, 0]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.04, 0.05, isSniper ? 1.75 : isSmg ? 0.65 : 1.15, 14]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.14} />
        </mesh>

        {/* Optic / Scope */}
        <mesh position={[0.08, 0.22, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry
            args={[isSniper ? 0.085 : 0.055, isSniper ? 0.095 : 0.06, isSniper ? 0.85 : 0.42, 14]}
          />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.18} />
        </mesh>

        {/* Magazine */}
        <mesh position={[0.22, -0.34, 0]} rotation={[0, 0, isSmg ? 0.1 : 0.25]}>
          <boxGeometry args={[0.17, isSmg ? 0.55 : 0.46, 0.1]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
        </mesh>

        {/* Stock */}
        <mesh position={[isSmg ? -0.78 : -1.08, -0.04, 0]}>
          <boxGeometry args={[isSmg ? 0.48 : 0.72, 0.2, 0.12]} />
          <meshStandardMaterial color="#0f172a" metalness={0.82} roughness={0.28} />
        </mesh>
      </group>
    </Float>
  );
}

export function WeaponShowcaseCard({
  name,
  category,
  description,
  variant,
  accentColor,
  stats,
}: {
  name: string;
  category: string;
  description: string;
  variant: WeaponVariant;
  accentColor: string;
  stats: { label: string; value: number }[];
}) {
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      if (!c.getContext("webgl") && !c.getContext("experimental-webgl")) {
        setWebglOk(false);
      }
    } catch {
      setWebglOk(false);
    }
  }, []);

  const litePreview = (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
      <Crosshair className="h-12 w-12 text-sky-400" strokeWidth={1.8} />
      <span className="mt-2 font-mono-code text-xs uppercase tracking-widest text-slate-400">
        {category} • Lite Preview
      </span>
    </div>
  );

  return (
    <div className="glass-panel glass-panel-hover flex flex-col overflow-hidden rounded-2xl">
      <div className="relative h-56 w-full border-b border-slate-200/10 bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.14),transparent_70%)]">
        {liteMode || prefersReducedMotion || !webglOk ? (
          litePreview
        ) : (
          <CanvasErrorBoundary fallback={litePreview}>
            <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.35, 3.6], fov: 42 }}>
              <ambientLight intensity={0.6} />
              <directionalLight position={[3, 4, 4]} intensity={1.7} color="#f8fafc" />
              <pointLight position={[-3, -1, 2]} intensity={1.5} color={accentColor} />
              <WeaponMesh variant={variant} accentColor={accentColor} />
              <OrbitControls enableZoom={false} enablePan={false} />
            </Canvas>
          </CanvasErrorBoundary>
        )}

        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-slate-200/15 bg-black/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-sky-300 backdrop-blur-md">
          <Sparkles className="h-3 w-3" /> {category}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="font-display text-2xl font-bold uppercase text-white">{name}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{description}</p>
        </div>

        <div className="mt-4 space-y-2 border-t border-slate-200/10 pt-4">
          {stats.map((s) => (
            <div key={s.label} className="text-xs">
              <div className="flex justify-between text-slate-300">
                <span>{s.label}</span>
                <span className="font-mono-code font-semibold text-sky-300">{s.value}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${s.value}%`, backgroundColor: accentColor }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-400">
          <Shield className="h-3.5 w-3.5 text-sky-400" />
          <span>{liteMode ? "Lite Mode active" : "Drag model to rotate 360°"}</span>
        </div>
      </div>
    </div>
  );
}
