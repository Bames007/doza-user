// app/dashboard/components/subcomponents/socialchallenges/ChallengeDailyBreakdown.tsx
"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { Calendar, TrendingUp, Flame, Check } from "lucide-react";
import { cn } from "@/app/utils/utils";
import { computeStreak } from "@/app/dashboard/utils/challengeStreak";

function computeDailyDelta(
  date: string,
  progressHistory?: Record<string, number>,
  dailyProgress?: Record<string, number>,
): number {
  if (dailyProgress?.[date] !== undefined) return dailyProgress[date];
  const hist = progressHistory;
  if (!hist || hist[date] === undefined) return 0;
  const sorted = Object.keys(hist).sort();
  const idx = sorted.indexOf(date);
  if (idx <= 0) return hist[date] ?? 0;
  const prev = sorted[idx - 1];
  return Math.max(0, (hist[date] ?? 0) - (hist[prev] ?? 0));
}

export function ChallengeDailyBreakdown({
  progressHistory,
  dailyProgress,
  dailyCompleted,
  bestStreak,
  targetUnit,
}: {
  progressHistory?: Record<string, number>;
  dailyProgress?: Record<string, number>;
  dailyCompleted?: Record<string, boolean>;
  bestStreak?: number;
  targetUnit: string;
}) {
  const today = new Date().toISOString().split("T")[0];

  const dailyData = useMemo(() => {
    const dates = new Set<string>([
      ...Object.keys(progressHistory ?? {}),
      ...Object.keys(dailyProgress ?? {}),
      ...Object.keys(dailyCompleted ?? {}),
    ]);
    if (dates.size === 0) return [];

    return Array.from(dates)
      .sort()
      .map((date) => {
        const d = new Date(date);
        return {
          date,
          label: isNaN(d.getTime())
            ? date
            : d.toLocaleDateString(undefined, { weekday: "short" }),
          fullLabel: isNaN(d.getTime())
            ? date
            : d.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
          value: computeDailyDelta(date, progressHistory, dailyProgress),
          isDone: !!dailyCompleted?.[date],
        };
      })
      .filter((d) => d.value > 0 || d.isDone);
  }, [progressHistory, dailyProgress, dailyCompleted]);

  const currentStreak = computeStreak(dailyCompleted);

  if (dailyData.length === 0) {
    return (
      <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs">
        <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 mb-2">
          <Calendar className="w-3.5 h-3.5" /> Daily Activity
        </h3>
        <p className="text-[11px] text-slate-500 italic text-center py-3">
          No progress logged yet. Start a session to see your daily breakdown.
        </p>
      </div>
    );
  }

  const todayEntry = dailyData.find((d) => d.date === today);
  const todayValue = todayEntry?.value ?? 0;
  const allTime = dailyData.reduce((s, d) => s + d.value, 0);
  const maxValue = Math.max(...dailyData.map((d) => d.value), 1);
  const completedDays = dailyData.filter((d) => d.isDone).length;

  // Show only last 14 days for readability
  const visible = dailyData.slice(-14);

  return (
    <div className="bg-white border border-emerald-100 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5" /> Daily Activity
        </h3>
        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full tabular-nums">
          {dailyData.length} day{dailyData.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Streak banner */}
      {(currentStreak > 0 || (bestStreak ?? 0) > 0) && (
        <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center shadow-sm">
              <Flame className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-[10px] font-black text-orange-700 uppercase tracking-wider">
                {currentStreak > 0
                  ? `${currentStreak}-day streak`
                  : "Streak broken"}
              </p>
              <p className="text-[9px] font-semibold text-orange-600/70">
                Best: {bestStreak ?? 0} day{bestStreak === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded-full tabular-nums">
            {completedDays} done
          </span>
        </div>
      )}

      {/* Today + all-time */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2.5">
          <p className="text-[9px] font-black text-emerald-700 uppercase tracking-wider flex items-center gap-1">
            <Flame className="w-2.5 h-2.5" /> Today
          </p>
          <p className="text-lg font-black text-emerald-900 tabular-nums leading-tight mt-0.5">
            {todayValue.toFixed(1)}
            <span className="text-[10px] text-emerald-600 font-bold ml-1">
              {targetUnit}
            </span>
          </p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
          <p className="text-[9px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <TrendingUp className="w-2.5 h-2.5" /> All time
          </p>
          <p className="text-lg font-black text-slate-900 tabular-nums leading-tight mt-0.5">
            {allTime.toFixed(1)}
            <span className="text-[10px] text-slate-500 font-bold ml-1">
              {targetUnit}
            </span>
          </p>
        </div>
      </div>

      {/* Daily bars */}
      <div className="space-y-1.5 pt-1">
        {visible.map((d) => {
          const pct = (d.value / maxValue) * 100;
          const isToday = d.date === today;
          return (
            <div key={d.date} className="flex items-center gap-2">
              <span
                className={cn(
                  "text-[10px] font-bold w-9 shrink-0 tabular-nums",
                  isToday ? "text-emerald-700" : "text-slate-500",
                )}
              >
                {d.label}
              </span>
              <div className="flex-1 h-3.5 bg-slate-100 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(3, pct)}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className={cn(
                    "h-full rounded-full",
                    d.isDone
                      ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                      : isToday
                        ? "bg-emerald-400"
                        : "bg-emerald-300",
                  )}
                />
              </div>
              <span
                className={cn(
                  "text-[10px] font-bold tabular-nums w-11 text-right shrink-0 flex items-center justify-end gap-1",
                  d.isDone ? "text-emerald-700" : "text-slate-600",
                )}
              >
                {d.isDone && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                {d.value.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
