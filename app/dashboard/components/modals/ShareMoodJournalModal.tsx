"use client";

import React, {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { motion } from "framer-motion";
import {
  X,
  Share2,
  Copy,
  Check,
  Facebook,
  Send,
  Mail,
  Instagram,
  Smartphone,
  Link2,
  Wand2,
} from "lucide-react";
import { cn } from "@/app/utils/utils";

// ─── Brand SVGs ────────────────────────────────────────
function XIcon({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function WhatsAppIcon({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

// ─── Config ────────────────────────────────────────────
const SHARE_BASE_URL = "https://dozamedic.com";
const APP_URL = "https://users.dozamedic.com";
const REGISTER_URL = "https://dozamedic.com/registration/user";
const FALLBACK_IMAGE = "/og-image.png";
const MESSAGE_LIMIT = 1000;

const SHARE_UTM = {
  utm_source: "mood_journal",
  utm_medium: "user_share",
  utm_campaign: "share_your_journey",
} as const;

export type ShareStats = {
  total: number;
  avg: number;
  streak: number;
  journalCount: number;
  medicCount: number;
};

// ─── WhatsApp-friendly message builder ────────────────
function buildDefaultMessage(stats?: ShareStats, shareUrl?: string): string {
  const urlLine = shareUrl ? [`👉 ${shareUrl}`] : [];

  if (!stats || stats.total === 0) {
    return [
      "📓 *Journal your mood with Doza Medic*",
      "",
      "_A simple daily check-in to understand your mental wellness better._",
      "",
      "━━━━━━━━━━━━━━",
      "",
      "✅ *Already on Doza?*",
      `Open ${APP_URL} → Mood Journal → start your first check-in`,
      "",
      "🆕 *New to Doza?*",
      `1️⃣ Sign up free → ${REGISTER_URL}`,
      `2️⃣ Log in → ${APP_URL}`,
      `3️⃣ Open Mood Journal → log how you feel today`,
      "",
      "📱 *Add Doza to your home screen*",
      "• iPhone — Safari → Share → Add to Home Screen",
      "• Android — Chrome → tap Install when prompted",
      "",
      ...urlLine,
    ].join("\n");
  }

  const { streak, total, avg } = stats;
  const avgStr = Number.isFinite(avg) ? avg.toFixed(1) : "—";
  const checkIns = `${total} check-in${total === 1 ? "" : "s"}`;

  let headline: string;
  if (streak >= 30) {
    headline = `🔥 *${streak}-day journaling streak* — going strong`;
  } else if (streak >= 7) {
    headline = `🔥 *${streak}-day streak* on my mood journal`;
  } else if (streak >= 2) {
    headline = `🌱 *${streak} days in a row* journaling my mood`;
  } else if (streak === 1) {
    headline = `🌱 *Day 1* of journaling my mood`;
  } else if (total >= 5) {
    headline = `🧠 *${total} mood check-ins* in the books`;
  } else {
    headline = `🧠 *Journaling my mood* with Doza`;
  }

  return [
    "📓 *My mood journal on Doza Medic*",
    "",
    headline,
    `📊 ${checkIns} · *${avgStr}/6* avg mood`,
    "",
    "_It's helping me understand my mental wellness better._",
    "",
    "━━━━━━━━━━━━━━",
    "",
    "✅ *Already on Doza?*",
    `Open ${APP_URL} → Mood Journal → continue your journey`,
    "",
    "🆕 *New to Doza?*",
    `1️⃣ Sign up free → ${REGISTER_URL}`,
    `2️⃣ Log in → ${APP_URL}`,
    `3️⃣ Open Mood Journal → start your first check-in`,
    "",
    "📱 *Add Doza to your home screen*",
    "• iPhone — Safari → Share → Add to Home Screen",
    "• Android — Chrome → tap Install when prompted",
    "",
    ...urlLine,
  ].join("\n");
}

function stripShareUrl(text: string, url: string): string {
  if (!text.includes(url)) return text;
  return text
    .split(url)
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ─── Modal ─────────────────────────────────────────────
export default function ShareMoodJournalModal({
  onClose,
  stats,
}: {
  onClose: () => void;
  stats?: ShareStats;
}) {
  const [copied, setCopied] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const userEditedRef = useRef(false);

  const shareUrl = useMemo(() => {
    try {
      const u = new URL(SHARE_BASE_URL);
      Object.entries(SHARE_UTM).forEach(([k, v]) => u.searchParams.set(k, v));
      return u.toString();
    } catch {
      return SHARE_BASE_URL;
    }
  }, []);

  const defaultMessage = useMemo(
    () => buildDefaultMessage(stats, shareUrl),
    [stats, shareUrl],
  );
  const [customMessage, setCustomMessage] = useState(defaultMessage);

  useEffect(() => {
    if (!userEditedRef.current) setCustomMessage(defaultMessage);
  }, [defaultMessage]);

  const handleMessageChange = (value: string) => {
    userEditedRef.current = true;
    setCustomMessage(value.slice(0, MESSAGE_LIMIT));
  };

  const fullText = useMemo(() => {
    const trimmed = customMessage.trim();
    return trimmed.includes(shareUrl) ? trimmed : `${trimmed}\n\n${shareUrl}`;
  }, [customMessage, shareUrl]);

  const canWebShare = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    return typeof navigator.share === "function";
  }, []);

  const copyToClipboard = useCallback(async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }, []);

  // ✅ FIX: URL is inside the text, same as the WhatsApp button.
  // Receiving apps (WhatsApp, SMS, Instagram) will see the URL and render
  // the OG preview. No separate `url` field to avoid duplication.
  const handleNativeShare = useCallback(async () => {
    if (!canWebShare) return;
    try {
      await navigator.share({
        title: "Journal your mood with Doza",
        text: fullText,
      });
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.warn("[share] native share failed:", err);
      }
    }
  }, [canWebShare, fullText]);

  const openExternal = useCallback((url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  }, []);

  const handleWhatsApp = () =>
    openExternal(`https://wa.me/?text=${encodeURIComponent(fullText)}`);

  const handleX = () =>
    openExternal(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        stripShareUrl(customMessage, shareUrl),
      )}&url=${encodeURIComponent(shareUrl)}`,
    );

  const handleFacebook = () =>
    openExternal(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        shareUrl,
      )}`,
    );

  const handleTelegram = () =>
    openExternal(
      `https://t.me/share/url?url=${encodeURIComponent(
        shareUrl,
      )}&text=${encodeURIComponent(stripShareUrl(customMessage, shareUrl))}`,
    );

  const handleEmail = () => {
    const subject = "Journal your mood with Doza";
    openExternal(
      `mailto:?subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(fullText)}`,
    );
  };

  const handleSMS = () =>
    openExternal(`sms:?&body=${encodeURIComponent(fullText)}`);

  const handleInstagram = () => {
    if (canWebShare) handleNativeShare();
    else copyToClipboard(fullText);
  };

  const headline = useMemo(() => {
    if (!stats || stats.total === 0) {
      return "Inspire a friend to start journaling";
    }
    if (stats.streak >= 2) {
      return `Share your ${stats.streak}-day streak`;
    }
    return `Share your ${stats.total}-check-in journey`;
  }, [stats]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[430] bg-slate-950/60 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: "6%", scale: 0.99, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: "6%", scale: 0.99, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="bg-white w-full sm:max-w-md sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full sm:h-auto sm:max-h-[90vh] border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Doza"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-900 truncate">
                Share the journey
              </p>
              <p className="text-[10px] text-emerald-700/70 truncate">
                {headline}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* HERO IMAGE — og-image.png */}
        <div className="relative shrink-0 h-32 sm:h-40 overflow-hidden bg-emerald-700">
          <img
            src={FALLBACK_IMAGE}
            alt="Doza Medic"
            loading="lazy"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 space-y-0.5">
            <p className="text-white font-bold text-sm sm:text-base leading-tight tracking-tight">
              Your mood journal
            </p>
            <p className="text-emerald-200 text-[11px] font-semibold">
              📓 Mental wellness · Doza Medic
            </p>
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-emerald-50/40 border border-emerald-100 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                Message preview
              </p>
              <p className="text-[9px] text-emerald-600/70 font-semibold tabular-nums">
                {customMessage.length}/{MESSAGE_LIMIT}
              </p>
            </div>
            <div className="max-h-48 overflow-y-auto pr-1 custom-emerald-scrollbar">
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed break-words">
                {customMessage}
              </p>
              {!customMessage.includes(shareUrl) && (
                <p className="text-[11px] text-emerald-700 font-semibold break-all mt-2">
                  {shareUrl}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 transition-colors"
          >
            <Wand2 size={12} />
            {showCustomize ? "Hide message editor" : "Personalize message"}
          </button>

          {showCustomize && (
            <textarea
              value={customMessage}
              onChange={(e) => handleMessageChange(e.target.value)}
              rows={9}
              placeholder="Add your own words…"
              className="w-full resize-none px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none max-h-64 overflow-y-auto"
            />
          )}

          {canWebShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-colors shadow-sm"
            >
              <Share2 size={16} /> Share via…
            </button>
          )}

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
              Or choose a platform
            </p>
            <div className="grid grid-cols-4 gap-2">
              <ShareButton
                label="WhatsApp"
                icon={WhatsAppIcon}
                bg="bg-[#25D366]"
                onClick={handleWhatsApp}
              />
              <ShareButton
                label="X"
                icon={XIcon}
                bg="bg-black"
                onClick={handleX}
              />
              <ShareButton
                label="Facebook"
                icon={Facebook}
                bg="bg-[#1877F2]"
                onClick={handleFacebook}
              />
              <ShareButton
                label="Telegram"
                icon={Send}
                bg="bg-[#229ED9]"
                onClick={handleTelegram}
              />
              <ShareButton
                label="Email"
                icon={Mail}
                bg="bg-slate-600"
                onClick={handleEmail}
              />
              <ShareButton
                label="SMS"
                icon={Smartphone}
                bg="bg-emerald-600"
                onClick={handleSMS}
              />
              <ShareButton
                label="Instagram"
                icon={Instagram}
                bg="bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]"
                onClick={handleInstagram}
              />
              <ShareButton
                label={copied ? "Copied" : "Copy"}
                icon={copied ? Check : Copy}
                bg={copied ? "bg-emerald-600" : "bg-slate-700"}
                onClick={() => copyToClipboard(fullText)}
              />
            </div>
          </div>

          <div className="flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
            <Instagram size={12} className="text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 leading-relaxed">
              <span className="font-bold">Instagram:</span>{" "}
              {canWebShare
                ? "tap the button above — your phone will show Instagram in the share sheet."
                : "tap Copy, then paste the message in your Instagram caption or story."}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
              Or share the link
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                <Link2 size={12} className="text-slate-400 shrink-0" />
                <span className="text-[11px] text-slate-700 font-medium truncate">
                  {shareUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(shareUrl)}
                aria-label="Copy link"
                className={cn(
                  "min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                  copied
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200",
                )}
              >
                {copied ? (
                  <Check size={14} strokeWidth={3} />
                ) : (
                  <Copy size={14} />
                )}
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
              <b>New friends</b> land on Doza's home page.{" "}
              <b>Already on Doza?</b> They log in at{" "}
              <span className="font-semibold text-emerald-700">
                users.dozamedic.com
              </span>{" "}
              and open the Mood Journal tab.
            </p>
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="text-center text-[10px] text-slate-500">
            Every share helps someone start their wellness journey 💚
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ShareButton({
  label,
  icon: Icon,
  bg,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  bg: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 group"
      aria-label={`Share via ${label}`}
    >
      <div
        className={cn(
          "w-12 h-12 rounded-2xl inline-flex items-center justify-center text-white shadow-sm transition-transform group-active:scale-95 group-hover:scale-105",
          bg,
        )}
      >
        <Icon size={20} />
      </div>
      <span className="text-[10px] font-semibold text-slate-600 group-hover:text-slate-900 transition-colors">
        {label}
      </span>
    </button>
  );
}
