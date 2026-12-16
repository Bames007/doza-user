// app/dashboard/components/subcomponents/socialchallenges/CreateChallengeModal.tsx
import { useEffect, useState, useRef } from "react";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  X,
  Loader2,
  Calendar,
  Globe,
  Layers,
  ChevronDown,
  Check,
  Footprints,
  Bike,
  Dumbbell,
  Waves,
  Trophy,
  Target,
  MedalIcon,
  Share2,
  Camera,
} from "lucide-react";
import { cn } from "@/app/utils/utils";
import { bebasNeue } from "@/app/constants";
import { challengeSchema } from "@/app/types/schemas";
import { activityOptions } from "@/app/types/challengeConstant";
import { getChallengeImage } from "./challengeImages";
import { ApiError } from "@/app/utils/client-auth";
import { CustomExerciseRecorder } from "./workout/pose/CustomExerciseRecorder";
import type { CustomExerciseConfig } from "./workout/pose/templateMatch";

type FormValues = z.infer<typeof challengeSchema>;

// Extended payload sent to the parent (and on to POST /api/challenges).
// The extra `exerciseConfig` field is optional — only present when the
// user picked "other" as activity and recorded a reference movement.
export type CreateChallengeSubmitData = FormValues & {
  exerciseConfig?: CustomExerciseConfig | null;
};

const getActivityIcon = (value: string) => {
  const props = {
    className:
      "w-4 h-4 text-emerald-500 transition-transform group-hover:scale-110",
  };
  switch (value) {
    case "running":
    case "jogging":
    case "walking":
      return <Footprints {...props} />;
    case "cycling":
      return <Bike {...props} />;
    case "pushups":
    case "sitps":
    case "situps":
    case "squats":
    case "pullups":
      return <Dumbbell {...props} />;
    case "swimming":
      return <Waves {...props} />;
    default:
      return <MedalIcon {...props} />;
  }
};

