/** Props for a summary metric KPI card in owner and admin dashboards. */
export interface StatCardProps {
  /** Short descriptive metric label. */
  label: string;
  /** Formatted numeric or currency value displayed prominently. */
  value: string | number;
  /** Optional Tailwind text color class for the value figure. */
  valueClassName?: string;
  /** Optional extra layout classes applied to the card wrapper. */
  className?: string;
}

/** Displays a compact KPI metric card with tabular numeric formatting. */
export function StatCard({
  label,
  value,
  valueClassName = "text-slate-900",
  className = "",
}: StatCardProps) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl p-4 ${className}`.trim()}>
      <div className="text-xs text-slate-600">{label}</div>
      <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${valueClassName}`.trim()}>
        {value}
      </div>
    </div>
  );
}
