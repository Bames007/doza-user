// app/dashboard/components/subcomponents/socialchallenges/JoinCodeModal.tsx
import { motion } from "framer-motion";
import { cn } from "@/app/utils/utils";
import { bebasNeue } from "@/app/constants";
import { Lock, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { useState } from "react";

export function JoinCodeModal({
  code,
  onCodeChange,
  onJoin,
  onClose,
}: {
  code: string;
  onCodeChange: (v: string) => void;
  onJoin: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoinSubmit = async () => {
    setError(null);
    if (!code.trim()) {
      setError("Enter an invite code");
      return;
    }
    setLoading(true);
    try {
      const ok = await onJoin();
      if (ok) {
        onClose();
      } else {
        setError("That code didn't match any challenge. Check and try again.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't join. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleJoinSubmit();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 12 }}
        transition={{ type: "spring", damping: 25 }}
        className="bg-white rounded-[24px] max-w-sm w-full p-6 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.15)] border border-slate-200/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-12 h-12 bg-amber-50 rounded-2xl border border-amber-100/50 flex items-center justify-center shadow-sm text-amber-600 mb-3">
            <Lock className="w-5 h-5 stroke-[2.5]" />
          </div>
          <h2
            className={cn(
              "text-2xl font-bold text-slate-800 tracking-wide",
              bebasNeue.className,
            )}
          >
            Join Private Challenge
          </h2>
          <p className="text-xs text-slate-400 font-medium max-w-[240px] mt-1 leading-normal">
            Enter the invitation code provided by the challenge creator to join.
          </p>
        </div>

        <div className="relative mb-3">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              onCodeChange(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="CHALLENGE-CODE"
            autoFocus
            className={cn(
              "w-full min-h-12 px-4 py-3 text-sm bg-slate-50 border rounded-xl focus:bg-white focus:ring-4 transition-all outline-none font-black uppercase tracking-widest text-center text-slate-800 placeholder:text-slate-300 placeholder:font-semibold",
              error
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10"
                : "border-slate-200 focus:border-amber-500 focus:ring-amber-500/5",
            )}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
          </div>
        )}

        <div className="flex gap-2.5">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 min-h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleJoinSubmit}
            disabled={loading || !code.trim()}
            className="flex-1 min-h-11 flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all shadow-sm active:scale-[0.98]"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <span>Join Challenge</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
