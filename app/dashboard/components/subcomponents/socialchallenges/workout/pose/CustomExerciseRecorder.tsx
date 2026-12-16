"use client";
import { useState, useCallback, useRef } from "react";
import { Camera, Check, RotateCcw, X } from "lucide-react";
import { PoseCamera } from "./PoseCamera";
import { PoseOverlay } from "./PoseOverlay";
import {
  extractKeyframes,
  type Keyframe,
  type CustomExerciseConfig,
} from "./templateMatch";
import type { PoseFrame } from "./analyzers/types";

export function CustomExerciseRecorder({
  label,
  onComplete,
  onCancel,
}: {
  label: string;
  onComplete: (config: CustomExerciseConfig) => void;
  onCancel: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [preview, setPreview] = useState<Keyframe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const framesRef = useRef<PoseFrame[]>([]);

  const handleFrame = useCallback(
    (f: PoseFrame) => {
      if (!recording) return;
      if (f.confidence < 0.5) return;
      framesRef.current.push(f);
    },
    [recording],
  );

  const startRecording = () => {
    framesRef.current = [];
    setPreview(null);
    setError(null);
    setRecording(true);
  };

  const stopRecording = () => {
    setRecording(false);
    const captured = framesRef.current;
    if (captured.length < 10) {
      setError("Not enough frames. Try again and hold each position briefly.");
      return;
    }
    const kf = extractKeyframes(captured);
    if (kf.length < 3) {
      setError("Couldn't detect the movement. Try a clearer motion.");
      return;
    }
    setPreview(kf);
  };

  const confirm = () => {
    if (!preview) return;
    onComplete({
      type: "custom",
      label,
      cameraAngle: "side",
      keyframes: preview,
      repThreshold: 0.8,
      minRepMs: 700,
    });
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 flex flex-col">
      <div className="shrink-0 flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-white/10">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
            Record reference
          </p>
          <p className="text-white font-black text-lg capitalize truncate">
            {label}
          </p>
        </div>
        <button
          onClick={onCancel}
          aria-label="Close"
          className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white active:scale-95"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 relative min-h-0">
        {preview ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-5 p-6">
            <div className="grid grid-cols-3 gap-3">
              {preview.map((kf, i) => (
                <div key={i} className="flex flex-col items-center">
                  <div className="relative w-24 h-24 sm:w-32 sm:h-32 bg-slate-800 rounded-xl overflow-hidden">
                    <PoseOverlay
                      landmarks={kf.landmarks}
                      width={128}
                      height={128}
                    />
                  </div>
                  <p className="text-center text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1.5">
                    {kf.phase}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400 text-center max-w-xs">
              This is the reference other users will see. Confirm if it looks
              right.
            </p>
          </div>
        ) : (
          <PoseCamera enabled onFrame={handleFrame} accent="#10b981" />
        )}

        {!preview && (
          <div className="absolute bottom-6 left-4 right-4 flex justify-center">
            {!recording ? (
              <button
                onClick={startRecording}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wider shadow-lg active:scale-95"
              >
                <Camera className="w-4 h-4" /> Start recording (2 reps)
              </button>
            ) : (
              <button
                onClick={stopRecording}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-rose-600 text-white text-xs font-black uppercase tracking-wider shadow-lg active:scale-95"
              >
                <Check className="w-4 h-4" /> Stop & extract
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="shrink-0 bg-rose-500/15 border-t border-rose-500/40 px-4 py-3">
          <p className="text-xs text-rose-200 font-semibold">{error}</p>
        </div>
      )}

      {preview && (
        <div className="shrink-0 p-4 bg-slate-900 border-t border-white/10 flex gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            onClick={() => {
              setPreview(null);
              setError(null);
            }}
            className="flex-1 min-h-12 bg-white/5 text-white text-xs font-black uppercase tracking-wider rounded-xl hover:bg-white/10 inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> Retry
          </button>
          <button
            onClick={confirm}
            className="flex-[2] min-h-12 bg-emerald-600 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-lg active:scale-95 inline-flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" /> Use this movement
          </button>
        </div>
      )}
    </div>
  );
}
