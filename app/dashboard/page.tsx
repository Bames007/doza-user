// app/dashboard/page.tsx
"use client";

import dynamic from "next/dynamic";
import { useDashboard } from "./DashboardContext";

import DashboardPanel from "./components/panels/DashboardPanel";
import HealthTrackerPanel from "./components/panels/HealthTrackerPanel";
import FamilyPanel from "./components/panels/FamilyPanel";
import DozaMedicsPanel from "./components/panels/DozaMedicPanel";
import ProfilePanel from "./components/panels/ProfilePanel";
import SettingsPanel from "./components/panels/SettingsPanel";
import HelpPanel from "./components/panels/HelpPanel";
import NotificationsPanel from "./components/panels/NotificationPanels";
import MedicationPanel from "./components/panels/MedicationPanel";
import SocialChallengesPanel from "./components/panels/SocialChallengePanel";
import DozaSportShopPanel from "./components/panels/DozaSportShopPanel";
import DozaMedicalShopPanel from "./components/panels/DozaMedicalShopPanel";
import AppointmentsPanel from "./components/panels/AppointmentPanel";
import DozaPanel from "./components/panels/DozaPanel";
import DozaTherapistPanel from "./components/panels/DozaTherapistPanel";
import MoodboardHistoryPanel from "./components/panels/MoodBoardHistoryPanel";
import { UpcomingActivityPanel } from "./components/panels/UpcomingActivityPanel";

// ── Leaflet-backed panel: must skip SSR ─────────────────────────
// DozaMapPanel imports react-leaflet at module load, which touches
// `window` and crashes the server render. Load it client-only.
const DozaMapPanel = dynamic(() => import("./components/panels/DozaMapPanel"), {
  ssr: false,
  loading: () => (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
      <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700/70">
        Loading map…
      </p>
    </div>
  ),
});

// ⚠️ useBackGuard + ExitConfirmModal are mounted ONCE, in
//    DashboardClientWrapper.tsx (BackButtonGuard).
//    Do NOT re-import or re-mount them here — a second mount gives
//    you two popstate listeners, two sentinel history entries, and
//    two ExitConfirmModals with independent state, which is exactly
//    the failure mode where "sub-panel back works but dashboard back
//    closes the page".

export default function DashboardPage() {
  const { activePanel } = useDashboard();

  const renderPanel = () => {
    switch (activePanel) {
      case "dashboard":
        return <DashboardPanel />;
      case "health-tracker":
        return <HealthTrackerPanel />;
      case "doza-therapist":
        return <DozaTherapistPanel />;
      case "moodboard-history":
        return <MoodboardHistoryPanel />;
      case "medications":
        return <MedicationPanel />;
      case "challenges":
        return <SocialChallengesPanel />;
      case "family-friends":
        return <FamilyPanel />;
      case "doza-sport-shop":
        return <DozaSportShopPanel />;
      case "doza-medical-shop":
        return <DozaMedicalShopPanel />;
      case "doza-medics":
        return <DozaMedicsPanel />;
      case "doza-panel":
        return <DozaPanel />;
      case "doza-map":
        return <DozaMapPanel />; // ← dynamic wrapper, ssr: false
      case "profile":
        return <ProfilePanel />;
      case "settings":
        return <SettingsPanel />;
      case "appointment":
        return <AppointmentsPanel />;
      case "help":
        return <HelpPanel />;
      case "orders":
        return <UpcomingActivityPanel mode="orders" />;
      case "reminders":
        return <UpcomingActivityPanel mode="reminders" />;
      case "appointments-list":
        return <UpcomingActivityPanel mode="appointments" />;
      case "notifications":
        return <NotificationsPanel />;
      default:
        return <DashboardPanel />;
    }
  };

  return <div className="h-full">{renderPanel()}</div>;
}
