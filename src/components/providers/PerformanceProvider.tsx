"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

interface PerformanceContextValue {
  liteMode: boolean;
  prefersReducedMotion: boolean;
  setLiteMode: (value: boolean) => void;
}

const PerformanceContext = createContext<PerformanceContextValue>({
  liteMode: false,
  prefersReducedMotion: false,
  setLiteMode: () => {},
});

export function PerformanceProvider({ children }: { children: React.ReactNode }) {
  const [liteMode, setLiteModeState] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    const saved = localStorage.getItem("winter-arc-lite-mode");
    if (saved === "true") {
      setLiteModeState(true);
    } else if (saved === null) {
      // Auto-enable lite 3D fallback on constrained Android/low-core devices
      const nav = navigator as Navigator & { deviceMemory?: number };
      const lowCores = (nav.hardwareConcurrency ?? 8) <= 2;
      const lowMem = (nav.deviceMemory ?? 8) <= 2;
      if (mq.matches || lowCores || lowMem) {
        setLiteModeState(true);
      }
    }

    return () => mq.removeEventListener("change", onChange);
  }, []);

  const setLiteMode = (value: boolean) => {
    setLiteModeState(value);
    localStorage.setItem("winter-arc-lite-mode", String(value));
  };

  return (
    <PerformanceContext.Provider value={{ liteMode, prefersReducedMotion, setLiteMode }}>
      {children}
    </PerformanceContext.Provider>
  );
}

export function usePerformanceMode() {
  return useContext(PerformanceContext);
}
