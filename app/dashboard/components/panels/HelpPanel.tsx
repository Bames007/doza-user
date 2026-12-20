"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Mail,
  Send,
  Loader2,
  MessageCircle,
  Search,
  ArrowRight,
  AlertCircle,
  Heart,
  Pill,
  Users,
  ShieldCheck,
  Trophy,
  MapPin,
  X,
  Check,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { authPost } from "@/app/utils/client-auth";
import { cn } from "@/app/utils/utils";
import { poppins, bebasNeue } from "@/app/constants";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2";

// ─── Real Doza FAQ content ────────────────────────────────
const faqs = [
  {
    category: "Health Tracker",
    icon: Heart,
    questions: [
      {
        q: "How do I log a new health reading?",
        a: "Open the Health Tracker panel and tap Add Reading. Choose the metric — heart rate, blood pressure, steps, weight, or sleep — enter the value and date, then save. Everything syncs to your profile immediately.",
      },
      {
        q: "What does the Activity History chart show?",
        a: "The chart plots every reading you've logged for the selected metric. The header shows your latest value, and the stat cards below show the average, lowest, and highest readings in the range you're viewing.",
      },
      {
        q: "Why can't I edit my full name?",
        a: "Your full name is set at signup and locked for identity integrity. You can still update your phone, avatar, gender, blood group, height, weight, and emergency contacts from the Profile panel.",
      },
    ],
  },
  {
    category: "Medications",
    icon: Pill,
    questions: [
      {
        q: "How do I add a medication?",
        a: "Open the Medications panel, tap Add Medication, and enter the name, dose, and schedule. The entry is saved to your profile and appears in reminders.",
      },
      {
        q: "Why didn't my reminder fire?",
        a: "Reminders need browser notifications. Check that Doza is allowed to send notifications in your device or browser settings, and that the medication has a schedule set.",
      },
    ],
  },
  {
    category: "Challenges & Tracking",
    icon: Trophy,
    questions: [
      {
        q: "How does camera-based rep counting work?",
        a: "Start a session on Push-up, Squat, Sit-up, or Pull-up challenges. Your camera opens and counts reps on-device using pose detection — nothing is recorded or uploaded. Front and back cameras are both supported.",
      },
      {
        q: "How do GPS challenges measure distance?",
        a: "Running, jogging, walking, cycling, and swimming challenges track your route with the phone's GPS. Signal accuracy is shown on the map, and auto-pause kicks in if you stay still for 12 seconds.",
      },
      {
        q: "How do streaks work?",
        a: "Hit your daily goal on consecutive days and your streak extends. Missing a day resets it. Your current and best streak appear at the top of each challenge.",
      },
    ],
  },
  {
    category: "Doza Medics & Appointments",
    icon: ShieldCheck,
    questions: [
      {
        q: "How do I book an appointment?",
        a: "Open Doza Medics, filter by specialization or location, pick an available time slot, and confirm. You'll get a notification when the provider accepts.",
      },
      {
        q: "How do I cancel a booked appointment?",
        a: "Find the appointment in the Appointments panel and tap Cancel. Free cancellation is available up to 24 hours before the slot.",
      },
      {
        q: "Where do chats with my provider happen?",
        a: "Every appointment opens a dedicated chat in the Appointments panel. You'll get a notification when a new message arrives.",
      },
    ],
  },
  {
    category: "Doza Map",
    icon: MapPin,
    questions: [
      {
        q: "What can I find on Doza Map?",
        a: "Search nearby pharmacies, doctors and clinics, and labs or scan centers. Use the search pill in the top header — pick Drugs, Medics, or Tests, and the map opens pre-filtered.",
      },
      {
        q: "How do I get directions to a pharmacy?",
        a: "Tap a pharmacy on the map, then tap Directions to open your preferred maps app with the destination pre-filled.",
      },
    ],
  },
  {
    category: "Family & Friends",
    icon: Users,
    questions: [
      {
        q: "How do I share health data with someone?",
        a: "Open the Family & Friends panel and send an invite. Once they accept, you can pick which streams — heart rate, blood pressure, steps, or medications — they can view.",
      },
      {
        q: "How do emergency contacts work?",
        a: "Add emergency contacts from your Profile. They appear in the emergency section of your health card and are visible to first responders when medical ID sharing is enabled.",
      },
    ],
  },
];

const supportSchema = z.object({
  name: z.string().min(1, "Please enter your name"),
  email: z.string().email("Enter a valid email address"),
  message: z.string().min(10, "Tell us a little more (min 10 characters)"),
});

type SupportForm = z.infer<typeof supportSchema>;

