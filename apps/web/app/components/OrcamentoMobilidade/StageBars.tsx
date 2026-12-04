import { budgetCurrency } from "./format";

type Stage = { label: string; value: string | null };

// The bars compare fields in one source row; they never aggregate rows or stages.
export function StageBars({ stages }: { stages: Stage[] }) {
  const available = stages.filter((stage) => stage.value !== null);
  const max = Math.max(0, ...available.map((stage) => Math.abs(Number(stage.value))));
  if (!available.length) return <p className="text-sm">Valores financeiros não informados nesta linha.</p>;
  return <div className="space-y-3">
    {available.map((stage) => <div key={stage.label} className="text-sm">
      <div className="flex flex-wrap justify-between gap-1"><span>{stage.label}</span><span className="font-medium tabular-nums">{budgetCurrency(stage.value) ?? "Não informado"}</span></div>
      <div className="mt-1 h-3 rounded bg-gray-100" aria-hidden="true"><div className={`h-3 rounded ${Number(stage.value) < 0 ? "bg-orange-500" : "bg-ameciclo"}`} style={{ width: `${max ? Math.abs(Number(stage.value)) / max * 100 : 0}%` }} /></div>
    </div>)}
  </div>;
}
