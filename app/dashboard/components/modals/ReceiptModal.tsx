// app/dashboard/modals/ReceiptModal.tsx
"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Download,
  Printer,
  Loader2,
  ReceiptText,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/app/utils/utils";

// declare module "html2pdf.js" {
//   const html2pdf: any;
//   export default html2pdf;
// }

export interface ReceiptData {
  receiptNumber: string;
  orderId: string;
  centerName: string;
  items: Array<{
    id: string;
    name: string;
    price: number;
    quantity: number;
    unit?: string;
  }>;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  total: number;
  currency: string;
  issuedAt: string;
  status: string;
  paymentStatus: string;
  centerAddress?: string;
  fulfillmentMethod?: "pickup" | "delivery" | null;
  deliveryAddress?: string | null;
  notes?: string;
  patientName?: string;
  patientPhone?: string;
  patientEmail?: string;
}

// ─── Module-level cache so re-open is instant ─────────
const receiptCache = new Map<string, ReceiptData>();

// Build a provisional receipt from the raw order object the list already has
function buildProvisional(order: any): ReceiptData | null {
  if (!order?.id) return null;
  return {
    receiptNumber: order.receiptNumber || order.id.slice(-6).toUpperCase(),
    orderId: order.id,
    centerName: order.centerName || "Center",
    items: Array.isArray(order.items) ? order.items : [],
    subtotal: Number(order.subtotal ?? 0),
    tax: Number(order.tax ?? 0),
    deliveryFee: Number(order.deliveryFee ?? 0),
    total: Number(order.total ?? 0),
    currency: order.currency || "NGN",
    issuedAt: order.createdAt || new Date().toISOString(),
    status: order.status || "pending",
    paymentStatus: order.paymentStatus || "unpaid",
    centerAddress: order.centerAddress || "",
    fulfillmentMethod: order.fulfillmentMethod || null,
    deliveryAddress: order.deliveryAddress || null,
    notes: order.notes || "",
    patientName: order.patientName || "",
    patientPhone: order.patientPhone || "",
    patientEmail: order.patientEmail || "",
  };
}

