"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Camera, AlertTriangle, RefreshCw, Hand } from "lucide-react";
import { cn } from "@/app/utils/utils";
import {
  usePoseDetection,
  type FacingMode,
  type PoseErrorCode,
} from "./usePoseDetection";
import { PoseOverlay } from "./PoseOverlay";
import type { PoseFrame } from "./analyzers/types";

function errorTitle(code: PoseErrorCode | null): string {
  switch (code) {
    case "permission":
      return "Camera permission needed";
    case "notfound":
      return "No camera found";
    case "busy":
      return "Camera in use";
    case "unsupported":
      return "Camera not supported";
    case "model":
      return "Pose model failed to load";
    default:
      return "Camera unavailable";
  }
}

export function PoseCamera({
  enabled,
  onFrame,
  accent = "#10b981",
  mirrored = false,
  facingMode = "environment",
  onManualFallback,
}: {
  enabled: boolean;
  onFrame: (frame: PoseFrame) => void;
  accent?: string;
  mirrored?: boolean;
  facingMode?: FacingMode;
  onManualFallback?: () => void;
}) {
  const [latestFrame, setLatestFrame] = useState<PoseFrame | null>(null);
  const handleFrame = useCallback(
    (f: PoseFrame) => {
      setLatestFrame(f);
      onFrame(f);
    },
    [onFrame],
  );

  const pose = usePoseDetection({ enabled, onFrame: handleFrame, facingMode });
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

  const showVideo = pose.status === "running" || pose.status === "loading";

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

      {pose.status === "requesting" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 px-6 text-center">
          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
          <p className="text-white font-bold text-sm">Requesting camera…</p>
          <p className="text-slate-400 text-xs max-w-xs">
            Allow camera access in the browser prompt so reps can be counted.
          </p>
        </div>
      )}

      {pose.status === "loading" && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-950/85 backdrop-blur-md rounded-full px-4 py-2">
          <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
          <span className="text-white text-xs font-bold">
            Loading pose model…
          </span>
        </div>
      )}

      {pose.status === "idle" && (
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
          <p className="text-white font-bold text-sm">
            {errorTitle(pose.errorCode)}
          </p>
          <p className="text-slate-400 text-xs max-w-xs">{pose.error}</p>

          {pose.errorCode === "permission" && (
            <div className="text-left text-[11px] text-slate-400 bg-white/5 rounded-xl p-3 max-w-sm space-y-1.5 mt-1">
              <p className="font-bold text-white text-[10px] uppercase tracking-widest">
                How to allow the camera
              </p>
              <p>
                <b className="text-white">Chrome / Android:</b> tap the lock
                icon in the address bar → Site settings → Camera → Allow.
              </p>
              <p>
                <b className="text-white">iOS Safari:</b> tap the{" "}
                <b className="text-white">aA</b> icon → Website Settings →
                Camera → Allow.
              </p>
              <p>
                <b className="text-white">Firefox:</b> tap the shield icon →
                Permissions → Use camera.
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={() => pose.retry()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/20 active:scale-95 transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
            {onManualFallback && (
              <button
                onClick={onManualFallback}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 active:scale-95 transition-all"
              >
                <Hand className="w-3.5 h-3.5" /> Use manual
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
