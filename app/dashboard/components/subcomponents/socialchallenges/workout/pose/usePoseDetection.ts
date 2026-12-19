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
      baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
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

export type PoseStatus =
  | "idle"
  | "requesting"
  | "loading"
  | "running"
  | "error";

export type PoseErrorCode =
  | "permission"
  | "notfound"
  | "busy"
  | "unsupported"
  | "model"
  | "unknown";

export type FacingMode = "user" | "environment";

const BASE_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 30 },
};

export function usePoseDetection({
  enabled,
  onFrame,
  fps = 18,
  facingMode = "environment",
}: {
  enabled: boolean;
  onFrame: (frame: PoseFrame) => void;
  fps?: number;
  facingMode?: FacingMode;
}) {
  const [status, setStatus] = useState<PoseStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<PoseErrorCode | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const facingRef = useRef<FacingMode>(facingMode);
  facingRef.current = facingMode;

  // Facing of the currently-live stream — lets us restart only when the
  // requested facing actually differs.
  const activeFacingRef = useRef<FacingMode | null>(null);

  // Serialises overlapping startCamera calls: a newer call invalidates
  // any in-flight getUserMedia promise.
  const cameraStartRef = useRef(0);

  const stopCamera = useCallback(() => {
    cameraStartRef.current++;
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
    activeFacingRef.current = null;
    setStatus((s) =>
      s === "running" || s === "loading" || s === "requesting" ? "idle" : s,
    );
  }, []);

  const startCamera = useCallback(async () => {
    const myId = ++cameraStartRef.current;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    const requestedFacing = facingRef.current;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        const err = new Error("Camera not supported");
        (err as any).name = "NotSupportedError";
        throw err;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...BASE_VIDEO_CONSTRAINTS,
            facingMode: { ideal: requestedFacing },
          },
          audio: false,
        });
      } catch (e: any) {
        // Single-camera devices reject the facingMode constraint.
        if (
          e?.name === "OverconstrainedError" ||
          e?.name === "ConstraintNotSatisfiedError"
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: BASE_VIDEO_CONSTRAINTS,
            audio: false,
          });
        } else {
          throw e;
        }
      }

      if (cameraStartRef.current !== myId) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      streamRef.current = stream;
      activeFacingRef.current = requestedFacing;

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => {
          if (streamRef.current === stream) {
            setStatus("error");
            setError("Camera stream ended unexpectedly.");
            setErrorCode("unknown");
          }
        });
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay can be blocked if the element isn't visible yet;
          // the stream stays attached and plays once visible.
        }
      }

      return true;
    } catch (e: any) {
      if (cameraStartRef.current !== myId) return false;

      const name = e?.name || "";
      let code: PoseErrorCode = "unknown";
      let msg = "Couldn't start the camera.";

      if (name === "NotAllowedError" || name === "SecurityError") {
        code = "permission";
        msg =
          "Camera permission was denied. Enable it in your browser settings and try again.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        code = "notfound";
        msg = "No camera found on this device.";
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        code = "busy";
        msg = "Camera is in use by another app.";
      } else if (name === "NotSupportedError") {
        code = "unsupported";
        msg = "Camera not supported on this device.";
      }

      setError(msg);
      setErrorCode(code);
      setStatus("error");
      return false;
    }
  }, []);

  // Main orchestration: request the camera *first* so the permission prompt
  // appears immediately, then load the model in parallel with the preview.
  useEffect(() => {
    if (!enabled) {
      stopCamera();
      setStatus("idle");
      setError(null);
      setErrorCode(null);
      return;
    }

    let cancelled = false;

    (async () => {
      setStatus("requesting");
      setError(null);
      setErrorCode(null);

      const ok = await startCamera();
      if (cancelled || !ok) return;

      setStatus("loading");

      try {
        const lm = await loadLandmarker();
        if (cancelled) return;
        landmarkerRef.current = lm;
        setStatus("running");
      } catch (e) {
        if (cancelled) return;
        console.error("[pose] model load failed", e);
        setError(
          "Couldn't load the pose model. Check your connection and try again.",
        );
        setErrorCode("model");
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, startCamera, stopCamera]);

  // Flip camera while live: restart the stream with the new facing.
  useEffect(() => {
    if (!enabled) return;
    if (status !== "running" && status !== "loading") return;
    if (activeFacingRef.current === facingMode) return;

    let cancelled = false;
    (async () => {
      await startCamera();
      // Status is preserved: running stays running, loading stays loading.
    })();

    return () => {
      cancelled = true;
    };
  }, [facingMode, enabled, status, startCamera]);

  // Detection loop.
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

  const retry = useCallback(async () => {
    setError(null);
    setErrorCode(null);
    setStatus("requesting");

    const ok = await startCamera();
    if (!ok) return;

    if (landmarkerRef.current) {
      setStatus("running");
      return;
    }

    setStatus("loading");
    try {
      const lm = await loadLandmarker();
      landmarkerRef.current = lm;
      setStatus("running");
    } catch (e) {
      console.error("[pose] retry failed", e);
      setError("Couldn't load the pose model.");
      setErrorCode("model");
      setStatus("error");
    }
  }, [startCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    status,
    error,
    errorCode,
    videoRef,
    startCamera,
    stopCamera,
    retry,
  };
}