export function ReceiptModal({
  orderId,
  initialOrder,
  open,
  onClose,
}: {
  orderId: string | null;
  initialOrder?: any;
  open: boolean;
  onClose: () => void;
}) {
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  // Instant render path: cache → initialOrder → null
  const instantData = useMemo<ReceiptData | null>(() => {
    if (!orderId) return null;
    if (receiptCache.has(orderId)) return receiptCache.get(orderId)!;
    if (initialOrder?.id === orderId) return buildProvisional(initialOrder);
    return null;
  }, [orderId, initialOrder]);

  useEffect(() => {
    if (!open || !orderId) {
      setReceipt(null);
      setError(null);
      setLoading(false);
      return;
    }

    // If we already have an instant fallback, show it and silently refresh
    if (instantData) {
      setReceipt(instantData);
      setLoading(false);
    } else {
      setReceipt(null);
      setLoading(true);
    }
    setError(null);

    const controller = new AbortController();
    fetch(`/api/orders/${orderId}/receipt`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json?.error || "Could not load receipt");
        receiptCache.set(orderId, json.data);
        setReceipt(json.data);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        // Only surface the error if we had no fallback to show
        if (!instantData) setError(e?.message || "Could not load receipt");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [orderId, open, instantData]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const handleDownload = async () => {
    if (!receiptRef.current || !receipt) return;
    setDownloading(true);
    try {
      const mod = await import("html2pdf.js");
      const html2pdf = (mod as any).default ?? mod;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `receipt-${receipt.receiptNumber}.pdf`,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: {
            scale: 2,
            backgroundColor: "#ffffff",
            useCORS: true,
            logging: false,
          },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(receiptRef.current)
        .save();
    } catch (e) {
      console.error("PDF download failed:", e);
      alert(
        "Could not generate PDF. Try the Print button — you can choose 'Save as PDF' there.",
      );
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (!receiptRef.current || !receipt) return;
    const w = window.open("", "_blank", "width=440,height=760");
    if (!w) return;
    const receiptHtml = receiptRef.current.outerHTML;
    w.document.open();
    w.document.write(
      `<!doctype html><html><head><title>Receipt ${receipt.receiptNumber}</title>
        <meta charset="utf-8">
        <style>
          *{box-sizing:border-box}
          html,body{margin:0;padding:0}
          body{padding:20px;background:#fff;
               font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
               color:#0f172a;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
          @media print{@page{margin:10mm}body{padding:0}}
        </style>
      </head><body>${receiptHtml}</body></html>`,
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  const showReceipt = !!receipt && receipt.orderId === orderId;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[300] sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 40, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl max-h-[94dvh] sm:max-h-[92dvh] flex flex-col overflow-hidden border border-emerald-100 pb-[max(0px,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Order receipt"
          >
            {/* Header — tightened for mobile */}
            <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-emerald-50/40 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                  <ReceiptText className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-emerald-900 leading-tight">
                    Your Receipt
                  </h3>
                  <p className="text-[10px] text-emerald-700/70 font-semibold uppercase tracking-wider truncate">
                    #{receipt?.receiptNumber ?? "…"}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close receipt"
                className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto custom-emerald-scrollbar">
              {!showReceipt && loading && (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                  <Loader2 className="w-7 h-7 text-emerald-600 animate-spin" />
                  <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                    Loading receipt…
                  </p>
                </div>
              )}

              {!showReceipt && error && (
                <div className="p-4 sm:p-6">
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-rose-800">
                        Could not load receipt
                      </p>
                      <p className="text-xs text-rose-700/80 mt-0.5">{error}</p>
                    </div>
                  </div>
                </div>
              )}

              {showReceipt && (
                <div className="p-3 sm:p-4">
                  <ReceiptCard ref={receiptRef} receipt={receipt!} />
                  {loading && (
                    <div className="mt-2 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-emerald-700/60 uppercase tracking-wider">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Refreshing
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            {showReceipt && (
              <div className="p-2.5 sm:p-3 border-t border-slate-100 bg-white flex gap-2 shrink-0">
                <button
                  onClick={handlePrint}
                  className="flex-1 min-h-11 px-3 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 active:scale-[0.98] transition-all"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="flex-1 min-h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
                >
                  {downloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {downloading ? "Saving…" : "Download PDF"}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Receipt card (this is what gets PDF'd / printed) ─
const ReceiptCard = forwardRef<HTMLDivElement, { receipt: ReceiptData }>(
  function ReceiptCard({ receipt }, ref) {
    const status = getStatusConfig(receipt.status);
    const payStatus = getPaymentStatusConfig(receipt.paymentStatus);
    const issueDate = new Date(receipt.issuedAt);
    const symbol = receipt.currency === "NGN" ? "₦" : receipt.currency || "₦";
    const isPickup = receipt.fulfillmentMethod === "pickup";
    const hasItems = Array.isArray(receipt.items) && receipt.items.length > 0;

    return (
      <div
        ref={ref}
        style={{
          backgroundColor: "#ffffff",
          color: "#0f172a",
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          padding: "22px 18px",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
        }}
      >
        {/* Brand header */}
        <div style={{ textAlign: "center", marginBottom: "18px" }}>
          <div
            style={{
              width: "54px",
              height: "54px",
              borderRadius: "50%",
              backgroundColor: "#10b981",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 10px",
              fontSize: "22px",
              fontWeight: 800,
            }}
          >
            {receipt.centerName?.charAt(0).toUpperCase() || "D"}
          </div>
          <div
            style={{
              fontSize: "15px",
              fontWeight: 800,
              color: "#064e3b",
              letterSpacing: "-0.01em",
            }}
          >
            {receipt.centerName || "Doza Pharmacy"}
          </div>
          {receipt.centerAddress && (
            <div
              style={{
                fontSize: "11px",
                color: "#64748b",
                marginTop: "3px",
                lineHeight: 1.4,
              }}
            >
              {receipt.centerAddress}
            </div>
          )}
          <div
            style={{
              marginTop: "12px",
              fontSize: "10px",
              fontWeight: 700,
              letterSpacing: "0.15em",
              color: "#10b981",
              textTransform: "uppercase",
            }}
          >
            ─── Official Receipt ───
          </div>
        </div>

        {/* Meta */}
        <div
          style={{
            borderTop: "1px dashed #cbd5e1",
            borderBottom: "1px dashed #cbd5e1",
            padding: "10px 0",
            marginBottom: "14px",
            fontSize: "11px",
            lineHeight: 1.6,
          }}
        >
          <Row label="Receipt No." value={receipt.receiptNumber} bold />
          <Row
            label="Order ID"
            value={String(receipt.orderId).slice(-8).toUpperCase()}
          />
          <Row
            label="Date"
            value={issueDate.toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          />
          {receipt.patientName && (
            <Row label="Billed to" value={receipt.patientName} />
          )}
        </div>

        {/* Items */}
        {hasItems && (
          <div style={{ marginBottom: "14px" }}>
            <div
              style={{
                fontSize: "10px",
                fontWeight: 700,
                letterSpacing: "0.1em",
                color: "#64748b",
                textTransform: "uppercase",
                marginBottom: "8px",
              }}
            >
              Items
            </div>
            {receipt.items.map((item, i) => (
              <div
                key={item.id || i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "8px",
                  padding: "6px 0",
                  borderBottom: "1px dotted #e2e8f0",
                  fontSize: "12px",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color: "#0f172a",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.name}
                  </div>
                  <div
                    style={{
                      fontSize: "10px",
                      color: "#64748b",
                      marginTop: "1px",
                    }}
                  >
                    {item.quantity} × {symbol}
                    {item.price.toLocaleString()}
                    {item.unit ? ` · ${item.unit}` : ""}
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    color: "#064e3b",
                  }}
                >
                  {symbol}
                  {(item.price * item.quantity).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Totals */}
        <div
          style={{
            borderTop: "1px solid #cbd5e1",
            paddingTop: "10px",
            fontSize: "12px",
            lineHeight: 1.8,
          }}
        >
          <TotalRow
            label="Subtotal"
            value={`${symbol}${receipt.subtotal.toLocaleString()}`}
          />
          <TotalRow
            label="VAT (7.5%)"
            value={`${symbol}${receipt.tax.toLocaleString()}`}
          />
          {receipt.deliveryFee > 0 && (
            <TotalRow
              label="Delivery"
              value={`${symbol}${receipt.deliveryFee.toLocaleString()}`}
            />
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: "8px",
              paddingTop: "8px",
              borderTop: "2px solid #064e3b",
              fontSize: "15px",
              fontWeight: 800,
              color: "#064e3b",
            }}
          >
            <span>TOTAL</span>
            <span>
              {symbol}
              {receipt.total.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Status pills */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
            marginTop: "16px",
          }}
        >
          <Pill label={payStatus.label} scheme={payStatus} />
          <Pill label={status.label} scheme={status} />
          {receipt.fulfillmentMethod && (
            <span
              style={{
                fontSize: "10px",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                padding: "4px 8px",
                borderRadius: "6px",
                backgroundColor: "#f1f5f9",
                color: "#334155",
                border: "1px solid #e2e8f0",
              }}
            >
              {isPickup ? "Pickup" : "Delivery"}
            </span>
          )}
        </div>

        {/* Delivery address */}
        {!isPickup && receipt.deliveryAddress && (
          <div
            style={{
              marginTop: "12px",
              padding: "10px",
              backgroundColor: "#f8fafc",
              borderRadius: "8px",
              fontSize: "11px",
              color: "#475569",
              lineHeight: 1.5,
            }}
          >
            <div
              style={{
                fontWeight: 700,
                color: "#334155",
                marginBottom: "2px",
                fontSize: "10px",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              Deliver to
            </div>
            {receipt.deliveryAddress}
          </div>
        )}

        {/* Notes */}
        {receipt.notes && (
          <div
            style={{
              marginTop: "10px",
              padding: "10px",
              backgroundColor: "#fefce8",
              borderRadius: "8px",
              fontSize: "11px",
              color: "#713f12",
              lineHeight: 1.5,
            }}
          >
            <div
              style={{
                fontWeight: 700,
                marginBottom: "2px",
                fontSize: "10px",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              Notes
            </div>
            {receipt.notes}
          </div>
        )}

        {/* Footer — logo + Doza Medic */}
        <div
          style={{
            marginTop: "20px",
            paddingTop: "14px",
            borderTop: "1px dashed #cbd5e1",
            textAlign: "center",
            fontSize: "10px",
            color: "#64748b",
            lineHeight: 1.6,
          }}
        >
          <div
            style={{ fontWeight: 700, color: "#064e3b", marginBottom: "4px" }}
          >
            Thank you for your order!
          </div>
          <div>Keep this receipt for your records.</div>

          <div
            style={{
              marginTop: "14px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "4px",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Doza Medic"
              style={{
                height: "28px",
                width: "auto",
                display: "block",
                objectFit: "contain",
              }}
              crossOrigin="anonymous"
            />
            <div
              style={{
                fontSize: "11px",
                fontWeight: 800,
                color: "#064e3b",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              Doza Medic
            </div>
            <div
              style={{
                fontSize: "9px",
                color: "#94a3b8",
                letterSpacing: "0.05em",
              }}
            >
              Powered by Doza
            </div>
          </div>
        </div>
      </div>
    );
  },
);

function Row({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div
      style={{ display: "flex", justifyContent: "space-between", gap: "10px" }}
    >
      <span style={{ color: "#64748b" }}>{label}</span>
      <span
        style={{
          fontWeight: bold ? 700 : 500,
          color: "#0f172a",
          textAlign: "right",
          wordBreak: "break-word",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <span style={{ color: "#475569" }}>{label}</span>
      <span style={{ color: "#0f172a", fontWeight: 600 }}>{value}</span>
    </div>
  );
}

function Pill({
  label,
  scheme,
}: {
  label: string;
  scheme: { color: string; bg: string; border: string };
}) {
  return (
    <span
      style={{
        fontSize: "10px",
        fontWeight: 700,
        letterSpacing: "0.05em",
        textTransform: "uppercase",
        padding: "4px 8px",
        borderRadius: "6px",
        backgroundColor: scheme.bg,
        color: scheme.color,
        border: `1px solid ${scheme.border}`,
      }}
    >
      {label}
    </span>
  );
}

function getStatusConfig(status: string) {
  const s = (status || "").toLowerCase();
  if (s === "delivered" || s === "completed" || s === "picked_up")
    return {
      label: "Completed",
      color: "#047857",
      bg: "#ecfdf5",
      border: "#a7f3d0",
    };
  if (s === "cancelled")
    return {
      label: "Cancelled",
      color: "#b91c1c",
      bg: "#fef2f2",
      border: "#fecaca",
    };
  if (s === "ready" || s === "accepted")
    return {
      label: "Ready",
      color: "#0369a1",
      bg: "#f0f9ff",
      border: "#bae6fd",
    };
  return {
    label: "Pending",
    color: "#b45309",
    bg: "#fffbeb",
    border: "#fde68a",
  };
}

function getPaymentStatusConfig(status: string) {
  const s = (status || "").toLowerCase();
  if (s === "paid")
    return {
      label: "Paid",
      color: "#047857",
      bg: "#ecfdf5",
      border: "#a7f3d0",
    };
  if (s === "refunded")
    return {
      label: "Refunded",
      color: "#6d28d9",
      bg: "#f5f3ff",
      border: "#ddd6fe",
    };
  return {
    label: "Unpaid",
    color: "#b45309",
    bg: "#fffbeb",
    border: "#fde68a",
  };
}
