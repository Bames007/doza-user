"use client";

import { motion } from "framer-motion";
import { Trophy, Users, Check } from "lucide-react";
import { cn } from "@/app/utils/utils";

export function ChallengeProgressBars({
  participants,
  targetValue,
  targetUnit,
  currentUserId,
}: {
  participants: Array<{
    uid: string;
    name?: string;
    photo?: string;
    progress?: number;
    completed?: boolean;
  }>;
  targetValue: number;
  targetUnit: string;
  currentUserId: string;
}) {
  if (!participants || participants.length === 0 || targetValue <= 0) {
    return null;
  }

  const sorted = [...participants].sort((a, b) => {
    const aP = typeof a.progress === "number" ? a.progress : 0;
    const bP = typeof b.progress === "number" ? b.progress : 0;
    return bP - aP;
  });

  const completed = sorted.filter(
    (p) =>
      p.completed ||
      (typeof p.progress === "number" && p.progress >= targetValue),
  ).length;

  return (
    <div className="bg-white border border-emerald-100 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" /> Leaderboard vs Target
        </h3>
        <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full tabular-nums flex items-center gap-1">
          <Check className="w-2.5 h-2.5 text-emerald-600" />
          {completed}/{sorted.length} done
        </span>
      </div>

      <div className="space-y-2.5">
        {sorted.map((p, idx) => {
          const progress = typeof p.progress === "number" ? p.progress : 0;
          const pct = Math.min(100, (progress / targetValue) * 100);
          const isMe = p.uid === currentUserId;
          const isComplete = p.completed || progress >= targetValue;

          return (
            <div key={p.uid} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={cn(
                      "w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-black shrink-0 tabular-nums",
                      idx === 0
                        ? "bg-amber-100 text-amber-700"
                        : idx === 1
                          ? "bg-slate-200 text-slate-700"
                          : idx === 2
                            ? "bg-orange-100 text-orange-700"
                            : isMe
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {idx + 1}
                  </div>
                  {p.photo ? (
                    <img
                      src={p.photo}
                      alt={p.name || "User"}
                      className="w-5 h-5 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[9px] font-bold shrink-0">
                      {(p.name || "?").charAt(0)}
                    </div>
                  )}
                  <span
                    className={cn(
                      "font-semibold truncate",
                      isMe ? "text-emerald-900" : "text-slate-800",
                    )}
                  >
                    {p.name || "Anonymous"}
                    {isMe && (
                      <span className="ml-1 text-[9px] text-emerald-600 font-black uppercase">
                        You
                      </span>
                    )}
                  </span>
                  {isComplete && (
                    <span className="text-[8px] font-black uppercase tracking-wider bg-emerald-500 text-white px-1.5 py-0.5 rounded shrink-0 flex items-center gap-0.5">
                      <Trophy className="w-2 h-2" /> Done
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "tabular-nums font-bold shrink-0",
                    isComplete ? "text-emerald-700" : "text-slate-700",
                  )}
                >
                  {progress.toFixed(1)}
                  <span className="text-[9px] text-slate-400 font-semibold ml-0.5">
                    /{targetValue}
                  </span>
                </span>
              </div>

              <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                {/* target marker at 100% — visual end */}
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className={cn(
                    "h-full rounded-full",
                    isComplete
                      ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                      : isMe
                        ? "bg-emerald-400"
                        : "bg-slate-300",
                  )}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[9px] text-slate-400 text-center pt-1">
        Target: {targetValue} {targetUnit}
      </p>
    </div>
  );
}
