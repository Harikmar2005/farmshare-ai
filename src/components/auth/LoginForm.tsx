import type { FormEvent } from "react";

/** Props for the email/password login form tab in AuthModal. */
export interface LoginFormProps {
  /** Controlled email address input value. */
  email: string;
  /** Controlled password input value. */
  password: string;
  /** Whether an authentication request is active. */
  loading: boolean;
  /** Authentication error message string when present. */
  error: string;
  /** Updates the email input state. */
  onEmailChange: (value: string) => void;
  /** Updates the password input state. */
  onPasswordChange: (value: string) => void;
  /** Form submission handler invoking login API. */
  onSubmit: (e: FormEvent) => void;
}

/**
 * Renders the accessible email and password sign-in form.
 */
export function LoginForm({
  email,
  password,
  loading,
  error,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: LoginFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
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
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="farmer@example.com"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
        />
      </div>
      <div>
        <label
          htmlFor="auth-login-password"
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Password
        </label>
        <input
          id="auth-login-password"
          type="password"
          required
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "auth-modal-error" : undefined}
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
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
  );
}
