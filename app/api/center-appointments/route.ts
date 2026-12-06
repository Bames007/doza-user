// app/api/center-appointments/route.ts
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

// ─── GET ────────────────────────────────────────────────
export async function GET(request: NextRequest) {
  try {
    const userId = await resolveUser(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const centerId = searchParams.get("centerId");
    const date = searchParams.get("date");

    if (centerId && date) {
      // Slot availability — services only. Tests live in `testRequests`,
      // so they never appear here and never block a slot.
      const snap = await get(ref(db, `doza_centers/${centerId}/appointments`));
      const all = snap.exists() ? snap.val() : {};
      const dayStart = new Date(`${date}T00:00:00`).getTime();
      const dayEnd = new Date(`${date}T23:59:59.999`).getTime();
      const items = Object.entries(all)
        .map(([id, v]: any) => ({ id, ...v }))
        .filter((a) => {
          if (a.type === "test") return false;
          const t = new Date(a.startTime).getTime();
          return t >= dayStart && t <= dayEnd;
        });
      return NextResponse.json({ success: true, data: items });
    }

    // User's own list — services AND tests, mixed.
    const snap = await get(ref(db, `doza_users/${userId}/centerAppointments`));
    const all = snap.exists() ? snap.val() : {};
    const items = Object.entries(all)
      .map(([id, v]: any) => ({ id, ...v }))
      .sort((a, b) => {
        const aT = new Date(a.startTime ?? a.createdAt ?? 0).getTime();
        const bT = new Date(b.startTime ?? b.createdAt ?? 0).getTime();
        return bT - aT;
      });
    return NextResponse.json({ success: true, data: items });
  } catch (err) {
    logger.error({ err }, "Center appointments GET failed");
    return NextResponse.json(
      { success: false, error: "Unable to load appointments" },
      { status: 500 },
    );
  }
}

// ─── POST ───────────────────────────────────────────────
// `type: "service"` (default) → scheduled 30-min slot at the center.
// `type: "test"`              → a lab-test request, no slot required.
// Both go into `doza_users/{uid}/centerAppointments`, so both appear
// in the dashboard Appointments card.
const createSchema = z.object({
  type: z.enum(["service", "test"]).default("service"),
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
  startTime: z.string().datetime({ offset: true }).nullish(),
  endTime: z.string().datetime({ offset: true }).nullish(),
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
  testName: z
    .string()
    .nullish()
    .transform((v) => v ?? null),
});

export async function POST(request: NextRequest) {
  try {
    const userId = await resolveUser(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    if (!rateLimiter.check(`center-appts:${userId}`, 15, 60)) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429 },
      );
    }

    const rawBody = await request.json();
    const parsed = createSchema.safeParse(rawBody);
    if (!parsed.success) {
      logger.warn(
        {
          userId,
          errors: parsed.error.flatten(),
          receivedKeys: Object.keys(rawBody || {}),
          receivedSample: {
            type: rawBody?.type,
            centerId: rawBody?.centerId,
            centerName: rawBody?.centerName,
            startTime: rawBody?.startTime,
            endTime: rawBody?.endTime,
            testName: rawBody?.testName,
            patientName: rawBody?.patientName,
          },
        },
        "Invalid center appointment payload",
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
    const isTest = p.type === "test";

    // ── Service: slot validation + conflict check ───────
    let start = 0;
    let end = 0;
    if (!isTest) {
      if (!p.startTime || !p.endTime) {
        return NextResponse.json(
          {
            success: false,
            error: "startTime and endTime are required for service bookings",
          },
          { status: 400 },
        );
      }
      start = new Date(p.startTime).getTime();
      end = new Date(p.endTime).getTime();
      const now = Date.now();

      if (Number.isNaN(start) || Number.isNaN(end)) {
        return NextResponse.json(
          { success: false, error: "Invalid time" },
          { status: 400 },
        );
      }
      if (start <= now + 5 * 60_000) {
        return NextResponse.json(
          {
            success: false,
            error: "Please pick a time at least 5 minutes in the future",
          },
          { status: 400 },
        );
      }
      if (end - start !== 30 * 60_000) {
        return NextResponse.json(
          { success: false, error: "Slots must be 30 minutes long" },
          { status: 400 },
        );
      }

      const daySnap = await get(
        ref(db, `doza_centers/${p.centerId}/appointments`),
      );
      if (daySnap.exists()) {
        const taken = Object.values(daySnap.val()) as any[];
        const conflict = taken.find((a) => {
          if (a.type === "test") return false;
          if (a.status === "cancelled" || a.status === "completed")
            return false;
          return new Date(a.startTime).getTime() === start;
        });
        if (conflict) {
          return NextResponse.json(
            { success: false, error: "That slot is already booked" },
            { status: 409 },
          );
        }
      }
    } else if (!p.testName && !p.notes) {
      return NextResponse.json(
        {
          success: false,
          error: "testName or notes required for a test request",
        },
        { status: 400 },
      );
    }

    const aptIdRef = push(ref(db, `doza_users/${userId}/centerAppointments`));
    const appointmentId = aptIdRef.key!;
    const nowIso = new Date().toISOString();

    const appointment: Record<string, any> = {
      type: p.type,
      centerId: p.centerId,
      centerName: p.centerName,
      centerAddress: p.centerAddress,
      centerLocation: p.centerLocation ?? null,
      dozaUserId: userId,
      patientName: p.patientName,
      patientPhone: p.patientPhone,
      patientEmail: p.patientEmail,
      startTime: isTest ? null : p.startTime,
      endTime: isTest ? null : p.endTime,
      testName: isTest ? (p.testName ?? null) : null,
      notes: p.notes,
      status: isTest ? "requested" : "confirmed",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await set(aptIdRef, appointment);

    if (isTest) {
      // ── Tests: mirror to a dedicated tree (no slot) ──
      await set(
        ref(db, `doza_centers/${p.centerId}/testRequests/${appointmentId}`),
        { ...appointment, userId, appointmentId },
      );

      // Reminder — check status in 4 hours
      const reminderAt = new Date(Date.now() + 4 * 3_600_000).toISOString();
      const remRef = push(ref(db, `doza_users/${userId}/reminders`));
      await set(remRef, {
        type: "appointment",
        refId: appointmentId,
        title: `Lab test request — ${p.centerName}`,
        body: `${p.testName ?? "Lab test"} requested. Check with ${p.centerName} for availability.`,
        triggerAt: reminderAt,
        channel: "in_app",
        status: "scheduled",
        createdAt: nowIso,
      });

      // Centre notification
      const notifRef = push(
        ref(db, `doza_centers/${p.centerId}/notifications`),
      );
      await set(notifRef, {
        type: "test_requested",
        title: "New lab test request",
        body: `${p.patientName} requested ${p.testName ?? "a lab test"}`,
        refId: appointmentId,
        read: false,
        createdAt: nowIso,
      });
    } else {
      // ── Service: mirror to appointments + reminder ──
      await set(
        ref(db, `doza_centers/${p.centerId}/appointments/${appointmentId}`),
        { ...appointment, userId, appointmentId },
      );

      const reminderAt = new Date(start - 30 * 60_000).toISOString();
      const remRef = push(ref(db, `doza_users/${userId}/reminders`));
      await set(remRef, {
        type: "appointment",
        refId: appointmentId,
        title: `Appointment at ${p.centerName}`,
        body: `${p.patientName} — ${new Date(p.startTime!).toLocaleString()}`,
        triggerAt: reminderAt,
        channel: "in_app",
        status: "scheduled",
        createdAt: nowIso,
      });

      const notifRef = push(
        ref(db, `doza_centers/${p.centerId}/notifications`),
      );
      await set(notifRef, {
        type: "appointment_booked",
        title: "New appointment booked",
        body: `${p.patientName} booked ${new Date(p.startTime!).toLocaleString()}`,
        refId: appointmentId,
        read: false,
        createdAt: nowIso,
      });
    }

    return NextResponse.json({
      success: true,
      data: { id: appointmentId, ...appointment },
    });
  } catch (err) {
    logger.error({ err }, "Center appointment POST failed");
    return NextResponse.json(
      { success: false, error: "Unable to book appointment" },
      { status: 500 },
    );
  }
}
