import { pushupAnalyzer } from "./pushup";
import { squatAnalyzer } from "./squat";
import { situpAnalyzer } from "./situp";
import type { ExerciseAnalyzer } from "./types";

const ANALYZERS: Record<string, ExerciseAnalyzer> = {
  pushups: pushupAnalyzer,
  squats: squatAnalyzer,
  situps: situpAnalyzer,
  sitps: situpAnalyzer,
};

export function getAnalyzer(activity: string): ExerciseAnalyzer | null {
  const key = (activity ?? "").toLowerCase().trim();
  return ANALYZERS[key] ?? null;
}

export const ANALYZED_ACTIVITIES = new Set(Object.keys(ANALYZERS));
