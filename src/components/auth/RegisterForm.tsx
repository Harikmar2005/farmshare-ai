import type { FormEvent } from "react";

const DISTRICTS = ["Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];
const INPUT_CLS =
  "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]";

/** Props for the farmer and equipment owner registration form in AuthModal. */
export interface RegisterFormProps {
  /** Selected account role (farmer or equipment owner). */
  regRole: "farmer" | "owner";
  /** Controlled full name field. */
  fullName: string;
  /** Controlled email address field. */
  regEmail: string;
  /** Controlled phone number field. */
  phone: string;
  /** Controlled password field. */
  regPassword: string;
  /** Selected Tamil Nadu district. */
  district: string;
  /** Controlled town or village field. */
  town: string;
  /** Controlled farm size in acres (farmer role). */
  acres: string;
  /** Controlled primary crops list (farmer role). */
  crops: string;
  /** Controlled rental business name (owner role). */
  businessName: string;
  /** Whether account creation is currently in flight. */
  loading: boolean;
  /** Validation or API error message if present. */
  error: string;
  /** Updates selected account role. */
  onRoleChange: (role: "farmer" | "owner") => void;
  /** Updates full name input. */
  onFullNameChange: (val: string) => void;
  /** Updates email input. */
  onRegEmailChange: (val: string) => void;
  /** Updates phone input. */
  onPhoneChange: (val: string) => void;
  /** Updates password input. */
  onRegPasswordChange: (val: string) => void;
  /** Updates district select value. */
  onDistrictChange: (val: string) => void;
  /** Updates town/village input. */
  onTownChange: (val: string) => void;
  /** Updates farm size acres input. */
  onAcresChange: (val: string) => void;
  /** Updates primary crops input. */
  onCropsChange: (val: string) => void;
  /** Updates rental business name input. */
  onBusinessNameChange: (val: string) => void;
  /** Submits the registration form. */
  onSubmit: (e: FormEvent) => void;
}

/** Renders the registration form supporting farmer and equipment owner onboarding. */
export function RegisterForm(props: RegisterFormProps) {
  const { regRole, district, acres, crops, businessName, loading, error, onSubmit } = props;
  const fields = [
    {
      id: "auth-reg-name",
      label: "Full Name",
      type: "text",
      value: props.fullName,
      onChange: props.onFullNameChange,
      placeholder: "e.g., Selvaraj Mani",
      required: true,
    },
    {
      id: "auth-reg-phone",
      label: "Phone Number",
      type: "tel",
      value: props.phone,
      onChange: props.onPhoneChange,
      placeholder: "+91 98400 12345",
      required: true,
    },
    {
      id: "auth-reg-email",
      label: "Email",
      type: "email",
      value: props.regEmail,
      onChange: props.onRegEmailChange,
      placeholder: "you@example.com",
      required: true,
      validateError: true,
    },
    {
      id: "auth-reg-password",
      label: "Password (min 8 chars, letter + number)",
      type: "password",
      value: props.regPassword,
      onChange: props.onRegPasswordChange,
      placeholder: "e.g., Harvest2025",
      required: true,
      minLength: 8,
      validateError: true,
    },
    {
      id: "auth-reg-town",
      label: "Town / Village",
      type: "text",
      value: props.town,
      onChange: props.onTownChange,
      placeholder: "e.g., Orathanadu",
    },
  ];

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <span className="block text-xs font-medium text-slate-700 mb-1.5">Account Role</span>
        <div className="flex gap-2" role="group" aria-label="Account role">
          {(
            [
              { role: "farmer", label: "Farmer (Rent Machinery)" },
              { role: "owner", label: "Equipment Owner (List Machinery)" },
            ] as const
          ).map((item) => (
            <button
              key={item.role}
              type="button"
              aria-pressed={regRole === item.role}
              onClick={() => props.onRoleChange(item.role)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                regRole === item.role
                  ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                  : "border-slate-200 text-slate-700"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((f) => (
          <div key={f.id}>
            <label htmlFor={f.id} className="block text-xs font-medium text-slate-700 mb-1">
              {f.label}
            </label>
            <input
              id={f.id}
              type={f.type}
              required={f.required}
              minLength={f.minLength}
              aria-invalid={f.validateError ? Boolean(error) : undefined}
              aria-describedby={f.validateError && error ? "auth-modal-error" : undefined}
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
              placeholder={f.placeholder}
              className={INPUT_CLS}
            />
          </div>
        ))}
        <div>
          <label
            htmlFor="auth-reg-district"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            District
          </label>
          <select
            id="auth-reg-district"
            value={district}
            onChange={(e) => props.onDistrictChange(e.target.value)}
            className={INPUT_CLS}
          >
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {regRole === "farmer" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="auth-reg-acres"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Farm Size (Acres)
            </label>
            <input
              id="auth-reg-acres"
              type="number"
              step="0.5"
              min="0.5"
              value={acres}
              onChange={(e) => props.onAcresChange(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label
              htmlFor="auth-reg-crops"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Primary Crops
            </label>
            <input
              id="auth-reg-crops"
              type="text"
              value={crops}
              onChange={(e) => props.onCropsChange(e.target.value)}
              placeholder="Paddy, Groundnut, Sugarcane"
              className={INPUT_CLS}
            />
          </div>
        </div>
      ) : (
        <div>
          <label
            htmlFor="auth-reg-business"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Rental Center / Business Name
          </label>
          <input
            id="auth-reg-business"
            type="text"
            value={businessName}
            onChange={(e) => props.onBusinessNameChange(e.target.value)}
            placeholder="e.g., Cauvery Agro Hiring Center"
            className={INPUT_CLS}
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
  );
}
