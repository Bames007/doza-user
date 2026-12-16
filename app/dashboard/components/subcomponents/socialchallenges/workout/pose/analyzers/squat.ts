import { computeAngle } from "./angles";
import type {
  AnalyzerOutput,
  AnalyzerState,
  ExerciseAnalyzer,
  FormIssue,
  PoseFrame,
} from "./types";

const MIN_REP_MS = 700;

function analyze(frame: PoseFrame, state: AnalyzerState): AnalyzerOutput {
  const lm = frame.landmarks;
  if (lm.length < 29) {
    return { state, rep: false, issues: [], confidence: 0 };
  }

  const leftKnee = computeAngle(lm[23], lm[25], lm[27]);
  const rightKnee = computeAngle(lm[24], lm[26], lm[28]);
  const kneeAngle = (leftKnee + rightKnee) / 2;

  const hipY = (lm[23][1] + lm[24][1]) / 2;
  const kneeY = (lm[25][1] + lm[26][1]) / 2;

  const shoulderY = (lm[11][1] + lm[12][1]) / 2;
  const shoulderX = (lm[11][0] + lm[12][0]) / 2;
  const hipX = (lm[23][0] + lm[24][0]) / 2;
  const torsoAngle = Math.abs(
    (Math.atan2(shoulderX - hipX, Math.max(0.001, hipY - shoulderY)) * 180) /
      Math.PI,
  );

  const confidence = Math.max(
    0,
    Math.min(
      1,
      (lm[23][2] + lm[24][2] + lm[25][2] + lm[26][2] + lm[27][2] + lm[28][2]) /
        6,
    ),
  );

  const isDown = kneeAngle < 100 && hipY > kneeY;
  const isUp = kneeAngle > 160;

  let nextPhase = state.phase;
  let rep = false;
  const now = frame.timestamp;

  if (state.phase === "up" && isDown && now - state.lastRepAt > MIN_REP_MS) {
    nextPhase = "down";
  } else if (
    state.phase === "down" &&
    isUp &&
    now - state.lastRepAt > MIN_REP_MS
  ) {
    nextPhase = "up";
    rep = true;
  } else if (state.phase === "unknown") {
    if (isUp) nextPhase = "up";
    else if (isDown) nextPhase = "down";
  }

  const issues: FormIssue[] = [];
  if (state.phase === "down" && torsoAngle > 45) {
    issues.push({
      code: "excessive_lean",
      message: "Keep your chest up",
      severity: "warn",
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
}

export const squatAnalyzer: ExerciseAnalyzer = {
  name: "squat",
  cameraAngle: "side",
  initial: () => ({ phase: "unknown", lastRepAt: 0, lastFeedbackAt: 0 }),
  analyze,
};
