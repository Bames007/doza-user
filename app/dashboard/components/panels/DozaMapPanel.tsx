// app/dashboard/panels/DozaMapPanel.tsx
"use client";

import { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import {
  Loader2,
  Search,
  Phone,
  MapPin,
  Clock,
  Maximize2,
  Minimize2,
  HelpCircle,
  Stethoscope,
  Pill,
  FlaskConical,
  Navigation,
  AlertCircle,
  ChevronUp,
  ChevronDown,
  X,
  AlertTriangle,
  Star,
  Calendar,
  ShoppingCart,
  Beaker,
  Check,
  Truck,
  Store,
} from "lucide-react";
import { cn } from "@/app/utils/utils";
import { useUserLocation } from "../../hooks/useUserLocation";
import { useCenterSearch } from "../../hooks/useCenterSearch";
import { poppins } from "@/app/constants";
import { useDashboard } from "../../DashboardContext";
import { useUser } from "../../hooks/useProfile";
import {
  useBookableSlots,
  useCenterAppointmentsTaken,
} from "../../hooks/useBookableSlots";
import { mutate } from "swr";
import { usePharmacyCart } from "../../hooks/usePharmacyCart";
import { PharmacyCartSheet } from "../ui/PharmacyCartSheet";
import { ShoppingBag } from "lucide-react"; // add to existing lucide import
import DatePicker from "@/app/components/CustomDatePicker";

// ─── sessionStorage helpers ─────────────────────────────
function ssGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function ssSet(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, value);
  } catch {}
}
function ssRemove(key: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(key);
  } catch {}
}

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2";

// ---------- Types ----------
interface SearchResult {
  centerId: string;
  centerName: string;
  centerType: string;
  location: { lat: number; lng: number };
  address: string | null;
  phone: string | null;
  email: string | null;
  website?: string | null;
  logo?: string | null;
  operatingHours: { days: string[]; opening: string; closing: string } | null;
  distance: number;
  matches: MatchItem[];
  isBeyondRange?: boolean;
  ratings?: {
    average: number;
    count: number;
    comments: Array<{
      userId: string;
      userName: string;
      rating: number;
      comment: string;
      timestamp: number;
    }>;
  } | null;
}

interface MatchItem {
  id: string;
  name: string;
  price: number;
  description: string;
  type: string;
  unit?: string;
  prescriptionRequired?: boolean;
}

// ---------- Constants ----------
const DEFAULT_CENTER = { lat: 6.5244, lng: 3.3792 };
const RETAIL_MARKUP_PERCENT = 15;
const BIG_RADIUS = 99999;
const VALID_DISTANCES = [5, 10, 20, 50, 100, 200, 500];

const searchTabs = [
  {
    id: "service",
    label: "Checkups",
    fullLabel: "Checkups & Care",
    icon: Stethoscope,
  },
  { id: "drug", label: "Medicines", fullLabel: "Medicines", icon: Pill },
  {
    id: "test",
    label: "Lab Tests",
    fullLabel: "Lab Tests",
    icon: FlaskConical,
  },
] as const;

type SearchType = (typeof searchTabs)[number]["id"];

const helpSlides = [
  {
    icon: <Search className="w-6 h-6" />,
    title: "1. Search for care",
    description:
      "Type any drug name, medical checkup, or lab test you need. We'll search local inventories automatically.",
  },
  {
    icon: <Navigation className="w-6 h-6" />,
    title: "2. Set your distance",
    description:
      "Choose how far you are willing to travel. We rank options by proximity to save you a long journey.",
  },
  {
    icon: <Clock className="w-6 h-6" />,
    title: "3. Check availability",
    description:
      "See verified pricing, check if the clinic is open right now, and phone them directly before leaving home.",
  },
];

// ---------- Helpers ----------
function getStatusLabel(hours?: any): { label: string; classes: string } {
  if (!hours?.opening || !hours?.closing || !hours?.days) {
    return {
      label: "Hours Unverified",
      classes: "bg-emerald-50 text-emerald-700 border border-emerald-100",
    };
  }
  const now = new Date();
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  if (!hours.days.includes(days[now.getDay()])) {
    return {
      label: "Closed Today",
      classes: "bg-rose-50 text-rose-700 border border-rose-200",
    };
  }
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [oH, oM] = hours.opening.split(":").map(Number);
  const [cH, cM] = hours.closing.split(":").map(Number);
  const isOpen =
    currentMinutes >= oH * 60 + oM && currentMinutes <= cH * 60 + cM;
  return isOpen
    ? {
        label: "Open Now",
        classes: "bg-emerald-50 text-emerald-700 border border-emerald-200",
      }
    : {
        label: "Closed",
        classes: "bg-rose-50 text-rose-700 border border-rose-200",
      };
}

// ═════════════════════════════════════════════════════════════
//  LEAFLET MAP INTEGRATION
// ═════════════════════════════════════════════════════════════

function makePinIcon(color: string, size: number = 32): L.DivIcon {
  const height = Math.round(size * 1.25);
  return L.divIcon({
    className: "",
    iconSize: [size, height],
    iconAnchor: [size / 2, height],
    popupAnchor: [0, -height + 4],
    html: `
      <svg width="${size}" height="${height}" viewBox="0 0 32 40"
        xmlns="http://www.w3.org/2000/svg"
        style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3));">
        <path d="M16 1C7.7 1 1 7.7 1 16c0 9.5 15 23 15 23s15-13.5 15-23c0-8.3-6.7-15-15-15z"
          fill="${color}" stroke="#ffffff" stroke-width="2"/>
        <circle cx="16" cy="15" r="5" fill="#ffffff"/>
      </svg>`,
  });
}

const markerIcons = {
  within: makePinIcon("#10b981", 32),
  withinActive: makePinIcon("#047857", 40),
  beyond: makePinIcon("#f59e0b", 32),
  beyondActive: makePinIcon("#b45309", 40),
};

/** Pans the map when `center` changes (mirrors Google Maps' reactive `center` prop). */
function RecenterMap({
  center,
}: {
  center: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    const current = map.getCenter();
    const delta =
      Math.abs(current.lat - center.lat) + Math.abs(current.lng - center.lng);
    if (delta > 0.0005) {
      map.flyTo([center.lat, center.lng], Math.max(map.getZoom(), 14), {
        duration: 0.6,
        easeLinearity: 0.25,
      });
    }
  }, [center, map]);
  return null;
}

/** Re-measures the map when the container resizes (sidebar / fullscreen). */
function MapResizer() {
  const map = useMap();
  useEffect(() => {
    const t1 = setTimeout(() => map.invalidateSize(), 100);
    const t2 = setTimeout(() => map.invalidateSize(), 400);
    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", onResize);
    };
  }, [map]);
  return null;
}

/** Styles to reset Leaflet's default popup chrome so our custom card fills it. */
function PopupStyleOverrides() {
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `
          .doza-leaflet-popup .leaflet-popup-content-wrapper {
            padding: 0;
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 20px 30px -12px rgba(6, 78, 59, 0.25);
            border: 1px solid #d1fae5;
          }
          .doza-leaflet-popup .leaflet-popup-content {
            margin: 0;
            width: auto !important;
            min-width: 0;
            line-height: 1.4;
          }
          .doza-leaflet-popup .leaflet-popup-tip {
            background: #ffffff;
            box-shadow: none;
          }
        `,
      }}
    />
  );
}

// ═════════════════════════════════════════════════════════════
//  SEARCH INPUT (unchanged)
// ═════════════════════════════════════════════════════════════
const SearchInput = memo(function SearchInput({
  initialValue,
  onDebouncedChange,
  placeholder,
  isLoading,
}: {
  initialValue: string;
  onDebouncedChange: (v: string) => void;
  placeholder: string;
  isLoading: boolean;
}) {
  const [localValue, setLocalValue] = useState(initialValue);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastSyncedRef = useRef(initialValue);

  useEffect(() => {
    if (initialValue !== lastSyncedRef.current) {
      lastSyncedRef.current = initialValue;
      setLocalValue(initialValue);
    }
  }, [initialValue]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setLocalValue(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      lastSyncedRef.current = v;
      onDebouncedChange(v);
    }, 250);
  };

  const handleClear = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setLocalValue("");
    lastSyncedRef.current = "";
    onDebouncedChange("");
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none">
        {isLoading ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <Search className="w-5 h-5" />
        )}
      </div>
      <input
        ref={inputRef}
        type="text"
        value={localValue}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        className="w-full h-12 md:h-14 pl-12 pr-12 bg-emerald-50/50 border-2 border-emerald-100 rounded-xl md:rounded-2xl focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 text-emerald-900 font-medium text-base sm:text-sm md:text-base transition-colors outline-none placeholder:text-emerald-700/40"
      />
      {localValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className={cn(
            "absolute right-2 top-1/2 -translate-y-1/2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-100 transition-colors",
            FOCUS,
          )}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
});

