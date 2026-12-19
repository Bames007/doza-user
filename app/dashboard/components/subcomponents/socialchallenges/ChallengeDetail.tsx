// app/dashboard/components/subcomponents/socialchallenges/ChallengeDetail.tsx
"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Trophy,
  Globe,
  Lock,
  Calendar,
  Target,
  Users,
  Award,
  Share2,
  BarChart3,
  MessageCircle,
  Send,
  X,
  Trash2,
  Edit3,
  Copy,
  Check,
  Flame,
  Play,
  Loader2,
  Plus,
  AlertCircle,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { cn } from "@/app/utils/utils";
import {
  computeStreak,
  computeBestStreak,
} from "@/app/dashboard/utils/challengeStreak";
import { commentSchema, CommentForm } from "@/app/types/schemas";
import { badges } from "@/app/types/challengeConstant";
import { getChallengeImage } from "./challengeImages";
import type {
  Challenge,
  Participant,
  Comment,
} from "@/app/types/challengetype";
import { UserInfo } from "@/app/dashboard/hooks/useProfile";
import { useChallengeSharing } from "@/app/dashboard/hooks/useChallengeSharing";
import type { WorkoutSnapshot } from "@/app/dashboard/hooks/useWorkoutTracker";
import { ActivityWorkoutRouter } from "./workout/ActivityWorkoutRouter";
import { getTrackerConfig } from "./workout/activityTrackerConfig";
import ShareChallengeModal from "./ShareChallengesModal";
import { WorkoutSummary } from "./workout/WorkoutSummary";
import { ChallengeDailyBreakdown } from "./ChallengeDailyBreakdown";
import { ChallengeProgressBars } from "./ChallengeProgressBars";
import { useOptimisticComments } from "@/app/dashboard/hooks/useOptimisticComments";
import { ShareProgressModal } from "./ShareProgressModal";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2";

interface Props {
  challenge: Challenge;
  user: UserInfo;
  isCreator: boolean;
  isParticipant: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onProgressUpdate: (
    challengeId: string,
    progress: number,
    sessionId?: string,
  ) => Promise<void>;
  onAddComment: (challengeId: string, data: CommentForm) => Promise<boolean>;
  onDelete?: () => void;
  onClose: () => void;
}

