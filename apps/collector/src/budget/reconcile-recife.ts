// Diagnostic only: compare the functional CSV against a separately transcribed
// published control. A mismatch or unverified control NEVER publishes data.
import { createReadStream } from "node:fs";
import { parse } from "csv-parse";
import { normalizeRecifeRow, validateRecifeColumns } from "./recife";

const CONTROL = {
  year: 2026, month: 4,
  url: "https://transparencia.recife.pe.gov.br/uploads/pdf/2.%202%C2%B0%20Bimestre%202026%20Despesa%20por%20Fun%C3%A7%C3%A3o%20e%20Subfun%C3%A7%C3%A3o_9c73368e1f70324ae906a6441944ca45.pdf",
  source: "RREO anexo 2, página 2, total III; números conferidos por extração textual do PDF oficial",
  values: { initial: 1028408000000n, updated: 1098228559741n, committed: 520453228930n, liquidated: 310409032450n },
};
const toCents = (value: string | null) => {
  if (value === null || !/^-?\d+\.\d{2}$/.test(value)) throw new Error("Valor ausente ou inválido para conciliação");
  const negative = value.startsWith("-");
  const [whole, fraction] = (negative ? value.slice(1) : value).split(".");
  const cents = BigInt(whole!) * 100n + BigInt(fraction!);
  return negative ? -cents : cents;
};
const money = (cents: bigint) => `${cents < 0n ? "-" : ""}${(cents < 0n ? -cents : cents) / 100n}.${((cents < 0n ? -cents : cents) % 100n).toString().padStart(2, "0")}`;

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Uso: reconcile:recife caminho-do-csv");
  const hash = await import("node:crypto").then(({ createHash }) => createHash("sha256"));
  for await (const part of createReadStream(path)) hash.update(part as Buffer);
  const sha256 = hash.digest("hex");
  const sums = { initial: 0n, updated: 0n, committed: 0n, liquidated: 0n };
  let count = 0; let duplicates = 0;
  const seen = new Set<string>();
  const csv = createReadStream(path).pipe(parse({ bom: true, delimiter: ";", skip_empty_lines: true, columns: (h: string[]) => { validateRecifeColumns(h); return h; } }));
  for await (const value of csv) {
    const row = normalizeRecifeRow(value as Record<string, string>, CONTROL.year);
    if ((row.month ?? 0) > CONTROL.month) continue;
    const natural = JSON.stringify([row.year, row.month, row.functionCode, row.subfunctionCode, row.programCode, row.actionCode, row.sourceCode]);
    if (seen.has(natural)) duplicates++; else seen.add(natural);
    count++;
    for (const field of Object.keys(sums) as (keyof typeof sums)[]) sums[field] += toCents(row[field]);
  }
  if (!count) throw new Error("Nenhuma linha até o mês do demonstrativo");
  console.log(JSON.stringify({ status: "nao_conciliado", sha256, rows: count, duplicateKeys: duplicates,
    hypothesis: "Soma de janeiro a abril como movimentos mensais; semântica e cobertura ainda não verificadas.",
    control: CONTROL.source, controlUrl: CONTROL.url,
    comparison: Object.fromEntries((Object.keys(sums) as (keyof typeof sums)[]).map((key) => [key, { csv: money(sums[key]), control: money(CONTROL.values[key]), difference: money(sums[key] - CONTROL.values[key]) }])),
    warning: "Mesmo se os valores coincidirem, não marcar como conciliado sem confirmar a fonte de controle e a equivalência de escopo.",
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
