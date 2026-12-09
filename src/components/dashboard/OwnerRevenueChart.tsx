import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatInr } from "../../lib/formatters.ts";

/** Props for the owner monthly rental revenue chart panel. */
export interface OwnerRevenueChartProps {
  /** Monthly series of rental counts and revenue totals. */
  series: Array<{ month: string; rentals: number; revenue: number }>;
}

/**
 * Renders the Recharts monthly rental revenue bar chart for the owner dashboard,
 * paired with a screen-reader summary and toggleable accessible HTML data table.
 */
export function OwnerRevenueChart({ series }: OwnerRevenueChartProps) {
  const [showTable, setShowTable] = useState(false);

  const summaryText =
    series.length > 0
      ? `Monthly rental revenue chart showing ${series.map((s) => `${s.month}: ${formatInr(s.revenue)} across ${s.rentals} rentals`).join("; ")}.`
      : "No monthly rental revenue data available yet.";

  return (
    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Monthly Rental Revenue (₹)</h2>
        <button
          type="button"
          aria-expanded={showTable}
          onClick={() => setShowTable((prev) => !prev)}
          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer shrink-0"
        >
          {showTable ? "Hide data table" : "View data table"}
        </button>
      </div>

      <figure aria-label="Monthly Rental Revenue Chart">
        <figcaption className="sr-only">{summaryText}</figcaption>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="revenue" fill="#15803D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>

      {showTable && (
        <div className="overflow-x-auto pt-2 border-t border-slate-200">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Monthly rental counts and revenue in Indian Rupees
            </caption>
            <thead className="border-b border-slate-200 text-slate-700">
              <tr>
                <th scope="col" className="py-1.5 pr-4 font-semibold">
                  Month
                </th>
                <th scope="col" className="py-1.5 pr-4 font-semibold text-right">
                  Rentals
                </th>
                <th scope="col" className="py-1.5 font-semibold text-right">
                  Revenue (₹)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {series.map((row) => (
                <tr key={row.month}>
                  <td className="py-1.5 pr-4 font-medium text-slate-900">{row.month}</td>
                  <td className="py-1.5 pr-4 text-right font-mono tabular-nums">{row.rentals}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">
                    {formatInr(row.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
