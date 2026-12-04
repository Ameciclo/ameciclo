import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";

const fetchStatus = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { withDb } = await import("~/lib/db.server");
    const { getBudgetSourceStatus } = await import("@ameciclo/db/budget-explore");
    return { sources: await withDb(getBudgetSourceStatus), unavailable: false };
  } catch (error) {
    console.error("Erro ao carregar situação das fontes orçamentárias:", error);
    return { sources: [], unavailable: true };
  }
});

export const budgetSourcesQueryOptions = () => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "fontes"],
  queryFn: () => fetchStatus(),
  staleTime: 60_000,
});
