import { X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { ApiError, apiFetch, setAuthToken } from "../lib/api.ts";
import { useFocusTrap } from "../lib/useFocusTrap.ts";
import type { DemoAccountSummary, UserAccount } from "../types.ts";
import { DemoAccountsTab } from "./auth/DemoAccountsTab.tsx";
import { LoginForm } from "./auth/LoginForm.tsx";
import { RegisterForm } from "./auth/RegisterForm.tsx";

/** Props for the accessible authentication modal dialog. */
export interface AuthModalProps {
  /** Controls whether the authentication modal dialog is visible. */
  isOpen: boolean;
  /** Callback invoked when the modal is dismissed. */
  onClose: () => void;
  /** Callback invoked with the authenticated user account upon success. */
  onAuthenticated: (user: UserAccount) => void;
}

const AUTH_TABS = [
  { id: "demo", label: "Demo Accounts" },
  { id: "login", label: "Email Sign In" },
  { id: "register", label: "Create Account" },
] as const;

/**
 * Accessible modal supporting demo account sign-in, email login, and new account registration.
 */
export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<"demo" | "login" | "register">("demo");
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountSummary[]>([]);
  const [demoError, setDemoError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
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
          setDemoError("");
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDemoAccounts([]);
          setDemoError(
            err instanceof ApiError && err.status === 404
              ? "Demo accounts are disabled in this environment. Use Email Sign In or Create Account."
              : "Could not load demo accounts right now. Use Email Sign In or Create Account."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const submitAuth = async (url: string, body: Record<string, unknown>, fallbackError: string) => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>(url, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitAuth(
      "/api/auth/login",
      { email: loginEmail, password: loginPassword },
      "Invalid email or password"
    );
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/[0-9]/.test(regPassword)) {
      setError("Password must be at least 8 characters and include both letters and numbers.");
      return;
    }
    await submitAuth(
      "/api/auth/register",
      {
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
      },
      "Registration failed"
    );
  };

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
            {AUTH_TABS.map((item) => (
              <button
                key={item.id}
                id={`auth-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                aria-controls="auth-tabpanel"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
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
            <DemoAccountsTab
              demoAccounts={demoAccounts}
              demoError={demoError}
              loading={loading}
              onSignIn={(userId) =>
                void submitAuth("/api/auth/demo-login", { userId }, "Demo login failed")
              }
            />
          )}
          {tab === "login" && (
            <LoginForm
              email={loginEmail}
              password={loginPassword}
              loading={loading}
              error={error}
              onEmailChange={setLoginEmail}
              onPasswordChange={setLoginPassword}
              onSubmit={(e) => void handleLoginSubmit(e)}
            />
          )}
          {tab === "register" && (
            <RegisterForm
              regRole={regRole}
              fullName={fullName}
              regEmail={regEmail}
              phone={phone}
              regPassword={regPassword}
              district={district}
              town={town}
              acres={acres}
              crops={crops}
              businessName={businessName}
              loading={loading}
              error={error}
              onRoleChange={setRegRole}
              onFullNameChange={setFullName}
              onRegEmailChange={setRegEmail}
              onPhoneChange={setPhone}
              onRegPasswordChange={setRegPassword}
              onDistrictChange={setDistrict}
              onTownChange={setTown}
              onAcresChange={setAcres}
              onCropsChange={setCrops}
              onBusinessNameChange={setBusinessName}
              onSubmit={(e) => void handleRegisterSubmit(e)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
