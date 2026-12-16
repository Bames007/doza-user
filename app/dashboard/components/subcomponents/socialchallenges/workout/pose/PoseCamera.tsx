"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Camera, AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/app/utils/utils";
import { usePoseDetection } from "./usePoseDetection";
import { PoseOverlay } from "./PoseOverlay";
import type { PoseFrame } from "./analyzers/types";

export function PoseCamera({
  enabled,
  onFrame,
  accent = "#10b981",
  mirrored = false,
}: {
  enabled: boolean;
  onFrame: (frame: PoseFrame) => void;
  accent?: string;
  mirrored?: boolean;
}) {
  const [latestFrame, setLatestFrame] = useState<PoseFrame | null>(null);
  const handleFrame = useCallback(
    (f: PoseFrame) => {
      setLatestFrame(f);
      onFrame(f);
    },
    [onFrame],
  );

  const pose = usePoseDetection({ enabled, onFrame: handleFrame });
  const videoRef = pose.videoRef;
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 480, h: 640 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (pose.status === "ready") {
      pose.startCamera();
    }
  }, [pose.status]);

  const showVideo = pose.status === "running";

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-slate-950 overflow-hidden"
    >
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn(
          "absolute inset-0 w-full h-full object-cover",
          mirrored && "scale-x-[-1]",
          !showVideo && "opacity-0 pointer-events-none",
        )}
      />

      {showVideo && (
        <PoseOverlay
          landmarks={latestFrame?.landmarks ?? null}
          width={size.w}
          height={size.h}
          mirrored={mirrored}
          accent={accent}
        />
      )}

      {pose.status === "loading" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 px-6 text-center">
          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
          <p className="text-white font-bold text-sm">Loading pose model…</p>
          <p className="text-slate-400 text-xs">
            One-time ~7 MB download, then it stays cached.
          </p>
        </div>
      )}

      {(pose.status === "idle" || (pose.status === "ready" && !showVideo)) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center">
            <Camera className="w-8 h-8 text-emerald-400" />
          </div>
          <p className="text-white font-bold text-sm">Camera tracking</p>
          <p className="text-slate-400 text-xs max-w-xs">
            Position your phone at a side angle so your whole body is visible.
          </p>
        </div>
      )}

      {pose.status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
          <div className="w-14 h-14 rounded-full bg-rose-500/20 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-rose-400" />
          </div>
          <p className="text-white font-bold text-sm">Camera unavailable</p>
          <p className="text-slate-400 text-xs max-w-xs">{pose.error}</p>
          <button
            onClick={() => pose.retry()}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/20 active:scale-95 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}
    </div>
  );
}
