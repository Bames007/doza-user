// app/dashboard/hooks/useUserCenterAppointments.ts
"use client";

import useSWR from "swr";
import { useUser } from "./useProfile";

/**
 * ─── CENTER (MAP) APPOINTMENTS ────────────────────────────────────
 *
 * Reads `doza_users/{uid}/centerAppointments` via GET
 * /api/center-appointments. That route accepts BOTH the session cookie
 * and `x-user-id` (resolveUser tries cookie first, header as fallback),
 * so we forward the header for parity with other client-side hooks.
 *
 * Never share this SWR key with useUserAppointments —
 * they read different trees and would overwrite each other.
 */

const fetcher = async (url: string, userId: string) => {
  const res = await fetch(url, {
    headers: { "x-user-id": userId },
    credentials: "include",
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = String(body.error);
    } catch {}
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
};

export function useUserCenterAppointments() {
  const { user } = useUser();
  const userId = user?.id;

  const { data, error, isLoading, mutate } = useSWR(
    userId ? "/api/center-appointments" : null,
    (url: string) => fetcher(url, userId!),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 30_000,
      keepPreviousData: true,
      revalidateIfStale: false,
    },
  );

  return {
    appointments: (data?.success ? data.data : []) as any[],
    isLoading,
    error: error as (Error & { status?: number }) | undefined,
    mutate,
  };
}
