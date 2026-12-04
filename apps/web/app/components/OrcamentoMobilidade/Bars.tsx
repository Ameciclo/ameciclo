import { budgetCurrency } from "./format";

export type BarRow = { label: string; value: string | null; note?: string };

// Horizontal bars scaled by the largest absolute value of the set. A null value
// renders no bar: absence of information is never drawn as zero.
export function Bars({ rows, emptyText }: { rows: BarRow[]; emptyText: string }) {
  const available = rows.filter((row) => row.value !== null);
  if (!available.length) return <p className="text-sm text-gray-600">{emptyText}</p>;
  const max = Math.max(0, ...available.map((row) => Math.abs(Number(row.value))));
  return <div className="space-y-3">
    {rows.map((row) => <div key={row.label} className="text-sm">
      <div className="flex flex-wrap justify-between gap-x-3"><span>{row.label}{row.note && <span className="text-gray-500"> · {row.note}</span>}</span><span className="font-medium tabular-nums">{row.value === null ? "—" : budgetCurrency(row.value)}</span></div>
      <div className="mt-1 h-3 rounded bg-gray-100" aria-hidden="true">
        {row.value !== null && <div className={`h-3 rounded ${Number(row.value) < 0 ? "bg-orange-500" : "bg-ameciclo"}`} style={{ width: `${max ? Math.abs(Number(row.value)) / max * 100 : 0}%` }} />}
      </div>
    </div>)}
  </div>;
}
