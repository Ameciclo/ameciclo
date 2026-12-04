import { initialBudgetCatalog } from "@ameciclo/db/budget-catalog-seed";

// A usable research sample should not depend on a configured database. The
// fallback is never presented as a complete or verified financial publication.
export async function readBudgetCatalog() {
  try {
    const { withDb } = await import("~/lib/db.server");
    const { getBudgetCatalog } = await import("@ameciclo/db/budget-catalog");
    const shared = await withDb(getBudgetCatalog);
    if (shared) return { catalog: shared.catalog, version: shared.id, origin: "compartilhado" as const, unavailable: false };
    return { catalog: initialBudgetCatalog, version: null, origin: "inicial" as const, unavailable: false };
  } catch (error) {
    console.error("Catálogo compartilhado indisponível; usando amostra inicial:", error);
    return { catalog: initialBudgetCatalog, version: null, origin: "inicial" as const, unavailable: true };
  }
}
