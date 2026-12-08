// app/api/challenges/[id]/request/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifySessionCookie } from "@/app/utils/auth";
import { adminDb } from "@/app/utils/firebaseAdmin";
import { getProfile } from "@/app/server/getProfile";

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
    const challengeRef = adminDb.ref(`doza/challenges/${id}`);
    const snapshot = await challengeRef.once("value");
    const challenge = snapshot.val();

    if (!challenge) {
      return NextResponse.json(
        { success: false, error: "Challenge not found" },
        { status: 404 },
      );
    }

    if (challenge.isPublic === true) {
      return NextResponse.json(
        {
          success: false,
          error: "This challenge is public. Use join endpoint.",
        },
        { status: 400 },
      );
    }

    if (challenge.participants?.[uid]) {
      return NextResponse.json(
        { success: false, error: "Already a participant" },
        { status: 400 },
      );
    }

    if (challenge.joinRequests?.[uid]?.status === "pending") {
      return NextResponse.json(
        { success: false, error: "Request already pending" },
        { status: 400 },
      );
    }

    // ✅ Never trust body.userName / body.userPhoto
    const profile = await getProfile(uid);

    await challengeRef.update({
      [`joinRequests/${uid}`]: {
        userId: uid,
        name: profile.name,
        photo: profile.photo,
        requestedAt: Date.now(),
        status: "pending",
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST request error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
