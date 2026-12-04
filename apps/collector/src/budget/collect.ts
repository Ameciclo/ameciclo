// Raw collection only: no financial totals or classifications are published here.
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, link, mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { parse } from "csv-parse";
import { discoverResource, type BudgetEntity } from "./sources";
import { normalizeRecifeRow, validateRecifeColumns } from "./recife";
import { normalizeRecifeDetailedRow, validateRecifeDetailedColumns } from "./recife-detalhada";
import { validatePeLoaColumns, validatePeLoaRow } from "./pe-loa";
import { normalizePeRow, validatePeColumns } from "./pe";

async function validateRecife(path: string, year: number) {
  let rows = 0;
  let latestMonth = 0;
  const parser = createReadStream(path).pipe(parse({
    bom: true, delimiter: ";", columns: (headers: string[]) => { validateRecifeColumns(headers); return headers; },
    skip_empty_lines: true,
  }));
  for await (const row of parser) {
    const normalized = normalizeRecifeRow(row as Record<string, string>, year);
    rows++;
    latestMonth = Math.max(latestMonth, normalized.month ?? 0);
  }
  if (!rows) throw new Error("Arquivo Recife sem linhas");
  return { rows, latestMonth };
}

async function validatePeLoa(path: string, year: number) {
  let rows = 0;
  const parser = createReadStream(path).pipe(parse({
    bom: true, delimiter: ",", columns: (headers: string[]) => { validatePeLoaColumns(headers); return headers; },
    skip_empty_lines: true,
  }));
  for await (const row of parser) {
    validatePeLoaRow(row as Record<string, string>, year);
    rows++;
  }
  if (!rows) throw new Error("Arquivo LOA PE sem linhas");
  return { rows };
}

async function validateRecifeDetailed(path: string, year: number) {
  let rows = 0;
  let latestMonth = 0;
  let priorYearHints = 0;
  const parser = createReadStream(path).pipe(parse({
    bom: true, delimiter: ";", columns: (headers: string[]) => { validateRecifeDetailedColumns(headers); return headers; }, skip_empty_lines: true,
  }));
  for await (const value of parser) {
    const row = normalizeRecifeDetailedRow(value as Record<string, string>, year);
    rows++;
    latestMonth = Math.max(latestMonth, row.month);
    if (row.commitmentYearHint !== null && row.commitmentYearHint < year) priorYearHints++;
  }
  if (!rows) throw new Error("Arquivo de execução detalhada do Recife sem linhas");
  return { rows, latestMonth, priorYearHints };
}

async function validatePe(path: string, year: number) {
  let rows = 0;
  let priorYearHints = 0;
  let unknownYearHints = 0;
  let missingCommitment = 0;
  const parser = createReadStream(path).pipe(parse({
    // Historical PE files (2012, 2013, 2018) use a comma delimiter; the parser
    // decides from the header line instead of assuming the current format.
    bom: true, delimiter: [";", ","], columns: (headers: string[]) => { validatePeColumns(headers); return headers; }, skip_empty_lines: true,
  }));
  for await (const value of parser) {
    const row = normalizePeRow(value as Record<string, string>);
    rows++;
    if (!row.commitmentNumber) missingCommitment++;
    else if (row.commitmentYearHint === null) unknownYearHints++;
    else if (row.commitmentYearHint < year) priorYearHints++;
  }
  if (!rows) throw new Error("Arquivo de execução de PE sem linhas");
  return { rows, priorYearHints, unknownYearHints, missingCommitment };
}

async function main() {
  const [entityArg, yearArg] = process.argv.slice(2);
  if (entityArg !== "recife" && entityArg !== "recife-detalhada" && entityArg !== "pe" && entityArg !== "pe-loa") throw new Error("Uso: collect:budget recife|recife-detalhada|pe|pe-loa ANO; configure BUDGET_RAW_DIR");
  const entity: BudgetEntity = entityArg;
  const year = Number(yearArg);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Ano inválido");
  const root = process.env.BUDGET_RAW_DIR;
  if (!root) throw new Error("Configure BUDGET_RAW_DIR em armazenamento persistente e restrito");
  const dir = join(root, entity, String(year));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const resource = await discoverResource(entity, year);
  const response = await fetch(resource.url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!response.ok || !response.body) throw new Error(`Download: HTTP ${response.status}`);
  const temp = join(dir, `.download-${randomUUID()}`);
  const hash = createHash("sha256");
  let bytes = 0;
  try {
    const hasher = new Transform({ transform(chunk: Buffer, _encoding, callback) { bytes += chunk.length; hash.update(chunk); callback(null, chunk); } });
    await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), hasher, createWriteStream(temp, { flags: "wx", mode: 0o600 }));
    if (!bytes) throw new Error("Arquivo vazio");
    const sha256 = hash.digest("hex");
    // Validation does not imply reconciliation or authorization to publish.
    const validation = entity === "recife" ? await validateRecife(temp, year)
      : entity === "recife-detalhada" ? await validateRecifeDetailed(temp, year)
      : entity === "pe-loa" ? await validatePeLoa(temp, year) : await validatePe(temp, year);
    const file = `${sha256}.csv`;
    try { await link(temp, join(dir, file)); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    await chmod(join(dir, file), 0o600);
    const manifest = {
      entity, year, resourceId: resource.id, resourceName: resource.name, sourceUrl: resource.url,
      sourceLastModified: resource.last_modified ?? null, collectedAt: new Date().toISOString(),
      sha256, bytes, file, validation, status: "raw_unreconciled",
      limitations: entity === "pe" ? ["Conciliação e tratamento de restos a pagar pendentes; não publicar.", "O ano no número do empenho é apenas indício, não uma classificação contábil.", "Arquivo bruto contém identificadores de credores; acesso restrito."]
        : entity === "pe-loa" ? ["Conciliação e vínculo com a execução pendentes; não publicar."]
        : entity === "recife-detalhada" ? ["Execução detalhada por empenho: sem dotação inicial ou atualizada neste formato.", "Soma das linhas é hipótese de movimentação do exercício; conciliação pendente.", "Arquivo bruto contém identificadores de credores; acesso restrito."]
        : ["Formato de movimentação mensal: a dotação inicial aparece no mês de criação do crédito e empenho, liquidação e pagamento são movimentos do mês; a soma anual é hipótese não conciliada.", "Conciliação com demonstrativos oficiais pendente; não publicar."],
    };
    // Every collection has its own provenance even when the raw bytes are identical.
    await writeFile(join(dir, `${sha256}-${randomUUID()}.json`), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify(manifest, null, 2));
  } finally {
    await unlink(temp).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
