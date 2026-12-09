import { Menu, X } from "lucide-react";
import { useState } from "react";

import type { UserAccount } from "../types.ts";

export type AppSection = "marketplace" | "ai-matcher" | "activity-guide" | "voice-ai" | "dashboard";

/** Props for the top navigation bar component. */
export interface NavbarProps {
  /** Currently active top-level section key. */
  activeSection: AppSection;
  /** Handler to navigate between application sections. */
  onNavigate: (section: AppSection) => void;
  /** Currently authenticated user account or null if signed out. */
  user: UserAccount | null;
  /** Current interface language code (`en` or `ta`). */
  language?: "en" | "ta";
  /** Callback toggling interface language between English and Tamil. */
  onToggleLanguage?: () => void;
  /** Callback to open the authentication modal dialog. */
  onOpenAuth: () => void;
  /** Callback to sign out the active user session. */
  onLogout: () => void;
}

/** Accessible responsive navigation bar with section links, bilingual EN/TA toggle, and auth controls. */
export function Navbar({
  activeSection,
  onNavigate,
  user,
  language = "en",
  onToggleLanguage,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppSection; label: string }> =
    language === "ta"
      ? [
          { id: "marketplace", label: "சந்தை" },
          { id: "ai-matcher", label: "AI பொருத்தி" },
          { id: "activity-guide", label: "பயிர் வழிகாட்டி" },
          { id: "voice-ai", label: "விவசாய குரல் AI" },
          { id: "dashboard", label: "முகப்பு" },
        ]
      : [
          { id: "marketplace", label: "Marketplace" },
          { id: "ai-matcher", label: "AI Matcher" },
          { id: "activity-guide", label: "Activity Guide" },
          { id: "voice-ai", label: "Farm Voice AI" },
          { id: "dashboard", label: "Dashboard" },
        ];

  const handleSelect = (id: AppSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Single-line Brand Wordmark + Logo */}
        <button
          type="button"
          onClick={() => handleSelect("marketplace")}
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#14532D] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
        >
          <img
            src="/assets/aistudio/__585f7af6.jpeg"
            alt="FarmShare AI logo"
            className="w-8 h-8 rounded-lg object-contain shrink-0"
          />
          <span>FarmShare AI</span>
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5 text-sm font-medium"
        >
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => handleSelect(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] ${
                  active
                    ? "text-[#15803D] border-[#15803D]"
                    : "text-slate-600 border-transparent hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language toggle + Primary auth action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {onToggleLanguage && (
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-pressed={language === "ta"}
              aria-label={
                language === "ta"
                  ? "EN — Switch interface language to English"
                  : "தமிழ் — Switch interface language to Tamil"
              }
              className="px-2.5 py-2 min-h-[38px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {language === "ta" ? "EN" : "தமிழ்"}
            </button>
          )}

          {user ? (
            <button
              key="auth-logout"
              type="button"
              onClick={onLogout}
              title={`Signed in as ${user.full_name} (${user.role})`}
              className="px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
            >
              {user.full_name.split(" ")[0]} · {language === "ta" ? "வெளியேறு" : "Sign Out"}
            </button>
          ) : (
            <button
              key="auth-login"
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-[#15803D] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
            >
              {language === "ta" ? "உள்நுழைக" : "Sign In"}
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-700 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          className="md:hidden bg-white border-t border-slate-200 px-4 py-3 space-y-1"
        >
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => handleSelect(item.id)}
                className={`block w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium ${
                  active ? "bg-[#DCFCE7] text-[#14532D]" : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