// ---------- Skeletons ----------
function SkeletonResultCard() {
  return (
    <div className="p-4 rounded-2xl border border-emerald-100 bg-white space-y-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-100 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-2/3 bg-emerald-200 rounded-md" />
          <div className="h-2.5 w-1/3 bg-emerald-100 rounded-md" />
        </div>
      </div>
      <div className="h-px bg-emerald-50" />
      <div className="flex justify-between items-center">
        <div className="h-3 w-16 bg-emerald-100 rounded-md" />
        <div className="h-4 w-20 bg-emerald-200 rounded-md" />
      </div>
    </div>
  );
}
function SkeletonSidebar() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <SkeletonResultCard key={i} />
      ))}
    </div>
  );
}
function SkeletonMap() {
  return (
    <div className="w-full h-full bg-emerald-50 flex items-center justify-center p-6 text-center">
      <div className="space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs font-semibold text-emerald-700 tracking-wide uppercase">
          Mapping Health Centers…
        </p>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═════════════════════════════════════════════════════════════
const DozaMapPanel = memo(function DozaMapPanel() {
  const { location: userLocation, loading: locationLoading } =
    useUserLocation();
  const { setActivePanel } = useDashboard();
  const { user } = useUser();

  const cart = usePharmacyCart();
  const [cartOpen, setCartOpen] = useState(false);

  // ─── Persisted state (unchanged) ──────────────────
  const [searchQuery, setSearchQuery] = useState<string>(
    () => ssGet("dmap:searchQuery") || "",
  );
  useEffect(() => {
    if (searchQuery) ssSet("dmap:searchQuery", searchQuery);
    else ssRemove("dmap:searchQuery");
  }, [searchQuery]);

  const [searchType, setSearchType] = useState<SearchType>(() => {
    const v = ssGet("dmap:searchType");
    if (v === "service" || v === "drug" || v === "test") return v;
    return "service";
  });
  useEffect(() => {
    ssSet("dmap:searchType", searchType);
  }, [searchType]);

  const [maxDistance, setMaxDistance] = useState<number>(() => {
    const v = ssGet("dmap:maxDistance");
    const n = v ? Number(v) : NaN;
    return VALID_DISTANCES.includes(n) ? n : 50;
  });
  useEffect(() => {
    ssSet("dmap:maxDistance", String(maxDistance));
  }, [maxDistance]);

  const [showOpenNow, setShowOpenNow] = useState<boolean>(
    () => ssGet("dmap:showOpenNow") === "true",
  );
  useEffect(() => {
    ssSet("dmap:showOpenNow", String(showOpenNow));
  }, [showOpenNow]);

  const [showBeyondRange, setShowBeyondRange] = useState<boolean>(
    () => ssGet("dmap:showBeyondRange") === "true",
  );
  useEffect(() => {
    ssSet("dmap:showBeyondRange", String(showBeyondRange));
  }, [showBeyondRange]);

  const [isSidebarExpanded, setIsSidebarExpanded] = useState<boolean>(
    () => ssGet("dmap:isSidebarExpanded") !== "false",
  );
  useEffect(() => {
    ssSet("dmap:isSidebarExpanded", String(isSidebarExpanded));
  }, [isSidebarExpanded]);

  const [isFullscreenMap, setIsFullscreenMap] = useState<boolean>(
    () => ssGet("dmap:isFullscreenMap") === "true",
  );
  useEffect(() => {
    ssSet("dmap:isFullscreenMap", String(isFullscreenMap));
  }, [isFullscreenMap]);

  // ─── Handoff consumer (unchanged) ─────────────────
  useEffect(() => {
    const consumeHandoff = () => {
      const raw = sessionStorage.getItem("doza_map_handoff_v1");
      if (!raw) return;
      try {
        const { q, type, ts } = JSON.parse(raw);
        if (Date.now() - ts > 60_000) {
          sessionStorage.removeItem("doza_map_handoff_v1");
          return;
        }
        if (q) setSearchQuery(q);
        if (type === "service" || type === "drug" || type === "test")
          setSearchType(type);
        sessionStorage.removeItem("doza_map_handoff_v1");
      } catch {
        sessionStorage.removeItem("doza_map_handoff_v1");
      }
    };
    consumeHandoff();
    window.addEventListener("doza-map-handoff", consumeHandoff);
    return () => window.removeEventListener("doza-map-handoff", consumeHandoff);
  }, []);

  // ─── Scroll restoration (unchanged) ───────────────
  const scrollRestoredRef = useRef(false);
  useEffect(() => {
    const el =
      (document.getElementById("dashboard-scroll") as HTMLElement | null) ||
      (document.querySelector("main") as HTMLElement | null);
    if (!el) return;
    if (!scrollRestoredRef.current) {
      const saved = ssGet("dmap:scroll");
      el.scrollTo({ top: saved ? Number(saved) : 0, behavior: "instant" });
      scrollRestoredRef.current = true;
    }
    const onScroll = () => ssSet("dmap:scroll", String(el.scrollTop));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // ─── Location debounce ────────────────────────────
  const [debouncedLocation, setDebouncedLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(() => userLocation || null);
  const locationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (userLocation) {
      if (locationTimeoutRef.current) clearTimeout(locationTimeoutRef.current);
      if (!debouncedLocation) {
        setDebouncedLocation(userLocation);
        return;
      }
      locationTimeoutRef.current = setTimeout(() => {
        if (
          getDistance(
            debouncedLocation.lat,
            debouncedLocation.lng,
            userLocation.lat,
            userLocation.lng,
          ) > 0.5
        ) {
          setDebouncedLocation(userLocation);
        }
      }, 500);
      return () => {
        if (locationTimeoutRef.current)
          clearTimeout(locationTimeoutRef.current);
      };
    } else if (!locationLoading) {
      setDebouncedLocation(DEFAULT_CENTER);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation, locationLoading]);

  function getDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const toRad = (val: number) => (val * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ─── Ephemeral state ──────────────────────────────
  const [mapCenter, setMapCenter] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<SearchResult | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [helpSlide, setHelpSlide] = useState(0);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const distanceDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (
        distanceDropdownRef.current &&
        !distanceDropdownRef.current.contains(event.target as Node)
      ) {
        setDistanceOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // ─── Action Modal State (unchanged) ───────────────
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedCenterForAction, setSelectedCenterForAction] =
    useState<SearchResult | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [actionDate, setActionDate] = useState("");
  const [actionTime, setActionTime] = useState("");
  const [actionNotes, setActionNotes] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<
    "pickup" | "delivery"
  >("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  // ─── Data ─────────────────────────────────────────
  const { results, isLoading, error } = useCenterSearch(
    searchQuery,
    searchType,
    BIG_RADIUS,
    debouncedLocation,
  );

  const { withinRange, beyondRange } = useMemo(() => {
    const within: SearchResult[] = [];
    const beyond: SearchResult[] = [];
    (results || []).forEach((result: SearchResult) => {
      if (result.distance <= maxDistance) within.push(result);
      else beyond.push({ ...result, isBeyondRange: true });
    });
    return { withinRange: within, beyondRange: beyond };
  }, [results, maxDistance]);

  const filteredResults = useMemo(() => {
    let res = [...withinRange];
    if (showBeyondRange) res = [...res, ...beyondRange];
    if (showOpenNow) {
      res = res.filter(
        (r) => getStatusLabel(r.operatingHours).label === "Open Now",
      );
    }
    return res.sort((a, b) => a.distance - b.distance);
  }, [withinRange, beyondRange, showOpenNow, showBeyondRange]);

  useEffect(() => {
    if (debouncedLocation) setMapCenter(debouncedLocation);
    else if (!locationLoading) setMapCenter(DEFAULT_CENTER);
  }, [debouncedLocation, locationLoading]);

  const handleDebouncedQueryChange = useCallback(
    (v: string) => setSearchQuery(v),
    [],
  );

  // ─── Leaflet selection management (race-safe) ─────
  const selectedIdRef = useRef<string | null>(null);

  const handleSelect = useCallback((result: SearchResult, panTo = false) => {
    selectedIdRef.current = result.centerId;
    setSelectedPlace(result);
    if (panTo) setMapCenter(result.location);
    if (window.innerWidth < 768) setIsSidebarExpanded(false);
  }, []);

  const handlePopupRemove = useCallback((centerId: string) => {
    // Only clear when the removed popup is still the currently selected one.
    // This avoids race conditions when switching markers rapidly.
    if (selectedIdRef.current === centerId) {
      selectedIdRef.current = null;
      setSelectedPlace(null);
    }
  }, []);

  // ─── Actions (unchanged) ──────────────────────────
  const handleAction = (
    center: SearchResult,
    match?: MatchItem,
    mode: "now" | "cart" = "now",
  ) => {
    const selected = match || center.matches?.[0] || null;

    if (mode === "cart" && selected) {
      cart.add(
        {
          centerId: center.centerId,
          centerName: center.centerName,
          centerAddress: center.address || "",
          centerLocation: center.location,
        },
        {
          id: selected.id,
          name: selected.name,
          price: Math.round(selected.price * (1 + RETAIL_MARKUP_PERCENT / 100)),
          unit: selected.unit,
        },
      );
      setCartOpen(true);
      return;
    }

    // existing "now" path (unchanged)
    setSelectedCenterForAction(center);
    setSelectedMatch(selected);
    const now = new Date();
    now.setHours(now.getHours() + 1);
    const roundedMinutes = Math.ceil(now.getMinutes() / 30) * 30;
    now.setMinutes(roundedMinutes);
    setActionDate(now.toISOString().split("T")[0]);
    setActionTime("");
    setActionNotes("");
    setActionError("");
    setFulfillmentMethod("pickup");
    setDeliveryAddress("");
    setShowActionModal(true);
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setActionError("You must be logged in to perform this action.");
      return;
    }
    if (!selectedCenterForAction) return;

    const actionType = searchType;
    if (actionType === "service" && (!actionDate || !actionTime)) {
      setActionError("Please select a date and time for the appointment.");
      return;
    }
    if (
      actionType === "drug" &&
      fulfillmentMethod === "delivery" &&
      !deliveryAddress.trim()
    ) {
      setActionError("Please enter your delivery address.");
      return;
    }

    setActionSubmitting(true);
    setActionError("");

    try {
      if (actionType === "service") {
        const startTime = new Date(`${actionDate}T${actionTime}`).toISOString();
        const endTime = new Date(
          new Date(startTime).getTime() + 30 * 60_000,
        ).toISOString();

        const res = await fetch("/api/center-appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user-id": user.id },
          credentials: "include",
          body: JSON.stringify({
            type: "service",
            centerId: selectedCenterForAction.centerId,
            centerName: selectedCenterForAction.centerName,
            centerAddress: selectedCenterForAction.address ?? "",
            centerLocation: selectedCenterForAction.location ?? undefined,
            patientName: user.fullName || "User",
            patientPhone: user.profile?.phone || "",
            patientEmail: user.email || "",
            startTime,
            endTime,
            notes: actionNotes || "General consultation",
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          let msg = data.error || "Could not book appointment";
          const fieldErrors = data?.details?.fieldErrors as
            | Record<string, string[]>
            | undefined;
          if (fieldErrors) {
            const parts = Object.entries(fieldErrors)
              .filter(([, errs]) => Array.isArray(errs) && errs.length > 0)
              .map(([f, errs]) => `${f}: ${errs.join(", ")}`);
            if (parts.length) msg += ` — ${parts.join("; ")}`;
          }
          throw new Error(msg);
        }

        mutate("/api/center-appointments");
        window.dispatchEvent(new Event("doza-center-appointments-changed"));

        setShowActionModal(false);
        setSelectedCenterForAction(null);
        setSelectedMatch(null);
        alert(
          `Appointment booked at ${selectedCenterForAction.centerName}!\nA reminder was scheduled 30 minutes before.`,
        );
        return;
      }

      if (actionType === "drug") {
        const basePrice = selectedMatch?.price ?? 0;
        const retailPrice = Math.round(
          basePrice * (1 + RETAIL_MARKUP_PERCENT / 100),
        );

        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user-id": user.id },
          credentials: "include",
          body: JSON.stringify({
            centerId: selectedCenterForAction.centerId,
            centerName: selectedCenterForAction.centerName,
            centerAddress: selectedCenterForAction.address ?? "",
            centerLocation: selectedCenterForAction.location ?? undefined,
            items: selectedMatch
              ? [
                  {
                    id: selectedMatch.id,
                    name: selectedMatch.name,
                    price: retailPrice,
                    quantity: 1,
                    unit: selectedMatch.unit ?? undefined,
                  },
                ]
              : [],
            fulfillmentMethod,
            deliveryAddress:
              fulfillmentMethod === "delivery"
                ? deliveryAddress.trim()
                : undefined,
            notes: actionNotes || "",
            patientName: user.fullName || "User",
            patientPhone: user.profile?.phone || "",
            patientEmail: user.email || "",
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Could not place order");
        }

        mutate("/api/orders");
        mutate("/api/reminders");
        window.dispatchEvent(new Event("doza-orders-changed"));

        setShowActionModal(false);
        setSelectedCenterForAction(null);
        setSelectedMatch(null);
        alert(
          `Order placed at ${selectedCenterForAction.centerName}!\nReceipt #${data.data.receiptNumber}\nView it in your dashboard → Orders.`,
        );
        return;
      }

      // ── TEST REQUESTS → same endpoint as appointments, type "test" ──
      const res = await fetch("/api/center-appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": user.id },
        credentials: "include",
        body: JSON.stringify({
          type: "test",
          centerId: selectedCenterForAction.centerId,
          centerName: selectedCenterForAction.centerName,
          centerAddress: selectedCenterForAction.address ?? "",
          centerLocation: selectedCenterForAction.location ?? undefined,
          patientName: user.fullName || "User",
          patientPhone: user.profile?.phone || "",
          patientEmail: user.email || "",
          testName: selectedMatch?.name ?? null,
          notes: actionNotes || `Request for ${selectedMatch?.name}`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        let msg = data.error || "Could not send test request";
        const fieldErrors = data?.details?.fieldErrors as
          | Record<string, string[]>
          | undefined;
        if (fieldErrors) {
          const parts = Object.entries(fieldErrors)
            .filter(([, errs]) => Array.isArray(errs) && errs.length > 0)
            .map(([f, errs]) => `${f}: ${errs.join(", ")}`);
          if (parts.length) msg += ` — ${parts.join("; ")}`;
        }
        throw new Error(msg);
      }

      mutate("/api/center-appointments");
      mutate("/api/reminders");
      window.dispatchEvent(new Event("doza-center-appointments-changed"));

      setShowActionModal(false);
      setSelectedCenterForAction(null);
      setSelectedMatch(null);
      alert(
        `Test request sent to ${selectedCenterForAction.centerName}!\nView it in your dashboard → Appointments.`,
      );
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || "Network error. Please try again.");
    } finally {
      setActionSubmitting(false);
    }
  };

  const closeActionModal = () => {
    setShowActionModal(false);
    setSelectedCenterForAction(null);
    setSelectedMatch(null);
    setActionError("");
  };

  const isColdStart =
    (!debouncedLocation || isLoading) && filteredResults.length === 0;
  const actionLabel =
    searchType === "service"
      ? "Book Appointment"
      : searchType === "drug"
        ? "Order Now"
        : "Request Test";

  // ─── Render ───────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={cn(
        "min-h-screen flex flex-col bg-[#F8FAFC] antialiased",
        poppins.className,
      )}
    >
      {/* HEADER */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 lg:pt-4 pb-3">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight">
              Medical Locator
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-lg">
              Search checkups, medicines, and lab tests at health centers near
              you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setHelpSlide(0);
              setShowHelp(true);
            }}
            aria-label="Help"
            className={cn(
              "shrink-0 min-h-11 px-4 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-50 inline-flex items-center justify-center gap-2 transition-colors shadow-xs text-emerald-700",
              FOCUS,
            )}
          >
            <HelpCircle size={18} />
            <span className="text-xs font-bold uppercase tracking-wider">
              Help
            </span>
          </button>
        </div>
      </header>

      {/* SEARCH SECTION */}
      <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-3">
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-xs p-3 sm:p-4 space-y-2.5">
          <SearchInput
            initialValue={searchQuery}
            onDebouncedChange={handleDebouncedQueryChange}
            placeholder={
              searchType === "service"
                ? "Search checkups, consultations, surgeries…"
                : searchType === "drug"
                  ? "Search tablets, syrups, insulin generics…"
                  : "Search blood tests, scans, x-rays…"
            }
            isLoading={isLoading}
          />
          <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
            <div className="grid grid-cols-3 gap-1 bg-emerald-50 p-1 rounded-xl shrink-0 md:w-auto">
              {searchTabs.map((tab) => {
                const TabIcon = tab.icon;
                const isSelected = searchType === tab.id;
                const count =
                  isSelected && !isLoading ? filteredResults.length : 0;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSearchType(tab.id)}
                    className={cn(
                      "flex items-center justify-center gap-1.5 min-h-10 px-2 sm:px-3 rounded-lg text-xs font-semibold transition-colors",
                      isSelected
                        ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
                        : "text-emerald-700/80 hover:bg-white hover:text-emerald-800",
                      FOCUS,
                    )}
                  >
                    <TabIcon
                      className={cn(
                        "w-3.5 h-3.5 shrink-0",
                        isSelected ? "text-white" : "text-emerald-600",
                      )}
                    />
                    <span className="hidden sm:inline truncate">
                      {tab.fullLabel}
                    </span>
                    <span className="sm:hidden truncate">{tab.label}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          "ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full",
                          isSelected
                            ? "bg-white/25 text-white"
                            : "bg-emerald-100 text-emerald-800",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 md:ml-auto shrink-0">
              <div
                className="relative flex-1 md:flex-none"
                ref={distanceDropdownRef}
              >
                <button
                  type="button"
                  onClick={() => setDistanceOpen(!distanceOpen)}
                  aria-haspopup="listbox"
                  aria-expanded={distanceOpen}
                  className={cn(
                    "w-full md:w-auto min-h-10 flex items-center justify-center md:justify-start gap-2 px-3 rounded-xl border transition-colors",
                    distanceOpen
                      ? "bg-white border-emerald-500 ring-2 ring-emerald-500/15"
                      : "bg-white border-emerald-200 hover:border-emerald-300 hover:bg-emerald-50",
                    FOCUS,
                  )}
                >
                  <Navigation className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-semibold text-emerald-900 whitespace-nowrap">
                    {maxDistance} km
                  </span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 text-emerald-600 transition-transform shrink-0",
                      distanceOpen && "rotate-180",
                    )}
                  />
                </button>
                <AnimatePresence>
                  {distanceOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 6, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      role="listbox"
                      className="absolute left-0 top-full mt-2 w-48 bg-white border border-emerald-100 rounded-xl shadow-lg p-1.5 z-50 custom-emerald-scrollbar max-h-64 overflow-y-auto"
                    >
                      {VALID_DISTANCES.map((km) => {
                        const isSelected = km === maxDistance;
                        return (
                          <button
                            key={km}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setMaxDistance(km);
                              setDistanceOpen(false);
                            }}
                            className={cn(
                              "w-full min-h-10 flex items-center justify-between px-3 rounded-lg text-sm font-medium transition-colors",
                              isSelected
                                ? "bg-emerald-600 text-white"
                                : "text-emerald-800 hover:bg-emerald-50",
                              FOCUS,
                            )}
                          >
                            <span>Within {km} km</span>
                            {isSelected && (
                              <Check className="w-4 h-4 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                onClick={() => setShowOpenNow(!showOpenNow)}
                className={cn(
                  "min-h-10 px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap",
                  showOpenNow
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : "bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                  FOCUS,
                )}
              >
                Open Now
              </button>

              <button
                onClick={() => setShowBeyondRange(!showBeyondRange)}
                className={cn(
                  "min-h-10 px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap",
                  showBeyondRange
                    ? "bg-amber-600 border-amber-600 text-white"
                    : "bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                  FOCUS,
                )}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Beyond</span>
                <span>{maxDistance}km</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MAP + RESULTS */}
      <main className="flex-1 flex flex-col md:flex-row gap-3 sm:gap-4 px-4 sm:px-6 lg:px-8 pb-4 max-w-7xl w-full mx-auto min-h-0 overflow-hidden relative">
        <aside
          className={cn(
            "bg-white rounded-2xl border border-emerald-100 shadow-xs transition-all duration-300 z-20 flex flex-col shrink-0 overflow-hidden",
            isFullscreenMap
              ? "hidden md:flex md:w-[380px]"
              : "w-full md:w-[380px]",
            isSidebarExpanded ? "h-[45vh] md:h-auto flex-1" : "h-14 md:h-auto",
          )}
        >
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 768)
                setIsSidebarExpanded(!isSidebarExpanded);
            }}
            className={cn(
              "px-4 py-3 border-b border-emerald-100 flex items-center justify-between text-left md:cursor-default min-h-14 bg-emerald-50/60",
              FOCUS,
            )}
          >
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-emerald-900 tracking-tight">
                Search results
              </h3>
              <p className="text-[11px] font-semibold text-emerald-700/70 mt-0.5">
                {isColdStart
                  ? "Searching…"
                  : `${filteredResults.length} ${filteredResults.length === 1 ? "result" : "results"}`}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="hidden sm:flex gap-1">
                {withinRange.length > 0 && (
                  <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                    {withinRange.length} nearby
                  </span>
                )}
                {showBeyondRange && beyondRange.length > 0 && (
                  <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    {beyondRange.length} beyond
                  </span>
                )}
              </div>
              <div className="md:hidden min-h-8 min-w-8 inline-flex items-center justify-center text-emerald-600">
                {isSidebarExpanded ? (
                  <ChevronDown size={18} />
                ) : (
                  <ChevronUp size={18} />
                )}
              </div>
            </div>
          </button>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-emerald-50/30 custom-emerald-scrollbar">
            {isColdStart ? (
              <SkeletonSidebar />
            ) : error ? (
              <div
                role="alert"
                className="p-4 text-center text-rose-800 text-xs font-semibold bg-rose-50 rounded-xl border border-rose-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Could not load search results. Please check your connection.
                </span>
              </div>
            ) : filteredResults.length === 0 ? (
              <EmptyState
                searchQuery={searchQuery}
                searchType={searchType}
                maxDistance={maxDistance}
                showBeyondRange={showBeyondRange}
              />
            ) : (
              filteredResults.map((result: SearchResult) => (
                <ResultCard
                  key={result.centerId}
                  result={result}
                  isActive={selectedPlace?.centerId === result.centerId}
                  maxDistance={maxDistance}
                  onClick={() => {
                    handleSelect(result, true);
                    setIsFullscreenMap(false);
                  }}
                  onAction={(match?: MatchItem) => handleAction(result, match)}
                  onAddToCart={(match?: MatchItem) =>
                    handleAction(result, match, "cart")
                  } // ← NEW
                  onFocusMap={() => handleSelect(result, true)}
                  actionLabel={actionLabel}
                />
              ))
            )}
          </div>
        </aside>

        {/* ────── LEAFLET MAP SECTION ────── */}
        <section className="flex-1 min-h-[45vh] md:min-h-0 relative rounded-2xl overflow-hidden border border-emerald-100 shadow-xs bg-emerald-50">
          {!mapCenter ? (
            <SkeletonMap />
          ) : (
            <>
              <PopupStyleOverrides />
              <MapContainer
                center={[mapCenter.lat, mapCenter.lng]}
                zoom={13}
                scrollWheelZoom={true}
                style={{ height: "100%", width: "100%" }}
                preferCanvas
                className="z-0"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* Within-range markers */}
                {withinRange.map((result: SearchResult) => {
                  const isSelected =
                    selectedPlace?.centerId === result.centerId;
                  return (
                    <Marker
                      key={result.centerId}
                      position={[result.location.lat, result.location.lng]}
                      icon={
                        isSelected
                          ? markerIcons.withinActive
                          : markerIcons.within
                      }
                      eventHandlers={{
                        click: () => handleSelect(result, false),
                      }}
                    >
                      {isSelected && (
                        <Popup
                          className="doza-leaflet-popup"
                          maxWidth={340}
                          minWidth={260}
                          closeButton={false}
                          autoPan
                          eventHandlers={{
                            remove: () => handlePopupRemove(result.centerId),
                          }}
                        >
                          <InfoWindowContent
                            place={result}
                            maxDistance={maxDistance}
                            onAction={(match?: MatchItem) =>
                              handleAction(result, match)
                            }
                            onAddToCart={(match?: MatchItem) =>
                              handleAction(result, match, "cart")
                            }
                            actionLabel={actionLabel}
                          />
                        </Popup>
                      )}
                    </Marker>
                  );
                })}

                {/* Beyond-range markers */}
                {showBeyondRange &&
                  beyondRange.map((result: SearchResult) => {
                    const isSelected =
                      selectedPlace?.centerId === result.centerId;
                    return (
                      <Marker
                        key={result.centerId}
                        position={[result.location.lat, result.location.lng]}
                        icon={
                          isSelected
                            ? markerIcons.beyondActive
                            : markerIcons.beyond
                        }
                        eventHandlers={{
                          click: () => handleSelect(result, false),
                        }}
                      >
                        {isSelected && (
                          <Popup
                            className="doza-leaflet-popup"
                            maxWidth={340}
                            minWidth={260}
                            closeButton={false}
                            autoPan
                            eventHandlers={{
                              remove: () => handlePopupRemove(result.centerId),
                            }}
                          >
                            <InfoWindowContent
                              place={result}
                              maxDistance={maxDistance}
                              onAction={(match?: MatchItem) =>
                                handleAction(result, match)
                              }
                              onAddToCart={(match?: MatchItem) =>
                                handleAction(result, match, "cart")
                              }
                              actionLabel={actionLabel}
                            />
                          </Popup>
                        )}
                      </Marker>
                    );
                  })}

                <RecenterMap center={mapCenter} />
                <MapResizer />
              </MapContainer>
            </>
          )}

          <button
            onClick={() => setIsFullscreenMap(!isFullscreenMap)}
            aria-label={
              isFullscreenMap ? "Exit fullscreen map" : "Fullscreen map"
            }
            className={cn(
              "absolute bottom-4 right-4 min-h-11 min-w-11 inline-flex items-center justify-center bg-emerald-600 text-white rounded-xl shadow-lg z-10 hover:bg-emerald-700 active:scale-95 transition-all hidden md:flex",
              FOCUS,
            )}
          >
            {isFullscreenMap ? (
              <Minimize2 size={18} />
            ) : (
              <Maximize2 size={18} />
            )}
          </button>

          {(withinRange.length > 0 ||
            (showBeyondRange && beyondRange.length > 0)) && (
            <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-sm rounded-xl px-3 py-2 shadow-lg z-10 text-xs font-semibold border border-emerald-100">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  <span className="text-emerald-800">
                    {withinRange.length} nearby
                  </span>
                </div>
                {showBeyondRange && beyondRange.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="text-amber-800">
                      {beyondRange.length} beyond
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Action Modal */}
      <AnimatePresence>
        {showActionModal && selectedCenterForAction && (
          <ActionModal
            center={selectedCenterForAction}
            match={selectedMatch}
            type={searchType}
            date={actionDate}
            time={actionTime}
            notes={actionNotes}
            onDateChange={setActionDate}
            onTimeChange={setActionTime}
            onNotesChange={setActionNotes}
            onSubmit={handleActionSubmit}
            onClose={closeActionModal}
            submitting={actionSubmitting}
            error={actionError}
            fulfillmentMethod={fulfillmentMethod}
            setFulfillmentMethod={setFulfillmentMethod}
            deliveryAddress={deliveryAddress}
            setDeliveryAddress={setDeliveryAddress}
          />
        )}
      </AnimatePresence>

      {/* Help Modal */}
      <AnimatePresence>
        {showHelp && (
          <HelpModal
            slides={helpSlides}
            onClose={() => setShowHelp(false)}
            currentSlide={helpSlide}
            setSlide={setHelpSlide}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cart.count > 0 && (
          <motion.button
            key="cart-fab"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            onClick={() => setCartOpen(true)}
            className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-[150] min-h-14 min-w-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xl flex items-center justify-center gap-2 px-4 active:scale-95 transition-all"
            aria-label={`Open cart (${cart.count} items)`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-sm font-bold tabular-nums">{cart.count}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <PharmacyCartSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        center={cart.center}
        items={cart.items}
        subtotal={cart.subtotal}
        user={user}
        remove={cart.remove}
        updateQty={cart.updateQty}
        clear={cart.clear}
        onOrderPlaced={(receiptNumber) => {
          window.dispatchEvent(new Event("doza-orders-changed"));
          alert(`Order placed! Receipt #${receiptNumber}`);
        }}
      />
    </motion.div>
  );
});

export default DozaMapPanel;

// ═══════════════════════════════════════════════════════════════
//  ACTION MODAL — unchanged (kept identical to original)
// ═══════════════════════════════════════════════════════════════
const ActionModal = memo(function ActionModal({
  center,
  match,
  type,
  date,
  time,
  notes,
  onDateChange,
  onTimeChange,
  onNotesChange,
  onSubmit,
  onClose,
  submitting,
  error,
  fulfillmentMethod,
  setFulfillmentMethod,
  deliveryAddress,
  setDeliveryAddress,
}: {
  center: SearchResult;
  match: MatchItem | null;
  type: "service" | "drug" | "test";
  date: string;
  time: string;
  notes: string;
  onDateChange: (val: string) => void;
  onTimeChange: (val: string) => void;
  onNotesChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  submitting: boolean;
  error: string;
  fulfillmentMethod: "pickup" | "delivery";
  setFulfillmentMethod: (val: "pickup" | "delivery") => void;
  deliveryAddress: string;
  setDeliveryAddress: (val: string) => void;
}) {
  const { user } = useUser();
  const { location: userLoc } = useUserLocation();

  const { takenSlots, loadingTaken } = useCenterAppointmentsTaken(
    type === "service" ? center.centerId : null,
    date,
    user?.id,
  );

  const { bookableSlots } = useBookableSlots({
    date,
    operatingHours: center.operatingHours,
    takenSlots,
  });

  // Auto-clear a time that becomes invalid (date changed, slot passed, etc.)
  useEffect(() => {
    if (time && !bookableSlots.includes(time)) {
      onTimeChange("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookableSlots]);

  // Pickup distance + directions for mobile UX
  const pickupDistance =
    userLoc && center.location
      ? (() => {
          const R = 6371;
          const toRad = (v: number) => (v * Math.PI) / 180;
          const dLat = toRad(center.location.lat - userLoc.lat);
          const dLng = toRad(center.location.lng - userLoc.lng);
          const s =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(userLoc.lat)) *
              Math.cos(toRad(center.location.lat)) *
              Math.sin(dLng / 2) ** 2;
          return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
        })()
      : null;

  const directionsUrl = center.location
    ? `https://www.google.com/maps/dir/?api=1${
        userLoc ? `&origin=${userLoc.lat},${userLoc.lng}` : ""
      }&destination=${center.location.lat},${center.location.lng}&travelmode=driving`
    : null;

  const minDate = new Date();
  minDate.setHours(0, 0, 0, 0);
  const maxDate = new Date();
  maxDate.setMonth(maxDate.getMonth() + 3);

  const isService = type === "service";
  const isDrug = type === "drug";
  const isTest = type === "test";
  const modalTitle = isService
    ? "Book Appointment"
    : isDrug
      ? "Order Medication"
      : "Request Lab Test";
  const submitLabel = isService
    ? "Book Appointment"
    : isDrug
      ? "Place Order"
      : "Send Request";
  const retailPrice = match?.price
    ? Math.round(match.price * (1 + RETAIL_MARKUP_PERCENT / 100))
    : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center z-[200] sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.98, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.98, y: 20 }}
        className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-emerald-100 max-h-[92dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 custom-emerald-scrollbar"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="sm:hidden flex justify-center mb-2" aria-hidden>
          <div className="w-10 h-1 rounded-full bg-emerald-200" />
        </div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-emerald-900">{modalTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={cn(
              "min-h-10 min-w-10 inline-flex items-center justify-center hover:bg-emerald-50 rounded-xl transition-colors text-emerald-600",
              FOCUS,
            )}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-emerald-900 mb-4">
          {center.centerName}
          <span className="block text-xs text-emerald-700/70 mt-0.5">
            {center.address ?? ""}
          </span>
          {isService && center.operatingHours && (
            <span className="block text-xs text-emerald-700/70 mt-1">
              Hours: {center.operatingHours.opening} –{" "}
              {center.operatingHours.closing}
            </span>
          )}
        </p>
        {!isService && match && (
          <div className="bg-emerald-50 rounded-xl p-4 mb-4 border border-emerald-100 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-emerald-900 truncate">
                  {match.name}
                </h3>
                {match.description && (
                  <p className="text-xs text-emerald-700/70 mt-0.5">
                    {match.description}
                  </p>
                )}
              </div>
              {retailPrice !== null && (
                <span className="text-lg font-bold text-emerald-700 shrink-0">
                  ₦{retailPrice.toLocaleString()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {match.unit && (
                <span className="bg-white px-2 py-1 rounded border border-emerald-100 text-emerald-800">
                  Unit: {match.unit}
                </span>
              )}
              {match.prescriptionRequired !== undefined && (
                <span
                  className={cn(
                    "px-2 py-1 rounded border",
                    match.prescriptionRequired
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-emerald-100 text-emerald-800 border-emerald-200",
                  )}
                >
                  {match.prescriptionRequired ? "Rx Required" : "OTC"}
                </span>
              )}
              {isDrug && (
                <span className="bg-emerald-100 text-emerald-800 px-2 py-1 rounded border border-emerald-200">
                  Medication
                </span>
              )}
              {isTest && (
                <span className="bg-emerald-100 text-emerald-800 px-2 py-1 rounded border border-emerald-200">
                  Lab Test
                </span>
              )}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          {isService && (
            <>
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                  Date *
                </label>
                <DatePicker
                  value={date}
                  onChange={onDateChange}
                  placeholder="Select date"
                  minDate={minDate}
                  maxDate={maxDate}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                  Time *
                </label>
                {loadingTaken ? (
                  <div className="flex items-center gap-2 text-emerald-700/70 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading
                    available slots…
                  </div>
                ) : bookableSlots.length === 0 ? (
                  <div className="text-sm text-emerald-700/70 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      No future slots available on this day. Try a different
                      date.
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto custom-emerald-scrollbar">
                    {bookableSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => onTimeChange(slot)}
                        className={cn(
                          "min-h-11 rounded-xl text-sm font-semibold border transition-colors tabular-nums",
                          time === slot
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50",
                          FOCUS,
                        )}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-emerald-700/60">
                  Appointments are 30 minutes long.
                </p>
              </div>
            </>
          )}

          {isDrug && (
            <>
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  defaultValue="1"
                  className={cn(
                    "w-full min-h-11 px-3.5 bg-emerald-50/50 border border-emerald-100 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl text-base sm:text-sm text-emerald-900 outline-none transition",
                    FOCUS,
                  )}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                  Fulfilment method
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod("pickup")}
                    className={cn(
                      "relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-colors min-h-[96px]",
                      fulfillmentMethod === "pickup"
                        ? "border-emerald-600 bg-emerald-50"
                        : "border-emerald-100 bg-white hover:border-emerald-200",
                      FOCUS,
                    )}
                  >
                    <Store
                      className={cn(
                        "w-6 h-6 mb-1.5",
                        fulfillmentMethod === "pickup"
                          ? "text-emerald-600"
                          : "text-emerald-700/60",
                      )}
                    />
                    <span
                      className={cn(
                        "text-xs font-bold",
                        fulfillmentMethod === "pickup"
                          ? "text-emerald-800"
                          : "text-emerald-700",
                      )}
                    >
                      Pickup
                    </span>
                    <span className="text-[11px] text-emerald-700/70 mt-0.5 text-center leading-tight">
                      {pickupDistance != null
                        ? `${pickupDistance.toFixed(1)} km away`
                        : "Visit the store"}
                    </span>
                    {fulfillmentMethod === "pickup" && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute top-2 right-2 w-5 h-5 bg-emerald-600 rounded-full flex items-center justify-center"
                      >
                        <Check className="w-3 h-3 text-white" />
                      </motion.div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod("delivery")}
                    className={cn(
                      "relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-colors min-h-[96px]",
                      fulfillmentMethod === "delivery"
                        ? "border-emerald-600 bg-emerald-50"
                        : "border-emerald-100 bg-white hover:border-emerald-200",
                      FOCUS,
                    )}
                  >
                    <Truck
                      className={cn(
                        "w-6 h-6 mb-1.5",
                        fulfillmentMethod === "delivery"
                          ? "text-emerald-600"
                          : "text-emerald-700/60",
                      )}
                    />
                    <span
                      className={cn(
                        "text-xs font-bold",
                        fulfillmentMethod === "delivery"
                          ? "text-emerald-800"
                          : "text-emerald-700",
                      )}
                    >
                      Delivery
                    </span>
                    <span className="text-[11px] text-emerald-700/60 mt-0.5">
                      To your address
                    </span>
                    {fulfillmentMethod === "delivery" && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute top-2 right-2 w-5 h-5 bg-emerald-600 rounded-full flex items-center justify-center"
                      >
                        <Check className="w-3 h-3 text-white" />
                      </motion.div>
                    )}
                  </button>
                </div>

                {fulfillmentMethod === "pickup" && directionsUrl && (
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      "mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2",
                      FOCUS,
                    )}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Get directions to {center.centerName}
                  </a>
                )}
              </div>
              {fulfillmentMethod === "delivery" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="delivery-address"
                    className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider"
                  >
                    Delivery address *
                  </label>
                  <textarea
                    id="delivery-address"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    rows={3}
                    className={cn(
                      "w-full px-3.5 py-2.5 bg-emerald-50/50 border border-emerald-100 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl text-base sm:text-sm text-emerald-900 placeholder:text-emerald-700/40 outline-none transition resize-none",
                      FOCUS,
                    )}
                    placeholder="Enter your full delivery address"
                    required
                  />
                </div>
              )}
            </>
          )}

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
              {isService ? "Reason / notes" : isDrug ? "Instructions" : "Notes"}
            </label>
            <textarea
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              rows={3}
              className={cn(
                "w-full px-3.5 py-2.5 bg-emerald-50/50 border border-emerald-100 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl text-base sm:text-sm text-emerald-900 placeholder:text-emerald-700/40 outline-none transition resize-none",
                FOCUS,
              )}
              placeholder={
                isService
                  ? "e.g., I have a persistent cough…"
                  : isDrug
                    ? "e.g., I need generic version if available"
                    : "e.g., I need the test done urgently"
              }
            />
          </div>

          {error && (
            <div
              role="alert"
              className="bg-rose-50 text-rose-800 p-3 rounded-xl text-sm border border-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={cn(
                "min-h-11 px-4 rounded-xl text-sm font-semibold text-emerald-700 border border-emerald-200 bg-white hover:bg-emerald-50 transition-colors",
                FOCUS,
              )}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (isService && !time)}
              className={cn(
                "min-h-11 px-5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2",
                FOCUS,
              )}
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? "Processing…" : submitLabel}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
});

// ═══════════════════════════════════════════════════════════════
//  INFO WINDOW CONTENT — unchanged; renders inside Leaflet Popup
// ═══════════════════════════════════════════════════════════════
function InfoWindowContent({
  place,
  maxDistance,
  onAction,
  actionLabel,
}: {
  place: SearchResult;
  maxDistance: number;
  onAction: (match?: MatchItem) => void;
  onAddToCart?: (match?: MatchItem) => void;
  actionLabel: string;
}) {
  const status = getStatusLabel(place.operatingHours);
  const isBeyond = place.distance > maxDistance;
  const firstMatch = place.matches?.[0];

  return (
    <div className="p-3.5 bg-white text-emerald-900 font-sans">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={cn(
              "text-xs font-bold px-2 py-0.5 rounded-md shrink-0",
              status.classes,
            )}
          >
            {status.label}
          </span>
          <span className="text-emerald-200">•</span>
          <span className="text-xs font-bold text-emerald-700 capitalize truncate">
            {place.centerType?.toLowerCase().replace("_", " ")}
          </span>
        </div>
        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100 shrink-0">
          {place.distance ? `${place.distance.toFixed(1)} km` : "Nearby"}
        </span>
      </div>

      <div className="flex items-center gap-2 mb-1.5">
        <CenterAvatar
          name={place.centerName}
          logo={place.logo}
          isBeyond={isBeyond}
          size="sm"
        />
        <h4 className="font-bold text-emerald-900 text-sm sm:text-base leading-snug tracking-tight line-clamp-1">
          {place.centerName}
        </h4>
      </div>

      {isBeyond && (
        <div className="mb-2.5 flex items-center gap-1.5 bg-amber-50 text-amber-800 px-2.5 py-1.5 rounded-xl border border-amber-200">
          <AlertTriangle size={13} className="shrink-0 text-amber-700" />
          <span className="text-xs font-semibold leading-tight">
            {place.distance.toFixed(1)} km away (exceeds {maxDistance}km radius)
          </span>
        </div>
      )}

      {place.ratings && place.ratings.count > 0 && (
        <div className="mb-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200">
              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
              <span className="font-bold text-xs text-emerald-900">
                {place.ratings.average.toFixed(1)}
              </span>
            </div>
            <span className="text-xs text-emerald-700/70 font-medium">
              ({place.ratings.count} reviews)
            </span>
          </div>
          {place.ratings.comments && place.ratings.comments.length > 0 && (
            <div className="text-xs text-emerald-800 italic bg-emerald-50 p-2 rounded-xl border border-emerald-100 line-clamp-2">
              "{place.ratings.comments[0].comment}"
              <span className="text-emerald-600 not-italic font-semibold ml-1">
                — {place.ratings.comments[0].userName}
              </span>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-emerald-700/70 mb-3 flex items-start gap-1.5">
        <MapPin size={13} className="shrink-0 mt-0.5 text-emerald-600" />
        <span className="line-clamp-2 leading-relaxed">
          {place.address || "Address not catalogued"}
        </span>
      </p>

      {place.matches && place.matches.length > 0 && (
        <div className="mb-3 bg-emerald-50 p-2.5 rounded-xl border border-emerald-100 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              Available matches
            </p>
            {place.matches.length > 2 && (
              <span className="text-xs font-bold text-emerald-600">
                +{place.matches.length - 2} more
              </span>
            )}
          </div>
          <div className="space-y-1 divide-y divide-emerald-100">
            {place.matches.slice(0, 2).map((match) => {
              const displayPrice = Math.round(
                match.price * (1 + RETAIL_MARKUP_PERCENT / 100),
              );
              return (
                <div
                  key={match.id}
                  className="flex justify-between items-center text-xs pt-1 first:pt-0"
                >
                  <span className="truncate max-w-[140px] text-emerald-800 font-medium">
                    {match.name}
                  </span>
                  <span className="font-bold text-emerald-700 shrink-0">
                    ₦{displayPrice.toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1.5 border-t border-emerald-100">
        {place.phone && (
          <a
            href={`tel:${place.phone}`}
            className="flex-1 min-h-10 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-center text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors active:scale-95 border border-emerald-100"
          >
            <Phone size={13} className="text-emerald-600 shrink-0" />
            <span>Call</span>
          </a>
        )}
        <button
          onClick={() => onAction(firstMatch)}
          className={cn(
            "flex-1 min-h-10 px-3 text-white rounded-xl text-center text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors active:scale-95",
            isBeyond
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-emerald-600 hover:bg-emerald-700",
          )}
        >
          {actionLabel === "Book Appointment" ? (
            <Calendar size={13} className="shrink-0" />
          ) : actionLabel === "Order Now" ? (
            <ShoppingCart size={13} className="shrink-0" />
          ) : (
            <Beaker size={13} className="shrink-0" />
          )}
          <span>{actionLabel}</span>
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  RESULT CARD — unchanged
// ═══════════════════════════════════════════════════════════════
function ResultCard({
  result,
  isActive,
  maxDistance,
  onClick,
  onAction,
  onAddToCart, // ← add
  onFocusMap,
  actionLabel,
}: {
  result: SearchResult;
  isActive: boolean;
  maxDistance: number;
  onClick: () => void;
  onAction: (match?: MatchItem) => void;
  onAddToCart?: (match?: MatchItem) => void; // ← add
  onFocusMap: () => void;
  actionLabel: string;
}) {
  const firstMatch = result.matches?.[0];
  const estRetailPrice = firstMatch
    ? Math.round(firstMatch.price * (1 + RETAIL_MARKUP_PERCENT / 100))
    : null;
  const isBeyond = result.distance > maxDistance;
  const status = getStatusLabel(result.operatingHours);
  const isOpenNow = status.label.toLowerCase().startsWith("open");
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      whileTap={{ scale: 0.99 }}
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-2xl transition-all cursor-pointer relative overflow-hidden",
        isActive
          ? "bg-white border border-emerald-200 shadow-md shadow-emerald-600/10 ring-1 ring-emerald-500"
          : isBeyond
            ? "bg-amber-50/50 border border-amber-200/80 hover:border-amber-300 hover:shadow-sm"
            : "bg-white border border-emerald-100 hover:border-emerald-200 hover:shadow-sm",
      )}
    >
      {isActive && (
        <div className="absolute top-0 bottom-0 left-0 w-1 bg-gradient-to-b from-emerald-500 to-teal-500" />
      )}
      <div className="p-3.5 pl-4">
        <div className="flex items-start gap-3">
          {/* <div
            className={cn(
              "w-11 h-11 rounded-xl flex items-center justify-center font-black text-base shrink-0 tracking-tight",
              isActive
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                : isBeyond
                  ? "bg-amber-100 text-amber-800"
                  : "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/20",
            )}
          >
            {result.centerName.charAt(0).toUpperCase()}
          </div> */}
          <CenterAvatar
            name={result.centerName}
            logo={result.logo}
            isActive={isActive}
            isBeyond={isBeyond}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0",
                      isOpenNow
                        ? "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
                        : "bg-rose-400",
                    )}
                    aria-hidden
                  />
                  <h4 className="font-bold truncate text-[15px] leading-tight tracking-tight text-emerald-950">
                    {result.centerName}
                  </h4>
                </div>
                <p className="text-[11px] font-semibold text-emerald-700/70 mt-0.5 capitalize truncate">
                  {status.label}
                  {result.centerType && (
                    <>
                      <span className="mx-1 text-emerald-300">·</span>
                      {result.centerType.toLowerCase().replace(/_/g, " ")}
                    </>
                  )}
                </p>
              </div>
              <div className="shrink-0">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg border tabular-nums whitespace-nowrap",
                    isBeyond
                      ? "bg-amber-100 border-amber-200 text-amber-800"
                      : isActive
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-emerald-50 border-emerald-100 text-emerald-700",
                  )}
                >
                  {result.distance
                    ? `${result.distance.toFixed(1)} km`
                    : "Nearby"}
                  {isBeyond && <span className="opacity-70">· far</span>}
                </span>
              </div>
            </div>
            {result.ratings && result.ratings.count > 0 && (
              <div className="flex items-center gap-1.5 mt-2">
                <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-amber-50 border-amber-200/80">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  <span className="text-[11px] font-bold text-emerald-950 tabular-nums">
                    {result.ratings.average.toFixed(1)}
                  </span>
                </div>
                <span className="text-[11px] text-emerald-700/60 font-medium">
                  {result.ratings.count} review
                  {result.ratings.count !== 1 ? "s" : ""}
                </span>
              </div>
            )}
            {firstMatch && (
              <div className="mt-3 pt-3 border-t border-emerald-100/80 space-y-2.5">
                <div
                  className={cn(
                    "flex items-start gap-3 p-2.5 rounded-xl border",
                    isActive
                      ? "bg-emerald-50/60 border-emerald-200"
                      : "bg-slate-50/70 border-slate-100",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] uppercase font-bold tracking-[0.12em] text-emerald-700/60 leading-none mb-1">
                      Resource
                    </p>
                    <p className="text-[13px] font-semibold text-emerald-950 leading-snug line-clamp-2 break-words">
                      {firstMatch.name}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[9px] uppercase font-bold tracking-[0.12em] text-emerald-700/60 leading-none mb-1">
                      Est. price
                    </p>
                    <p className="text-[15px] font-black tracking-tight text-emerald-700 tabular-nums whitespace-nowrap leading-none">
                      ₦{estRetailPrice?.toLocaleString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-stretch gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAction(firstMatch);
                    }}
                    className={cn(
                      "flex-1 min-w-0 min-h-11 px-3 sm:px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[13px] sm:text-sm font-bold transition-colors touch-manipulation flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/20",
                      FOCUS,
                    )}
                  >
                    {actionLabel === "Book Appointment" ? (
                      <Calendar className="w-4 h-4 shrink-0" />
                    ) : actionLabel === "Order Now" ? (
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                    ) : (
                      <Beaker className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">{actionLabel}</span>
                  </button>

                  {/* Add-to-cart — only shown when the user is searching drugs */}
                  {actionLabel === "Order Now" && onAddToCart && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddToCart(firstMatch);
                      }}
                      className={cn(
                        "shrink-0 w-11 min-h-11 rounded-xl transition-colors touch-manipulation flex items-center justify-center border bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-200",
                        FOCUS,
                      )}
                      title="Add to cart"
                      aria-label="Add to cart"
                    >
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onFocusMap();
                    }}
                    className={cn(
                      "shrink-0 w-11 min-h-11 rounded-xl transition-colors touch-manipulation flex items-center justify-center border",
                      isActive
                        ? "bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-50 hover:bg-emerald-50 text-emerald-700 border-slate-200",
                      FOCUS,
                    )}
                    title="Show on map"
                    aria-label="Show on map"
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                  </button>
                </div>

                {isActive && (
                  <div className="text-[11px] text-emerald-700/70 font-medium flex items-center gap-1.5 px-1">
                    <Navigation className="w-3 h-3 shrink-0" />
                    <span>{result.distance.toFixed(1)} km from you</span>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${result.location.lat},${result.location.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="underline text-emerald-700 hover:text-emerald-900 font-semibold"
                    >
                      Directions
                    </a>
                  </div>
                )}

                {result.matches.length > 1 && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((v) => !v);
                      }}
                      aria-expanded={expanded}
                      className={cn(
                        "w-full flex items-center justify-center gap-1.5 min-h-8 rounded-lg text-[11px] font-bold text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition-colors",
                        FOCUS,
                      )}
                    >
                      <span className="text-emerald-600">
                        {expanded ? "Hide" : `+${result.matches.length - 1}`}
                      </span>
                      <span>
                        {expanded
                          ? "alternatives"
                          : `more alternative${result.matches.length - 1 !== 1 ? "s" : ""}`}
                      </span>
                      <ChevronDown
                        className={cn(
                          "w-3 h-3 transition-transform duration-200",
                          expanded && "rotate-180",
                        )}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          key="alternatives"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <div className="space-y-1.5 pt-1">
                            {result.matches.slice(1).map((m) => {
                              const price = Math.round(
                                m.price * (1 + RETAIL_MARKUP_PERCENT / 100),
                              );
                              return (
                                <div
                                  key={m.id}
                                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-emerald-50/60 border border-emerald-100"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[12px] font-semibold text-emerald-950 leading-tight truncate">
                                      {m.name}
                                    </p>
                                    {m.unit && (
                                      <p className="text-[10px] text-emerald-700/60 font-medium leading-none mt-1">
                                        {m.unit}
                                      </p>
                                    )}
                                  </div>
                                  <span className="text-[13px] font-bold text-emerald-700 tabular-nums whitespace-nowrap shrink-0">
                                    ₦{price.toLocaleString()}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAction(m);
                                    }}
                                    className={cn(
                                      "shrink-0 min-h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors active:scale-95",
                                      FOCUS,
                                    )}
                                  >
                                    Select
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/** Avatar that shows the center's logo when available, and falls back
 *  to the first letter of the center name if the logo is missing or fails
 *  to load. Uses `useState` so a broken image URL doesn't leave a blank box. */
function CenterAvatar({
  name,
  logo,
  isActive,
  isBeyond,
  size = "md",
}: {
  name: string;
  logo?: string | null;
  isActive?: boolean;
  isBeyond?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const [errored, setErrored] = useState(false);
  const showImage = !!logo && !errored;
  const initial = (name || "?").charAt(0).toUpperCase();

  const sizeClass =
    size === "sm"
      ? "w-8 h-8 rounded-lg text-sm"
      : size === "lg"
        ? "w-14 h-14 rounded-2xl text-lg"
        : "w-11 h-11 rounded-xl text-base";

  const bgClass = isActive
    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
    : isBeyond
      ? "bg-amber-100 text-amber-800"
      : "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/20";

  if (showImage) {
    return (
      <div
        className={cn(
          "overflow-hidden shrink-0 ring-2 ring-white shadow-md",
          sizeClass,
          bgClass,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logo as string}
          alt={name}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setErrored(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center font-black shrink-0 tracking-tight",
        sizeClass,
        bgClass,
      )}
    >
      {initial}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  EMPTY STATE — unchanged
// ═══════════════════════════════════════════════════════════════
function EmptyState({
  searchQuery,
  searchType,
  maxDistance,
  showBeyondRange,
}: {
  searchQuery: string;
  searchType: string;
  maxDistance: number;
  showBeyondRange: boolean;
}) {
  const getMessage = () => {
    if (searchQuery) {
      if (showBeyondRange)
        return `No ${searchType}s found matching "${searchQuery}" anywhere within ${maxDistance}km or beyond.`;
      return `No ${searchType}s found matching "${searchQuery}" within ${maxDistance}km. Try expanding your distance or enabling beyond-range results.`;
    }
    if (showBeyondRange)
      return `No ${searchType}s found within ${maxDistance}km or beyond. Try a different category.`;
    return `No ${searchType}s found within ${maxDistance}km. Try enabling beyond-range results to see farther options.`;
  };
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4">
        <Search className="w-6 h-6 text-emerald-500" />
      </div>
      <h4 className="text-emerald-900 font-bold text-sm mb-1">
        No matches found
      </h4>
      <p className="text-emerald-700/70 text-xs leading-relaxed max-w-[240px]">
        {getMessage()}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  HELP MODAL — unchanged
// ═══════════════════════════════════════════════════════════════
function HelpModal({
  slides,
  onClose,
  currentSlide,
  setSlide,
}: {
  slides: any[];
  onClose: () => void;
  currentSlide: number;
  setSlide: (n: number) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[100] sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 50, scale: 0.95 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 50, scale: 0.95 }}
        className="bg-white rounded-t-3xl sm:rounded-2xl max-w-sm w-full p-6 shadow-2xl relative overflow-hidden pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6 border border-emerald-100"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="sm:hidden flex justify-center mb-3" aria-hidden>
          <div className="w-10 h-1 rounded-full bg-emerald-200" />
        </div>
        <div className="text-center">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-emerald-100">
            {slides[currentSlide].icon}
          </div>
          <h3 className="text-xl font-bold text-emerald-900 mb-2 tracking-tight">
            {slides[currentSlide].title}
          </h3>
          <p className="text-emerald-700/80 text-sm leading-relaxed mb-6 px-2">
            {slides[currentSlide].description}
          </p>
          <div className="flex justify-center gap-1.5 mb-6">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setSlide(i)}
                aria-label={`Go to slide ${i + 1}`}
                className={cn(
                  "h-2 rounded-full transition-all",
                  i === currentSlide
                    ? "w-5 bg-emerald-600"
                    : "w-2 bg-emerald-200",
                )}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {currentSlide < slides.length - 1 ? (
              <button
                onClick={() => setSlide(currentSlide + 1)}
                className={cn(
                  "w-full min-h-11 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-sm rounded-xl transition-colors border border-emerald-100",
                  FOCUS,
                )}
              >
                Next step
              </button>
            ) : (
              <button
                onClick={onClose}
                className={cn(
                  "w-full min-h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition-colors",
                  FOCUS,
                )}
              >
                Start locating
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
