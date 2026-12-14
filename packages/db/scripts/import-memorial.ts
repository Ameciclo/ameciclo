import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { withDb } from "../src";
import { MemorialSchema } from "../src/memorial/model";
import { salvarMemorial } from "../src/memorial/write";

// Semeia o banco com o documento histórico do memorial (o JSON empacotado no
// site). Depois da primeira carga, o painel do admin passa a ser a fonte.
//
//   pnpm --filter @ameciclo/db db:import-memorial
//
// O JSON fica em apps/web/app/data/memorial/memorial.json e não é apagado: ele
// continua sendo o fallback público quando o banco ainda não tem documento.

try {
  process.loadEnvFile();
} catch {}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set (packages/db/.env)");

const arquivo = resolve(
  process.env.MEMORIAL_JSON ??
    join(import.meta.dirname, "../../../apps/web/app/data/memorial/memorial.json"),
);
const dados = MemorialSchema.parse(JSON.parse(readFileSync(arquivo, "utf8")));

await withDb(connectionString, async (db) => {
  const { versao } = await salvarMemorial(db, {
    dados,
    autor: "import",
    publicar: true,
  });
  console.log(
    `memorial importado: ${dados.vitimas.length} vítimas, ` +
      `${dados.vitimas.filter((v) => v.bicicletaBranca).length} bicicletas brancas (versão ${versao})`,
  );
});
