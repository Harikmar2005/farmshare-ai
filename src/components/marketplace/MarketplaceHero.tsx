import { Mic, Search, Sparkles, X } from "lucide-react";

import type { AppSection } from "../Navbar.tsx";
import { Button } from "../ui/Button.tsx";

/** Props for the MarketplaceHero banner, search bar, and dismissible onboarding guide. */
export interface MarketplaceHeroProps {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSubmitSearch: () => void;
  lowBandwidth: boolean;
  showOnboarding: boolean;
  onDismissOnboarding: () => void;
  onNavigate: (section: AppSection) => void;
}

/** Renders the hero search header, AI quick links, and dismissible How FarmShare AI Works strip. */
export function MarketplaceHero({
  searchInput,
  onSearchInputChange,
  onSubmitSearch,
  lowBandwidth,
  showOnboarding,
  onDismissOnboarding,
  onNavigate,
}: MarketplaceHeroProps) {
  return (
    <>
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#15803D]">
                Share Equipment. Empower Farmers. Grow Together.
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mt-2 tracking-tight text-balance">
                Community agricultural machinery sharing across Tamil Nadu
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed max-w-xl">
                Discover tractors, rice transplanters, solar pumps, drone sprayers, harvesters, and
                small hand tools from verified local owners at transparent hourly and daily rates.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitSearch();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <label htmlFor="marketplace-search" className="sr-only">
                  Search agricultural machinery, crops, or districts
                </label>
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2"
                />
                <input
                  id="marketplace-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => onSearchInputChange(e.target.value)}
                  placeholder="Search tractor, drone, solar pump, paddy, Thanjavur..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-[#F8FAF5] focus:bg-white focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <Button type="submit" size="md" className="px-5 whitespace-nowrap">
                Search Machinery
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="soft" size="sm" onClick={() => onNavigate("ai-matcher")}>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                AI Equipment Matcher
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onNavigate("voice-ai")}>
                <Mic className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                Farm Voice AI (தமிழ்)
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6">
            {lowBandwidth ? (
              <div className="rounded-xl border border-slate-200 bg-[#EEF4E9] p-6 h-full min-h-[220px] flex flex-col justify-center space-y-2">
                <div className="text-xs font-semibold text-[#14532D]">
                  Low-Bandwidth Rural Mode Active
                </div>
                <div className="text-lg font-bold text-slate-900">
                  28 Verified Machines Across 8 Categories & 7 Tamil Nadu Districts
                </div>
                <p className="text-sm text-slate-700">
                  Heavy photos and map tiles are hidden to save mobile data on 2G/3G rural networks.
                  Switch back to Standard View anytime below.
                </p>
              </div>
            ) : (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 h-64 sm:h-80 lg:h-full min-h-[280px]">
                <img
                  src="/src/assets/images/hero_farmland_tn_1796303239560.webp"
                  alt="Paddy field cultivation in Thanjavur, Tamil Nadu"
                  width={1200}
                  height={670}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-5">
                  <div className="text-white">
                    <div className="text-xs text-emerald-200">
                      Demonstration Dataset · 7 Tamil Nadu Districts
                    </div>
                    <div className="text-base font-semibold mt-0.5">
                      28 machines across 8 agricultural categories ready for booking
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {showOnboarding && (
        <section aria-labelledby="onboarding-title" className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="onboarding-title" className="text-base font-semibold text-slate-900">
                  How FarmShare AI Works
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Affordable community mechanization for small & marginal farmers and verified local
                  owners
                </p>
              </div>
              <button
                type="button"
                onClick={onDismissOnboarding}
                aria-label="Dismiss How It Works guide"
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-[#F8FAF5] border border-slate-200">
                <div className="font-semibold text-[#14532D]">1. Discover or Ask AI</div>
                <p className="text-slate-700 mt-1">
                  Search 8 machinery categories by district, use the 7-factor AI Matcher, or ask in
                  Tamil with Farm Voice AI.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAF5] border border-slate-200">
                <div className="font-semibold text-[#14532D]">2. Check Dates & Book</div>
                <p className="text-slate-700 mt-1">
                  Inspect hourly/daily rates and real-time calendar availability before sending a
                  conflict-free booking request.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAF5] border border-slate-200">
                <div className="font-semibold text-[#14532D]">3. Share & Earn (Owners)</div>
                <p className="text-slate-700 mt-1">
                  Verified equipment owners list tractors, irrigation pumps, sprayers, or hand tools
                  and manage bookings from one dashboard.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
