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
  if (lm.length < 25) {
    return { state, rep: false, issues: [], confidence: 0 };
  }

  const shoulderY = (lm[11][1] + lm[12][1]) / 2;
  const hipY = (lm[23][1] + lm[24][1]) / 2;
  const shoulderX = (lm[11][0] + lm[12][0]) / 2;
  const hipX = (lm[23][0] + lm[24][0]) / 2;

  const dy = hipY - shoulderY;
  const dx = shoulderX - hipX;
  const torsoAngle = (Math.atan2(dy, Math.abs(dx) + 0.001) * 180) / Math.PI;

  const leftKnee = computeAngle(lm[23], lm[25], lm[27]);
  const rightKnee = computeAngle(lm[24], lm[26], lm[28]);
  const kneeAngle = (leftKnee + rightKnee) / 2;

  const confidence = Math.max(
    0,
    Math.min(1, (lm[11][2] + lm[12][2] + lm[23][2] + lm[24][2]) / 4),
  );

  const isDown = torsoAngle < 15;
  const isUp = torsoAngle > 40;

  let nextPhase = state.phase;
  let rep = false;
  const now = frame.timestamp;

  if (state.phase === "down" && isUp && now - state.lastRepAt > MIN_REP_MS) {
    nextPhase = "up";
  } else if (
    state.phase === "up" &&
    isDown &&
    now - state.lastRepAt > MIN_REP_MS
  ) {
    nextPhase = "down";
    rep = true;
  } else if (state.phase === "unknown") {
    if (isDown) nextPhase = "down";
    else if (isUp) nextPhase = "up";
  }

  const issues: FormIssue[] = [];
  if (state.phase === "up" && kneeAngle > 140) {
    issues.push({
      code: "knees_unbent",
      message: "Bend your knees to protect your back",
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

export const situpAnalyzer: ExerciseAnalyzer = {
  name: "situp",
  cameraAngle: "side",
  initial: () => ({ phase: "unknown", lastRepAt: 0, lastFeedbackAt: 0 }),
  analyze,
};
