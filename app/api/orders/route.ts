// app/api/orders/route.ts
import { NextRequest, NextResponse } from "next/server";
import { ref, get, push, set } from "firebase/database";
import { db } from "@/app/utils/firebaseConfig";
import { verifySessionCookie } from "@/app/utils/auth";
import logger from "@/app/utils/logger";
import { rateLimiter } from "@/app/lib/rateLimit";
import { z } from "zod";

async function resolveUser(request: NextRequest): Promise<string | null> {
  const session = await verifySessionCookie(request);
  return session || request.headers.get("x-user-id") || null;
}

// ─── Deep-strip undefined (Firebase RTDB rejects undefined values) ──
// Even though the schema's .transform() should produce null/"" for every
// optional field, this wrapper guarantees no undefined ever reaches
// set() — protects against future schema additions that forget to
// transform a nullable field.
function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map(stripUndefined) as unknown as T;
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, stripUndefined(v)]),
    ) as T;
  }
  return value;
}

const TAX_RATE = 0.075;
const DELIVERY_FEE = 500;

// ─── Order schema ──────────────────────────────────────
// Same nullability trap as /api/center-appointments — the search API
// returns `address`, `location`, `unit`, etc. as `null`. Zod's `.optional()`
// accepts only `undefined`. Use `.nullish().transform()` everywhere so the
// client can pass raw values through untouched.
//
// IMPORTANT: fields that go INSIDE an array (like `items[].unit`) must
// transform to `null`, not `undefined` — Firebase RTDB rejects any object
// containing `undefined` but accepts `null` (which it treats as "no value").
const orderSchema = z.object({
  centerId: z.string().min(1),
  centerName: z.string().min(1),
  centerAddress: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  centerLocation: z
    .object({ lat: z.number(), lng: z.number() })
    .nullish()
    .transform((v) => v ?? null),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        price: z.number().min(0),
        quantity: z.number().int().min(1).default(1),
        // null, NOT undefined — Firebase rejects undefined
        unit: z
          .string()
          .nullish()
          .transform((v) => v ?? null),
      }),
    )
    .min(1),
  fulfillmentMethod: z.enum(["pickup", "delivery"]),
  // whole-order field — normalized to null at write time via ?? null
  deliveryAddress: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
  notes: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  patientName: z.string().min(1),
  patientPhone: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  patientEmail: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
});

