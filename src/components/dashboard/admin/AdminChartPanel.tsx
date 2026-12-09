import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Props for AdminChartPanel rendering platform category coverage chart and data table toggle. */
export interface AdminChartPanelProps {
  categoryBreakdown: Array<{ name: string; count: number }>;
  showChartTable: boolean;
  onToggleChartTable: () => void;
}

/** Accessible bar chart and fallback data table showing listings across 8 equipment categories. */
export function AdminChartPanel({
  categoryBreakdown,
  showChartTable,
  onToggleChartTable,
}: AdminChartPanelProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">
          Platform Machinery Coverage Across 8 Categories
        </h2>
        <button
          type="button"
          aria-expanded={showChartTable}
          onClick={onToggleChartTable}
          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer shrink-0"
        >
          {showChartTable ? "Hide data table" : "View data table"}
        </button>
      </div>
      <figure aria-label="Platform Machinery Coverage Across 8 Categories">
        <figcaption className="sr-only">
          {categoryBreakdown.map((c) => `${c.name}: ${c.count} listings`).join("; ")}
        </figcaption>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#15803D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
      {showChartTable && (
        <div className="overflow-x-auto pt-2 border-t border-slate-200">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Equipment listings count by agricultural category</caption>
            <thead className="border-b border-slate-200 text-slate-700">
              <tr>
                <th scope="col" className="py-1.5 pr-4 font-semibold">
                  Category
                </th>
                <th scope="col" className="py-1.5 font-semibold text-right">
                  Listings
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoryBreakdown.map((cat) => (
                <tr key={cat.name}>
                  <td className="py-1.5 pr-4 font-medium text-slate-900">{cat.name}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{cat.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
