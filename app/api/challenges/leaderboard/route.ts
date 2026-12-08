// app/api/challenges/leaderboard/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifySessionCookie } from "@/app/utils/auth";
import { adminDb } from "@/app/utils/firebaseAdmin";
import logger from "@/app/utils/logger";

async function withProfile(entry: any) {
  // Prefer denormalized name/avatar on the leaderboard node (fast path)
  if (entry.name && entry.avatar !== undefined) {
    return entry;
  }
  // Fallback to profile lookup (slow path, only for legacy entries)
  const profileSnap = await adminDb
    .ref(`doza/users/${entry.uid}/personalProfile`)
    .once("value");
  const profile = profileSnap.val() || {};
  return {
    ...entry,
    name: `${profile.fname || ""} ${profile.lname || ""}`.trim() || "Anonymous",
    avatar: profile.avatarId ? `/assets/avatars/${profile.avatarId}.jpg` : null,
  };
}

export async function GET(request: NextRequest) {
  const uid = await verifySessionCookie(request);
  if (!uid) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("limit") || "10", 10)),
    );

    const [topSnap, meSnap] = await Promise.all([
      adminDb
        .ref("doza/leaderboard")
        .orderByChild("totalPoints")
        .limitToLast(limit)
        .once("value"),
      adminDb.ref(`doza/leaderboard/${uid}`).once("value"),
    ]);

    const topRaw = topSnap.val() || {};
    const topList = Object.values(topRaw)
      .sort((a: any, b: any) => (b.totalPoints || 0) - (a.totalPoints || 0))
      .slice(0, limit) as any[];

    const enriched = await Promise.all(topList.map(withProfile));

    // ✅ Append the current user if they're outside the top-N
    const meVal = meSnap.val();
    const alreadyInTop = enriched.some((e) => e.uid === uid);

    if (meVal && !alreadyInTop) {
      const me = await withProfile({ ...meVal, uid });
      enriched.push({
        ...me,
        isCurrentUser: true,
      });
    } else {
      // tag the current user inline
      enriched.forEach((e) => {
        if (e.uid === uid) e.isCurrentUser = true;
      });
    }

    return NextResponse.json({ success: true, data: enriched });
  } catch (error) {
    logger.error({
      message: "Leaderboard fetch failed",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: "Unable to load leaderboard" },
      { status: 500 },
    );
  }
}
