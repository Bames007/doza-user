// app/dashboard/hooks/useOptimisticComments.ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type OptimisticStatus = "sending" | "sent" | "failed";

export interface OptimisticComment {
  tempId: string;
  text: string;
  authorId: string;
  authorName: string;
  authorImage?: string | null;
  timestamp: number;
  type: "comment" | "share";
  shareUrl?: string;
  shareMethod?: string;
  status: OptimisticStatus;
  error?: string;
}

interface UseOptimisticCommentsOptions {
  challengeId: string;
  user: { id: string; fullName: string; avatar?: string | null };
  /** Raw server comments map from `challenge.comments` */
  serverComments: Record<string, any> | undefined;
  /** Must throw on failure so the hook can mark the entry failed. */
  onAddComment: (challengeId: string, data: any) => Promise<boolean>;
  /** Match window for reconciling optimistic ↔ server comment. Default 30s. */
  reconcileWindowMs?: number;
  /** Safety: drop the optimistic entry after this long if server never catches up. */
  safetyTimeoutMs?: number;
}

const DEFAULT_RECONCILE_WINDOW_MS = 30_000;
const DEFAULT_SAFETY_TIMEOUT_MS = 10_000;

export function useOptimisticComments({
  challengeId,
  user,
  serverComments,
  onAddComment,
  reconcileWindowMs = DEFAULT_RECONCILE_WINDOW_MS,
  safetyTimeoutMs = DEFAULT_SAFETY_TIMEOUT_MS,
}: UseOptimisticCommentsOptions) {
  const [optimistic, setOptimistic] = useState<OptimisticComment[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const clearTimer = useCallback((tempId: string) => {
    const t = timersRef.current.get(tempId);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(tempId);
    }
  }, []);

  const markSent = useCallback(
    (tempId: string) => {
      setOptimistic((prev) =>
        prev.map((c) =>
          c.tempId === tempId ? { ...c, status: "sent" as const } : c,
        ),
      );
      // Safety net: if server prop never includes this comment, drop after
      // `safetyTimeoutMs` so we don't show a permanent duplicate.
      const timer = setTimeout(() => {
        setOptimistic((prev) => prev.filter((c) => c.tempId !== tempId));
        timersRef.current.delete(tempId);
      }, safetyTimeoutMs);
      timersRef.current.set(tempId, timer);
    },
    [safetyTimeoutMs],
  );

  const markFailed = useCallback(
    (tempId: string, error: string) => {
      clearTimer(tempId);
      setOptimistic((prev) =>
        prev.map((c) =>
          c.tempId === tempId ? { ...c, status: "failed" as const, error } : c,
        ),
      );
    },
    [clearTimer],
  );

  // Auto-reconcile: when the server-side comments include a matching entry,
  // drop the optimistic one immediately. Prevents duplicate flash.
  useEffect(() => {
    if (!serverComments || optimistic.length === 0) return;

    const values = Object.values(serverComments) as any[];
    const now = Date.now();
    const stillPending: OptimisticComment[] = [];

    for (const opt of optimistic) {
      const matched = values.some((c) => {
        if (!c || c.authorId !== opt.authorId) return false;
        if (c.text !== opt.text) return false;
        const t = typeof c.timestamp === "number" ? c.timestamp : 0;
        return Math.abs(now - t) < reconcileWindowMs;
      });
      if (matched) {
        clearTimer(opt.tempId);
      } else {
        stillPending.push(opt);
      }
    }

    if (stillPending.length !== optimistic.length) {
      setOptimistic(stillPending);
    }
  }, [serverComments, optimistic, reconcileWindowMs, clearTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current.clear();
    };
  }, []);

  const send = useCallback(
    async (
      text: string,
      options?: {
        type?: "comment" | "share";
        shareUrl?: string;
        shareMethod?: string;
        payload?: any;
      },
    ) => {
      const type = options?.type ?? "comment";
      const tempId = `opt-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const entry: OptimisticComment = {
        tempId,
        text,
        authorId: user.id,
        authorName: user.fullName,
        authorImage: user.avatar,
        timestamp: Date.now(),
        type,
        shareUrl: options?.shareUrl,
        shareMethod: options?.shareMethod,
        status: "sending",
      };

      // 1. Show instantly
      setOptimistic((prev) => [...prev, entry]);

      // 2. Fire request
      const payload = options?.payload ?? {
        text,
        ...(type === "share"
          ? {
              type: "share",
              shareUrl: options?.shareUrl,
              shareMethod: options?.shareMethod,
            }
          : {}),
      };

      try {
        await onAddComment(challengeId, payload);
        markSent(tempId);
      } catch (err) {
        markFailed(
          tempId,
          err instanceof Error ? err.message : "Could not send",
        );
      }
    },
    [challengeId, user, onAddComment, markSent, markFailed],
  );

  const retry = useCallback(
    async (tempId: string) => {
      const entry = optimistic.find((c) => c.tempId === tempId);
      if (!entry) return;

      setOptimistic((prev) =>
        prev.map((c) =>
          c.tempId === tempId
            ? { ...c, status: "sending" as const, error: undefined }
            : c,
        ),
      );

      const payload =
        entry.type === "share"
          ? {
              text: entry.text,
              type: "share",
              shareUrl: entry.shareUrl,
              shareMethod: entry.shareMethod,
            }
          : { text: entry.text };

      try {
        await onAddComment(challengeId, payload);
        markSent(tempId);
      } catch (err) {
        markFailed(
          tempId,
          err instanceof Error ? err.message : "Could not send",
        );
      }
    },
    [challengeId, optimistic, onAddComment, markSent, markFailed],
  );

  const dismiss = useCallback(
    (tempId: string) => {
      clearTimer(tempId);
      setOptimistic((prev) => prev.filter((c) => c.tempId !== tempId));
    },
    [clearTimer],
  );

  return { optimistic, send, retry, dismiss };
}
