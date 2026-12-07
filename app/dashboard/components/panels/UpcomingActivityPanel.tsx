// app/dashboard/panels/UpcomingActivityPanel.tsx
"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Calendar,
  Receipt as ReceiptIcon,
  Bell,
  ChevronRight,
  Store,
  Clock,
  ArrowUpRight,
  MapPin,
  Check,
  Loader2,
} from "lucide-react";
import { useUserCenterAppointments } from "../../hooks/useUserCenterAppointments";
import { useUserAppointments } from "../../hooks/useUserAppointments";
import { useUserOrders } from "../../hooks/useUserOrders";
import { useUserReminders } from "../../hooks/useUserReminders";
import { useUser } from "../../hooks/useProfile";
import { useDashboard } from "../../DashboardContext";
import { ReceiptModal } from "../modals/ReceiptModal";

import { cn } from "@/app/utils/utils";

import dynamic from "next/dynamic";
import type { MapPoint } from "../ui/AppointmentsMiniMap";

const AppointmentsMiniMap = dynamic(
  () => import("../ui/AppointmentsMiniMap").then((m) => m.AppointmentsMiniMap),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 animate-pulse flex items-center justify-center h-[220px]">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700/60">
          Loading map…
        </span>
      </div>
    ),
  },
);

type Mode = "all" | "appointments" | "orders" | "reminders";

const TERMINAL_ORDER_STATUSES = [
  "picked_up",
  "delivered",
  "completed",
  "cancelled",
];

const WIDGET_ITEM_LIMIT = 3; // dashboard compact mode

// Keep appointments visible for 24h after their slot passes so a
// just-booked appointment never vanishes the moment it starts.
const RECENT_WINDOW_MS = 24 * 60 * 60 * 1000;

function extractLocation(obj: any): { lat: number; lng: number } | null {
  if (!obj) return null;
  const candidates = [
    obj.centerLocation,
    obj.location,
    obj.medicLocation,
    obj.center?.location,
  ];
  for (const c of candidates) {
    if (c && typeof c.lat === "number" && typeof c.lng === "number") {
      return { lat: c.lat, lng: c.lng };
    }
  }
  return null;
}

function getApptStart(a: any): string | undefined {
  return (
    a.startTime ??
    a.scheduledAt ??
    (a.type === "test" ? a.createdAt : undefined)
  );
}

function isOrderTerminal(o: any): boolean {
  return TERMINAL_ORDER_STATUSES.includes((o?.status || "").toLowerCase());
}

