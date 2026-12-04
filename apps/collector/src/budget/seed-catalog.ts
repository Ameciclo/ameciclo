// One-time bootstrap. Never replaces an existing shared catalog.
import { readFile } from "node:fs/promises";
import { withDb } from "@ameciclo/db";
import { budgetCatalogSchema, saveBudgetCatalog } from "@ameciclo/db/budget-catalog";

async function main() {
  const [path, editor] = process.argv.slice(2);
  if (!path || !editor?.trim() || editor.length > 120 || !process.env.DATABASE_URL) throw new Error("Uso: DATABASE_URL=… pnpm --filter @ameciclo/collector seed:budget caminho.json responsável");
  const catalog = budgetCatalogSchema.parse(JSON.parse(await readFile(path, "utf8")));
  const result = await withDb(process.env.DATABASE_URL, (db) => saveBudgetCatalog(db, { catalog, editor: editor.trim(), expectedId: null }));
  if (!result.ok) throw new Error("Já existe catálogo compartilhado. Nenhuma alteração foi feita.");
  console.log(`Catálogo experimental inicial publicado: versão ${result.id}; nenhum valor financeiro foi conciliado.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
