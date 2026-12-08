// app/api/challenges/join-by-code/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifySessionCookie } from "@/app/utils/auth";
import { adminDb } from "@/app/utils/firebaseAdmin";
import { getProfile } from "@/app/server/getProfile";
import logger from "@/app/utils/logger";

const JOIN_LIMIT = 10;

export async function POST(req: NextRequest) {
  const uid = await verifySessionCookie(req);
  if (!uid) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid body" },
      { status: 400 },
    );
  }

  const rawCode = typeof body?.code === "string" ? body.code : "";
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length < 4) {
    return NextResponse.json(
      { success: false, error: "Enter a valid invite code" },
      { status: 400 },
    );
  }

  try {
    // 1. Locate the challenge by code.
    const matchSnap = await adminDb
      .ref("doza/challenges")
      .orderByChild("code")
      .equalTo(code)
      .once("value");

    const matches = matchSnap.val() || {};
    const entries = Object.entries(matches) as [string, any][];
    if (entries.length === 0) {
      return NextResponse.json(
        { success: false, error: "Code doesn't match any challenge" },
        { status: 404 },
      );
    }

    const [challengeId, challenge] = entries[0];
    if (!challenge) {
      return NextResponse.json(
        { success: false, error: "Challenge unavailable" },
        { status: 404 },
      );
    }

    // 2. Already joined? Treat as idempotent success.
    if (challenge.participants?.[uid]) {
      return NextResponse.json({
        success: true,
        data: { id: challengeId },
        alreadyJoined: true,
      });
    }

    // 3. Enforce the per-user join limit.
    const allSnap = await adminDb.ref("doza/challenges").once("value");
    const all = allSnap.val() || {};
    const joinedCount = Object.values(all).filter(
      (c: any) => c.participants && c.participants[uid],
    ).length;
    if (joinedCount >= JOIN_LIMIT) {
      return NextResponse.json(
        {
          success: false,
          error: `You can join up to ${JOIN_LIMIT} challenges`,
        },
        { status: 400 },
      );
    }

    // 4. Server-trusted identity — never trust client-supplied name/photo.
    const profile = await getProfile(uid);
    const challengeRef = adminDb.ref(`doza/challenges/${challengeId}`);

    await challengeRef.transaction((ch) => {
      if (!ch) throw new Error("not_found");
      if (ch.participants?.[uid]) throw new Error("already_joined");

      ch.participants = ch.participants || {};
      ch.participants[uid] = {
        userId: uid,
        name: profile.name,
        photo: profile.photo,
        joinedAt: Date.now(),
        progress: 0,
        completed: false,
      };
      ch.participantCount = Object.keys(ch.participants).length;
      return ch;
    });

    logger.info({ uid, challengeId, via: "code" }, "Joined by invite code");

    return NextResponse.json({
      success: true,
      data: { id: challengeId },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message === "not_found") {
      return NextResponse.json(
        { success: false, error: "Challenge not found" },
        { status: 404 },
      );
    }
    if (message === "already_joined") {
      return NextResponse.json({
        success: true,
        alreadyJoined: true,
      });
    }
    logger.error({ uid, code, err: message }, "join-by-code failed");
    return NextResponse.json(
      { success: false, error: "Unable to join" },
      { status: 500 },
    );
  }
}
