import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withDb } from "./index";
import { stageBudgetImport, type BudgetStageRow } from "./budget-stage";

// Opt-in: a migrated disposable database, never an application database.
const url = process.env.TEST_BUDGET_DB;
describe.skipIf(!url)("budget staging transaction", () => {
  it("replays idempotently and rolls back an incomplete import", async () => {
    const key = randomUUID();
    const metadata = { source: "test", fiscalYear: 2026, resourceId: key, resourceName: "fixture", sourceUrl: "https://example.org", collectedAt: new Date(), sha256: "a".repeat(64), byteCount: 1, parserVersion: "1", rawFile: "fixture", rowCount: 1 };
    async function* rows(): AsyncGenerator<BudgetStageRow> { yield { rowNumber: 1, original: { code: "001" }, initial: "1.23" }; }
    await withDb(url!, async (db) => {
      expect((await stageBudgetImport(db, metadata, rows())).imported).toBe(true);
      expect((await stageBudgetImport(db, metadata, rows())).imported).toBe(false);
      const invalid = { ...metadata, resourceId: `${key}-rollback`, rowCount: 2 };
      await expect(stageBudgetImport(db, invalid, rows())).rejects.toThrow("Contagem divergente");
      // A corrected retry only succeeds if the failed transaction left no import behind.
      expect((await stageBudgetImport(db, { ...invalid, rowCount: 1 }, rows())).imported).toBe(true);
    });
  });
});
