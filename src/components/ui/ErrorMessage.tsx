import { AlertCircle } from "lucide-react";

/** Props for the shared accessible ErrorMessage alert banner. */
export interface ErrorMessageProps {
  /** Error or warning text to announce; renders nothing when empty. */
  message: string;
  /** Optional DOM ID referenced by aria-describedby. */
  id?: string;
  /** Visual severity tone ("error" red or "warning" amber). */
  tone?: "error" | "warning";
  /** Whether to show the AlertCircle icon. */
  showIcon?: boolean;
  /** Optional extra Tailwind classes. */
  className?: string;
}

const TONE_CLASSES: Record<"error" | "warning", string> = {
  error: "bg-red-50 border-red-200 text-red-700",
  warning: "bg-amber-50 border-amber-200 text-amber-900",
};

/** Accessible alert banner for inline and view-level error feedback. */
export function ErrorMessage({
  message,
  id,
  tone = "error",
  showIcon = false,
  className = "",
}: ErrorMessageProps) {
  if (!message) return null;
  return (
    <div
      id={id}
      role="alert"
      className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {showIcon && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
      <span>{message}</span>
    </div>
  );
}
