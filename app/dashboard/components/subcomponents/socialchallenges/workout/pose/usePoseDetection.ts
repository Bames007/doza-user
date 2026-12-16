"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseFrame } from "./analyzers/types";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

let landmarkerPromise: Promise<any> | null = null;

async function loadLandmarker() {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const vision = await import("@mediapipe/tasks-vision");
    const { PoseLandmarker, FilesetResolver } = vision;
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    return PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  })().catch((e) => {
    landmarkerPromise = null;
    throw e;
  });
  return landmarkerPromise;
}

export type PoseStatus = "idle" | "loading" | "ready" | "running" | "error";

export function usePoseDetection({
  enabled,
  onFrame,
  fps = 18,
}: {
  enabled: boolean;
  onFrame: (frame: PoseFrame) => void;
  fps?: number;
}) {
  const [status, setStatus] = useState<PoseStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus("loading");
    setError(null);
    loadLandmarker()
      .then((lm) => {
        if (cancelled) return;
        landmarkerRef.current = lm;
        setStatus("ready");
      })
      .catch((e) => {
        if (cancelled) return;
        console.error("[pose] load failed", e);
        setError(
          "Couldn't load the pose model. Check your connection and try again.",
        );
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStatus((s) => (s === "running" ? "ready" : s));
  }, []);

  const startCamera = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera not supported");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus("running");
      return true;
    } catch (e: any) {
      const name = e?.name || "";
      let msg = "Couldn't start the camera.";
      if (name === "NotAllowedError")
        msg =
          "Camera permission was denied. Enable it in your browser settings and try again.";
      else if (name === "NotFoundError")
        msg = "No camera found on this device.";
      else if (name === "NotReadableError")
        msg = "Camera is in use by another app.";
      setError(msg);
      setStatus("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (status !== "running" || !landmarkerRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    const frameInterval = 1000 / fps;
    let lastDetection = 0;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      rafRef.current = requestAnimationFrame(tick);

      const now = performance.now();
      if (now - lastDetection < frameInterval) return;
      if (video.readyState < 2) return;

      lastDetection = now;
      try {
        const result = landmarkerRef.current.detectForVideo(video, now);
        const pose = result?.landmarks?.[0];
        if (pose && pose.length >= 29) {
          const lm: number[][] = pose.map((p: any) => [p.x, p.y, p.z ?? 0]);
          const vis =
            pose
              .slice(0, 29)
              .reduce((acc: number, p: any) => acc + (p.visibility ?? 0.5), 0) /
            29;
          onFrameRef.current({
            landmarks: lm as any,
            worldLandmarks: result.worldLandmarks?.[0]?.map((p: any) => [
              p.x,
              p.y,
              p.z,
            ]),
            confidence: vis,
            timestamp: Date.now(),
          });
        }
      } catch {
        // skip failed frame
      }
    };
    tick();

    return () => {
      stopped = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [status, fps]);

  useEffect(() => {
    if (!enabled) {
      stopCamera();
      setStatus("idle");
    }
  }, [enabled, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const retry = useCallback(async () => {
    setError(null);
    setStatus("loading");
    try {
      const lm = await loadLandmarker();
      landmarkerRef.current = lm;
      setStatus("ready");
    } catch (e) {
      console.error("[pose] retry failed", e);
      setError("Couldn't load the pose model.");
      setStatus("error");
    }
  }, []);

  return { status, error, videoRef, startCamera, stopCamera, retry };
}