export default function HelpPanel() {
  const [searchQuery, setSearchQuery] = useState("");
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const filteredFaqs = useMemo(() => {
    if (!searchQuery.trim()) return faqs;
    const q = searchQuery.toLowerCase();
    return faqs
      .map((cat) => ({
        ...cat,
        questions: cat.questions.filter(
          (item) =>
            item.q.toLowerCase().includes(q) ||
            item.a.toLowerCase().includes(q),
        ),
      }))
      .filter((cat) => cat.questions.length > 0);
  }, [searchQuery]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupportForm>({ resolver: zodResolver(supportSchema) });

  const onSubmit = async (data: SupportForm) => {
    setSubmitError(null);
    try {
      const result = await authPost("/api/support", data);
      if (result?.success) {
        setSubmitted(true);
        reset();
        setTimeout(() => setSubmitted(false), 6000);
      } else {
        setSubmitError(
          result?.error || "Couldn't send your message. Try again.",
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Couldn't reach support. Check your connection.",
      );
    }
  };

  const totalResults = filteredFaqs.reduce(
    (n, cat) => n + cat.questions.length,
    0,
  );

  return (
    <div
      className={cn(
        "min-h-screen bg-[#F8FAFC] pb-32 pt-4 sm:pt-5 lg:pt-6",
        poppins.className,
      )}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5 lg:space-y-6">
        {/* ─── HERO + SEARCH ───────────────────────────────── */}
        <section className="relative rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-600 to-emerald-700 overflow-hidden shadow-xl shadow-emerald-600/20 border border-emerald-500/40">
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                "radial-gradient(circle at 85% 20%, rgba(255,255,255,0.25), transparent 45%), radial-gradient(circle at 15% 85%, rgba(16,185,129,0.35), transparent 50%)",
            }}
            aria-hidden
          />
          <div className="relative p-5 sm:p-6 lg:p-8 space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-[2px] w-6 bg-emerald-200" />
              <span className="text-[10px] font-bold text-emerald-100 uppercase tracking-[0.2em]">
                Support
              </span>
            </div>

            <div className="space-y-1">
              <h1
                className={cn(
                  "text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight leading-tight",
                  bebasNeue.className,
                )}
              >
                HOW CAN WE ASSIST?
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 max-w-lg leading-relaxed">
                Answers to common questions, plus a direct line to our team.
              </p>
            </div>

            <div className="relative max-w-xl">
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200 pointer-events-none"
                aria-hidden
              />
              <input
                type="text"
                placeholder="Search help — try 'camera', 'GPS', 'sleep'…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  "w-full min-h-12 pl-11 pr-10 bg-white/15 border border-white/25 rounded-xl text-sm font-medium text-white placeholder:text-emerald-100/60 outline-none transition-all backdrop-blur-sm",
                  "focus:bg-white/20 focus:border-white/50 focus:ring-2 focus:ring-white/30",
                  FOCUS,
                )}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg text-emerald-100 hover:text-white hover:bg-white/20 transition-colors"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {searchQuery && (
              <p className="text-[11px] text-emerald-100/85 font-medium">
                {totalResults === 0
                  ? "No matching answers. Try different keywords, or send us a message below."
                  : `${totalResults} result${totalResults === 1 ? "" : "s"} for "${searchQuery}"`}
              </p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
          {/* ─── LEFT: FAQ ─────────────────────────────── */}
          <div className="lg:col-span-8 space-y-5 min-w-0 order-2 lg:order-1">
            {filteredFaqs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                  <Search size={22} className="text-slate-400" />
                </div>
                <p className="text-sm font-bold text-slate-900 mb-1">
                  No answers matched
                </p>
                <p className="text-xs text-slate-500">
                  Try a different keyword, or send us a message using the form
                  on the right.
                </p>
              </div>
            ) : (
              filteredFaqs.map((category, catIdx) => {
                const CatIcon = category.icon;
                return (
                  <section key={catIdx} className="space-y-3">
                    <div className="flex items-center gap-2 px-1">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                        <CatIcon size={14} className="text-emerald-600" />
                      </div>
                      <h2 className="text-[11px] font-bold text-emerald-700 uppercase tracking-[0.18em]">
                        {category.category}
                      </h2>
                    </div>

                    <div className="space-y-2">
                      {category.questions.map((faq, qIdx) => {
                        const id = `${catIdx}-${qIdx}`;
                        const isOpen = openFaq === id;
                        return (
                          <div
                            key={qIdx}
                            className={cn(
                              "bg-white border rounded-2xl transition-all overflow-hidden",
                              isOpen
                                ? "border-emerald-200 shadow-md shadow-emerald-500/5"
                                : "border-slate-200 hover:border-slate-300",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setOpenFaq(isOpen ? null : id)}
                              aria-expanded={isOpen}
                              aria-controls={`faq-${id}`}
                              className={cn(
                                "w-full flex items-center justify-between gap-3 px-4 sm:px-5 min-h-14 text-left",
                                FOCUS,
                              )}
                            >
                              <span className="text-sm font-bold text-slate-900 leading-snug">
                                {faq.q}
                              </span>
                              <div
                                className={cn(
                                  "flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all",
                                  isOpen
                                    ? "bg-emerald-600 text-white rotate-180"
                                    : "bg-slate-100 text-slate-500",
                                )}
                              >
                                <ChevronDown size={16} />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div
                                  id={`faq-${id}`}
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-4 sm:px-5 pb-4 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                                    {faq.a}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </div>

          {/* ─── RIGHT: CONTACT ─────────────────────────── */}
          <div className="lg:col-span-4 order-1 lg:order-2 min-w-0">
            <div className="lg:sticky lg:top-6 space-y-4">
              <section className="bg-white rounded-2xl p-5 sm:p-6 border border-emerald-100 shadow-xs">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center shrink-0">
                    <MessageCircle className="text-emerald-600" size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      Contact Support
                    </h3>
                    <p className="text-[11px] text-emerald-700/60 font-medium">
                      We usually reply within 24 hours
                    </p>
                  </div>
                </div>

                {submitted ? (
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-2"
                  >
                    <div className="w-12 h-12 rounded-full bg-emerald-600 flex items-center justify-center mx-auto">
                      <Check
                        size={22}
                        className="text-white"
                        strokeWidth={3}
                        aria-hidden
                      />
                    </div>
                    <p className="text-sm font-bold text-emerald-900">
                      Message sent
                    </p>
                    <p className="text-[11px] text-emerald-700/80 leading-relaxed">
                      We've received your ticket. A reply will land at your
                      email inbox shortly.
                    </p>
                  </motion.div>
                ) : (
                  <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="space-y-3"
                    noValidate
                  >
                    <div className="space-y-1">
                      <label
                        htmlFor="support-name"
                        className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider ml-0.5"
                      >
                        Your Name
                      </label>
                      <input
                        id="support-name"
                        {...register("name")}
                        placeholder="Full name"
                        autoComplete="name"
                        className={cn(
                          "w-full min-h-11 bg-slate-50 border rounded-xl px-3.5 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400",
                          errors.name
                            ? "border-rose-300 bg-rose-50/60 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                            : "border-slate-200 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15",
                        )}
                      />
                      {errors.name && (
                        <p
                          role="alert"
                          className="text-[11px] text-rose-700 font-semibold ml-0.5"
                        >
                          {errors.name.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="support-email"
                        className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider ml-0.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="support-email"
                        type="email"
                        {...register("email")}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className={cn(
                          "w-full min-h-11 bg-slate-50 border rounded-xl px-3.5 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400",
                          errors.email
                            ? "border-rose-300 bg-rose-50/60 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                            : "border-slate-200 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15",
                        )}
                      />
                      {errors.email && (
                        <p
                          role="alert"
                          className="text-[11px] text-rose-700 font-semibold ml-0.5"
                        >
                          {errors.email.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="support-message"
                        className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider ml-0.5"
                      >
                        How can we help?
                      </label>
                      <textarea
                        id="support-message"
                        {...register("message")}
                        rows={4}
                        placeholder="Describe the issue or question…"
                        className={cn(
                          "w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 resize-none",
                          errors.message
                            ? "border-rose-300 bg-rose-50/60 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                            : "border-slate-200 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15",
                        )}
                      />
                      {errors.message && (
                        <p
                          role="alert"
                          className="text-[11px] text-rose-700 font-semibold ml-0.5"
                        >
                          {errors.message.message}
                        </p>
                      )}
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                      >
                        <AlertCircle
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          aria-hidden
                        />
                        <span className="flex-1">{submitError}</span>
                        <button
                          type="button"
                          onClick={() => setSubmitError(null)}
                          aria-label="Dismiss error"
                          className="shrink-0 text-rose-400 hover:text-rose-700"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className={cn(
                        "w-full min-h-12 mt-1 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wider",
                        "inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20",
                        "hover:bg-emerald-700 active:scale-[0.98] transition-all",
                        "disabled:bg-slate-100 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed",
                        FOCUS,
                      )}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2
                            size={16}
                            className="animate-spin"
                            aria-hidden
                          />
                          <span>Sending…</span>
                        </>
                      ) : (
                        <>
                          <Send size={14} aria-hidden />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                <div className="mt-6 pt-5 border-t border-slate-100">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Other ways to reach us
                  </p>
                  <a
                    href="mailto:support@dozamedic.com"
                    className={cn(
                      "flex items-center gap-3 min-h-11 rounded-xl px-3 -mx-3 hover:bg-slate-50 transition-colors",
                      FOCUS,
                    )}
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                      <Mail size={15} className="text-slate-700" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        support@dozamedic.com
                      </p>
                      <p className="text-[10px] text-slate-500 font-medium">
                        For urgent issues, email us directly
                      </p>
                    </div>
                    <ArrowRight
                      size={14}
                      className="text-slate-400 shrink-0"
                      aria-hidden
                    />
                  </a>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
