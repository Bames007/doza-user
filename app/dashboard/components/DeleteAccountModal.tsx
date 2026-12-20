"use client";

import { useEffect, useRef, useState } from "react";
import { X, Loader2, AlertTriangle, Trash2, ShieldAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth } from "@/app/utils/firebaseConfig";
import { cn } from "@/app/utils/utils";
import { poppins } from "@/app/constants";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2";

const CONFIRM_WORD = "DELETE";

export default function DeleteAccountModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const canConfirm = confirmText.trim() === CONFIRM_WORD && !loading;

  // Reset state whenever the modal opens fresh
  useEffect(() => {
    if (isOpen) {
      setConfirmText("");
      setError("");
      setLoading(false);
      // Focus the input after the entrance animation settles
      const t = setTimeout(() => inputRef.current?.focus(), 180);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  // Escape closes (unless mid-delete)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, loading, onClose]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const handleDelete = async () => {
    if (!canConfirm) {
      setError(`Please type ${CONFIRM_WORD} to confirm`);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/user/account", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        try {
          await signOut(auth);
        } catch {
          // Non-fatal — server already revoked the session
        }
        router.push("/");
        router.refresh();
      } else {
        setError(data.error || "Failed to delete account. Please try again.");
        setLoading(false);
      }
    } catch {
      setError(
        "An unexpected error occurred. Check your connection and try again.",
      );
      setLoading(false);
    }
    // Note: loading intentionally stays true on success so the modal doesn't
    // flash before navigation completes.
  };

  const handleClose = () => {
    if (loading) return;
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-[100]"
            aria-hidden
          />

          {/* Sheet / Modal */}
          <motion.div
            initial={{ y: "30%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "30%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 240 }}
            className={cn(
              "fixed bottom-0 left-0 right-0 sm:left-1/2 sm:top-1/2 sm:right-auto sm:bottom-auto sm:-translate-x-1/2 sm:-translate-y-1/2",
              "w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl",
              "pt-4 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6",
              "shadow-2xl border border-slate-200/80 z-[101]",
              "max-h-[92vh] overflow-y-auto",
              poppins.className,
            )}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            aria-describedby="delete-account-desc"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle (mobile only) */}
            <div className="sm:hidden flex justify-center mb-3" aria-hidden>
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>

            {/* Header */}
            <div className="flex justify-between items-start gap-3 mb-5 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-rose-600 uppercase tracking-[0.18em]">
                    Danger zone
                  </p>
                  <h3
                    id="delete-account-title"
                    className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-tight mt-0.5"
                  >
                    Delete Account
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                aria-label="Close"
                className={cn(
                  "shrink-0 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
                  FOCUS,
                )}
              >
                <X size={18} strokeWidth={2.5} aria-hidden />
              </button>
            </div>

            {/* Warning block */}
            <div
              id="delete-account-desc"
              className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-3 mb-4"
            >
              <AlertTriangle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden
              />
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-rose-900">
                  This action is permanent
                </p>
                <p className="text-[11px] text-rose-700 leading-relaxed">
                  All your health records, challenges, appointments, and
                  messages will be permanently erased. Your account will be
                  signed out immediately and cannot be recovered.
                </p>
              </div>
            </div>

            {/* Confirm input */}
            <div className="space-y-1.5 mb-4">
              <label
                htmlFor="delete-confirm"
                className="block text-xs font-bold text-slate-600 uppercase tracking-wider"
              >
                Confirm deletion
              </label>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Type{" "}
                <span className="inline-flex items-center px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded">
                  {CONFIRM_WORD}
                </span>{" "}
                in the box below to unlock the delete button.
              </p>
              <div
                className={cn(
                  "flex items-center gap-2 mt-2 min-h-12 px-4 rounded-xl border transition-all",
                  error
                    ? "border-rose-300 bg-rose-50/60 focus-within:border-rose-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-rose-500/15"
                    : "border-slate-200 bg-slate-50 focus-within:border-rose-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-rose-500/15",
                )}
              >
                <Trash2
                  size={16}
                  className="text-rose-500 shrink-0"
                  aria-hidden
                />
                <input
                  ref={inputRef}
                  id="delete-confirm"
                  type="text"
                  value={confirmText}
                  onChange={(e) => {
                    setConfirmText(e.target.value);
                    if (error) setError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && canConfirm) handleDelete();
                  }}
                  placeholder={CONFIRM_WORD}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={loading}
                  className="flex-1 bg-transparent outline-none w-full text-base sm:text-sm font-mono font-bold text-slate-900 placeholder:text-slate-400 tracking-widest disabled:opacity-60"
                />
              </div>
            </div>

            {/* Error banner */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 mb-4 text-xs font-semibold text-rose-700"
              >
                <AlertTriangle
                  className="w-3.5 h-3.5 shrink-0 mt-0.5"
                  aria-hidden
                />
                <span className="flex-1">{error}</span>
                <button
                  type="button"
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
                  className="shrink-0 text-rose-400 hover:text-rose-700"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className={cn(
                  "flex-1 min-h-12 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-black uppercase tracking-wider rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
                  FOCUS,
                )}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={!canConfirm}
                className={cn(
                  "flex-[1.4] min-h-12 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all",
                  "inline-flex items-center justify-center gap-1.5 shadow-lg",
                  canConfirm
                    ? "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/30 active:scale-[0.98]"
                    : "bg-slate-100 text-slate-400 shadow-none cursor-not-allowed",
                  FOCUS,
                )}
              >
                {loading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" aria-hidden />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} strokeWidth={2.5} aria-hidden />
                    <span>Delete Forever</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
