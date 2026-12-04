import catalog from "./budget-catalog-seed.json";
import { budgetCatalogSchema } from "./budget-catalog";

// Curated research sample, not a complete universe and not reconciled data.
export const initialBudgetCatalog = budgetCatalogSchema.parse(catalog);
