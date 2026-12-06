// app/dashboard/hooks/useBookableSlots.ts
"use client";
import { useEffect, useMemo, useState, useCallback } from "react";

export interface OperatingHours {
  days?: string[];
  opening?: string;
  closing?: string;
}

const SLOT_MINUTES = 30;
const LEAD_MINUTES = 15;

function parseHM(hm?: string) {
  if (!hm) return null;
  const [h, m] = hm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return { h, m };
}
const pad = (n: number) => String(n).padStart(2, "0");

export function useBookableSlots(opts: {
  date: string;
  operatingHours?: OperatingHours | null;
  takenSlots?: string[];
}) {
  const { date, operatingHours, takenSlots = [] } = opts;

  const allSlots = useMemo(() => {
    const open = parseHM(operatingHours?.opening) ?? { h: 9, m: 0 };
    const close = parseHM(operatingHours?.closing) ?? { h: 17, m: 0 };
    const slots: string[] = [];
    const cur = new Date(2000, 0, 1, open.h, open.m, 0, 0);
    const end = new Date(2000, 0, 1, close.h, close.m, 0, 0);
    while (cur < end) {
      slots.push(`${pad(cur.getHours())}:${pad(cur.getMinutes())}`);
      cur.setMinutes(cur.getMinutes() + SLOT_MINUTES);
    }
    return slots;
  }, [operatingHours?.opening, operatingHours?.closing]);

  const takenSet = useMemo(() => new Set(takenSlots), [takenSlots]);

  const bookableSlots = useMemo(() => {
    if (!date) return [];
    const now = new Date();
    const cutoff = new Date(now.getTime() + LEAD_MINUTES * 60_000);
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const isToday = date === todayStr;
    const selected = new Date(`${date}T00:00:00`);
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );
    if (selected < todayStart) return [];
    return allSlots.filter((slot) => {
      if (takenSet.has(slot)) return false;
      if (!isToday) return true;
      const [h, m] = slot.split(":").map(Number);
      const slotDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        h,
        m,
        0,
        0,
      );
      return slotDate > cutoff;
    });
  }, [allSlots, takenSet, date]);

  return { bookableSlots, allSlots };
}

export function useCenterAppointmentsTaken(
  centerId: string | null | undefined,
  date: string,
  userId: string | undefined,
) {
  const [taken, setTaken] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(async () => {
    if (!centerId || !date || !userId) {
      setTaken([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/center-appointments?centerId=${encodeURIComponent(centerId)}&date=${encodeURIComponent(date)}`,
        { headers: { "x-user-id": userId }, credentials: "include" },
      );
      if (!res.ok) {
        setTaken([]);
        return;
      }
      const json = await res.json();
      const appointments: any[] = json?.data ?? [];
      const times = appointments
        .filter((a) => a.status !== "cancelled" && a.status !== "completed")
        .map((a) => {
          const d = new Date(a.startTime);
          return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        });
      setTaken(times);
    } catch {
      setTaken([]);
    } finally {
      setLoading(false);
    }
  }, [centerId, date, userId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { takenSlots: taken, loadingTaken: loading, refetchTaken: refetch };
}
