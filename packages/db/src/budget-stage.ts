import type { Db } from "./index";
import { budgetImport, budgetStagingRow } from "./budget-schema";

type ImportValues = typeof budgetImport.$inferInsert;
export type BudgetStageRow = Omit<typeof budgetStagingRow.$inferInsert, "importId" | "id">;

// An import and all its rows either commit together or not at all. The unique
// version key protects concurrent replays. Unreconciled staging is never public.
export async function stageBudgetImport(db: Db, metadata: ImportValues, rows: AsyncIterable<BudgetStageRow>) {
  return db.transaction(async (tx) => {
    const [inserted] = await tx.insert(budgetImport).values(metadata).onConflictDoNothing({
      target: [budgetImport.source, budgetImport.fiscalYear, budgetImport.resourceId, budgetImport.sha256, budgetImport.parserVersion],
    }).returning({ id: budgetImport.id });
    if (!inserted) return { imported: false, count: 0 };

    let count = 0;
    let batch: (typeof budgetStagingRow.$inferInsert)[] = [];
    for await (const row of rows) {
      batch.push({ ...row, importId: inserted.id });
      count++;
      if (batch.length === 250) {
        await tx.insert(budgetStagingRow).values(batch);
        batch = [];
      }
    }
    if (batch.length) await tx.insert(budgetStagingRow).values(batch);
    if (!count || count !== metadata.rowCount) throw new Error(`Contagem divergente: ${count} linhas; manifesto declara ${metadata.rowCount}`);
    return { imported: true, count, importId: inserted.id };
  });
}
