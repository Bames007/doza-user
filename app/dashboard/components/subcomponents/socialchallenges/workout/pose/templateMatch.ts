import {
  computeAngle,
  normalizeLandmarks,
  type Landmark,
} from "./analyzers/angles";
import type {
  AnalyzerOutput,
  AnalyzerState,
  ExerciseAnalyzer,
  FormIssue,
  PoseFrame,
} from "./analyzers/types";

export interface Keyframe {
  phase: "start" | "bottom" | "top";
  landmarks: Landmark[];
}

export interface CustomExerciseConfig {
  type: "custom";
  label: string;
  cameraAngle: "side" | "front";
  keyframes: Keyframe[];
  repThreshold: number;
  minRepMs: number;
}

function toAngleVector(lm: Landmark[]): number[] {
  return [
    computeAngle(lm[11], lm[13], lm[15]),
    computeAngle(lm[12], lm[14], lm[16]),
    computeAngle(lm[11], lm[23], lm[27]),
    computeAngle(lm[12], lm[24], lm[28]),
    computeAngle(lm[23], lm[25], lm[27]),
    computeAngle(lm[24], lm[26], lm[28]),
    computeAngle(lm[13], lm[11], lm[23]),
    computeAngle(lm[14], lm[12], lm[24]),
  ];
}

function similarity(a: Landmark[], b: Landmark[]): number {
  const va = toAngleVector(a);
  const vb = toAngleVector(b);
  let sumSq = 0;
  for (let i = 0; i < va.length; i++) {
    const d = va[i] - vb[i];
    sumSq += d * d;
  }
  const rms = Math.sqrt(sumSq / va.length);
  // 0° RMS → 1.0 similarity; 180° RMS → 0.0
  return Math.max(0, 1 - rms / 180);
}

export function extractKeyframes(frames: PoseFrame[]): Keyframe[] {
  if (frames.length < 3) return [];
  const start = frames[0];
  const startVec = toAngleVector(start.landmarks);
  let peakIdx = 1;
  let maxRms = 0;
  for (let i = 1; i < frames.length; i++) {
    const v = toAngleVector(frames[i].landmarks);
    let sumSq = 0;
    for (let j = 0; j < startVec.length; j++) {
      const d = startVec[j] - v[j];
      sumSq += d * d;
    }
    const rms = Math.sqrt(sumSq / startVec.length);
    if (rms > maxRms) {
      maxRms = rms;
      peakIdx = i;
    }
  }
  if (maxRms < 15) return []; // no real motion detected
  return [
    { phase: "start", landmarks: start.landmarks },
    { phase: "bottom", landmarks: frames[peakIdx].landmarks },
    { phase: "top", landmarks: start.landmarks },
  ];
}

export function createCustomAnalyzer(
  config: CustomExerciseConfig,
): ExerciseAnalyzer {
  const startKf = config.keyframes.find((k) => k.phase === "start");
  const peakKf = config.keyframes.find((k) => k.phase !== "start");
  if (!startKf || !peakKf) {
    throw new Error("Custom exercise needs start + peak keyframes");
  }
  const startLm = normalizeLandmarks(startKf.landmarks);
  const peakLm = normalizeLandmarks(peakKf.landmarks);
  const threshold = config.repThreshold ?? 0.8;
  const minRepMs = config.minRepMs ?? 700;

  return {
    name: "custom",
    cameraAngle: config.cameraAngle ?? "side",
    initial: () => ({ phase: "unknown", lastRepAt: 0, lastFeedbackAt: 0 }),
    analyze: (frame: PoseFrame, state: AnalyzerState): AnalyzerOutput => {
      const lm = frame.landmarks;
      if (lm.length < 29)
        return { state, rep: false, issues: [], confidence: 0 };

      const norm = normalizeLandmarks(lm);
      const simStart = similarity(norm, startLm);
      const simPeak = similarity(norm, peakLm);
      const confidence = Math.max(simStart, simPeak);

      const nearStart = simStart >= threshold;
      const nearPeak = simPeak >= threshold;
      const now = frame.timestamp;

      let nextPhase = state.phase;
      let rep = false;

      if (
        state.phase === "up" &&
        nearPeak &&
        now - state.lastRepAt > minRepMs
      ) {
        nextPhase = "down";
      } else if (
        state.phase === "down" &&
        nearStart &&
        now - state.lastRepAt > minRepMs
      ) {
        nextPhase = "up";
        rep = true;
      } else if (state.phase === "unknown") {
        if (nearStart) nextPhase = "up";
        else if (nearPeak) nextPhase = "down";
      }

      const issues: FormIssue[] = [];
      if (state.phase === "down" && !nearPeak && !nearStart) {
        issues.push({
          code: "incomplete_range",
          message: "Try to reach the same range as your reference",
          severity: "info",
        });
      }

      return {
        state: {
          ...state,
          phase: nextPhase,
          lastRepAt: rep ? now : state.lastRepAt,
        },
        rep,
        issues,
        confidence,
      };
    },
  };
}
