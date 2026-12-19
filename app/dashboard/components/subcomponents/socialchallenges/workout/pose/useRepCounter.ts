"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseFrame, FormIssue } from "./analyzers/types";
import { getAnalyzer } from "./analyzers";

export function useRepCounter({
  activity,
  onRep,
  enabled = true,
  minConfidence = 0.4,
}: {
  activity: string;
  onRep?: () => void;
  enabled?: boolean;
  minConfidence?: number;
}) {
  const analyzerRef = useRef<ReturnType<typeof getAnalyzer>>(null);
  const stateRef = useRef<any>(null);
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const [confidence, setConfidence] = useState(0);
  const [phase, setPhase] = useState<string>("unknown");
  const [hasAnalyzer, setHasAnalyzer] = useState(false);
  const onRepRef = useRef(onRep);
  onRepRef.current = onRep;

  useEffect(() => {
    if (!enabled) {
      // Clear so idle preview frames can't feed a stale analyzer.
      analyzerRef.current = null;
      stateRef.current = null;
      setHasAnalyzer(false);
      return;
    }
    const analyzer = getAnalyzer(activity);
    analyzerRef.current = analyzer;
    stateRef.current = analyzer ? analyzer.initial() : null;
    setHasAnalyzer(!!analyzer);
    setIssues([]);
    setConfidence(0);
    setPhase("unknown");
  }, [activity, enabled]);

  const processFrame = useCallback(
    (frame: PoseFrame) => {
      if (frame.confidence < minConfidence) return;
      const analyzer = analyzerRef.current;
      const state = stateRef.current;
      if (!analyzer || !state) return;

      const out = analyzer.analyze(frame, state);
      stateRef.current = out.state;

      setConfidence(out.confidence);
      setPhase(out.state.phase);
      setIssues(out.issues);

      if (out.rep) onRepRef.current?.();
    },
    [minConfidence],
  );

  return { issues, confidence, phase, processFrame, hasAnalyzer };
}
