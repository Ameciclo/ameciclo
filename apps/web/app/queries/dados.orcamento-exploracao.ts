import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({
  importId: z.number().int().positive().optional(),
  page: z.number().int().min(0).max(10000),
  search: z.string().max(100),
});

const fetchBudgetRows = createServerFn({ method: "GET" })
  .inputValidator((value: unknown) => inputSchema.parse(value))
  .handler(async ({ data }) => {
    // Staging has not been reconciled or approved for public deployment.
    if (!import.meta.env.DEV) return { available: false as const, result: null };
    try {
      const { withDb } = await import("~/lib/db.server");
      const { exploreBudgetImports } = await import("@ameciclo/db/budget-explore");
      return { available: true as const, result: await withDb((db) => exploreBudgetImports(db, data)) };
    } catch (error) {
      console.error("Não foi possível consultar dados orçamentários locais:", error);
      return { available: false as const, result: null };
    }
  });

export const budgetExploreQueryOptions = (input: z.infer<typeof inputSchema>) => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "exploracao-dev", input],
  queryFn: () => fetchBudgetRows({ data: input }),
  staleTime: 60_000,
});
