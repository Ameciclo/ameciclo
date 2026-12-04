import { createServerFn } from "@tanstack/react-start";
import { budgetCatalogSchema } from "@ameciclo/db/budget-catalog";

export const loadSharedBudgetCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const { withDb } = await import("~/lib/db.server");
  const { getBudgetCatalog } = await import("@ameciclo/db/budget-catalog");
  return withDb(getBudgetCatalog);
});

// Do not persist the key in localStorage, URL, logs or the database. A missing or
// short secret closes writes, even if the rest of the admin is accessible.
export const saveSharedBudgetCatalog = createServerFn({ method: "POST" })
  .validator((value: unknown) => value)
  .handler(async ({ data }) => {
    if (!data || typeof data !== "object") throw new Error("Dados inválidos");
    const input = data as { key?: unknown; editor?: unknown; expectedId?: unknown; catalog?: unknown };
    const { env } = await import("cloudflare:workers");
    const secret = env.BUDGET_EDITOR_KEY;
    if (!secret || secret.length < 32 || typeof input.key !== "string" || input.key.length > 512) throw new Error("Edição compartilhada não configurada ou chave inválida.");
    const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
    const [a, b] = await Promise.all([digest(secret), digest(input.key)]);
    let difference = 0; for (let i = 0; i < a.length; i++) difference |= a[i]! ^ b[i]!;
    if (difference) throw new Error("Edição compartilhada não configurada ou chave inválida.");
    if (typeof input.editor !== "string" || !input.editor.trim() || input.editor.length > 120 ||
        !(input.expectedId === null || (typeof input.expectedId === "number" && Number.isSafeInteger(input.expectedId) && input.expectedId > 0))) throw new Error("Autor ou versão inválidos");
    if (JSON.stringify(input.catalog).length > 2_000_000) throw new Error("Catálogo muito grande");
    const catalog = budgetCatalogSchema.parse(input.catalog);
    const { withDb } = await import("~/lib/db.server");
    const { saveBudgetCatalog } = await import("@ameciclo/db/budget-catalog");
    return withDb((db) => saveBudgetCatalog(db, { catalog, expectedId: input.expectedId as number | null, editor: input.editor!.toString().trim() }));
  });
