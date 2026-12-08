// app/dashboard/hooks/useChallenge.ts
"use client";

import { useState, useMemo, useEffect } from "react";
import useSWR, { mutate } from "swr";
import { authFetcher } from "@/app/utils/client-auth";
import { badges } from "@/app/types/challengeConstant";
import type { Challenge } from "@/app/types/challengetype";
import type { UserInfo } from "@/app/dashboard/hooks/useProfile";

function ssGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function ssSet(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, value);
  } catch {}
}

const SWR_CHALLENGE_CONFIG = {
  revalidateOnFocus: false,
  revalidateOnReconnect: true,
  dedupingInterval: 5_000,
  keepPreviousData: true,
  revalidateIfStale: false,
  errorRetryCount: 1,
} as const;

type ChallengeTab = "my" | "discover" | "requests";
const VALID_TABS: ChallengeTab[] = ["my", "discover", "requests"];

export function useChallenges(user: UserInfo | null) {
  const [activeTab, setActiveTab] = useState<ChallengeTab>(() => {
    const v = ssGet("challenges:activeTab");
    return VALID_TABS.includes(v as ChallengeTab)
      ? (v as ChallengeTab)
      : "discover";
  });
  useEffect(() => {
    ssSet("challenges:activeTab", activeTab);
  }, [activeTab]);

  const [selectedActivity, setSelectedActivity] = useState<string>(
    () => ssGet("challenges:activity") || "",
  );
  useEffect(() => {
    ssSet("challenges:activity", selectedActivity);
  }, [selectedActivity]);

  const [monthFilter, setMonthFilter] = useState<string>(
    () => ssGet("challenges:month") || "all",
  );
  useEffect(() => {
    ssSet("challenges:month", monthFilter);
  }, [monthFilter]);

  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinCodeModal, setShowJoinCodeModal] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [selectedChallenge, setSelectedChallenge] = useState<Challenge | null>(
    null,
  );

  const { data: myChallengesData, isLoading: myLoading } = useSWR(
    "/api/challenges?type=my",
    authFetcher,
    SWR_CHALLENGE_CONFIG,
  );

  const { data: discoverFilteredData, isLoading: discoverLoading } = useSWR(
    `/api/challenges?search=${encodeURIComponent(search)}&activity=${selectedActivity}&visibility=public`,
    authFetcher,
    SWR_CHALLENGE_CONFIG,
  );

  const { data: requestsData, isLoading: requestsLoading } = useSWR(
    "/api/challenges/requests",
    authFetcher,
    SWR_CHALLENGE_CONFIG,
  );

  const refetchLeaderboard = async () => {
    await mutate(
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
  };

  const myChallenges: Challenge[] = myChallengesData?.success
    ? myChallengesData.data.filter(
        (c: Challenge) =>
          c.creatorId === user?.id ||
          (c.participants && c.participants[user?.id || ""]),
      )
    : [];

  const discoverChallenges: Challenge[] = discoverFilteredData?.success
    ? discoverFilteredData.data
    : [];

  const pendingRequests: any[] = requestsData?.success ? requestsData.data : [];

  const now = useMemo(() => new Date(), []);

  const filteredChallenges = useMemo(() => {
    let source: Challenge[] = [];
    if (activeTab === "discover") source = discoverChallenges;
    else if (activeTab === "my") source = myChallenges;
    else return { ongoing: [], ended: [] };

    let filtered = [...source];

    if (monthFilter !== "all") {
      const year = now.getFullYear();
      const month = parseInt(monthFilter);
      filtered = filtered.filter((c) => {
        const start = new Date(c.startDate);
        return start.getFullYear() === year && start.getMonth() === month;
      });
    }

    const ongoing = filtered.filter((c) => new Date(c.endDate) >= now);
    const ended = filtered.filter((c) => new Date(c.endDate) < now);

    ongoing.sort(
      (a, b) =>
        new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
    );
    ended.sort(
      (a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime(),
    );

    return { ongoing, ended };
  }, [activeTab, myChallenges, discoverChallenges, monthFilter, now]);

  const userStats = useMemo(() => {
    if (!user)
      return {
        joined: 0,
        created: 0,
        ongoing: 0,
        points: 0,
        todayPoints: 0,
        badges: [] as string[],
      };

    const today = new Date().toISOString().split("T")[0];
    const joined = myChallenges.filter((c) => c.participants?.[user.id]).length;
    const created = myChallenges.filter((c) => c.creatorId === user.id).length;
    const ongoing = myChallenges.filter(
      (c) => c.participants?.[user.id] && new Date(c.endDate) >= now,
    ).length;

    let points = 0;
    let todayPoints = 0;
    const allProgress: number[] = [];
    myChallenges.forEach((c) => {
      const p = c.participants?.[user.id] as any;
      if (!p) return;
      const prog = typeof p.progress === "number" ? p.progress : 0;
      points += prog;
      if (c.targetValue > 0) allProgress.push((prog / c.targetValue) * 100);

      // Today's contribution — prefer dailyProgress, fall back to history
      if (p.dailyProgress?.[today] !== undefined) {
        todayPoints += Number(p.dailyProgress[today]) || 0;
      } else if (p.progressHistory?.[today] !== undefined) {
        const hist = p.progressHistory;
        const sorted = Object.keys(hist).sort();
        const idx = sorted.indexOf(today);
        if (idx <= 0) {
          todayPoints += Number(hist[today]) || 0;
        } else {
          const prev = sorted[idx - 1];
          todayPoints += Math.max(
            0,
            (Number(hist[today]) || 0) - (Number(hist[prev]) || 0),
          );
        }
      }
    });

    const maxPercent = Math.max(...allProgress, 0);
    const earnedBadges = badges
      .filter((b) => maxPercent >= b.threshold)
      .map((b) => b.name);

    return {
      joined,
      created,
      ongoing,
      points: Math.floor(points),
      todayPoints: Math.floor(todayPoints),
      badges: earnedBadges,
    };
  }, [myChallenges, user, now]);

  const leaderboard = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];

    const userMap = new Map<
      string,
      {
        uid: string;
        name: string;
        photo?: string;
        totalPoints: number;
        dailyPoints: number;
      }
    >();

    if (user) {
      userMap.set(user.id, {
        uid: user.id,
        name: user.fullName || "You",
        photo: user.avatar || undefined,
        totalPoints: 0,
        dailyPoints: 0,
      });
    }

    const all = [...discoverChallenges, ...myChallenges];
    const seen = new Set<string>();
    const unique = all.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });

    const computeDaily = (p: any): number => {
      if (p?.dailyProgress?.[today] !== undefined) {
        return Number(p.dailyProgress[today]) || 0;
      }
      const hist = p?.progressHistory;
      if (!hist?.[today]) return 0;
      const sorted = Object.keys(hist).sort();
      const idx = sorted.indexOf(today);
      if (idx <= 0) return Number(hist[today]) || 0;
      const prev = sorted[idx - 1];
      return Math.max(
        0,
        (Number(hist[today]) || 0) - (Number(hist[prev]) || 0),
      );
    };

    unique.forEach((challenge) => {
      Object.entries(challenge.participants || {}).forEach(([uid, p]) => {
        const progress = typeof p.progress === "number" ? p.progress : 0;
        const daily = computeDaily(p);
        const existing = userMap.get(uid);
        if (existing) {
          existing.totalPoints += progress;
          existing.dailyPoints += daily;
        } else {
          userMap.set(uid, {
            uid,
            name: p.name || "Anonymous",
            photo: p.photo,
            totalPoints: progress,
            dailyPoints: daily,
          });
        }
      });
    });

    return Array.from(userMap.values())
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .slice(0, 5);
  }, [discoverChallenges, myChallenges, user]);

  return {
    activeTab,
    setActiveTab,
    search,
    setSearch,
    selectedActivity,
    setSelectedActivity,
    monthFilter,
    setMonthFilter,
    showCreateModal,
    setShowCreateModal,
    showJoinCodeModal,
    setShowJoinCodeModal,
    showHelp,
    setShowHelp,
    selectedChallenge,
    setSelectedChallenge,
    myChallenges,
    discoverChallenges,
    pendingRequests,
    filteredChallenges,
    userStats,
    leaderboard,
    isLoading: myLoading || discoverLoading || requestsLoading,
    refetchLeaderboard,
  };
}
