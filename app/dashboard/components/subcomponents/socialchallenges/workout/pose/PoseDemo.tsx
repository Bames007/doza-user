"use client";
import { useEffect, useRef, useState } from "react";
import { PoseOverlay } from "./PoseOverlay";
import type { Keyframe } from "./templateMatch";
import type { Landmark } from "./analyzers/angles";

function lerp(a: Landmark[], b: Landmark[], t: number): Landmark[] {
  const out: Landmark[] = [];
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    out.push([
      a[i][0] + (b[i][0] - a[i][0]) * t,
      a[i][1] + (b[i][1] - a[i][1]) * t,
      (a[i][2] ?? 0) + ((b[i][2] ?? 0) - (a[i][2] ?? 0)) * t,
    ]);
  }
  return out;
}

export function PoseDemo({
  keyframes,
  size = 200,
  accent = "#10b981",
  autoPlay = true,
  durationMs = 2200,
}: {
  keyframes: Keyframe[];
  size?: number;
  accent?: string;
  autoPlay?: boolean;
  durationMs?: number;
}) {
  const [t, setT] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!autoPlay || keyframes.length < 2) return;
    startRef.current = performance.now();
    const loop = (now: number) => {
      const elapsed = now - startRef.current;
      const phase = (elapsed % durationMs) / durationMs;
      setT(phase);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [autoPlay, keyframes, durationMs]);

  if (keyframes.length < 2) return null;

  const [startKf, peakKf] = keyframes;
  let current: Landmark[];
  if (t < 0.5) {
    current = lerp(startKf.landmarks, peakKf.landmarks, t * 2);
  } else {
    current = lerp(peakKf.landmarks, startKf.landmarks, (t - 0.5) * 2);
  }

  return (
    <div
      className="relative bg-slate-900 rounded-2xl overflow-hidden"
      style={{ width: size, height: size }}
    >
      <PoseOverlay
        landmarks={current}
        width={size}
        height={size}
        accent={accent}
      />
    </div>
  );
}
