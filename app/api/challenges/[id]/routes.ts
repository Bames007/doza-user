// app/api/challenges/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifySessionCookie } from "@/app/utils/auth";
import { adminDb } from "@/app/utils/firebaseAdmin";

export async function GET(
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
    // Fetch the challenge and its custom exercise config in parallel.
    // exerciseConfig lives in a sibling node so list GETs don't pull it.
    const [challengeSnap, configSnap] = await Promise.all([
      adminDb.ref(`doza/challenges/${id}`).once("value"),
      adminDb.ref(`doza/exerciseConfigs/${id}`).once("value"),
    ]);

    const challenge = challengeSnap.val();
    if (!challenge) {
      return NextResponse.json(
        { success: false, error: "Challenge not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id,
        ...challenge,
        exerciseConfig: configSnap.val() || null,
      },
    });
  } catch (error) {
    console.error("GET challenge detail error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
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

    // Only creator can delete
    if (challenge.creatorId !== uid) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 },
      );
    }

    // Remove the challenge and its sibling exerciseConfig together.
    await Promise.all([
      challengeRef.remove(),
      adminDb.ref(`doza/exerciseConfigs/${id}`).remove(),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE challenge error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