export function CreateChallengeModal({
  onClose,
  onSubmit,
  onShareCreated,
}: {
  onClose: () => void;
  onSubmit: (
    data: CreateChallengeSubmitData,
  ) => Promise<{ id: string; [key: string]: any } | null>;
  onShareCreated?: (created: { id: string; [key: string]: any }) => void;
}) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(challengeSchema) as any,
    defaultValues: {
      isPublic: true,
      startDate: new Date().toISOString().split("T")[0],
      endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
      targetValue: 0,
      activity: "",
      description: "",
      name: "",
      imageUrl: "",
      targetUnit: "",
      invitedEmails: "",
    },
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dailyLockUntil, setDailyLockUntil] = useState<number | null>(null);
  const [shareAfterCreate, setShareAfterCreate] = useState(true);

  // Custom exercise recording (only shown when activity === "other")
  const [customExercise, setCustomExercise] =
    useState<CustomExerciseConfig | null>(null);
  const [recorderOpen, setRecorderOpen] = useState(false);

  useEffect(() => {
    if (!dailyLockUntil) return;
    const remaining = dailyLockUntil - Date.now();
    if (remaining <= 0) {
      setDailyLockUntil(null);
      return;
    }
    const t = setTimeout(() => setDailyLockUntil(null), remaining);
    return () => clearTimeout(t);
  }, [dailyLockUntil]);

  const watchActivity = watch("activity");
  const watchName = watch("name");
  const watchDescription = watch("description");
  const watchImageUrl = watch("imageUrl");

  useEffect(() => {
    const activeOption = activityOptions.find((a) => a.value === watchActivity);
    if (activeOption) {
      setValue("targetUnit", (activeOption as any).unit || "pts");
    }
    // Clear any recorded custom exercise if the user switches away from "other"
    if (watchActivity !== "other" && customExercise) {
      setCustomExercise(null);
    }
  }, [watchActivity, setValue, customExercise]);

  const imageUrlError =
    errors.imageUrl?.message ||
    (watchImageUrl &&
    watchImageUrl.trim() &&
    !/^https?:\/\//i.test(watchImageUrl.trim())
      ? "URL must start with http:// or https://"
      : undefined);

  const handleFormSubmit = async (data: FormValues) => {
    setSubmitError(null);
    try {
      const payload: CreateChallengeSubmitData = customExercise
        ? { ...data, exerciseConfig: customExercise }
        : data;

      const created = await onSubmit(payload);
      if (created?.id) {
        if (shareAfterCreate) onShareCreated?.(created);
        onClose();
      } else {
        setSubmitError(
          "Challenge was created but couldn't be refreshed. Please reload.",
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_REQUIRED") return;

      if (err instanceof ApiError && err.code === "DAILY_LIMIT") {
        const nextAllowedAt =
          typeof err.meta?.nextAllowedAt === "number"
            ? (err.meta.nextAllowedAt as number)
            : null;
        if (nextAllowedAt) setDailyLockUntil(nextAllowedAt);
        setSubmitError(
          nextAllowedAt
            ? `You can only create one challenge per day. Try again after ${new Date(
                nextAllowedAt,
              ).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}.`
            : err.message,
        );
        return;
      }

      if (err instanceof ApiError && err.code === "ACTIVE_LIMIT") {
        setSubmitError(err.message);
        return;
      }

      setSubmitError(
        err instanceof Error
          ? err.message
          : "Couldn't create the challenge. Please try again.",
      );
    }
  };

  const previewImage = getChallengeImage({
    imageUrl: watchImageUrl,
    activity: watchActivity,
  });

  const activityLabel =
    activityOptions.find((a) => a.value === watchActivity)?.label ||
    "Your Challenge";

  const showCustomRecorder = watchActivity === "other";

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-end sm:items-center justify-center z-50 sm:p-6"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: "10%", scale: 0.98, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: "10%", scale: 0.98, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="bg-white rounded-t-[28px] sm:rounded-[32px] max-w-xl w-full max-h-[94dvh] sm:max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="sm:hidden flex justify-center pt-3 shrink-0"
            aria-hidden
          >
            <div className="w-10 h-1 rounded-full bg-slate-300" />
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="relative aspect-[16/9] overflow-hidden bg-slate-900">
              <img
                src={previewImage}
                alt="Preview"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

              <button
                onClick={onClose}
                aria-label="Close"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 backdrop-blur-md shadow-lg flex items-center justify-center text-slate-700 hover:bg-white active:scale-95 transition-all"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="absolute top-3 left-3">
                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-white px-2.5 py-1 rounded-full shadow-md backdrop-blur-md inline-flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> New Challenge
                </span>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 space-y-1">
                <h2
                  className={cn(
                    "text-2xl sm:text-3xl text-white tracking-tight leading-tight line-clamp-1",
                    bebasNeue.className,
                  )}
                >
                  {watchName || "Name your challenge…"}
                </h2>
                <p className="text-[11px] sm:text-xs text-white/80 font-medium line-clamp-1">
                  {watchDescription || activityLabel}
                </p>
              </div>
            </div>

            <form
              id="create-challenge-form"
              onSubmit={handleSubmit(handleFormSubmit)}
              className="p-4 sm:p-7 space-y-4 sm:space-y-5"
            >
              <InputField label="Challenge Name" error={errors.name?.message}>
                <input
                  {...register("name")}
                  className="w-full px-4 py-3 text-base sm:text-sm bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs"
                  placeholder="e.g., 7-Day Morning Run Challenge"
                />
              </InputField>

              <InputField
                label="Description & Rules"
                error={errors.description?.message}
              >
                <textarea
                  {...register("description")}
                  rows={3}
                  className="w-full px-4 py-3 text-base sm:text-sm bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none font-medium text-slate-900 placeholder:text-slate-400 resize-none shadow-2xs"
                  placeholder="What's this challenge about and what are the rules?"
                />
              </InputField>

              <InputField
                label="Activity Type"
                error={errors.activity?.message}
              >
                <CustomDropdownSelect
                  value={watchActivity}
                  onChange={(val: string) =>
                    setValue("activity", val, { shouldValidate: true })
                  }
                  options={[
                    { value: "", label: "Select Activity" },
                    ...activityOptions.map((a) => ({
                      value: a.value,
                      label: a.label,
                    })),
                  ]}
                  icon={<Layers className="w-4 h-4 text-emerald-500" />}
                />
              </InputField>

              {/* ── Custom exercise recorder (only for activity === "other") ── */}
              {showCustomRecorder && (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200/60 rounded-2xl shadow-2xs">
                  {customExercise ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-white rounded-xl border border-emerald-200/60 shadow-xs flex items-center justify-center shrink-0">
                          <Camera className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-slate-800 leading-tight">
                            Movement recorded
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium mt-0.5">
                            {customExercise.keyframes.length} keyframes ·{" "}
                            {customExercise.label}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomExercise(null);
                          setRecorderOpen(true);
                        }}
                        className="text-[11px] font-black uppercase tracking-wider text-emerald-600 shrink-0"
                      >
                        Re-record
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRecorderOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider active:scale-95 transition-all"
                    >
                      <Camera className="w-4 h-4" /> Record your movement (2
                      reps)
                    </button>
                  )}
                  <p className="text-[10px] text-slate-500 font-medium mt-2 leading-snug">
                    Other users will see an animated pose guide for this
                    movement so they know how to perform it.
                  </p>
                </div>
              )}

              <InputField
                label="Target Goal"
                error={errors.targetValue?.message}
              >
                <div className="flex gap-2.5">
                  <div className="relative flex-1 flex items-center">
                    <Target className="w-4 h-4 absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="number"
                      step="0.1"
                      {...register("targetValue", {
                        setValueAs: (v) =>
                          v === "" || v === null ? 0 : Number(v),
                      })}
                      className="w-full pl-10 pr-4 py-3 text-base sm:text-sm bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none font-bold text-slate-900 shadow-2xs"
                      placeholder="0.0"
                    />
                  </div>
                  <input
                    {...register("targetUnit")}
                    className="w-20 px-2 py-3 text-center text-xs border border-slate-200/80 rounded-2xl bg-slate-100/70 font-bold text-slate-500 uppercase tracking-wider select-none outline-none shadow-2xs"
                    readOnly
                  />
                </div>
              </InputField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InputField
                  label="Start Date"
                  error={errors.startDate?.message}
                >
                  <div className="relative flex items-center">
                    <Calendar className="w-4 h-4 absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="date"
                      {...register("startDate")}
                      className="w-full pl-10 pr-4 py-3 text-base sm:text-sm bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none font-semibold text-slate-700 shadow-2xs"
                    />
                  </div>
                </InputField>
                <InputField label="End Date" error={errors.endDate?.message}>
                  <div className="relative flex items-center">
                    <Calendar className="w-4 h-4 absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="date"
                      {...register("endDate")}
                      className="w-full pl-10 pr-4 py-3 text-base sm:text-sm bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none font-semibold text-slate-700 shadow-2xs"
                    />
                  </div>
                </InputField>
              </div>

              <InputField
                label="Custom Cover Image (optional)"
                error={imageUrlError}
              >
                <input
                  {...register("imageUrl", {
                    validate: (v) =>
                      !v ||
                      v.trim() === "" ||
                      /^https?:\/\//i.test(v.trim()) ||
                      "Use a full URL starting with http(s)://",
                  })}
                  className={cn(
                    "w-full px-4 py-3 text-base sm:text-sm bg-slate-50/80 border rounded-2xl focus:bg-white focus:ring-4 transition-all outline-none font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs",
                    imageUrlError
                      ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/10"
                      : "border-slate-200/80 focus:border-emerald-500 focus:ring-emerald-500/10",
                  )}
                  placeholder="https://example.com/cover.jpg (leave blank to auto-use activity image)"
                />
              </InputField>

              <div className="p-4 bg-slate-50/80 border border-slate-200/60 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-white rounded-xl border border-slate-200/60 shadow-xs flex items-center justify-center text-slate-500 shrink-0">
                    <Globe className="w-5 h-5 text-emerald-500" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-800 leading-tight">
                      Public Challenge
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium mt-0.5">
                      Anyone on Doza can discover and join
                    </span>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    {...register("isPublic")}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500 shadow-inner" />
                </label>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200/60 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-white rounded-xl border border-emerald-200/60 shadow-xs flex items-center justify-center shrink-0">
                    <Share2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-800 leading-tight">
                      Share after creating
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium mt-0.5">
                      Open the share sheet once your challenge is live
                    </span>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={shareAfterCreate}
                    onChange={(e) => setShareAfterCreate(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500 shadow-inner" />
                </label>
              </div>
            </form>
          </div>

          <div className="shrink-0 px-4 sm:px-7 py-3 sm:py-4 bg-white/95 backdrop-blur-md border-t border-slate-100 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4">
            {submitError && (
              <div
                role="alert"
                className="mb-2.5 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 flex items-start gap-2"
              >
                <span className="flex-1">{submitError}</span>
                <button
                  type="button"
                  onClick={() => setSubmitError(null)}
                  className="text-rose-400 hover:text-rose-600 shrink-0"
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-12 text-xs font-black uppercase tracking-wider text-slate-500 hover:text-slate-800 rounded-2xl bg-slate-100 hover:bg-slate-200/60 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-challenge-form"
                disabled={isSubmitting || !!dailyLockUntil}
                className="flex-[2] flex items-center justify-center gap-2 min-h-12 px-6 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 active:scale-[0.98]"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : dailyLockUntil ? (
                  "Locked — Try Later"
                ) : (
                  "Create Challenge"
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Recorder renders as a sibling of the modal so its clicks
          never bubble up to the modal's onClose overlay. z-[60] on
          the recorder keeps it above the modal's z-50. */}
      {recorderOpen && (
        <CustomExerciseRecorder
          label={watchName || "Custom Exercise"}
          onComplete={(config) => {
            setCustomExercise(config);
            setRecorderOpen(false);
          }}
          onCancel={() => setRecorderOpen(false)}
        />
      )}
    </>
  );
}

function CustomDropdownSelect({ value, onChange, options, icon }: any) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o: any) => o.value === value);
  const displayLabel = selectedOption?.label || "Select Activity";
  const displayIcon = value ? getActivityIcon(value) : icon;

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <div className="relative w-full" ref={dropdownRef}>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "relative flex items-center gap-3 px-3.5 py-3 bg-slate-50/80 border rounded-2xl transition-all duration-300 cursor-pointer shadow-2xs group",
          isOpen
            ? "bg-white border-emerald-500 ring-4 ring-emerald-500/10 shadow-md"
            : "border-slate-200/80 hover:bg-white hover:border-slate-300",
        )}
      >
        <div className="w-8 h-8 bg-white rounded-xl border border-slate-200/60 shadow-xs flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:border-emerald-500/30 transition-all">
          {displayIcon}
        </div>
        <span className="flex-1 text-sm font-semibold text-slate-900 truncate">
          {displayLabel}
        </span>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-slate-400 group-hover:text-slate-700 transition-transform duration-300 shrink-0",
            isOpen && "rotate-180 text-emerald-600",
          )}
        />
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="absolute left-0 right-0 top-full mt-2 bg-white/95 backdrop-blur-2xl border border-slate-200/80 rounded-2xl shadow-2xl p-2 z-50 max-h-56 overflow-y-auto"
          >
            <div className="space-y-1">
              {options.map((opt: any) => {
                const isSelected = opt.value === value;
                const optIcon = opt.value ? getActivityIcon(opt.value) : icon;
                return (
                  <div
                    key={opt.value}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all duration-200",
                      isSelected
                        ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20"
                        : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-900",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-emerald-100/60 text-emerald-700",
                        )}
                      >
                        {optIcon}
                      </div>
                      <span className="truncate">{opt.label}</span>
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-white shrink-0 ml-2" />
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function InputField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col w-full">
      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
        {label}
      </label>
      {children}
      {error && (
        <p className="text-rose-500 text-[11px] font-semibold mt-1.5 flex items-center gap-1.5 ml-1">
          <span className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
          {error}
        </p>
      )}
    </div>
  );
}
