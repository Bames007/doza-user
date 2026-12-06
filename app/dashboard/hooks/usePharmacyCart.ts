// app/dashboard/hooks/usePharmacyCart.ts
"use client";

import { useCallback, useEffect, useState } from "react";

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  unit?: string;
}

export interface CartCenter {
  centerId: string;
  centerName: string;
  centerAddress: string;
  centerLocation?: { lat: number; lng: number };
}

export interface CartState {
  center: CartCenter | null;
  items: CartItem[];
}

const STORAGE_KEY = "doza_pharmacy_cart_v1";

const EMPTY: CartState = { center: null, items: [] };

export function usePharmacyCart() {
  const [state, setState] = useState<CartState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);

  // Restore from sessionStorage on mount
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) setState(JSON.parse(raw) as CartState);
    } catch {}
    setHydrated(true);
  }, []);

  // Persist on every change
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (state.items.length === 0) sessionStorage.removeItem(STORAGE_KEY);
      else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state, hydrated]);

  const add = useCallback(
    (
      center: CartCenter,
      item: Omit<CartItem, "quantity"> & { quantity?: number },
    ) => {
      setState((prev) => {
        const qty = Math.max(1, item.quantity ?? 1);

        // Different center → replace entirely (one cart per pharmacy)
        if (prev.center && prev.center.centerId !== center.centerId) {
          return {
            center,
            items: [{ ...item, quantity: qty }],
          };
        }

        const existing = prev.items.find((i) => i.id === item.id);
        if (existing) {
          return {
            center,
            items: prev.items.map((i) =>
              i.id === item.id ? { ...i, quantity: i.quantity + qty } : i,
            ),
          };
        }
        return {
          center,
          items: [...prev.items, { ...item, quantity: qty }],
        };
      });
    },
    [],
  );

  const remove = useCallback((itemId: string) => {
    setState((prev) => {
      const items = prev.items.filter((i) => i.id !== itemId);
      return { center: items.length ? prev.center : null, items };
    });
  }, []);

  const updateQty = useCallback((itemId: string, qty: number) => {
    setState((prev) => {
      const items = prev.items
        .map((i) =>
          i.id === itemId ? { ...i, quantity: Math.max(1, qty) } : i,
        )
        .filter((i) => i.quantity > 0);
      return { center: items.length ? prev.center : null, items };
    });
  }, []);

  const clear = useCallback(() => setState(EMPTY), []);

  const count = state.items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = state.items.reduce((s, i) => s + i.price * i.quantity, 0);

  return {
    center: state.center,
    items: state.items,
    count,
    subtotal,
    add,
    remove,
    updateQty,
    clear,
  };
}
