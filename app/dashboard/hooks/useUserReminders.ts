// app/dashboard/hooks/useUserReminders.ts
"use client";
import useSWR from "swr";
import { useUser } from "./useProfile";

const fetcher = async (url: string, userId: string) => {
  const res = await fetch(url, {
    headers: { "x-user-id": userId },
    credentials: "include",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export function useUserReminders() {
  const { user } = useUser();
  const userId = user?.id;
  const { data, error, isLoading, mutate } = useSWR(
    userId ? ["/api/reminders", userId] : null,
    ([url, uid]: [string, string]) => fetcher(url, uid),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 30_000,
      keepPreviousData: true,
    },
  );
  return {
    reminders: (data?.success ? data.data : []) as any[],
    isLoading,
    error,
    mutate,
  };
}
