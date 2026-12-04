import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const input = z.object({ year: z.number().int().min(1900).max(2100), program: z.string().regex(/^\d{1,12}$/) });

// Yearly sums are a working hypothesis over official rows, gated to development
// until the semantics of each format are reconciled and documented publicly.
const fetchSeries = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    if (!import.meta.env.DEV) return { available: false as const, recife: [], recifeDetalhada: [], pe: [], peLoa: [], share: null };
    try {
      const { withDb } = await import("~/lib/db.server");
      const { getBudgetYearSeries, getBudgetProgramShare } = await import("@ameciclo/db/budget-explore");
      return {
        available: true as const,
        ...(await withDb(async (db) => ({
          recife: await getBudgetYearSeries(db, "recife"),
          recifeDetalhada: await getBudgetYearSeries(db, "recife-detalhada"),
          pe: await getBudgetYearSeries(db, "pe"),
          peLoa: await getBudgetYearSeries(db, "pe-loa"),
          // The funcional format exists from 2024; older years fall back to the
          // detailed execution file, which has no dotação columns.
          share: await getBudgetProgramShare(db, { source: "recife", year: data.year, program: data.program })
            ?? await getBudgetProgramShare(db, { source: "recife-detalhada", year: data.year, program: data.program }),
        }))),
      };
    } catch (error) {
      console.error("Não foi possível consultar a série orçamentária:", error);
      return { available: false as const, recife: [], recifeDetalhada: [], pe: [], peLoa: [], share: null };
    }
  });

export const budgetSeriesQueryOptions = (data: z.infer<typeof input>) => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "serie", data],
  queryFn: () => fetchSeries({ data }),
  staleTime: 60_000,
});
