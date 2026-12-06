// app/api/orders/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { ref, get, update } from "firebase/database";
import { db } from "@/app/utils/firebaseConfig";
import { verifySessionCookie } from "@/app/utils/auth";
import logger from "@/app/utils/logger";
import { z } from "zod";

async function resolveUser(r: NextRequest) {
  const s = await verifySessionCookie(r);
  return s || r.headers.get("x-user-id") || null;
}

const patchSchema = z.object({
  status: z
    .enum([
      "pending",
      "accepted",
      "ready",
      "picked_up",
      "delivered",
      "completed",
      "cancelled",
    ])
    .optional(),
  paymentStatus: z.enum(["unpaid", "paid", "refunded"]).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await resolveUser(request);
  if (!userId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid patch",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const orderRef = ref(db, `doza_users/${userId}/orders/${id}`);
    const snap = await get(orderRef);
    if (!snap.exists()) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 },
      );
    }
    const order = snap.val();

    const now = new Date().toISOString();
    const patch: Record<string, any> = {
      ...parsed.data,
      updatedAt: now,
    };

    const terminal = ["picked_up", "delivered", "completed", "cancelled"];
    if (parsed.data.status && terminal.includes(parsed.data.status)) {
      patch[`${parsed.data.status}At`] = now;
      patch.completedAt = now;
    }

    await update(orderRef, patch);

    if (order.centerId) {
      try {
        await update(
          ref(db, `doza_centers/${order.centerId}/orders/${id}`),
          patch,
        );
      } catch (e: any) {
        logger.warn(
          { err: e?.message, orderId: id },
          "Failed to mirror order status to center",
        );
      }
    }

    if (patch.completedAt) {
      try {
        const remindersSnap = await get(
          ref(db, `doza_users/${userId}/reminders`),
        );
        if (remindersSnap.exists()) {
          const reminders = remindersSnap.val();
          for (const [rid, r] of Object.entries(reminders) as any) {
            if (
              r.refId === id &&
              r.type === "order" &&
              r.status === "scheduled"
            ) {
              await update(ref(db, `doza_users/${userId}/reminders/${rid}`), {
                status: "dismissed",
              });
            }
          }
        }
      } catch (e: any) {
        logger.warn(
          { err: e?.message, orderId: id },
          "Failed to dismiss reminder",
        );
      }
    }

    return NextResponse.json({ success: true, data: { id, ...patch } });
  } catch (err: any) {
    logger.error({ err: err?.message, orderId: id }, "Order PATCH failed");
    return NextResponse.json(
      { success: false, error: "Unable to update order" },
      { status: 500 },
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await resolveUser(request);
  if (!userId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }
  try {
    const snap = await get(ref(db, `doza_users/${userId}/orders/${id}`));
    if (!snap.exists()) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({
      success: true,
      data: { id, ...snap.val() },
    });
  } catch (err: any) {
    logger.error({ err: err?.message, orderId: id }, "Order GET failed");
    return NextResponse.json(
      { success: false, error: "Unable to load order" },
      { status: 500 },
    );
  }
}
