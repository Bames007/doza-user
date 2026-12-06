// app/dashboard/components/PharmacyCartSheet.tsx
"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  Store,
  Truck,
  Loader2,
  AlertCircle,
  Check,
} from "lucide-react";
import { cn } from "@/app/utils/utils";
import type { CartCenter, CartItem } from "../../hooks/usePharmacyCart";

export function PharmacyCartSheet({
  open,
  onClose,
  center,
  items,
  subtotal,
  user,
  onOrderPlaced,
  remove,
  updateQty,
  clear,
}: {
  open: boolean;
  onClose: () => void;
  center: CartCenter | null;
  items: CartItem[];
  subtotal: number;
  user: any;
  onOrderPlaced: (receiptNumber: string) => void;
  remove: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  clear: () => void;
}) {
  const [fulfillmentMethod, setFulfillmentMethod] = useState<
    "pickup" | "delivery"
  >("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const TAX_RATE = 0.075;
  const DELIVERY_FEE = 500;
  const tax = Math.round(subtotal * TAX_RATE);
  const deliveryFee = fulfillmentMethod === "delivery" ? DELIVERY_FEE : 0;
  const total = subtotal + tax + deliveryFee;

  const handleCheckout = async () => {
    if (!user?.id || !center) return;
    if (fulfillmentMethod === "delivery" && !deliveryAddress.trim()) {
      setError("Please enter your delivery address.");
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
        },
        credentials: "include",
        body: JSON.stringify({
          centerId: center.centerId,
          centerName: center.centerName,
          centerAddress: center.centerAddress || "",
          centerLocation: center.centerLocation ?? undefined,
          items: items.map((i) => ({
            id: i.id,
            name: i.name,
            price: i.price,
            quantity: i.quantity,
            unit: i.unit ?? undefined,
          })),
          fulfillmentMethod,
          deliveryAddress:
            fulfillmentMethod === "delivery"
              ? deliveryAddress.trim()
              : undefined,
          notes: notes.trim(),
          patientName: user.fullName || "User",
          patientPhone: user.profile?.phone || "",
          patientEmail: user.email || "",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not place order");
      }
      clear();
      onClose();
      onOrderPlaced(data.data.receiptNumber);
    } catch (err: any) {
      setError(err.message || "Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[280] sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 40, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-emerald-100 pb-[max(0px,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-emerald-50/40 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-emerald-900">
                    Your Cart
                  </h3>
                  <p className="text-[10px] text-emerald-700/70 font-semibold uppercase tracking-wider truncate">
                    {center?.centerName ?? "Empty"}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 transition-colors"
                aria-label="Close cart"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Items */}
            <div className="flex-1 overflow-y-auto custom-emerald-scrollbar p-3 space-y-2">
              {items.length === 0 ? (
                <div className="py-14 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                    <ShoppingBag className="w-6 h-6 text-emerald-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    Your cart is empty
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Add medicines from the search results.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50/60 border border-slate-100"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        ₦{item.price.toLocaleString()}
                        {item.unit ? ` · ${item.unit}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() =>
                          item.quantity > 1
                            ? updateQty(item.id, item.quantity - 1)
                            : remove(item.id)
                        }
                        className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3 text-slate-700" />
                      </button>
                      <span className="min-w-6 text-center text-xs font-bold text-slate-900 tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQty(item.id, item.quantity + 1)}
                        className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3 text-slate-700" />
                      </button>
                      <button
                        onClick={() => remove(item.id)}
                        className="w-7 h-7 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors ml-0.5"
                        aria-label="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Fulfillment + totals + checkout */}
            {items.length > 0 && (
              <div className="border-t border-slate-100 p-3 space-y-3 shrink-0 bg-white">
                {/* Fulfillment */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod("pickup")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 min-h-10 rounded-xl border-2 text-xs font-bold transition-colors",
                      fulfillmentMethod === "pickup"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-emerald-200",
                    )}
                  >
                    <Store className="w-3.5 h-3.5" />
                    Pickup
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod("delivery")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 min-h-10 rounded-xl border-2 text-xs font-bold transition-colors",
                      fulfillmentMethod === "delivery"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-emerald-200",
                    )}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Delivery
                  </button>
                </div>

                {fulfillmentMethod === "delivery" && (
                  <textarea
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    rows={2}
                    placeholder="Delivery address *"
                    className="w-full px-3 py-2 bg-emerald-50/40 border border-emerald-100 focus:bg-white focus:border-emerald-500 rounded-xl text-xs text-emerald-900 placeholder:text-emerald-700/40 outline-none transition resize-none"
                  />
                )}

                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="w-full px-3 py-2 bg-emerald-50/40 border border-emerald-100 focus:bg-white focus:border-emerald-500 rounded-xl text-xs text-emerald-900 placeholder:text-emerald-700/40 outline-none transition"
                />

                {/* Totals */}
                <div className="text-xs text-slate-700 space-y-0.5 pt-1 border-t border-slate-100">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-semibold tabular-nums">
                      ₦{subtotal.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">VAT (7.5%)</span>
                    <span className="font-semibold tabular-nums">
                      ₦{tax.toLocaleString()}
                    </span>
                  </div>
                  {deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery</span>
                      <span className="font-semibold tabular-nums">
                        ₦{deliveryFee.toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 mt-1 border-t border-slate-200">
                    <span className="font-bold text-slate-900">Total</span>
                    <span className="font-black text-emerald-700 tabular-nums">
                      ₦{total.toLocaleString()}
                    </span>
                  </div>
                </div>

                {error && (
                  <div className="bg-rose-50 border border-rose-200 rounded-lg p-2 flex items-start gap-1.5 text-[11px] text-rose-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  onClick={handleCheckout}
                  disabled={submitting}
                  className="w-full min-h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {submitting
                    ? "Placing order…"
                    : `Place order · ₦${total.toLocaleString()}`}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
