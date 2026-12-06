// app/api/center-appointments/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { ref, get, update, remove } from "firebase/database";
import { db } from "@/app/utils/firebaseConfig";
import { verifySessionCookie } from "@/app/utils/auth";
import { z } from "zod";

async function resolveUser(request: NextRequest) {
  const s = await verifySessionCookie(request);
  return s || request.headers.get("x-user-id") || null;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );

  const snap = await get(
    ref(db, `doza_users/${userId}/centerAppointments/${id}`),
  );
  if (!snap.exists())
    return NextResponse.json(
      { success: false, error: "Not found" },
      { status: 404 },
    );
  return NextResponse.json({ success: true, data: { id, ...snap.val() } });
}

const patchSchema = z.object({
  status: z.enum(["confirmed", "cancelled", "completed"]).optional(),
  notes: z.string().optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );

  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { success: false, error: "Invalid patch" },
      { status: 400 },
    );

  const existing = await get(
    ref(db, `doza_users/${userId}/centerAppointments/${id}`),
  );
  if (!existing.exists())
    return NextResponse.json(
      { success: false, error: "Not found" },
      { status: 404 },
    );
  const apt = existing.val();

  const patch = { ...parsed.data, updatedAt: new Date().toISOString() };
  await update(ref(db, `doza_users/${userId}/centerAppointments/${id}`), patch);
  await update(
    ref(db, `doza_centers/${apt.centerId}/appointments/${id}`),
    patch,
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );

  const existing = await get(
    ref(db, `doza_users/${userId}/centerAppointments/${id}`),
  );
  if (!existing.exists())
    return NextResponse.json(
      { success: false, error: "Not found" },
      { status: 404 },
    );
  const apt = existing.val();

  await remove(ref(db, `doza_users/${userId}/centerAppointments/${id}`));
  await remove(ref(db, `doza_centers/${apt.centerId}/appointments/${id}`));
  return NextResponse.json({ success: true });
}
