// app/api/reminders/route.ts
import { NextRequest, NextResponse } from "next/server";
import { ref, get, push, set, update } from "firebase/database";
import { db } from "@/app/utils/firebaseConfig";
import { verifySessionCookie } from "@/app/utils/auth";
import { z } from "zod";

async function resolveUser(r: NextRequest) {
  const s = await verifySessionCookie(r);
  return s || r.headers.get("x-user-id") || null;
}

export async function GET(request: NextRequest) {
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  const snap = await get(ref(db, `doza_users/${userId}/reminders`));
  const all = snap.exists() ? snap.val() : {};
  const items = Object.entries(all)
    .map(([id, v]: any) => ({ id, ...v }))
    .sort(
      (a, b) =>
        new Date(a.triggerAt).getTime() - new Date(b.triggerAt).getTime(),
    );
  return NextResponse.json({ success: true, data: items });
}

const createSchema = z.object({
  type: z.enum(["appointment", "order", "medication", "custom"]),
  title: z.string().min(1),
  body: z.string().optional().default(""),
  triggerAt: z.string().datetime(),
  refId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { success: false, error: "Invalid reminder" },
      { status: 400 },
    );
  const ref2 = push(ref(db, `doza_users/${userId}/reminders`));
  await set(ref2, {
    ...parsed.data,
    channel: "in_app",
    status: "scheduled",
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ success: true, data: { id: ref2.key } });
}

export async function PATCH(request: NextRequest) {
  const userId = await resolveUser(request);
  if (!userId)
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  const schema = z.object({
    id: z.string(),
    status: z.enum(["scheduled", "dismissed", "fired"]),
  });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { success: false, error: "Invalid" },
      { status: 400 },
    );
  await update(ref(db, `doza_users/${userId}/reminders/${parsed.data.id}`), {
    status: parsed.data.status,
  });
  return NextResponse.json({ success: true });
}
