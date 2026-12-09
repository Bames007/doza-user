// app/dashboard/components/subcomponents/socialchallenges/ShareProgressModal.tsx
"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Share2,
  Copy,
  Check,
  Loader2,
  Flame,
  Facebook,
  Send,
  Mail,
  Smartphone,
  Link2,
  Download,
  CheckCircle2,
  Activity,
  Calendar,
  Share,
} from "lucide-react";
import { cn } from "@/app/utils/utils";
import { getTrackerConfig } from "./workout/activityTrackerConfig";
import { getChallengeImage } from "./challengeImages";

const REGISTER_URL = "https://dozamedic.com/registration/user";

const UTM = {
  utm_source: "progress_share",
  utm_medium: "user_share",
  utm_campaign: "join_challenge",
} as const;

function XIcon({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function WhatsAppIcon({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

interface ShareProgressModalProps {
  challenge: {
    id: string;
    name: string;
    activity: string;
    targetValue: number;
    targetUnit: string;
    startDate: string;
    endDate: string;
    imageUrl?: string | null;
  };
  user: { id: string; fullName: string; avatar?: string | null };
  todayProgress: number;
  totalProgress: number;
  currentStreak: number;
  bestStreak: number;
  completedDays: number;
  isCompletedToday: boolean;
  onClose: () => void;
}

function buildShareUrl(userId: string): string {
  try {
    const u = new URL(REGISTER_URL);
    Object.entries(UTM).forEach(([k, v]) => u.searchParams.set(k, v));
    u.searchParams.set("sharedBy", userId);
    return u.toString();
  } catch {
    return REGISTER_URL;
  }
}

/**
 * Compute "Day X of Y" from the challenge's start and end dates.
 * Handles: not-started (clamps to 1), ended (clamps to totalDays),
 * single-day challenges (returns 1 of 1).
 */
function computeDayInfo(startDate: string, endDate: string) {
  const DAY_MS = 86_400_000;
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const now = Date.now();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return { currentDay: 1, totalDays: 1 };
  }

  const totalDays = Math.max(1, Math.round((end - start) / DAY_MS) + 1);
  const currentDay = Math.max(
    1,
    Math.min(totalDays, Math.floor((now - start) / DAY_MS) + 1),
  );

  return { currentDay, totalDays };
}

export function ShareProgressModal({
  challenge,
  user,
  todayProgress,
  totalProgress,
  currentStreak,
  bestStreak,
  completedDays,
  isCompletedToday,
  onClose,
}: ShareProgressModalProps) {
  const captureRef = useRef<HTMLDivElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [copied, setCopied] = useState(false);

  const config = getTrackerConfig(challenge.activity);
  const Icon = config.icon;

  const { currentDay, totalDays } = useMemo(
    () => computeDayInfo(challenge.startDate, challenge.endDate),
    [challenge.startDate, challenge.endDate],
  );

  const bgImage = useMemo(
    () =>
      getChallengeImage({
        imageUrl: challenge.imageUrl ?? undefined,
        activity: challenge.activity,
      }),
    [challenge.imageUrl, challenge.activity],
  );

  const shareUrl = useMemo(() => buildShareUrl(user.id), [user.id]);

  // Message: no emojis, clean structured text
  const message = useMemo(() => {
    const lines: string[] = [];
    lines.push(
      `On Day ${currentDay} of ${totalDays} in "${challenge.name}" on Doza Medic.`,
    );
    lines.push("");

    if (currentStreak >= 1) {
      lines.push(
        currentStreak === 1
          ? `1-day streak started.`
          : `${currentStreak}-day streak going strong.`,
      );
    }

    if (isCompletedToday) {
      lines.push(
        `Today: ${todayProgress.toFixed(0)} / ${challenge.targetValue} ${challenge.targetUnit} (completed)`,
      );
    } else if (todayProgress > 0) {
      lines.push(
        `Today: ${todayProgress.toFixed(1)} / ${challenge.targetValue} ${challenge.targetUnit}`,
      );
    }

    lines.push(
      `Total: ${totalProgress.toFixed(0)} ${challenge.targetUnit} across ${completedDays} day${completedDays === 1 ? "" : "s"}`,
    );
    lines.push("");
    lines.push(`Join me → ${shareUrl}`);
    return lines.join("\n");
  }, [
    challenge,
    currentDay,
    totalDays,
    todayProgress,
    totalProgress,
    currentStreak,
    completedDays,
    isCompletedToday,
    shareUrl,
  ]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }, [message]);

  const openExternal = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleWhatsApp = () =>
    openExternal(`https://wa.me/?text=${encodeURIComponent(message)}`);
  const handleX = () =>
    openExternal(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}`,
    );
  const handleFacebook = () =>
    openExternal(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        shareUrl,
      )}&quote=${encodeURIComponent(message)}`,
    );
  const handleTelegram = () =>
    openExternal(
      `https://t.me/share/url?url=${encodeURIComponent(
        shareUrl,
      )}&text=${encodeURIComponent(message)}`,
    );
  const handleEmail = () =>
    openExternal(
      `mailto:?subject=${encodeURIComponent(
        `Join me in "${challenge.name}"`,
      )}&body=${encodeURIComponent(message)}`,
    );
  const handleSMS = () =>
    openExternal(`sms:?&body=${encodeURIComponent(message)}`);

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || !navigator.share) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: `My progress in ${challenge.name}`,
        text: message,
        url: shareUrl,
      });
    } catch (err: any) {
      if (err?.name !== "AbortError")
        console.warn("[share-progress] failed", err);
    }
  };

  const handleDownloadImage = async () => {
    if (!captureRef.current) return;
    setCapturing(true);
    try {
      const html2canvas = (await import("html2canvas-pro")).default;
      const canvas = await html2canvas(captureRef.current, {
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#0f172a",
        scale: 2,
        logging: false,
        imageTimeout: 20000,
      });
      const link = document.createElement("a");
      link.download = `doza-${challenge.name
        .replace(/\s+/g, "-")
        .toLowerCase()}-${new Date().toISOString().split("T")[0]}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      setCaptured(true);
      setTimeout(() => setCaptured(false), 2000);
    } catch (err) {
      console.error("[share-progress] capture failed", err);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: "6%", scale: 0.99, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: "6%", scale: 0.99, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="bg-white w-full sm:max-w-md sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full sm:h-auto sm:max-h-[90vh] border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Doza"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-900 truncate">
                Share your progress
              </p>
              <p className="text-[10px] text-emerald-700/70 truncate">
                Day {currentDay} of {totalDays} · invite friends
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* ─── Capturable share card ─────────────────────── */}
          <div className="flex justify-center">
            <div
              ref={captureRef}
              className="relative rounded-3xl overflow-hidden shadow-xl bg-slate-900"
              style={{ width: 340, maxWidth: "100%", aspectRatio: "4 / 5" }}
            >
              {/* Background image */}
              <img
                src={bgImage}
                alt=""
                crossOrigin="anonymous"
                className="absolute inset-0 w-full h-full object-cover"
                draggable={false}
              />

              {/* Gradient + radial overlays */}
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/60 to-emerald-950/95" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(16,185,129,0.32),transparent_60%)]" />

              {/* Content */}
              <div className="relative h-full flex flex-col p-6 text-white">
                {/* Top bar */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 flex items-center justify-center p-1 shadow-sm">
                      <img
                        src="/logo.png"
                        alt="Doza"
                        crossOrigin="anonymous"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="text-[10px] font-black tracking-[0.15em]">
                      DOZA MEDIC
                    </span>
                  </div>
                  {currentStreak > 0 && (
                    <div className="flex items-center gap-1 bg-orange-500 rounded-full px-2 py-0.5 shadow-md">
                      <Flame className="w-3 h-3" fill="currentColor" />
                      <span className="text-[10px] font-black tabular-nums">
                        {currentStreak}d
                      </span>
                    </div>
                  )}
                </div>

                {/* Hero content */}
                <div className="flex-1 flex flex-col items-center justify-center text-center py-2">
                  {/* Activity chip */}
                  <div className="inline-flex items-center gap-1.5 bg-white/15 border border-white/20 rounded-full px-3 py-1 mb-4 backdrop-blur-sm">
                    <Icon className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                      {config.label}
                    </span>
                  </div>

                  {/* Day-progress visual: one flame per challenge day (up to 14), else a bar */}
                  {totalDays <= 14 ? (
                    <div className="flex items-center justify-center flex-wrap gap-1 mb-2">
                      {Array.from({ length: totalDays }).map((_, i) => {
                        const done = i < completedDays;
                        return (
                          <Flame
                            key={i}
                            className={cn(
                              "w-3.5 h-3.5",
                              done ? "text-orange-400" : "text-white/15",
                            )}
                            fill={done ? "currentColor" : "none"}
                            strokeWidth={done ? 0 : 2}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <div className="w-[160px] h-1.5 bg-white/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-orange-400 to-orange-500 rounded-full"
                          style={{
                            width: `${Math.min(100, (completedDays / totalDays) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-black text-orange-400 tabular-nums">
                        {completedDays}/{totalDays}
                      </span>
                    </div>
                  )}

                  {/* Big progress number */}
                  <p
                    className="font-black tabular-nums leading-none tracking-tighter"
                    style={{ fontSize: 88 }}
                  >
                    {isCompletedToday
                      ? todayProgress.toFixed(0)
                      : todayProgress.toFixed(1)}
                  </p>
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/70 mt-2">
                    of {challenge.targetValue} {challenge.targetUnit} today
                  </p>

                  {/* Status pill */}
                  <div
                    className={cn(
                      "mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md",
                      isCompletedToday
                        ? "bg-emerald-500 text-white"
                        : "bg-white/15 border border-white/20 text-white/90 backdrop-blur-sm",
                    )}
                  >
                    {isCompletedToday ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" strokeWidth={3} />
                        Completed today
                      </>
                    ) : (
                      <>
                        <Activity className="w-3 h-3" />
                        In progress
                      </>
                    )}
                  </div>
                </div>

                {/* Stat strip */}
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-2 backdrop-blur-sm">
                    <p className="text-white/60 text-[8px] font-black uppercase tracking-widest mb-0.5">
                      Total
                    </p>
                    <p className="text-white text-base font-black tabular-nums leading-tight">
                      {totalProgress.toFixed(0)}
                      <span className="text-[9px] text-white/60 ml-0.5">
                        {challenge.targetUnit}
                      </span>
                    </p>
                  </div>
                  <div className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-2 backdrop-blur-sm">
                    <p className="text-white/60 text-[8px] font-black uppercase tracking-widest mb-0.5">
                      Days
                    </p>
                    <p className="text-white text-base font-black tabular-nums leading-tight">
                      {completedDays}
                    </p>
                  </div>
                  <div className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-2 backdrop-blur-sm">
                    <p className="text-white/60 text-[8px] font-black uppercase tracking-widest mb-0.5">
                      Best
                    </p>
                    <p className="text-white text-base font-black tabular-nums leading-tight">
                      {bestStreak}d
                    </p>
                  </div>
                </div>

                {/* Footer */}
                <div className="border-t border-white/20 pt-3">
                  <p className="text-white text-sm font-black leading-tight line-clamp-1 mb-1">
                    {challenge.name}
                  </p>
                  <div className="flex items-center justify-between text-white/60 text-[9px] font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-2.5 h-2.5" /> Day {currentDay} of{" "}
                      {totalDays}
                    </span>
                    <span className="font-black tracking-widest text-emerald-300">
                      DOZAMEDIC.COM
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ─── Download image ────────────────────────────── */}
          <button
            type="button"
            onClick={handleDownloadImage}
            disabled={capturing}
            className={cn(
              "w-full min-h-11 inline-flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-colors disabled:opacity-50",
              captured
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-100 hover:bg-slate-200 text-slate-800",
            )}
          >
            {capturing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : captured ? (
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {capturing
              ? "Preparing image…"
              : captured
                ? "Downloaded"
                : "Save as image"}
          </button>

          {/* ─── Native share ──────────────────────────────── */}
          {typeof navigator !== "undefined" &&
            typeof navigator.share === "function" && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full min-h-12 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-colors shadow-sm"
              >
                <Share2 size={16} /> Share via…
              </button>
            )}

          {/* ─── Platform buttons ──────────────────────────── */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
              Or choose a platform
            </p>
            <div className="grid grid-cols-4 gap-2">
              <ShareButton
                label="WhatsApp"
                icon={WhatsAppIcon}
                bg="bg-[#25D366]"
                onClick={handleWhatsApp}
              />
              <ShareButton
                label="X"
                icon={XIcon}
                bg="bg-black"
                onClick={handleX}
              />
              <ShareButton
                label="Facebook"
                icon={Facebook}
                bg="bg-[#1877F2]"
                onClick={handleFacebook}
              />
              <ShareButton
                label="Telegram"
                icon={Send}
                bg="bg-[#229ED9]"
                onClick={handleTelegram}
              />
              <ShareButton
                label="Email"
                icon={Mail}
                bg="bg-slate-600"
                onClick={handleEmail}
              />
              <ShareButton
                label="SMS"
                icon={Smartphone}
                bg="bg-emerald-600"
                onClick={handleSMS}
              />
              <ShareButton
                label={copied ? "Copied" : "Copy"}
                icon={copied ? Check : Copy}
                bg={copied ? "bg-emerald-600" : "bg-slate-700"}
                onClick={handleCopy}
              />
              <ShareButton
                label="Link"
                icon={Link2}
                bg="bg-slate-500"
                onClick={handleCopy}
              />
            </div>
          </div>

          {/* ─── Message preview ───────────────────────────── */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              Message preview
            </p>
            <p className="text-[11px] text-slate-700 whitespace-pre-wrap leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="text-center text-[10px] text-slate-500">
            Every challenge is easier with a friend
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ShareButton({
  label,
  icon: Icon,
  bg,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  bg: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 group"
      aria-label={`Share via ${label}`}
    >
      <div
        className={cn(
          "w-12 h-12 rounded-2xl inline-flex items-center justify-center text-white shadow-sm transition-transform group-active:scale-95 group-hover:scale-105",
          bg,
        )}
      >
        <Icon size={20} />
      </div>
      <span className="text-[10px] font-semibold text-slate-600 group-hover:text-slate-900 transition-colors">
        {label}
      </span>
    </button>
  );
}
