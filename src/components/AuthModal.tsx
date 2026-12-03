import { useEffect, useState } from "react";
import { X, ShieldCheck, User, Tractor } from "lucide-react";
import { apiFetch, setAuthToken } from "../lib/api.ts";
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

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    apiFetch<{ accounts: DemoAccountSummary[] }>("/api/auth/demo-accounts")
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDemoSignIn = async (userId: number) => {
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
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Sign In to FarmShare AI
            </h2>
            <p className="text-xs text-slate-500">
              Farmer marketplace, equipment owner portal, and platform moderation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setTab("demo")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "demo"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Demo Accounts
            </button>
            <button
              type="button"
              onClick={() => setTab("login")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "login"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Email Sign In
            </button>
            <button
              type="button"
              onClick={() => setTab("register")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === "register"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="p-6">
          {tab === "demo" && (
            <div className="space-y-5">
              <p className="text-xs text-slate-600">
                Select any demonstration profile below to explore role-specific dashboards and simulated bookings.
              </p>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <User className="w-4 h-4 text-[#15803D]" />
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
                      <div className="text-xs text-slate-500 mt-0.5">
                        {f.farmer_district} · {f.farm_size_acres} acres · {f.primary_crops}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <Tractor className="w-4 h-4 text-[#15803D]" />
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
                      <div className="text-xs text-slate-500 mt-0.5">
                        {o.full_name} · {o.owner_district} · {o.verification_status}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" />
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
                      <div className="text-xs text-slate-500 mt-0.5">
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="farmer@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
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
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account Role
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRegRole("farmer")}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                      regRole === "farmer"
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    Farmer (Rent Machinery)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegRole("owner")}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                      regRole === "owner"
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    Equipment Owner (List Machinery)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Selvaraj Mani"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98400 12345"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 6 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    District
                  </label>
                  <select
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Town / Village
                  </label>
                  <input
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
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Farm Size (Acres)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={acres}
                      onChange={(e) => setAcres(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Primary Crops
                    </label>
                    <input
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rental Center / Business Name
                  </label>
                  <input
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