export function UpcomingActivityPanel({ mode = "all" }: { mode?: Mode }) {
  const { setActivePanel } = useDashboard();
  const { user } = useUser();

  const { appointments: centerAppts } = useUserCenterAppointments();
  const { appointments: medicAppts } = useUserAppointments();
  const { orders, mutate: mutateOrders } = useUserOrders();
  const { reminders } = useUserReminders();

  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [orderTab, setOrderTab] = useState<"active" | "history">("active");
  const [markingId, setMarkingId] = useState<string | null>(null);

  const now = Date.now();

  // ── Orders split ────────────────────────────────────
  const activeOrders = useMemo(
    () =>
      orders
        .filter((o) => !isOrderTerminal(o))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [orders],
  );

  const historyOrders = useMemo(
    () =>
      orders
        .filter(isOrderTerminal)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [orders],
  );

  const visibleOrders = orderTab === "active" ? activeOrders : historyOrders;

  const markReceived = async (order: any) => {
    if (markingId) return;
    const status =
      order.fulfillmentMethod === "delivery" ? "delivered" : "picked_up";
    setMarkingId(order.id);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(user?.id ? { "x-user-id": user.id } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not update order");
      }
      await mutateOrders();
      window.dispatchEvent(new Event("doza-orders-changed"));
    } catch (e: any) {
      alert(e?.message || "Could not update order");
    } finally {
      setMarkingId(null);
    }
  };

  // ── Appointments (future + recent-past + tests) ─────
  const upcomingAppts = useMemo(() => {
    const merged = [
      ...centerAppts.map((a) => ({ ...a, kind: "center" as const })),
      ...medicAppts.map((a) => ({ ...a, kind: "medic" as const })),
    ];
    return merged
      .filter((a) => {
        if (a.status === "cancelled" || a.status === "completed") return false;
        const startMs = new Date(getApptStart(a) || 0).getTime();
        const isFuture = startMs > now;
        const isRecentPast = startMs <= now && startMs > now - RECENT_WINDOW_MS;
        // Tests have no startTime — createdAt is used as the anchor,
        // and they stay visible until resolved (cancelled / completed).
        return isFuture || isRecentPast;
      })
      .sort((a, b) => {
        const aT = new Date(getApptStart(a) || 0).getTime();
        const bT = new Date(getApptStart(b) || 0).getTime();
        const aFuture = aT > now;
        const bFuture = bT > now;
        // Upcoming first (soonest first), then recent past (newest first)
        if (aFuture && bFuture) return aT - bT;
        if (!aFuture && !bFuture) return bT - aT;
        return aFuture ? -1 : 1;
      });
  }, [centerAppts, medicAppts, now]);

  const apptPoints: MapPoint[] = useMemo(() => {
    return upcomingAppts.flatMap((a): MapPoint[] => {
      const loc = extractLocation(a);
      if (!loc) return [];
      const isTest = a.type === "test";
      return [
        {
          id: `${a.kind}-${a.id}`,
          lat: loc.lat,
          lng: loc.lng,
          label: isTest
            ? a.testName || a.centerName || "Lab test"
            : a.kind === "medic"
              ? `Dr. ${a.medicName || "Medic"}`
              : a.centerName || "Center",
          sublabel: new Date(getApptStart(a) || 0).toLocaleString([], {
            dateStyle: "medium",
            timeStyle: "short",
          }),
          color: isTest
            ? ("amber" as const)
            : a.kind === "medic"
              ? ("blue" as const)
              : ("emerald" as const),
        },
      ];
    });
  }, [upcomingAppts]);

  // ── Reminders ───────────────────────────────────────
  const upcomingReminders = useMemo(
    () =>
      reminders
        .filter(
          (r) =>
            r.status === "scheduled" && new Date(r.triggerAt).getTime() > now,
        )
        .slice(0, 8),
    [reminders, now],
  );

  const reminderPoints: MapPoint[] = useMemo(() => {
    return upcomingReminders.flatMap((r): MapPoint[] => {
      let source: any = null;
      if (r.type === "order") {
        source = orders.find((o) => o.id === r.refId);
      } else if (r.type === "appointment") {
        source =
          centerAppts.find((a) => a.id === r.refId) ||
          medicAppts.find((a) => a.id === r.refId);
      }
      const loc = extractLocation(source);
      if (!loc) return [];
      return [
        {
          id: `rem-${r.id}`,
          lat: loc.lat,
          lng: loc.lng,
          label: r.title,
          sublabel: new Date(r.triggerAt).toLocaleString([], {
            dateStyle: "medium",
            timeStyle: "short",
          }),
          color:
            r.type === "appointment" ? ("blue" as const) : ("amber" as const),
        },
      ];
    });
  }, [upcomingReminders, orders, centerAppts, medicAppts]);

  const selectedOrder = useMemo(
    () => (receiptOrderId ? orders.find((o) => o.id === receiptOrderId) : null),
    [receiptOrderId, orders],
  );

  const receiptModal = (
    <ReceiptModal
      orderId={receiptOrderId}
      initialOrder={selectedOrder}
      open={!!receiptOrderId}
      onClose={() => setReceiptOrderId(null)}
    />
  );

  // ═══════════════════════════════════════════════════
  //  APPOINTMENTS mode
  // ═══════════════════════════════════════════════════
  if (mode === "appointments") {
    const next7 = upcomingAppts.slice(0, 20);

    return (
      <div className="max-w-3xl mx-auto px-4 pt-6 pb-24 space-y-4">
        <header>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Your Appointments
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {upcomingAppts.length} appointment
            {upcomingAppts.length !== 1 ? "s" : ""} (upcoming & recent)
            {apptPoints.length > 0 && " · tap a pin for details"}
          </p>
        </header>

        {next7.length > 0 && <WeekStrip appointments={next7} />}

        {apptPoints.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 inline-flex items-center gap-1.5">
              <MapPin className="w-3 h-3" /> Locations
            </h3>
            <AppointmentsMiniMap points={apptPoints} height={220} />
          </section>
        ) : next7.length > 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
            <MapPin className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
            <p className="text-[11px] font-semibold text-slate-600">
              {next7.length} appointment{next7.length !== 1 ? "s" : ""} without
              location
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Book from the Medical Locator to see them on the map
            </p>
          </div>
        ) : null}

        {next7.length === 0 ? (
          <EmptyBlock
            icon={Calendar}
            title="No upcoming appointments"
            body="Appointments you book from the map or from a medic will show up here."
          />
        ) : (
          <section className="space-y-2">
            {next7.map((a) => {
              const start = getApptStart(a);
              const d = new Date(start || 0);
              const isTest = a.type === "test";
              const isPast = start ? d.getTime() <= now : false;
              return (
                <motion.div
                  key={`${a.kind}-${a.id}`}
                  whileHover={{ y: -1 }}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex gap-3"
                >
                  <div
                    className={cn(
                      "w-12 shrink-0 flex flex-col items-center justify-center rounded-xl border py-2",
                      isTest
                        ? "bg-amber-50 border-amber-100"
                        : "bg-emerald-50 border-emerald-100",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[9px] uppercase font-bold tracking-wider",
                        isTest ? "text-amber-700" : "text-emerald-700",
                      )}
                    >
                      {d.toLocaleString(undefined, { month: "short" })}
                    </span>
                    <span
                      className={cn(
                        "text-lg font-black leading-none tabular-nums",
                        isTest ? "text-amber-800" : "text-emerald-800",
                      )}
                    >
                      {d.getDate()}
                    </span>
                    <span
                      className={cn(
                        "text-[9px] uppercase font-bold tracking-wider mt-0.5",
                        isTest ? "text-amber-700/70" : "text-emerald-700/70",
                      )}
                    >
                      {d.toLocaleString(undefined, { weekday: "short" })}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={cn(
                          "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded",
                          isTest
                            ? "bg-amber-50 text-amber-700"
                            : a.kind === "medic"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-emerald-50 text-emerald-700",
                        )}
                      >
                        {isTest ? "test" : a.kind}
                      </span>
                      <span className="text-[10px] text-slate-400 font-semibold">
                        {isTest
                          ? "Requested"
                          : d.toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                      </span>
                      {isPast && !isTest && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          Past
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                      {isTest
                        ? a.testName || a.centerName
                        : a.kind === "medic"
                          ? `Dr. ${a.medicName || "Medic"}`
                          : a.centerName}
                    </p>
                    {isTest && a.centerName && a.testName && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        at {a.centerName}
                      </p>
                    )}
                    {!isTest && a.reason && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {a.reason}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1">
                      {isTest
                        ? formatRelative(a.createdAt)
                        : relativeTimeShort(start)}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </section>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════
  //  ORDERS mode — tabs (Active | History)
  // ═══════════════════════════════════════════════════
  if (mode === "orders") {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-6 pb-24">
        <header className="mb-4">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Your Orders
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeOrders.length} active · {historyOrders.length} in history
          </p>
        </header>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-4">
          <button
            onClick={() => setOrderTab("active")}
            className={cn(
              "min-h-9 px-3 rounded-lg text-xs font-bold transition-colors",
              orderTab === "active"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-600 hover:text-slate-800",
            )}
          >
            Active ({activeOrders.length})
          </button>
          <button
            onClick={() => setOrderTab("history")}
            className={cn(
              "min-h-9 px-3 rounded-lg text-xs font-bold transition-colors",
              orderTab === "history"
                ? "bg-white text-emerald-800 shadow-sm"
                : "text-slate-600 hover:text-slate-800",
            )}
          >
            History ({historyOrders.length})
          </button>
        </div>

        {visibleOrders.length === 0 ? (
          <EmptyBlock
            icon={ReceiptIcon}
            title={
              orderTab === "active" ? "No active orders" : "No past orders"
            }
            body={
              orderTab === "active"
                ? "Orders you place from the medical locator will show up here."
                : "Completed orders will move here once you mark them as received."
            }
          />
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((o) => {
              const status = statusStyle(o.status);
              const canMarkReceived = !isOrderTerminal(o);
              return (
                <motion.div
                  key={o.id}
                  whileHover={{ y: -1 }}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-4 hover:border-emerald-300 hover:shadow-sm transition-all"
                >
                  <button
                    onClick={() => setReceiptOrderId(o.id)}
                    className="w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">
                            #{o.receiptNumber || o.id.slice(-6)}
                          </span>
                          <span
                            className={cn(
                              "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded",
                              status.badgeClass,
                            )}
                          >
                            {o.status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                          {o.centerName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-black text-emerald-700 tabular-nums leading-none">
                          ₦{Number(o.total || 0).toLocaleString()}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1 font-medium">
                          {formatRelative(o.createdAt)}
                        </p>
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 mt-2">
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Store className="w-3 h-3" />
                      {o.fulfillmentMethod === "delivery"
                        ? "Delivery"
                        : "Pickup"}
                    </span>
                    <div className="flex items-center gap-2">
                      {canMarkReceived && (
                        <button
                          onClick={() => markReceived(o)}
                          disabled={markingId === o.id}
                          className="min-h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-60"
                        >
                          {markingId === o.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          {markingId === o.id ? "Saving…" : "Mark received"}
                        </button>
                      )}
                      <button
                        onClick={() => setReceiptOrderId(o.id)}
                        className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1 hover:underline"
                      >
                        Receipt <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {receiptModal}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════
  //  REMINDERS mode
  // ═══════════════════════════════════════════════════
  if (mode === "reminders") {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-6 pb-24 space-y-4">
        <header>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Reminders
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {upcomingReminders.length} upcoming
            {reminderPoints.length > 0 && " · mapped by location"}
          </p>
        </header>

        {reminderPoints.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 inline-flex items-center gap-1.5">
              <MapPin className="w-3 h-3" /> Locations
            </h3>
            <AppointmentsMiniMap points={reminderPoints} height={220} />
          </section>
        )}

        {upcomingReminders.length === 0 ? (
          <EmptyBlock
            icon={Bell}
            title="No upcoming reminders"
            body="Appointment and order reminders will appear here."
          />
        ) : (
          <div className="space-y-2">
            {upcomingReminders.map((r) => {
              const isAppt = r.type === "appointment";
              return (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start gap-3"
                >
                  <div
                    className={cn(
                      "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                      isAppt
                        ? "bg-blue-50 text-blue-600"
                        : "bg-amber-50 text-amber-600",
                    )}
                  >
                    {isAppt ? (
                      <Calendar className="w-4 h-4" />
                    ) : (
                      <ReceiptIcon className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {r.title}
                    </p>
                    {r.body && (
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                        {r.body}
                      </p>
                    )}
                    <p className="text-[11px] text-emerald-700 font-bold mt-1.5 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatRelative(r.triggerAt)}
                      {" · "}
                      {new Date(r.triggerAt).toLocaleString([], {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                    {r.type}
                  </span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════
  //  ALL mode — compact dashboard widget
  // ═══════════════════════════════════════════════════
  return (
    <section className="space-y-3">
      <header className="px-1">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          Upcoming & Recent
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Appointments, orders & reminders
        </p>
      </header>

      {/* Mini map — shown if any appointment has coordinates */}
      {apptPoints.length > 0 ? (
        <AppointmentsMiniMap points={apptPoints.slice(0, 5)} height={180} />
      ) : upcomingAppts.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
          <MapPin className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
          <p className="text-[11px] font-semibold text-slate-600">
            {upcomingAppts.length} appointment
            {upcomingAppts.length !== 1 ? "s" : ""} without location
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Book from the Medical Locator to see them on the map
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <ActivityCard
          icon={Calendar}
          title="Appointments"
          empty="No upcoming or recent appointments"
          accent="emerald"
          limit={WIDGET_ITEM_LIMIT}
          totalCount={upcomingAppts.length}
          items={upcomingAppts.map((a) => {
            const startMs = new Date(getApptStart(a) || 0).getTime();
            const isPast = startMs <= now;
            const isTest = a.type === "test";
            return {
              id: `${a.kind}-${a.id}`,
              label: isTest
                ? a.testName || a.centerName || "Lab test"
                : a.kind === "medic"
                  ? `Dr. ${a.medicName || "Medic"}`
                  : a.centerName,
              sub: isTest
                ? `Test · ${formatRelative(a.createdAt)}`
                : isPast
                  ? `${formatRelative(getApptStart(a) || "")} · ${a.kind}`
                  : relativeTimeShort(getApptStart(a)),
              badge: isTest ? "test" : isPast ? "past" : a.kind,
              badgeClass: isTest
                ? "bg-amber-50 text-amber-700"
                : isPast
                  ? "bg-slate-100 text-slate-600"
                  : a.kind === "medic"
                    ? "bg-blue-50 text-blue-700"
                    : "bg-emerald-50 text-emerald-700",
              onClick: () => setActivePanel("appointments-list"),
            };
          })}
          ctaLabel="See all"
          onCta={() => setActivePanel("appointments-list")}
        />

        <ActivityCard
          icon={ReceiptIcon}
          title="Active orders"
          empty="No active orders"
          accent="amber"
          limit={WIDGET_ITEM_LIMIT}
          totalCount={activeOrders.length}
          items={activeOrders.map((o) => ({
            id: o.id,
            label: `#${o.receiptNumber || o.id.slice(-6)}`,
            sub: `${o.centerName} — ₦${Number(o.total || 0).toLocaleString()}`,
            badge: o.status,
            badgeClass: statusStyle(o.status).badgeClass,
            onClick: () => setReceiptOrderId(o.id),
            trailingAction: (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  markReceived(o);
                }}
                disabled={markingId === o.id}
                className="w-7 h-7 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-60"
                aria-label="Mark received"
                title="Mark received"
              >
                {markingId === o.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
              </button>
            ),
          }))}
          ctaLabel="View orders"
          onCta={() => setActivePanel("orders")}
        />

        <ActivityCard
          icon={Bell}
          title="Reminders"
          empty="No reminders scheduled"
          accent="blue"
          limit={WIDGET_ITEM_LIMIT}
          totalCount={upcomingReminders.length}
          items={upcomingReminders.map((r) => ({
            id: r.id,
            label: r.title,
            sub: relativeTimeShort(r.triggerAt),
            badge: r.type,
            badgeClass: "bg-blue-50 text-blue-700",
            onClick: () => setActivePanel("reminders"),
          }))}
          ctaLabel="All reminders"
          onCta={() => setActivePanel("reminders")}
        />
      </div>

      {receiptModal}
    </section>
  );
}

// ─── Week strip ─────────────────────────────────────
function WeekStrip({ appointments }: { appointments: any[] }) {
  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayList: { date: Date; count: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const count = appointments.filter((a) => {
        const s = getApptStart(a);
        if (!s) return false;
        const ad = new Date(s);
        return (
          ad.getFullYear() === d.getFullYear() &&
          ad.getMonth() === d.getMonth() &&
          ad.getDate() === d.getDate()
        );
      }).length;
      dayList.push({ date: d, count });
    }
    return dayList;
  }, [appointments]);

  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map(({ date, count }) => {
        const isToday = date.getTime() === new Date().setHours(0, 0, 0, 0);
        const active = count > 0;
        return (
          <div
            key={date.toISOString()}
            className={cn(
              "rounded-xl border py-2 flex flex-col items-center justify-center transition-all",
              isToday
                ? "border-emerald-500 bg-emerald-50"
                : active
                  ? "border-emerald-200 bg-white"
                  : "border-slate-100 bg-slate-50/60",
            )}
          >
            <span
              className={cn(
                "text-[9px] font-bold uppercase tracking-wider",
                isToday ? "text-emerald-700" : "text-slate-400",
              )}
            >
              {date.toLocaleString(undefined, { weekday: "short" })}
            </span>
            <span
              className={cn(
                "text-base font-black tabular-nums leading-tight",
                active ? "text-emerald-800" : "text-slate-500",
              )}
            >
              {date.getDate()}
            </span>
            <span
              className={cn(
                "w-1 h-1 rounded-full mt-0.5",
                active ? "bg-emerald-500" : "bg-transparent",
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

// ─── ActivityCard ─────────────────────────────────
function ActivityCard({
  icon: Icon,
  title,
  empty,
  items,
  ctaLabel,
  onCta,
  accent,
  limit,
  totalCount,
}: {
  icon: any;
  title: string;
  empty: string;
  items: {
    id: string;
    label: string;
    sub: string;
    badge?: string;
    badgeClass?: string;
    onClick?: () => void;
    trailingAction?: React.ReactNode;
  }[];
  ctaLabel: string;
  onCta: () => void;
  accent: "emerald" | "amber" | "blue";
  limit?: number;
  totalCount?: number;
}) {
  const accents = {
    emerald: {
      ring: "border-emerald-100",
      icon: "bg-emerald-50 text-emerald-700",
    },
    amber: { ring: "border-amber-100", icon: "bg-amber-50 text-amber-700" },
    blue: { ring: "border-blue-100", icon: "bg-blue-50 text-blue-700" },
  } as const;

  const visibleItems =
    typeof limit === "number" ? items.slice(0, limit) : items;
  const hiddenCount = items.length - visibleItems.length;
  const count = totalCount ?? items.length;

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={cn(
        "rounded-2xl border bg-white p-4 shadow-xs flex flex-col gap-3",
        accents[accent].ring,
      )}
    >
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center",
            accents[accent].icon,
          )}
        >
          <Icon size={16} />
        </div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {count > 0 && (
          <span className="ml-auto text-[10px] font-bold text-slate-400 tabular-nums">
            {count}
          </span>
        )}
      </div>

      <div className="space-y-1.5 flex-1">
        {items.length === 0 ? (
          <div className="py-3 text-center">
            <p className="text-xs text-slate-400">{empty}</p>
          </div>
        ) : (
          <>
            {visibleItems.map((it) => (
              <div
                key={it.id}
                className="group w-full p-2.5 rounded-xl bg-slate-50/60 border border-slate-100 hover:bg-white hover:border-emerald-200 hover:shadow-xs transition-all flex items-center justify-between gap-2"
              >
                <button
                  onClick={it.onClick}
                  className="text-left min-w-0 flex-1"
                >
                  <p className="text-xs font-semibold text-slate-900 truncate group-hover:text-emerald-700 transition-colors">
                    {it.label}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {it.sub}
                  </p>
                </button>
                {it.trailingAction ? (
                  it.trailingAction
                ) : it.badge ? (
                  <span
                    className={cn(
                      "text-[9px] uppercase font-bold px-1.5 py-0.5 rounded shrink-0",
                      it.badgeClass || "bg-slate-100 text-slate-600",
                    )}
                  >
                    {it.badge}
                  </span>
                ) : null}
              </div>
            ))}
            {hiddenCount > 0 && (
              <button
                onClick={onCta}
                className="w-full text-[10px] font-bold text-emerald-700 hover:text-emerald-800 py-1"
              >
                +{hiddenCount} more
              </button>
            )}
          </>
        )}
      </div>

      <button
        onClick={onCta}
        className="text-[11px] font-bold text-slate-700 hover:text-emerald-700 inline-flex items-center gap-0.5 transition-colors"
      >
        {ctaLabel} <ChevronRight className="w-3 h-3" />
      </button>
    </motion.div>
  );
}

// ─── Empty block ─────────────────────────────────
function EmptyBlock({
  icon: Icon,
  title,
  body,
}: {
  icon: any;
  title: string;
  body: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
      <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-3">
        <Icon className="w-5 h-5 text-emerald-600" />
      </div>
      <p className="text-sm font-bold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{body}</p>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────
function statusStyle(status: string) {
  const s = (status || "").toLowerCase();
  if (s === "completed" || s === "delivered" || s === "picked_up")
    return { badgeClass: "bg-emerald-50 text-emerald-700" };
  if (s === "cancelled" || s === "rejected")
    return { badgeClass: "bg-rose-50 text-rose-700" };
  if (s === "ready" || s === "accepted")
    return { badgeClass: "bg-sky-50 text-sky-700" };
  return { badgeClass: "bg-amber-50 text-amber-700" };
}

function formatRelative(iso: string) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  const days = Math.floor(diff / 86_400_000);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

function relativeTimeShort(iso?: string) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  const diff = t - Date.now();
  const past = diff < 0;
  const abs = Math.abs(diff);
  const mins = Math.floor(abs / 60_000);
  const hours = Math.floor(abs / 3_600_000);
  const days = Math.floor(abs / 86_400_000);

  if (mins < 1) return past ? "just now" : "any moment";
  if (mins < 60) return past ? `${mins}m ago` : `in ${mins}m`;
  if (hours < 24) return past ? `${hours}h ago` : `in ${hours}h`;
  if (days < 7) return past ? `${days}d ago` : `in ${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    dateStyle: "medium",
  });
}
