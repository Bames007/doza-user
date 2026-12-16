// app/api/challenges/[id]/progress/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifySessionCookie } from "@/app/utils/auth";
import { adminDb } from "@/app/utils/firebaseAdmin";
import { z } from "zod";
import logger from "@/app/utils/logger";
import { awardPoints, awardPointsOnce } from "@/app/server/awardPoints";
import { computeStreak } from "@/app/dashboard/utils/challengeStreak";

const progressSchema = z.object({
  progress: z.number().min(0).max(100000),
  sessionId: z.string().optional(),
});

const MAX_DELTA_GPS = 500;
const MAX_DELTA_REP = 3000;
const REP_ACTIVITIES = new Set([
  "pushups",
  "sitps",
  "situps",
  "squats",
  "pullups",
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const uid = await verifySessionCookie(request);
  if (!uid) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const { id } = await params;

  try {
    const body = await request.json();
    const parseResult = progressSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: "Invalid progress value" },
        { status: 400 },
      );
    }

    const { progress, sessionId } = parseResult.data;
    const challengeRef = adminDb.ref(`doza/challenges/${id}`);
    const snapshot = await challengeRef.once("value");
    const challenge = snapshot.val();

    if (!challenge) {
      return NextResponse.json(
        { success: false, error: "Challenge not found" },
        { status: 404 },
      );
    }

    if (!challenge.participants?.[uid]) {
      return NextResponse.json(
        { success: false, error: "Not a participant" },
        { status: 400 },
      );
    }

    const now = Date.now();
    const start = new Date(challenge.startDate).getTime();
    const end = new Date(challenge.endDate).getTime();

    if (now < start || now > end) {
      return NextResponse.json(
        { success: false, error: "Challenge is not active" },
        { status: 400 },
      );
    }

    const oldProgress = challenge.participants[uid].progress || 0;
    const progressIncrease = progress - oldProgress;

    const isRep = REP_ACTIVITIES.has(
      String(challenge.activity || "").toLowerCase(),
    );
    const maxDelta = isRep ? MAX_DELTA_REP : MAX_DELTA_GPS;

    if (progressIncrease > maxDelta) {
      logger.warn(
        { uid, challengeId: id, oldProgress, progress, maxDelta },
        "Progress delta exceeds cap",
      );
      return NextResponse.json(
        {
          success: false,
          error: `Progress increase is too large (max ${maxDelta} per save)`,
        },
        { status: 400 },
      );
    }

    if (progressIncrease <= 0) {
      logger.warn(
        {
          uid,
          challengeId: id,
          oldProgress,
          newProgress: progress,
          reason: "progressIncrease <= 0",
        },
        "Progress POST was a no-op",
      );
      return NextResponse.json(
        {
          success: false,
          error:
            "No progress was recorded. If this was a rep workout, make sure you completed at least one rep before saving.",
        },
        { status: 400 },
      );
    }

    // ─── Daily tracking ─────────────────────────────────────
    const today = new Date().toISOString().split("T")[0];
    const prevDaily = challenge.participants[uid].dailyProgress?.[today] ?? 0;
    const newDaily = prevDaily + progressIncrease;
    const isDailyTargetMet = newDaily >= challenge.targetValue;

    // Build updated dailyCompleted map (keeps history of all past days)
    const dailyCompleted: Record<string, boolean> = {
      ...(challenge.participants[uid].dailyCompleted ?? {}),
    };
    if (isDailyTargetMet) {
      dailyCompleted[today] = true;
    }

    // Compute streak from the map (fresh, not cached)
    const streak = computeStreak(dailyCompleted);
    const prevBest = challenge.participants[uid].bestStreak ?? 0;
    const bestStreak = Math.max(streak, prevBest);

    await challengeRef.update({
      [`participants/${uid}/progress`]: progress,
      [`participants/${uid}/progressHistory/${today}`]: progress,
      [`participants/${uid}/dailyProgress/${today}`]: newDaily,
      [`participants/${uid}/dailyCompleted`]: dailyCompleted,
      [`participants/${uid}/currentStreak`]: streak,
      [`participants/${uid}/bestStreak`]: bestStreak,
    });

    if (sessionId) {
      await awardPointsOnce(
        uid,
        Math.floor(progressIncrease),
        "session_progress",
        `${id}:${sessionId}`,
      );
    } else {
      await awardPoints(
        uid,
        Math.floor(progressIncrease),
        "progress_update",
        id,
      );
    }

    // Award the daily-completion bonus ONCE per day (idempotent)
    if (isDailyTargetMet) {
      await awardPointsOnce(uid, 50, "daily_target_met", `${id}:${today}`);
    }

    logger.info({
      uid,
      challengeId: id,
      progress,
      newDaily,
      streak,
      bestStreak,
      isDailyTargetMet,
      sessionId,
      message: "Progress updated",
    });
    return NextResponse.json({
      success: true,
      dailyProgress: newDaily,
      isCompletedToday: isDailyTargetMet,
      currentStreak: streak,
      bestStreak,
    });
  } catch (error) {
    logger.error({
      uid,
      challengeId: id,
      message: "Progress update failed",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: "Unable to update progress" },
      { status: 500 },
    );
  }
}
