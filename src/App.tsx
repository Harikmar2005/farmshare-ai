import { lazy, Suspense, useEffect, useState } from "react";

import { ActivityGuideView } from "./components/ActivityGuideView.tsx";
import { AiMatcherView } from "./components/AiMatcherView.tsx";
import { AuthModal } from "./components/AuthModal.tsx";
import { EquipmentModal } from "./components/EquipmentModal.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { FarmVoiceAssistant } from "./components/FarmVoiceAssistant.tsx";
import { MarketplaceView } from "./components/MarketplaceView.tsx";
import { type AppSection, Navbar } from "./components/Navbar.tsx";
import { setAuthToken } from "./lib/api.ts";
import { type FarmerProfile, isFarmerProfile, type UserAccount } from "./types.ts";

const RoleDashboardView = lazy(() => import("./components/RoleDashboardView.tsx"));

interface MainContentProps {
  activeSection: AppSection;
  user: UserAccount | null;
  farmerProfile: FarmerProfile | null;
  lowBandwidth: boolean;
  refreshSignal: number;
  onToggleLowBandwidth: () => void;
  onSelectEquipment: (id: number) => void;
  onNavigate: (section: AppSection) => void;
  onOpenAuth: () => void;
  onUserUpdated: (user: UserAccount) => void;
}

function MainContent({
  activeSection,
  user,
  farmerProfile,
  lowBandwidth,
  refreshSignal,
  onToggleLowBandwidth,
  onSelectEquipment,
  onNavigate,
  onOpenAuth,
  onUserUpdated,
}: MainContentProps) {
  const defaultDistrict = farmerProfile?.district || "Thanjavur";

  if (activeSection === "marketplace") {
    return (
      <ErrorBoundary key="marketplace" sectionLabel="Equipment Marketplace">
        <MarketplaceView
          defaultDistrict={farmerProfile?.district || "All"}
          lowBandwidth={lowBandwidth}
          onToggleLowBandwidth={onToggleLowBandwidth}
          onSelectEquipment={onSelectEquipment}
          onNavigate={onNavigate}
        />
      </ErrorBoundary>
    );
  }
  if (activeSection === "ai-matcher") {
    return (
      <ErrorBoundary key="ai-matcher" sectionLabel="AI Equipment Matcher">
        <AiMatcherView
          defaultDistrict={defaultDistrict}
          defaultAcres={farmerProfile?.farm_size_acres || 3}
          defaultCrop={farmerProfile?.primary_crops?.split(",")[0]?.trim() || "Paddy"}
          lowBandwidth={lowBandwidth}
          onSelectEquipment={onSelectEquipment}
        />
      </ErrorBoundary>
    );
  }
  if (activeSection === "activity-guide") {
    return (
      <ErrorBoundary key="activity-guide" sectionLabel="Farming Activity Assistant">
        <ActivityGuideView
          defaultDistrict={defaultDistrict}
          onSelectEquipment={onSelectEquipment}
        />
      </ErrorBoundary>
    );
  }
  if (activeSection === "voice-ai") {
    return (
      <ErrorBoundary key="voice-ai" sectionLabel="Farm Voice Assistant">
        <FarmVoiceAssistant
          defaultDistrict={defaultDistrict}
          onSelectEquipment={onSelectEquipment}
        />
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary key="dashboard" sectionLabel="Dashboard">
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-sm text-slate-600"
          >
            Loading dashboard...
          </div>
        }
      >
        <RoleDashboardView
          user={user}
          onOpenAuth={onOpenAuth}
          onSelectEquipment={onSelectEquipment}
          onNavigate={onNavigate}
          refreshSignal={refreshSignal}
          onUserUpdated={onUserUpdated}
        />
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>("marketplace");
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<number | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [language, setLanguage] = useState<"en" | "ta">("en");

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const farmerProfile =
    user?.role === "farmer" && isFarmerProfile(user.profile) ? user.profile : null;

  const handleAuthenticated = (loggedInUser: UserAccount) => {
    setUser(loggedInUser);
    setActiveSection("dashboard");
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setActiveSection("marketplace");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF5] text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#14532D] focus:text-white focus:rounded-lg focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <Navbar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        user={user}
        language={language}
        onToggleLanguage={() => setLanguage((prev) => (prev === "en" ? "ta" : "en"))}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <MainContent
          activeSection={activeSection}
          user={user}
          farmerProfile={farmerProfile}
          lowBandwidth={lowBandwidth}
          refreshSignal={refreshSignal}
          onToggleLowBandwidth={() => setLowBandwidth((prev) => !prev)}
          onSelectEquipment={setSelectedEquipmentId}
          onNavigate={setActiveSection}
          onOpenAuth={() => setAuthModalOpen(true)}
          onUserUpdated={setUser}
        />
      </main>

      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <div className="inline-flex items-center gap-2">
            <img
              src="/assets/aistudio/__585f7af6.jpeg"
              alt="FarmShare AI logo"
              className="w-6 h-6 rounded-md object-contain shrink-0"
            />
            <span>FarmShare AI — Share Equipment. Empower Farmers. Grow Together.</span>
          </div>
          <div>
            Demonstration listings & simulated bookings for Tamil Nadu agricultural communities.
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <EquipmentModal
        equipmentId={selectedEquipmentId}
        user={user}
        lowBandwidth={lowBandwidth}
        onClose={() => setSelectedEquipmentId(null)}
        onOpenAuth={() => {
          setSelectedEquipmentId(null);
          setAuthModalOpen(true);
        }}
        onSelectEquipment={(id) => setSelectedEquipmentId(id)}
        onBookingCreated={() => setRefreshSignal((s) => s + 1)}
      />
    </div>
  );
}
