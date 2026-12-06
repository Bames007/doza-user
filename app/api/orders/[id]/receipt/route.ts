// app/api/orders/[id]/receipt/route.ts
import { NextRequest, NextResponse } from "next/server";
import { ref, get } from "firebase/database";
import { db } from "@/app/utils/firebaseConfig";
import { verifySessionCookie } from "@/app/utils/auth";
import logger from "@/app/utils/logger";

async function resolveUser(r: NextRequest) {
  const s = await verifySessionCookie(r);
  return s || r.headers.get("x-user-id") || null;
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
    // receipt = frozen snapshot, order = live lifecycle fields
    const [receiptSnap, orderSnap] = await Promise.all([
      get(ref(db, `doza_users/${userId}/orders/${id}/receipt`)),
      get(ref(db, `doza_users/${userId}/orders/${id}`)),
    ]);

    if (!receiptSnap.exists()) {
      return NextResponse.json(
        { success: false, error: "Receipt not found" },
        { status: 404 },
      );
    }

    const receipt = receiptSnap.val() || {};
    const order = orderSnap.exists() ? orderSnap.val() || {} : {};

    return NextResponse.json({
      success: true,
      data: {
        receiptNumber: receipt.receiptNumber || order.receiptNumber || id,
        orderId: receipt.orderId || order.orderId || id,
        centerName: receipt.centerName || order.centerName || "Center",
        centerAddress: order.centerAddress || "",
        items: receipt.items || order.items || [],
        subtotal: Number(receipt.subtotal ?? order.subtotal ?? 0),
        tax: Number(receipt.tax ?? order.tax ?? 0),
        deliveryFee: Number(receipt.deliveryFee ?? order.deliveryFee ?? 0),
        total: Number(receipt.total ?? order.total ?? 0),
        currency: receipt.currency || order.currency || "NGN",
        issuedAt: receipt.issuedAt || order.createdAt,
        status: order.status || receipt.status || "pending",
        paymentStatus: order.paymentStatus || receipt.paymentStatus || "unpaid",
        fulfillmentMethod: order.fulfillmentMethod || null,
        deliveryAddress: order.deliveryAddress || null,
        notes: order.notes || "",
        patientName: order.patientName || "",
        patientPhone: order.patientPhone || "",
        patientEmail: order.patientEmail || "",
      },
    });
  } catch (err) {
    logger.error({ err, orderId: id }, "Receipt GET failed");
    return NextResponse.json(
      { success: false, error: "Unable to load receipt" },
      { status: 500 },
    );
  }
}
