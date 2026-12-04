// Sample-only mode distribution with exact integer cents arithmetic; never
// splits a multi-mode proposal across modes.
import type { BudgetCatalog } from "@ameciclo/db/budget-catalog";

type Classification = BudgetCatalog["classificacoes"][number];

const toCents = (value: string): bigint => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};

export function centsToDecimal(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  return `${negative ? "-" : ""}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

export type ModeSampleRow = { mode: string; count: number; sum: string | null; cents: bigint | null };
export type ModeSample = {
  rows: ModeSampleRow[];
  totalProposals: number;
  withValue: number;
  withoutValue: number;
  multiMode: number;
  sampleTotal: string | null;
};

// The distribution covers only the AI sample with a documented LOA prediction
// for the requested entity and year; it is never the budget universe.
export function modeSample(classificacoes: Classification[], ente: "recife" | "pe", exercicio: number): ModeSample {
  const scoped = classificacoes.filter((item) =>
    item.ente === (ente === "pe" ? "pernambuco" : "recife") &&
    item.exercicio === exercicio && item.inclusao_proposta === "incluída");
  const buckets = new Map<string, { count: number; cents: bigint | null }>();
  let withValue = 0;
  let withoutValue = 0;
  let multiMode = 0;
  let totalCents: bigint | null = null;
  for (const item of scoped) {
    const value = item.nivel === "acao" && item.dotacao_loa_nominal_documentada_brl ? item.dotacao_loa_nominal_documentada_brl : null;
    const key = item.modos_propostos.length === 1 ? item.modos_propostos[0]! : "multiplas_sem_divisao";
    if (item.modos_propostos.length > 1) multiMode++;
    const bucket = buckets.get(key) ?? { count: 0, cents: null };
    bucket.count++;
    if (value) {
      withValue++;
      const cents = toCents(value);
      bucket.cents = (bucket.cents ?? 0n) + cents;
      totalCents = (totalCents ?? 0n) + cents;
    } else withoutValue++;
    buckets.set(key, bucket);
  }
  const rows = [...buckets.entries()]
    .map(([mode, bucket]) => ({ mode, count: bucket.count, cents: bucket.cents, sum: bucket.cents === null ? null : centsToDecimal(bucket.cents) }))
    .sort((a, b) => {
      if (a.cents === null && b.cents === null) return b.count - a.count;
      if (a.cents === null) return 1;
      if (b.cents === null) return -1;
      if (a.cents === b.cents) return b.count - a.count;
      return a.cents < b.cents ? 1 : -1;
    });
  return { rows, totalProposals: scoped.length, withValue, withoutValue, multiMode, sampleTotal: totalCents === null ? null : centsToDecimal(totalCents) };
}

// Count evolution of classified proposals per year and mode; financial series
// by mode still require reconciliation and human validation.
export function modeCountsByYear(classificacoes: Classification[], ente: "recife" | "pe") {
  const scoped = classificacoes.filter((item) => item.ente === (ente === "pe" ? "pernambuco" : "recife"));
  const years = new Map<number, Map<string, number>>();
  for (const item of scoped) {
    const year = years.get(item.exercicio) ?? new Map<string, number>();
    for (const mode of item.modos_propostos) year.set(mode, (year.get(mode) ?? 0) + 1);
    years.set(item.exercicio, year);
  }
  return years;
}