// ─── POST ──────────────────────────────────────────────
export async function POST(request: NextRequest) {
  try {
    const userId = await resolveUser(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    if (!rateLimiter.check(`orders:${userId}`, 15, 60)) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429 },
      );
    }

    const rawBody = await request.json();
    const parsed = orderSchema.safeParse(rawBody);

    if (!parsed.success) {
      // Self-diagnosing log so "Invalid payload" tells you exactly what failed.
      logger.warn(
        {
          userId,
          errors: parsed.error.flatten(),
          receivedKeys: Object.keys(rawBody || {}),
          receivedSample: {
            centerId: rawBody?.centerId,
            centerName: rawBody?.centerName,
            centerAddress: rawBody?.centerAddress,
            centerLocation: rawBody?.centerLocation,
            itemsSample: Array.isArray(rawBody?.items)
              ? rawBody.items.slice(0, 2)
              : rawBody?.items,
            fulfillmentMethod: rawBody?.fulfillmentMethod,
            deliveryAddress: rawBody?.deliveryAddress,
            patientName: rawBody?.patientName,
            patientPhone: rawBody?.patientPhone,
            patientEmail: rawBody?.patientEmail,
          },
        },
        "Invalid order payload",
      );
      return NextResponse.json(
        {
          success: false,
          error: "Invalid payload",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }
    const p = parsed.data;

    if (p.fulfillmentMethod === "delivery" && !p.deliveryAddress?.trim()) {
      return NextResponse.json(
        { success: false, error: "Delivery address required" },
        { status: 400 },
      );
    }

    const subtotal = p.items.reduce((s, it) => s + it.price * it.quantity, 0);
    const tax = Math.round(subtotal * TAX_RATE);
    const deliveryFee = p.fulfillmentMethod === "delivery" ? DELIVERY_FEE : 0;
    const total = subtotal + tax + deliveryFee;
    const nowIso = new Date().toISOString();

    const orderIdRef = push(ref(db, `doza_users/${userId}/orders`));
    const orderId = orderIdRef.key!;
    const receiptNumber = `DZ-${Date.now().toString(36).toUpperCase()}-${orderId
      .slice(-6)
      .toUpperCase()}`;

    const order = {
      orderId,
      receiptNumber,
      centerId: p.centerId,
      centerName: p.centerName,
      centerAddress: p.centerAddress,
      centerLocation: p.centerLocation ?? null,
      dozaUserId: userId,
      items: p.items,
      subtotal,
      tax,
      deliveryFee,
      total,
      currency: "NGN",
      fulfillmentMethod: p.fulfillmentMethod,
      deliveryAddress: p.deliveryAddress ?? null,
      notes: p.notes,
      patientName: p.patientName,
      patientPhone: p.patientPhone,
      patientEmail: p.patientEmail,
      status: "pending",
      paymentStatus: "unpaid",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await set(orderIdRef, stripUndefined(order));

    // Mirror to center
    await set(
      ref(db, `doza_centers/${p.centerId}/orders/${orderId}`),
      stripUndefined({ ...order, userId }),
    );

    // Receipt
    await set(
      ref(db, `doza_users/${userId}/orders/${orderId}/receipt`),
      stripUndefined({
        receiptNumber,
        orderId,
        centerName: p.centerName,
        items: p.items,
        subtotal,
        tax,
        deliveryFee,
        total,
        currency: "NGN",
        issuedAt: nowIso,
        status: "issued",
        paymentStatus: "unpaid",
      }),
    );

    // Reminder
    const reminderAt = new Date(
      Date.now() +
        (p.fulfillmentMethod === "delivery" ? 2 * 3_600_000 : 3_600_000),
    ).toISOString();
    const remRef = push(ref(db, `doza_users/${userId}/reminders`));
    await set(
      remRef,
      stripUndefined({
        type: "order",
        refId: orderId,
        title:
          p.fulfillmentMethod === "delivery"
            ? `Delivery from ${p.centerName}`
            : `Pickup ready check — ${p.centerName}`,
        body: `Order ${receiptNumber}`,
        triggerAt: reminderAt,
        channel: "in_app",
        status: "scheduled",
        createdAt: nowIso,
      }),
    );

    // Store notification
    const notifRef = push(ref(db, `doza_centers/${p.centerId}/notifications`));
    await set(
      notifRef,
      stripUndefined({
        type: "order_placed",
        title: "New order received",
        body: `${p.patientName} placed ${receiptNumber} (${p.fulfillmentMethod})`,
        refId: orderId,
        amount: total,
        read: false,
        createdAt: nowIso,
      }),
    );

    return NextResponse.json({
      success: true,
      data: { order, receiptNumber, reminderAt },
    });
  } catch (err) {
    logger.error({ err }, "Order creation failed");
    return NextResponse.json(
      { success: false, error: "Unable to place order" },
      { status: 500 },
    );
  }
}

// ─── GET ───────────────────────────────────────────────
export async function GET(request: NextRequest) {
  try {
    const userId = await resolveUser(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const snap = await get(ref(db, `doza_users/${userId}/orders`));
    const all = snap.exists() ? snap.val() : {};
    const items = Object.entries(all)
      .map(([id, v]: any) => {
        // Strip the nested `receipt` blob — it's fetched on demand by
        // /api/orders/[id]/receipt and doubles the list payload size.
        const { receipt, ...order } = v || {};
        return { id, ...order };
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    return NextResponse.json({ success: true, data: items });
  } catch (err) {
    logger.error({ err }, "Orders GET failed");
    return NextResponse.json(
      { success: false, error: "Unable to load orders" },
      { status: 500 },
    );
  }
}
