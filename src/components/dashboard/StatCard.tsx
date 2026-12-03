export interface StatCardProps {
  label: string;
  value: string | number;
  valueClassName?: string;
  className?: string;
}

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
