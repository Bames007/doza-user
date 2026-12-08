// app/dashboard/hooks/useChallengeMutations.ts
"use client";

import { useState } from "react";
import { mutate } from "swr";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authPost } from "@/app/utils/client-auth";
import { challengeSchema, commentSchema } from "@/app/types/schemas";
import { UserInfo } from "./useProfile";

function invalidateChallenges() {
  return mutate(
    (key) => {
      if (typeof key === "string") return key.startsWith("/api/challenges");
      if (Array.isArray(key))
        return (
          typeof key[0] === "string" && key[0].startsWith("/api/challenges")
        );
      return false;
    },
    undefined,
    { revalidate: true },
  );
}

export function useChallengeMutations(user: UserInfo | null) {
  const [joinCode, setJoinCode] = useState("");

  const challengeForm = useForm({
    resolver: zodResolver(challengeSchema),
    defaultValues: {
      isPublic: true,
      startDate: new Date().toISOString().split("T")[0],
      endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
      targetValue: 0,
      activity: "",
      description: "",
      name: "",
      imageUrl: "",
      targetUnit: "",
      invitedEmails: "",
    },
  });

  const commentForm = useForm({
    resolver: zodResolver(commentSchema),
  });

  // ─── Create ──────────────────────────────────────────────
  // ✅ FIX: imageUrl now comes from the form (data.imageUrl), not a
  // dead `selectedImage` state that was always "". Returns the created
  // challenge so the modal can share it, not just a boolean.
  const handleCreateChallenge = async (
    data: any,
  ): Promise<{ id: string; [key: string]: any } | null> => {
    const payload = {
      ...data,
      imageUrl: data.imageUrl?.trim() || undefined,
      creatorName: user?.fullName || "Anonymous",
      creatorPhoto: user?.avatar || null,
    };
    const result = await authPost("/api/challenges", payload);
    await invalidateChallenges();
    return result?.data ?? null;
  };

  // ─── Join (public) or Request (private) ───────────────────
  // ✅ FIX: returns boolean so the panel can chain `refetchLeaderboard`.
  // Never calls alert() — throws so the caller can display a toast.
  const handleJoin = async (
    challengeId: string,
    isPublic: boolean,
  ): Promise<boolean> => {
    const endpoint = isPublic
      ? `/api/challenges/${challengeId}/join`
      : `/api/challenges/${challengeId}/request`;
    await authPost(endpoint, {}); // ← identity from session, not body
    await invalidateChallenges();
    return true;
  };

  // ─── Join by code ────────────────────────────────────────
  // ✅ FIX: throws on failure so JoinCodeModal's catch() shows the message.
  const handleJoinByCode = async (): Promise<boolean> => {
    const code = joinCode.trim().toUpperCase();
    if (!code) throw new Error("Enter a valid invite code");

    await authPost("/api/challenges/join-by-code", { code });
    await invalidateChallenges();
    setJoinCode("");
    return true;
  };

  const handleLeave = async (challengeId: string): Promise<boolean> => {
    await authPost(`/api/challenges/${challengeId}/leave`, {});
    await invalidateChallenges();
    return true;
  };

  const handleApprove = async (
    challengeId: string,
    userId: string,
  ): Promise<boolean> => {
    await authPost(`/api/challenges/${challengeId}/approve`, { userId });
    await invalidateChallenges();
    return true;
  };

  // ─── Progress update ─────────────────────────────────────
  // ✅ FIX: sessionId passed through so the server can dedupe award points.
  // Returns boolean so panel can chain refetchLeaderboard.
  const handleProgressUpdate = async (
    challengeId: string,
    progress: number,
    sessionId?: string,
  ): Promise<boolean> => {
    await authPost(`/api/challenges/${challengeId}/progress`, {
      progress,
      ...(sessionId ? { sessionId } : {}),
    });
    await invalidateChallenges();
    return true;
  };

  const handleAddComment = async (
    challengeId: string,
    data: any,
  ): Promise<boolean> => {
    await authPost(`/api/challenges/${challengeId}/comments`, data);
    await invalidateChallenges();
    return true;
  };

  return {
    joinCode,
    setJoinCode,
    challengeForm,
    commentForm,
    handleCreateChallenge,
    handleJoin,
    handleJoinByCode,
    handleLeave,
    handleApprove,
    handleProgressUpdate,
    handleAddComment,
  };
}
