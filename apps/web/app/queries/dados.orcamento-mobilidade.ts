import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
const fetchBudgetCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const { readBudgetCatalog } = await import("~/lib/budget.server");
  return readBudgetCatalog();
});

export const budgetCatalogQueryOptions = () => queryOptions({
  queryKey: ["dados", "orcamento-mobilidade", "catalogo"],
  queryFn: () => fetchBudgetCatalog(),
  staleTime: 60_000,
});
