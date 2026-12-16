import type { Landmark } from "./angles";

export type ExercisePhase = "up" | "down" | "unknown";

export interface PoseFrame {
  landmarks: Landmark[];
  worldLandmarks?: Landmark[];
  confidence: number;
  timestamp: number;
}

export interface FormIssue {
  code: string;
  message: string;
  severity: "info" | "warn" | "error";
}

export interface AnalyzerState {
  phase: ExercisePhase;
  lastRepAt: number;
  lastFeedbackAt: number;
  [key: string]: any;
}

export interface AnalyzerOutput {
  state: AnalyzerState;
  rep: boolean;
  issues: FormIssue[];
  confidence: number;
}

export interface ExerciseAnalyzer {
  name: string;
  cameraAngle: "side" | "front";
  initial(): AnalyzerState;
  analyze(frame: PoseFrame, state: AnalyzerState): AnalyzerOutput;
}