export function ChallengeDetail({
  challenge,
  user,
  isCreator,
  isParticipant,
  onJoin,
  onLeave,
  onProgressUpdate,
  onAddComment,
  onDelete,
  onClose,
}: Props) {
  const [showProgressInput, setShowProgressInput] = useState(false);
  const [progressValue, setProgressValue] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const badgeRef = useRef<HTMLDivElement>(null);

  const [liveOpen, setLiveOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [pendingSession, setPendingSession] = useState<WorkoutSnapshot | null>(
    null,
  );
  const [initialPosition, setInitialPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [requestingGeo, setRequestingGeo] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const [showShareModal, setShowShareModal] = useState(false);
  const [showShareProgressModal, setShowShareProgressModal] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommentForm>({ resolver: zodResolver(commentSchema) });

  const myParticipant = challenge.participants?.[user.id] as any;
  const rawProgress = myParticipant?.progress;
  const totalProgress = typeof rawProgress === "number" ? rawProgress : 0;

  const today = new Date().toISOString().split("T")[0];
  const todayProgress = (myParticipant?.dailyProgress?.[today] as number) ?? 0;

  const dailyCompleted: Record<string, boolean> =
    myParticipant?.dailyCompleted ?? {};
  const isCompletedToday = !!dailyCompleted[today];

  const dailyPercent =
    challenge.targetValue > 0
      ? Math.min(100, (todayProgress / challenge.targetValue) * 100)
      : 0;

  // Streak: compute fresh from dailyCompleted (safe across midnight)
  const currentStreak = computeStreak(dailyCompleted);
  const bestStreak = Math.max(
    myParticipant?.bestStreak ?? 0,
    computeBestStreak(dailyCompleted),
  );

  // Days where the user hit their daily goal — used by the share card
  const completedDays = Object.values(dailyCompleted).filter(Boolean).length;

  const displayPoints = Math.floor(totalProgress);

  const now = new Date();
  const start = new Date(challenge.startDate);
  const end = new Date(challenge.endDate);
  const isActive = now >= start && now <= end;
  const daysLeft = Math.max(
    0,
    Math.ceil((end.getTime() - now.getTime()) / (1000 * 3600 * 24)),
  );

  const trackerConfig = getTrackerConfig(challenge.activity);
  const isGps = trackerConfig?.kind === "gps";
  const isRep = !!trackerConfig && !isGps;
  const hasTracker = isGps || isRep;

  const participants = useMemo(() => {
    const seen = new Set<string>();
    return Object.entries(challenge.participants || {})
      .map(([uid, data]) => ({ uid, ...(data as Participant) }))
      .filter((p) => {
        if (seen.has(p.uid)) return false;
        seen.add(p.uid);
        return true;
      })
      .sort((a, b) => {
        const aVal = typeof a.progress === "number" ? a.progress : 0;
        const bVal = typeof b.progress === "number" ? b.progress : 0;
        return bVal - aVal;
      });
  }, [challenge.participants]);

  const { copied, copyToClipboard } = useChallengeSharing();

  // ✅ Optimistic comments hook — replaces the old `pendingComments` state
  const {
    optimistic: optimisticComments,
    send: sendOptimisticComment,
    retry: retryOptimisticComment,
    dismiss: dismissOptimisticComment,
  } = useOptimisticComments({
    challengeId: challenge.id,
    user: {
      id: user.id,
      fullName: user.fullName,
      avatar: user.avatar,
    },
    serverComments: challenge.comments,
    onAddComment,
  });

  const comments = useMemo(() => {
    const fromProp = Object.values(challenge.comments || {}) as any[];
    const optimistic = optimisticComments.map((c) => ({
      id: c.tempId,
      tempId: c.tempId,
      authorId: c.authorId,
      authorName: c.authorName,
      authorImage: c.authorImage,
      text: c.text,
      timestamp: c.timestamp,
      type: c.type,
      shareUrl: c.shareUrl,
      shareMethod: c.shareMethod,
      status: c.status,
      error: c.error,
      optimistic: true,
    }));
    return [...fromProp, ...optimistic].sort(
      (a, b) => (b.timestamp || 0) - (a.timestamp || 0),
    );
  }, [challenge.comments, optimisticComments]);

  const chartData = useMemo(() => {
    const history = myParticipant?.progressHistory;
    if (history && typeof history === "object") {
      return Object.entries(history)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => {
          const d = new Date(date);
          return {
            date: isNaN(d.getTime())
              ? date
              : d.toLocaleDateString(undefined, { weekday: "short" }),
            progress: Number(value) || 0,
          };
        });
    }
    return [];
  }, [myParticipant]);

  const earnedBadges = badges.filter((b) => dailyPercent >= b.threshold);
  const heroImage = getChallengeImage(challenge);

  const handleSessionSave = async (session: WorkoutSnapshot) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      let addedValue = 0;

      if (isRep) {
        addedValue = session.reps ?? 0;
        if (addedValue <= 0) {
          throw new Error(
            "This workout recorded no reps. Complete at least one rep before saving.",
          );
        }
      } else if (isGps) {
        if (session.distanceMeters <= 0) {
          throw new Error("This workout recorded no distance.");
        }
        const targetUnit = (challenge.targetUnit || "km").toLowerCase();
        if (["mi", "mile", "miles"].includes(targetUnit)) {
          addedValue = (session.distanceMeters / 1000) * 0.621371;
        } else if (["m", "meter", "meters"].includes(targetUnit)) {
          addedValue = session.distanceMeters;
        } else if (targetUnit === "steps") {
          addedValue =
            (session as any).steps ??
            Math.round(session.distanceMeters / 0.762);
        } else if (targetUnit === "laps") {
          addedValue =
            (session as any).laps ?? Math.round(session.distanceMeters / 25);
        } else if (["min", "minute", "minutes"].includes(targetUnit)) {
          addedValue = session.activeMs / 60000;
        } else {
          addedValue = session.distanceMeters / 1000;
        }
      } else {
        throw new Error(
          "This workout isn't trackable — use Manual Log instead.",
        );
      }

      if (!Number.isFinite(addedValue) || addedValue <= 0) {
        throw new Error(
          `Nothing to save — workout recorded ${addedValue} ${challenge.targetUnit || "units"}.`,
        );
      }

      const newProgress = totalProgress + addedValue;
      const sessionId = `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      await onProgressUpdate(challenge.id, newProgress, sessionId);
      setPendingSession(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save session";
      setSaveError(message);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartTracker = async () => {
    if (isRep) {
      setLiveOpen(true);
      return;
    }
    if (!navigator.geolocation) {
      setSaveError("Geolocation is not supported on this device.");
      return;
    }
    setSaveError(null);
    setRequestingGeo(true);
    let seed: { lat: number; lng: number } | null = null;
    try {
      if (navigator.permissions) {
        try {
          const status = await navigator.permissions.query({
            name: "geolocation" as PermissionName,
          });
          if (status.state === "denied") {
            setSaveError(
              "Location permission denied. Enable location access in your browser settings and try again.",
            );
            return;
          }
        } catch {}
      }
      try {
        const pos = await new Promise<GeolocationPosition>(
          (resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 8000,
              maximumAge: 60_000,
            });
          },
        );
        seed = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      } catch (err: any) {
        if (err?.code === 1) {
          setSaveError(
            "Location permission denied. Enable location access in your browser settings and try again.",
          );
          return;
        }
      }
      setInitialPosition(seed);
      setLiveOpen(true);
    } finally {
      setRequestingGeo(false);
    }
  };

  const shareBadge = async () => {
    if (!badgeRef.current) return;
    const html2canvas = (await import("html2canvas-pro")).default;
    const jsPDF = (await import("jspdf")).default;
    const canvas = await html2canvas(badgeRef.current, { scale: 2 });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF();
    pdf.addImage(imgData, "PNG", 10, 10, 180, 100);
    pdf.save("doza-badge.pdf");
  };

  const onCommentSubmit = async (data: CommentForm) => {
    // Clear the input immediately so typing feels instant
    reset();
    // send() is non-throwing — it manages failed/sent state internally
    await sendOptimisticComment(data.text);
  };

  const handleShared = async (shareUrl: string, shareMethod: string) => {
    const text = `Shared this challenge via ${shareMethod}`;
    await sendOptimisticComment(text, {
      type: "share",
      shareUrl,
      shareMethod,
      payload: { text, type: "share", shareUrl, shareMethod },
    });
  };

  useEffect(() => {
    if (
      liveOpen ||
      pendingSession ||
      showShareModal ||
      showShareProgressModal
    ) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [liveOpen, pendingSession, showShareModal, showShareProgressModal]);

  const startLabel = isRep
    ? `Start ${trackerConfig?.label || "Rep"} Session`
    : "Start GPS Session";

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50 flex items-end sm:items-center justify-center sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: "8%", scale: 0.98, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: "8%", scale: 0.98, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
          className="bg-white rounded-t-[28px] sm:rounded-[32px] max-w-2xl w-full max-h-[94dvh] sm:max-h-[90vh] flex flex-col shadow-2xl border border-emerald-100 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="sm:hidden flex justify-center pt-3 shrink-0"
            aria-hidden
          >
            <div className="w-10 h-1 rounded-full bg-emerald-200" />
          </div>

          {/* HERO */}
          <div className="relative shrink-0 aspect-[16/10] sm:aspect-[2/1] overflow-hidden bg-emerald-700">
            <img
              src={heroImage}
              alt={challenge.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
            <button
              onClick={onClose}
              aria-label="Close"
              className={cn(
                "absolute top-3 right-3 w-9 h-9 rounded-full bg-white shadow-md flex items-center justify-center text-emerald-700 hover:bg-emerald-50 active:scale-95 transition-all",
                FOCUS,
              )}
            >
              <X className="w-4 h-4" />
            </button>
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-12">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-600 text-white px-2.5 py-1 rounded-full shadow-md">
                {trackerConfig.label}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-white text-emerald-700 px-2.5 py-1 rounded-full shadow-md inline-flex items-center gap-1">
                {challenge.isPublic ? (
                  <>
                    <Globe className="w-3 h-3" /> Public
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Private
                  </>
                )}
              </span>
              {isActive && isCompletedToday ? (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-700 text-white px-2.5 py-1 rounded-full shadow-md inline-flex items-center gap-1">
                  <Check className="w-3 h-3" strokeWidth={3} /> Done today
                </span>
              ) : isActive ? (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500 text-white px-2.5 py-1 rounded-full shadow-md inline-flex items-center gap-1">
                  <Flame className="w-3 h-3" />{" "}
                  {daysLeft === 0 ? "Ends today" : `${daysLeft}d left`}
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-800 text-white px-2.5 py-1 rounded-full shadow-md">
                  {now < start ? "Starts soon" : "Ended"}
                </span>
              )}
              {currentStreak > 0 && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-orange-500 text-white px-2.5 py-1 rounded-full shadow-md inline-flex items-center gap-1">
                  <Flame className="w-3 h-3" /> {currentStreak}-day streak
                </span>
              )}
            </div>
            <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight line-clamp-2 tracking-tight">
                {challenge.name}
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-white/85 font-medium">
                <Calendar className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>
                  {start.toLocaleDateString(undefined, { dateStyle: "medium" })}
                </span>
                <span className="text-white/40">→</span>
                <span>
                  {end.toLocaleDateString(undefined, { dateStyle: "medium" })}
                </span>
              </div>
            </div>
          </div>

          {/* BODY */}
          <div className="flex-1 overflow-y-auto overscroll-contain custom-emerald-scrollbar">
            <div className="p-4 sm:p-6 space-y-5">
              {isCreator && !challenge.isPublic && (challenge as any).code && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-widest">
                      Invite Code
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-white px-4 py-3 rounded-xl text-base font-mono font-bold text-emerald-700 border border-emerald-200 tracking-widest text-center">
                      {(challenge as any).code}
                    </code>
                    <button
                      onClick={() => copyToClipboard((challenge as any).code)}
                      className={cn(
                        "p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-colors flex items-center justify-center active:scale-95",
                        FOCUS,
                      )}
                      aria-label="Copy invite code"
                    >
                      {copied ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    onClick={() => setShowShareModal(true)}
                    className={cn(
                      "w-full min-h-10 bg-white hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-2 border border-emerald-200",
                      FOCUS,
                    )}
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share Invite
                  </button>
                </div>
              )}

              {isCreator && challenge.isPublic && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-widest">
                      Public Challenge
                    </span>
                  </div>
                  <button
                    onClick={() => setShowShareModal(true)}
                    className={cn(
                      "w-full min-h-10 bg-white hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-2 border border-emerald-200",
                      FOCUS,
                    )}
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share Link
                  </button>
                </div>
              )}

              <section className="space-y-2">
                <h4 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">
                  About Challenge
                </h4>
                <p className="text-xs sm:text-sm text-emerald-900/80 leading-relaxed bg-emerald-50 p-3.5 rounded-xl border border-emerald-100 font-medium">
                  {challenge.description}
                </p>
              </section>

              {saveError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-[11px] font-semibold text-rose-700"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="flex-1">{saveError}</span>
                  <button
                    onClick={() => setSaveError(null)}
                    aria-label="Dismiss"
                    className="shrink-0 text-rose-400 hover:text-rose-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Target + Progress */}
              <div className="bg-emerald-600 text-white rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/20">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-white/15 rounded-lg">
                      <Target className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-50">
                      Daily goal
                    </span>
                  </div>
                  <span className="text-base font-bold text-white">
                    {challenge.targetValue}{" "}
                    <span className="text-xs font-semibold text-emerald-100">
                      {challenge.targetUnit}
                    </span>
                  </span>
                </div>

                {isParticipant && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-100 font-medium">
                        {isCompletedToday ? "Completed today" : "Today"}
                      </span>
                      <span className="text-white">
                        {todayProgress.toFixed(1)} / {challenge.targetValue}{" "}
                        <span className="text-[10px] text-emerald-100 font-semibold">
                          {challenge.targetUnit}
                        </span>
                      </span>
                    </div>
                    <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${dailyPercent}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className={cn(
                          "h-full rounded-full",
                          isCompletedToday
                            ? "bg-gradient-to-r from-amber-300 to-emerald-300"
                            : "bg-white",
                        )}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-emerald-100 font-semibold pt-1">
                      <span className="flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        {currentStreak > 0
                          ? `${currentStreak}-day streak`
                          : "No streak yet"}
                        {bestStreak > currentStreak && (
                          <span className="text-emerald-200/70 ml-1">
                            · best {bestStreak}
                          </span>
                        )}
                      </span>
                      <span>
                        Total: {totalProgress.toFixed(0)} {challenge.targetUnit}
                      </span>
                    </div>

                    {isCompletedToday ? (
                      <div className="w-full min-h-12 bg-white/20 border-2 border-white/40 text-white text-[11px] font-black uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 text-center px-3">
                        <Check className="w-4 h-4 shrink-0" strokeWidth={3} />
                        <span>Done for today — come back tomorrow!</span>
                      </div>
                    ) : hasTracker ? (
                      <button
                        onClick={handleStartTracker}
                        disabled={requestingGeo}
                        className={cn(
                          "w-full min-h-12 bg-white text-emerald-700 text-[11px] font-black uppercase tracking-wider rounded-xl hover:bg-emerald-50 transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20 disabled:opacity-60 disabled:cursor-wait",
                          FOCUS,
                        )}
                      >
                        {requestingGeo ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Getting Location…
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            {startLabel}
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        onClick={() => setShowProgressInput(true)}
                        className={cn(
                          "w-full min-h-12 bg-white text-emerald-700 text-[11px] font-black uppercase tracking-wider rounded-xl hover:bg-emerald-50 transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20",
                          FOCUS,
                        )}
                      >
                        <Plus className="w-4 h-4" /> Log Progress Manually
                      </button>
                    )}

                    {totalProgress > 0 && (
                      <button
                        onClick={() => setShowShareProgressModal(true)}
                        className={cn(
                          "w-full min-h-10 bg-white/10 hover:bg-white/20 border border-white/30 text-white text-[10px] font-bold uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-colors active:scale-95",
                          FOCUS,
                        )}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share your progress
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isParticipant && (
                <ChallengeDailyBreakdown
                  progressHistory={myParticipant?.progressHistory}
                  dailyProgress={myParticipant?.dailyProgress}
                  dailyCompleted={myParticipant?.dailyCompleted}
                  bestStreak={bestStreak}
                  targetUnit={challenge.targetUnit}
                />
              )}

              {isParticipant && (
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Earned Rewards
                    </h3>
                    <span className="text-[11px] font-bold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                      {displayPoints} pts
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {badges.map((badge) => {
                      const earned = dailyPercent >= badge.threshold;
                      const Icon = badge.icon;
                      return (
                        <div
                          key={badge.name}
                          className={cn(
                            "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border",
                            earned
                              ? "bg-white text-emerald-700 border-emerald-200"
                              : "bg-emerald-50/50 text-emerald-400 border-emerald-100/60 opacity-60",
                          )}
                        >
                          <Icon className="w-3 h-3" /> {badge.name}
                        </div>
                      );
                    })}
                  </div>

                  {earnedBadges.length > 0 && (
                    <button
                      onClick={shareBadge}
                      className={cn(
                        "flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 hover:text-emerald-900 transition-colors pt-2 border-t border-emerald-200 w-fit",
                        FOCUS,
                      )}
                    >
                      <Share2 className="w-3 h-3" /> Export PDF Badge
                    </button>
                  )}

                  <div
                    ref={badgeRef}
                    aria-hidden
                    style={{
                      position: "fixed",
                      left: "-9999px",
                      top: 0,
                      pointerEvents: "none",
                    }}
                  >
                    <div className="w-[340px] p-6 bg-emerald-600 rounded-3xl text-white shadow-2xl space-y-4">
                      <div className="flex items-center gap-3">
                        <Trophy className="w-12 h-12 text-emerald-200" />
                        <div>
                          <h2 className="text-2xl font-bold tracking-wide">
                            {user.fullName}
                          </h2>
                          <p className="text-xs text-emerald-100">
                            {currentStreak}-day streak · {displayPoints} pts
                          </p>
                        </div>
                      </div>
                      <div className="p-3 bg-white/15 rounded-xl space-y-1 text-xs">
                        <p>
                          🎯 Today:{" "}
                          <b>
                            {todayProgress.toFixed(1)} / {challenge.targetValue}
                          </b>
                        </p>
                        <p>
                          📈 Total: <b>{totalProgress.toFixed(1)}</b>
                        </p>
                      </div>
                      <p className="text-[9px] text-white/60 tracking-wider uppercase text-center">
                        Verified via Doza Health Platform
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {isParticipant && (
                <div className="space-y-2">
                  <h3 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Cumulative Progress
                  </h3>
                  {chartData.length > 1 ? (
                    <div className="h-44 w-full bg-white p-3 rounded-xl border border-emerald-100">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={chartData}
                          margin={{ top: 5, right: 5, left: -25, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#d1fae5"
                          />
                          <XAxis
                            dataKey="date"
                            tick={{
                              fontSize: 10,
                              fill: "#059669",
                              fontWeight: 600,
                            }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{
                              fontSize: 10,
                              fill: "#059669",
                              fontWeight: 600,
                            }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              background: "#059669",
                              borderRadius: "10px",
                              color: "#fff",
                              fontSize: "11px",
                              border: "none",
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="progress"
                            stroke="#059669"
                            strokeWidth={3}
                            dot={{ r: 3, fill: "#059669" }}
                            activeDot={{ r: 5, fill: "#10b981" }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-4 text-center">
                      <p className="text-[11px] text-emerald-600 font-medium">
                        Complete a few sessions to unlock your performance
                        trend.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Challengers (
                  {participants.length})
                </h3>
                <ChallengeProgressBars
                  participants={participants.map((p) => ({
                    uid: p.uid,
                    name: p.name,
                    photo: p.photo,
                    progress: typeof p.progress === "number" ? p.progress : 0,
                    completed: (p as any).completed,
                  }))}
                  targetValue={challenge.targetValue}
                  targetUnit={challenge.targetUnit}
                  currentUserId={user.id}
                />
              </div>

              {/* COMMENTS */}
              <div className="space-y-2 pt-3 border-t border-emerald-100">
                <h3 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" /> Discussion
                </h3>

                {isParticipant && isActive && (
                  <form
                    onSubmit={handleSubmit(onCommentSubmit)}
                    className="flex gap-2"
                  >
                    <input
                      {...register("text")}
                      placeholder="Share an update…"
                      className={cn(
                        "flex-1 min-h-11 px-3.5 text-base sm:text-sm bg-emerald-50/60 border border-emerald-100 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition-all text-emerald-900 placeholder:text-emerald-400",
                        errors.text && "border-rose-400",
                        FOCUS,
                      )}
                    />
                    <button
                      type="submit"
                      aria-label="Send comment"
                      className={cn(
                        "min-h-11 min-w-11 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all flex items-center justify-center active:scale-95 shrink-0",
                        FOCUS,
                      )}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                )}
                {errors.text && (
                  <p className="text-rose-500 text-[11px] font-semibold ml-1">
                    {errors.text.message}
                  </p>
                )}

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1 pt-1 custom-emerald-scrollbar">
                  {comments.length === 0 ? (
                    <p className="text-xs text-emerald-600/70 italic text-center py-4 bg-emerald-50/50 rounded-xl border border-emerald-100">
                      No discussions yet.
                    </p>
                  ) : (
                    comments.map((c: any) => {
                      const isShare = c.type === "share";
                      const isSending = c.status === "sending";
                      const isFailed = c.status === "failed";
                      return (
                        <div
                          key={c.id || c.authorId + "-" + c.timestamp}
                          className={cn(
                            "flex gap-2.5 p-2.5 rounded-xl border transition-all",
                            isShare
                              ? "bg-emerald-600/5 border-emerald-200"
                              : "bg-emerald-50/60 border-emerald-100",
                            isSending && "opacity-70",
                            isFailed && "bg-rose-50 border-rose-200",
                          )}
                        >
                          {c.authorImage ? (
                            <img
                              src={c.authorImage}
                              alt={c.authorName}
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-xs font-bold shrink-0">
                              {c.authorName?.charAt(0)}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5 gap-2">
                              <span className="text-xs font-bold text-emerald-900 truncate">
                                {c.authorName}
                                {isShare && (
                                  <span className="ml-1.5 text-[9px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                    shared
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] text-emerald-600/70 font-medium shrink-0">
                                {new Date(c.timestamp).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-xs text-emerald-900/80 leading-relaxed break-words">
                              {c.text}
                            </p>

                            {/* Sending state */}
                            {isSending && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-medium mt-1">
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                Sending…
                              </span>
                            )}

                            {/* Failed state — inline retry + dismiss */}
                            {isFailed && (
                              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-[10px] text-rose-600 font-semibold">
                                  <AlertCircle className="w-2.5 h-2.5" />
                                  {c.error || "Failed to send"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    retryOptimisticComment(c.tempId)
                                  }
                                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-md transition-colors"
                                >
                                  Retry
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dismissOptimisticComment(c.tempId)
                                  }
                                  className="text-[10px] font-semibold text-slate-500 hover:text-slate-700"
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* FOOTER */}
          <div className="shrink-0 border-t border-emerald-100 bg-white px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex gap-2">
              {isCreator ? (
                <>
                  <button
                    disabled
                    title="Edit coming soon"
                    className="flex-1 min-h-11 bg-emerald-50 text-emerald-400 text-[11px] font-bold uppercase tracking-wider rounded-xl flex items-center justify-center gap-1.5 border border-emerald-200 cursor-not-allowed"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  {onDelete && (
                    <button
                      onClick={() => setConfirmDelete(true)}
                      className={cn(
                        "flex-1 min-h-11 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider rounded-xl flex items-center justify-center gap-1.5 transition-colors",
                        FOCUS,
                      )}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </>
              ) : isParticipant ? (
                <button
                  onClick={onLeave}
                  className={cn(
                    "flex-1 min-h-11 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all active:scale-95 border border-emerald-200",
                    FOCUS,
                  )}
                >
                  Leave Challenge
                </button>
              ) : isActive ? (
                <button
                  onClick={onJoin}
                  className={cn(
                    "flex-1 min-h-12 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all active:scale-95 shadow-sm shadow-emerald-600/25",
                    FOCUS,
                  )}
                >
                  {challenge.isPublic
                    ? "Accept & Join Challenge"
                    : "Submit Entry Request"}
                </button>
              ) : null}
            </div>
          </div>
        </motion.div>

        {/* Delete confirm */}
        <AnimatePresence>
          {confirmDelete && onDelete && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
              onClick={() => setConfirmDelete(false)}
            >
              <motion.div
                initial={{ y: "10%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: "10%", opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-t-[24px] sm:rounded-[24px] w-full max-w-sm p-5 space-y-4"
              >
                <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-rose-600" />
                </div>
                <div className="text-center space-y-1">
                  <h3 className="text-sm font-black text-slate-900">
                    Delete this challenge?
                  </h3>
                  <p className="text-xs text-slate-500">
                    This permanently removes the challenge and its discussion.
                    Participant point history will be retained.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 min-h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-black uppercase tracking-wider rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setConfirmDelete(false);
                      onDelete();
                    }}
                    className="flex-1 min-h-11 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black uppercase tracking-wider rounded-xl transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Live workout overlay */}
      {liveOpen && (
        <ActivityWorkoutRouter
          activity={challenge.activity}
          challengeName={challenge.name}
          voiceEnabled={voiceEnabled}
          onToggleVoice={() => setVoiceEnabled((v) => !v)}
          initialPosition={initialPosition}
          onStop={(snapshot) => {
            setLiveOpen(false);
            setPendingSession(snapshot);
          }}
          onCancel={() => setLiveOpen(false)}
        />
      )}

      {pendingSession && (
        <WorkoutSummary
          session={pendingSession}
          challengeName={challenge.name}
          isSaving={isSaving}
          saveError={saveError}
          onSave={handleSessionSave}
          onDiscard={() => {
            setPendingSession(null);
            setSaveError(null);
          }}
        />
      )}

      {/* Manual progress modal */}
      <AnimatePresence>
        {showProgressInput && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => {
              if (!isSaving) {
                setShowProgressInput(false);
                setProgressValue(0);
                setManualError(null);
              }
            }}
          >
            <motion.div
              initial={{ y: "10%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "10%", opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-t-[24px] sm:rounded-[24px] w-full max-w-sm p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Log Progress
                </h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Add what you just completed to today&apos;s progress.
                </p>
              </div>

              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span className="text-emerald-700">Today</span>
                  <span className="text-emerald-900 tabular-nums">
                    {todayProgress.toFixed(2)} / {challenge.targetValue}{" "}
                    {challenge.targetUnit}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-emerald-700">After adding</span>
                  <span className="text-emerald-900 tabular-nums">
                    {(todayProgress + progressValue).toFixed(2)} /{" "}
                    {challenge.targetValue} {challenge.targetUnit}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                  Add ({challenge.targetUnit || "units"})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={progressValue || ""}
                  onChange={(e) => {
                    setProgressValue(Number(e.target.value) || 0);
                    setManualError(null);
                  }}
                  placeholder="0"
                  autoFocus
                  className="w-full min-h-12 px-4 bg-slate-50 border border-slate-200 rounded-xl text-lg font-bold text-slate-900 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none tabular-nums"
                />
              </div>

              {manualError && (
                <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-rose-700 font-semibold leading-snug">
                    {manualError}
                  </p>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setShowProgressInput(false);
                    setProgressValue(0);
                    setManualError(null);
                  }}
                  disabled={isSaving}
                  className="flex-1 min-h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-black uppercase tracking-wider rounded-xl disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (progressValue <= 0) {
                      setManualError("Enter a value greater than 0.");
                      return;
                    }
                    setManualError(null);
                    setIsSaving(true);
                    try {
                      const sessionId = `${Date.now()}-${Math.random()
                        .toString(36)
                        .slice(2, 8)}`;
                      await onProgressUpdate(
                        challenge.id,
                        totalProgress + progressValue,
                        sessionId,
                      );
                      setShowProgressInput(false);
                      setProgressValue(0);
                    } catch (err) {
                      setManualError(
                        err instanceof Error
                          ? err.message
                          : "Could not log progress",
                      );
                    } finally {
                      setIsSaving(false);
                    }
                  }}
                  disabled={isSaving || progressValue <= 0}
                  className="flex-1 min-h-11 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    "Save"
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showShareModal && (
          <ShareChallengeModal
            challenge={{
              id: challenge.id,
              name: challenge.name,
              activity: challenge.activity,
              targetValue: challenge.targetValue,
              targetUnit: challenge.targetUnit,
              description: challenge.description,
              isPublic: challenge.isPublic,
              code: (challenge as any).code ?? null,
              imageUrl: (challenge as any).imageUrl ?? null,
            }}
            userId={user.id}
            onShared={handleShared}
            onClose={() => setShowShareModal(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showShareProgressModal && (
          <ShareProgressModal
            challenge={{
              id: challenge.id,
              name: challenge.name,
              activity: challenge.activity,
              targetValue: challenge.targetValue,
              targetUnit: challenge.targetUnit,
              startDate: challenge.startDate,
              endDate: challenge.endDate,
              imageUrl: (challenge as any).imageUrl ?? null,
            }}
            user={{
              id: user.id,
              fullName: user.fullName,
              avatar: user.avatar,
            }}
            todayProgress={todayProgress}
            totalProgress={totalProgress}
            currentStreak={currentStreak}
            bestStreak={bestStreak}
            completedDays={completedDays}
            isCompletedToday={isCompletedToday}
            onClose={() => setShowShareProgressModal(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
