import { Suspense, lazy, useEffect, useState } from "react";
import { setAuthToken } from "./lib/api.ts";
import type { FarmerProfile, UserAccount } from "./types.ts";
import { Navbar, type AppSection } from "./components/Navbar.tsx";
import { MarketplaceView } from "./components/MarketplaceView.tsx";
import { AiMatcherView } from "./components/AiMatcherView.tsx";
import { ActivityGuideView } from "./components/ActivityGuideView.tsx";
import { FarmVoiceAssistant } from "./components/FarmVoiceAssistant.tsx";
import { AuthModal } from "./components/AuthModal.tsx";
import { EquipmentModal } from "./components/EquipmentModal.tsx";

const RoleDashboardView = lazy(() => import("./components/RoleDashboardView.tsx"));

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

  const farmerProfile = user?.role === "farmer" ? (user.profile as FarmerProfile | null) : null;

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
        {activeSection === "marketplace" && (
          <MarketplaceView
            defaultDistrict={farmerProfile?.district || "All"}
            lowBandwidth={lowBandwidth}
            onToggleLowBandwidth={() => setLowBandwidth((prev) => !prev)}
            onSelectEquipment={setSelectedEquipmentId}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === "ai-matcher" && (
          <AiMatcherView
            defaultDistrict={farmerProfile?.district || "Thanjavur"}
            defaultAcres={farmerProfile?.farm_size_acres || 3}
            defaultCrop={farmerProfile?.primary_crops?.split(",")[0]?.trim() || "Paddy"}
            lowBandwidth={lowBandwidth}
            onSelectEquipment={setSelectedEquipmentId}
          />
        )}

        {activeSection === "activity-guide" && (
          <ActivityGuideView
            defaultDistrict={farmerProfile?.district || "Thanjavur"}
            onSelectEquipment={setSelectedEquipmentId}
          />
        )}

        {activeSection === "voice-ai" && (
          <FarmVoiceAssistant
            defaultDistrict={farmerProfile?.district || "Thanjavur"}
            onSelectEquipment={setSelectedEquipmentId}
          />
        )}

        {activeSection === "dashboard" && (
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
              onOpenAuth={() => setAuthModalOpen(true)}
              onSelectEquipment={setSelectedEquipmentId}
              onNavigate={setActiveSection}
              refreshSignal={refreshSignal}
              onUserUpdated={setUser}
            />
          </Suspense>
        )}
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
