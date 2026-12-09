import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "green" | "amber" | "red";

/** Props for the shared compact Badge label. */
export interface BadgeProps {
  /** Color tone for the badge. */
  tone?: BadgeTone;
  /** Optional extra Tailwind classes. */
  className?: string;
  /** Badge contents. */
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  green: "bg-[#DCFCE7] text-[#14532D] border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200",
};

/** Compact label badge for metadata, tags, and counts. */
export function Badge({ tone = "neutral", className = "", children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
