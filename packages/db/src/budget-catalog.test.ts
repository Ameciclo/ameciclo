import { describe, expect, it } from "vitest";
import { budgetCatalogSchema, getBudgetCatalog, saveBudgetCatalog } from "./budget-catalog";
import { withDb } from "./index";
import seed from "./budget-catalog-seed.json";

describe("budget catalog", () => {
  it("aceita a amostra experimental e rejeita IDs repetidos", () => {
    const parsed = budgetCatalogSchema.parse(seed);
    expect(parsed.classificacoes).toHaveLength(24);
    expect(budgetCatalogSchema.safeParse({ ...parsed, classificacoes: [parsed.classificacoes[0], parsed.classificacoes[0]] }).success).toBe(false);
  });
  it("não aceita uma subação sem código", () => {
    const parsed = budgetCatalogSchema.parse(seed);
    expect(budgetCatalogSchema.safeParse({ ...parsed, classificacoes: [{ ...parsed.classificacoes[0], nivel: "subacao", subacao_codigo: null }] }).success).toBe(false);
  });
});

const url = process.env.TEST_BUDGET_DB;
describe.skipIf(!url)("shared budget catalog", () => {
  it("mantém versões e rejeita edição baseada em versão antiga", async () => {
    await withDb(url!, async (db) => {
      const current = await getBudgetCatalog(db);
      const catalog = budgetCatalogSchema.parse(seed);
      const first = await saveBudgetCatalog(db, { catalog, editor: "teste", expectedId: current?.id ?? null });
      expect(first.ok).toBe(true);
      const stale = await saveBudgetCatalog(db, { catalog, editor: "teste", expectedId: current?.id ?? null });
      expect(stale).toEqual({ ok: false, reason: "conflict" });
      expect((await getBudgetCatalog(db))?.id).toBe(first.ok ? first.id : null);
    });
  });
});
