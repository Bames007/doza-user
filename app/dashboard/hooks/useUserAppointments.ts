"use client";

import useSWR from "swr";
import { useUser } from "./useProfile";

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: "include" });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = String(body.error);
    } catch {
      // response had no JSON body — keep the status string
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return res.json();
};

export function useUserAppointments() {
  const { user } = useUser();
  const userId = user?.id;

  const { data, error, isLoading, mutate } = useSWR(
    userId ? "/api/appointments" : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 30_000,
      keepPreviousData: true,
      revalidateIfStale: false,
    },
  );

  return {
    // The route returns { success: true, data: [...] }
    appointments: (data?.success ? data.data : []) as any[],
    isLoading,
    error: error as (Error & { status?: number }) | undefined,
    mutate,
  };
}
