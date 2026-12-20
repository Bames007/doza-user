// app/dashboard/hooks/useProfile.ts
"use client";

import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { authFetcher } from "@/app/utils/client-auth";
import { useUserContext } from "../UserContext";
import { auth } from "@/app/utils/firebaseConfig";

export interface UserInfo {
  id: string;
  email: string | null;
  fullName: string;
  avatar: string | null;
  subscription?: string;
  profile: Record<string, any>;
}

export function useUser() {
  const contextUser = useUserContext();

  // Always subscribe to SWR. Context is only a first-paint fallback —
  // SWR data wins as soon as it lands, so profile edits show up without
  // a hard refresh.
  const {
    data,
    error,
    isLoading: swrLoading,
    mutate,
  } = useSWR("/api/user/profile", authFetcher, {
    dedupingInterval: 300_000,
    revalidateOnFocus: false,
  });

  // Fallback path for users with no dashboard context (shouldn't happen
  // inside DashboardClientWrapper, but harmless outside it).
  const [authUser, setAuthUser] = useState<{
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(!contextUser);

  useEffect(() => {
    if (contextUser) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUser({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
        });
      } else {
        setAuthUser(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [contextUser]);

  // Prefer SWR profile; fall back to whatever the SSR context handed us.
  const profile: Record<string, any> = data?.success
    ? data.data
    : contextUser?.profile || {};

  // Build fullName, preferring the freshest source available:
  //   1. server-computed profile.fullName (already prefers displayName)
  //   2. profile.displayName (client-side safety net)
  //   3. legacy fname/lname
  //   4. profile.name
  //   5. context snapshot
  let fullName = "User";
  if (profile.fullName) {
    fullName = profile.fullName;
  } else if (profile.displayName) {
    fullName = profile.displayName;
  } else if (profile.fname || profile.lname) {
    fullName = `${profile.fname || ""} ${profile.lname || ""}`.trim();
  } else if (profile.name) {
    fullName = profile.name;
  } else if (contextUser?.fullName) {
    fullName = contextUser.fullName;
  }

  // Avatar — fresh profile data wins over context.
  let avatar: string | null = contextUser?.avatar || null;
  if (profile.avatarId) {
    avatar = `/assets/avatars/${profile.avatarId}.jpg`;
  } else if (profile.selectedImage) {
    avatar = profile.selectedImage;
  } else if (authUser?.photoURL) {
    avatar = authUser.photoURL;
  }

  const userId = contextUser?.id || authUser?.uid || "";
  const userEmail = contextUser?.email ?? authUser?.email ?? null;

  const user: UserInfo | null =
    contextUser || authUser || data?.success
      ? {
          id: userId,
          email: userEmail,
          fullName,
          avatar,
          subscription: contextUser?.subscription ?? profile.subscription,
          profile,
        }
      : null;

  return {
    user,
    isLoading: contextUser ? false : swrLoading || authLoading,
    error,
    mutateProfile: mutate,
  };
}
