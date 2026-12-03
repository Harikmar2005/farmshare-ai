import { useEffect, useRef, useState } from "react";
import { X, ShieldCheck, User, Tractor } from "lucide-react";
import { apiFetch, setAuthToken } from "../lib/api.ts";
import { useFocusTrap } from "../lib/useFocusTrap.ts";
import type { DemoAccountSummary, UserAccount } from "../types.ts";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserAccount) => void;
}

const DISTRICTS = [
  "Thanjavur",
  "Trichy",
  "Madurai",
  "Coimbatore",
  "Salem",
  "Erode",
  "Chennai",
];

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<"demo" | "login" | "register">("demo");
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Login form
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register form
  const [regRole, setRegRole] = useState<"farmer" | "owner">("farmer");
  const [fullName, setFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [district, setDistrict] = useState("Thanjavur");
  const [town, setTown] = useState("");
  const [acres, setAcres] = useState("2.5");
  const [crops, setCrops] = useState("Paddy, Black Gram");
  const [businessName, setBusinessName] = useState("");
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    apiFetch<{ accounts: DemoAccountSummary[] }>("/api/auth/demo-accounts", {
      dedupeKey: "demo-accounts",
    })
      .then((res) => {
        if (!cancelled) {
          setDemoAccounts(res.accounts);
          setError("");
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDemoSignIn = async (userId: number) => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>(
        "/api/auth/demo-login",
        {
          method: "POST",
          body: JSON.stringify({ userId }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/[0-9]/.test(regPassword)) {
      setError("Password must be at least 8 characters and include both letters and numbers.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            full_name: fullName,
            email: regEmail,
            phone,
            password: regPassword,
            role: regRole,
            district,
            town: town || district,
            village: town || district,
            farm_size_acres: Number(acres) || 2.5,
            primary_crops: crops,
            business_name: businessName,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const demoFarmers = demoAccounts.filter((a) => a.role === "farmer");
  const demoOwners = demoAccounts.filter((a) => a.role === "owner");
  const demoAdmins = demoAccounts.filter((a) => a.role === "admin");

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        tabIndex={-1}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-lg focus:outline-none"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
              Sign In to FarmShare AI
            </h2>
            <p className="text-xs text-slate-600">
              Farmer marketplace, equipment owner portal, and platform moderation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div
            role="tablist"
            aria-label="Authentication methods"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit"
          >
            <button
              id="auth-tab-demo"
              type="button"
              role="tab"
              aria-selected={tab === "demo"}
              aria-controls="auth-tabpanel"
              onClick={() => setTab("demo")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "demo"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Demo Accounts
            </button>
            <button
              id="auth-tab-login"
              type="button"
              role="tab"
              aria-selected={tab === "login"}
              aria-controls="auth-tabpanel"
              onClick={() => setTab("login")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "login"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Email Sign In
            </button>
            <button
              id="auth-tab-register"
              type="button"
              role="tab"
              aria-selected={tab === "register"}
              aria-controls="auth-tabpanel"
              onClick={() => setTab("register")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "register"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        {error && (
          <div
            id="auth-modal-error"
            role="alert"
            className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div id="auth-tabpanel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`} className="p-6">
          {tab === "demo" && (
            <div className="space-y-5">
              <p className="text-xs text-slate-600">
                Select any demonstration profile below to explore role-specific dashboards and simulated bookings.
              </p>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <User className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  <span>Demo Farmers ({demoFarmers.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {demoFarmers.slice(0, 6).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoSignIn(f.id)}
                      className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900">{f.full_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {f.farmer_district} · {f.farm_size_acres} acres · {f.primary_crops}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <Tractor className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  <span>Demo Equipment Owners ({demoOwners.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {demoOwners.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoSignIn(o.id)}
                      className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900">{o.business_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {o.full_name} · {o.owner_district} · {o.verification_status}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  <span>Demo Admin</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {demoAdmins.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoSignIn(a.id)}
                      className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900">{a.full_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Verify owners, inspect reported listings, and view platform usage
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-login-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-login-email"
                  type="email"
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "auth-modal-error" : undefined}
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="farmer@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div>
                <label htmlFor="auth-login-password" className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="auth-login-password"
                  type="password"
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "auth-modal-error" : undefined}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}

          {tab === "register" && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account Role
                </span>
                <div className="flex gap-2" role="group" aria-label="Account role">
                  <button
                    type="button"
                    aria-pressed={regRole === "farmer"}
                    onClick={() => setRegRole("farmer")}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                      regRole === "farmer"
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-slate-200 text-slate-700"
                    }`}
                  >
                    Farmer (Rent Machinery)
                  </button>
                  <button
                    type="button"
                    aria-pressed={regRole === "owner"}
                    onClick={() => setRegRole("owner")}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                      regRole === "owner"
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-slate-200 text-slate-700"
                    }`}
                  >
                    Equipment Owner (List Machinery)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-reg-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Selvaraj Mani"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-reg-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="auth-reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98400 12345"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-reg-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    id="auth-reg-email"
                    type="email"
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "auth-modal-error" : undefined}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-reg-password" className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 8 chars, letter + number)
                  </label>
                  <input
                    id="auth-reg-password"
                    type="password"
                    required
                    minLength={8}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "auth-modal-error" : undefined}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="e.g., Harvest2025"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-reg-district" className="block text-xs font-medium text-slate-700 mb-1">
                    District
                  </label>
                  <select
                    id="auth-reg-district"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  >
                    {DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="auth-reg-town" className="block text-xs font-medium text-slate-700 mb-1">
                    Town / Village
                  </label>
                  <input
                    id="auth-reg-town"
                    type="text"
                    value={town}
                    onChange={(e) => setTown(e.target.value)}
                    placeholder="e.g., Orathanadu"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              {regRole === "farmer" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-reg-acres" className="block text-xs font-medium text-slate-700 mb-1">
                      Farm Size (Acres)
                    </label>
                    <input
                      id="auth-reg-acres"
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={acres}
                      onChange={(e) => setAcres(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-reg-crops" className="block text-xs font-medium text-slate-700 mb-1">
                      Primary Crops
                    </label>
                    <input
                      id="auth-reg-crops"
                      type="text"
                      value={crops}
                      onChange={(e) => setCrops(e.target.value)}
                      placeholder="Paddy, Groundnut, Sugarcane"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="auth-reg-business" className="block text-xs font-medium text-slate-700 mb-1">
                    Rental Center / Business Name
                  </label>
                  <input
                    id="auth-reg-business"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Cauvery Agro Hiring Center"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? "Creating account..." : "Create Account"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
