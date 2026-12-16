import { computeAngle } from "./angles";
import type {
  AnalyzerOutput,
  AnalyzerState,
  ExerciseAnalyzer,
  FormIssue,
  PoseFrame,
} from "./types";

const MIN_REP_MS = 800;

function analyze(frame: PoseFrame, state: AnalyzerState): AnalyzerOutput {
  const lm = frame.landmarks;
  if (lm.length < 29) {
    return { state, rep: false, issues: [], confidence: 0 };
  }

  const leftElbow = computeAngle(lm[11], lm[13], lm[15]);
  const rightElbow = computeAngle(lm[12], lm[14], lm[16]);
  const elbowAngle = (leftElbow + rightElbow) / 2;

  const leftHip = computeAngle(lm[11], lm[23], lm[27]);
  const rightHip = computeAngle(lm[12], lm[24], lm[28]);
  const hipAngle = (leftHip + rightHip) / 2;

  const shoulderY = (lm[11][1] + lm[12][1]) / 2;
  const noseY = lm[0][1];
  const confidence = Math.max(
    0,
    Math.min(
      1,
      (lm[11][2] + lm[12][2] + lm[13][2] + lm[14][2] + lm[15][2] + lm[16][2]) /
        6,
    ),
  );

  const isDown = elbowAngle < 100;
  const isUp = elbowAngle > 150;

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
  if (state.phase === "up" && hipAngle < 155) {
    issues.push({
      code: "hips_sagging",
      message: "Keep your body in a straight line",
      severity: "warn",
    });
  }
  if (noseY > shoulderY + 0.06) {
    issues.push({
      code: "head_down",
      message: "Look slightly forward, not down",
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
}

export const pushupAnalyzer: ExerciseAnalyzer = {
  name: "pushup",
  cameraAngle: "side",
  initial: () => ({ phase: "unknown", lastRepAt: 0, lastFeedbackAt: 0 }),
  analyze,
};
