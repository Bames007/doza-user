// app/utils/challengeStreak.ts
// Consecutive-day streak computation shared by server + client.

/**
 * Current streak: how many consecutive days (including today, or ending
 * yesterday if today isn't done yet) have been completed.
 * Returns 0 if yesterday AND today are not done (streak is broken).
 */
export function computeStreak(
  dailyCompleted: Record<string, boolean> | undefined | null,
): number {
  if (!dailyCompleted || Object.keys(dailyCompleted).length === 0) return 0;

  const now = new Date();
  const todayKey = now.toISOString().split("T")[0];

  // If today is done, start counting today. Otherwise start from yesterday.
  const startOffset = dailyCompleted[todayKey] ? 0 : 1;

  let streak = 0;
  for (let i = startOffset; i < 365; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = d.toISOString().split("T")[0];
    if (dailyCompleted[key]) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Best streak ever: scans the entire dailyCompleted map and finds the
 * longest run of consecutive TRUE days. Used as a fallback if the server's
 * `bestStreak` cache is missing.
 */
export function computeBestStreak(
  dailyCompleted: Record<string, boolean> | undefined | null,
): number {
  if (!dailyCompleted) return 0;
  const days = Object.keys(dailyCompleted)
    .filter((k) => dailyCompleted[k])
    .sort();
  if (days.length === 0) return 0;

  let best = 1;
  let current = 1;
  for (let i = 1; i < days.length; i++) {
    const prev = new Date(days[i - 1]).getTime();
    const curr = new Date(days[i]).getTime();
    const diff = Math.round((curr - prev) / 86400000);
    if (diff === 1) {
      current++;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
}
