import type { ReactNode } from "react";

/** Props for the shared EmptyState container. */
export interface EmptyStateProps {
  /** Primary empty-state heading. */
  title: string;
  /** Supporting guidance message. */
  description: string;
  /** Optional action button or links rendered below the description. */
  action?: ReactNode;
  /** Optional extra Tailwind classes on the wrapper. */
  className?: string;
}

/** Accessible empty-state card with heading, guidance copy, and optional CTA. */
export function EmptyState({ title, description, action, className = "" }: EmptyStateProps) {
  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 ${className}`.trim()}
    >
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-600 max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
