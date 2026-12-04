import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const input = z.object({
  year: z.number().int().min(1900).max(2100),
  program: z.string().regex(/^\d{1,12}$/),
  action: z.string().regex(/^\d{1,12}$/),
});
const fetchTotals = createServerFn({ method: "GET" }).inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    if (!import.meta.env.DEV) return { available: false as const, totals: null };
    try {
      const { withDb } = await import("~/lib/db.server");
      const { getRecifeActionTotals } = await import("@ameciclo/db/budget-explore");
      return { available: true as const, totals: await withDb((db) => getRecifeActionTotals(db, data)) };
    } catch (error) {
      console.error("Não foi possível consultar os totais da ação:", error);
      return { available: false as const, totals: null };
    }
  });

const fetchRows = createServerFn({ method: "GET" }).inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    if (!import.meta.env.DEV) return { available: false as const, result: null };
    try {
      const { withDb } = await import("~/lib/db.server");
      const { getRecifeActionRows } = await import("@ameciclo/db/budget-explore");
      return { available: true as const, result: await withDb((db) => getRecifeActionRows(db, data)) };
    } catch (error) {
      console.error("Não foi possível consultar a ação orçamentária:", error);
      return { available: false as const, result: null };
    }
  });

export const budgetOfficialActionQuery = (data: z.infer<typeof input>) => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "acao-oficial-dev", data],
  queryFn: () => fetchRows({ data }),
  staleTime: 60_000,
});

export const budgetActionTotalsQuery = (data: z.infer<typeof input>) => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "acao-totais-dev", data],
  queryFn: () => fetchTotals({ data }),
  staleTime: 60_000,
});
