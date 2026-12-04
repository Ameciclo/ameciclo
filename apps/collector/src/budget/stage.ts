// Import only explicitly selected raw files into private staging, never publication.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parse } from "csv-parse";
import { withDb } from "@ameciclo/db";
import { stageBudgetImport, type BudgetStageRow } from "@ameciclo/db/budget-stage";
import { normalizeRecifeRow, validateRecifeColumns } from "./recife";
import { normalizeRecifeDetailedRow, validateRecifeDetailedColumns } from "./recife-detalhada";
import { validatePeLoaColumns, validatePeLoaRow } from "./pe-loa";
import { normalizePeRow, validatePeColumns } from "./pe";

// Parser behavior changes when historical formats are added; same bytes with a
// different parser must never reuse an already staged version.
const PARSER_VERSION = "2";
type Manifest = {
  entity: "recife" | "recife-detalhada" | "pe-loa" | "pe"; year: number; resourceId: string; resourceName: string;
  sourceUrl: string; sourceLastModified: string | null; collectedAt: string;
  sha256: string; bytes: number; file: string; validation: { rows: number }; status: string;
};

function parseManifest(value: unknown): Manifest {
  if (!value || typeof value !== "object") throw new Error("Manifesto inválido");
  const m = value as Manifest;
  if ((m.entity !== "recife" && m.entity !== "recife-detalhada" && m.entity !== "pe-loa" && m.entity !== "pe") || !Number.isInteger(m.year) || m.year < 2000 || m.year > 2100 ||
      !/^[a-f0-9]{64}$/.test(m.sha256) || m.file !== `${m.sha256}.csv` || !Number.isSafeInteger(m.bytes) || m.bytes <= 0 ||
      !m.resourceId || !m.resourceName || !m.sourceUrl || !Number.isFinite(Date.parse(m.collectedAt)) ||
      !Number.isSafeInteger(m.validation?.rows) || m.validation.rows <= 0 || m.status !== "raw_unreconciled") {
    throw new Error("Manifesto inválido ou fonte ainda não suportada para staging");
  }
  return m;
}

async function* readRows(path: string, manifest: Manifest): AsyncGenerator<BudgetStageRow> {
  const isRecife = manifest.entity === "recife";
  const isRecifeDetailed = manifest.entity === "recife-detalhada";
  const isPe = manifest.entity === "pe";
  const csv = createReadStream(path).pipe(parse({
    // Recife is always semicolon-separated; PE history mixes semicolon and
    // comma files, so both candidates are offered and detected per header.
    bom: true, delimiter: isPe ? [";", ","] : isRecife || isRecifeDetailed ? ";" : ",", skip_empty_lines: true,
    columns: (headers: string[]) => {
      if (isRecife) validateRecifeColumns(headers);
      else if (isRecifeDetailed) validateRecifeDetailedColumns(headers);
      else if (isPe) validatePeColumns(headers);
      else validatePeLoaColumns(headers);
      return headers;
    },
  }));
  let rowNumber = 0;
  for await (const value of csv) {
    const row = value as Record<string, string>;
    rowNumber++;
    if (isRecife) {
      const data = normalizeRecifeRow(row, manifest.year);
      yield { rowNumber, month: data.month, functionCode: data.functionCode, subfunctionCode: data.subfunctionCode,
        programCode: data.programCode, actionCode: data.actionCode, actionTitle: data.actionTitle, fundingCode: data.sourceCode,
        initial: data.initial, updated: data.updated, committed: data.committed, liquidated: data.liquidated, paid: data.paid, original: row };
    } else if (isRecifeDetailed) {
      const data = normalizeRecifeDetailedRow(row, manifest.year);
      // Creditor identities belong to the restricted raw file only.
      const { credor_codigo: _creditorCode, credor_nome: _creditorName, ...sanitized } = row;
      yield { rowNumber, month: data.month, agencyCode: data.agencyCode, agencyName: data.agencyName,
        functionCode: data.functionCode, subfunctionCode: data.subfunctionCode, programCode: data.programCode,
        actionCode: data.actionCode, actionTitle: data.actionTitle, fundingCode: data.fundingCode,
        commitmentNumber: data.commitmentNumber, commitmentYearHint: data.commitmentYearHint,
        committed: data.committed, liquidated: data.liquidated, paid: data.paid, original: sanitized };
    } else if (isPe) {
      const data = normalizePeRow(row);
      // The original file may identify individual creditors; do not copy those
      // fields or free-text descriptions into the database or public queries.
      const { credor: _creditor, obs: _description, ...sanitized } = row;
      yield { rowNumber, commitmentNumber: data.commitmentNumber, commitmentYearHint: data.commitmentYearHint,
        agencyName: row.unidade_gestora?.trim() || null, functionCode: data.function.code, subfunctionCode: data.subfunction.code,
        programCode: data.program.code, actionCode: data.action.code, subactionCode: data.subaction.code,
        actionTitle: data.action.title, fundingCode: data.funding.code, committed: data.committed,
        liquidated: data.liquidated, paid: data.paid, original: sanitized };
    } else {
      const approved = validatePeLoaRow(row, manifest.year);
      const field = (name: string) => row[name]?.trim() || null;
      yield { rowNumber, agencyCode: field("Órgão - Código"), unitCode: field("UO - Código"), functionCode: field("Função - Código"),
        subfunctionCode: field("Subfunção - Código"), programCode: field("Programa - Código"), actionCode: field("Ação - Código"),
        subactionCode: field("Subação - Código"), actionTitle: field("Ação - Nome"), fundingCode: field("Fonte Recurso"), approved, original: row };
    }
  }
}

async function main() {
  const manifestArg = process.argv[2];
  if (!manifestArg) throw new Error("Uso: stage:budget CAMINHO_DO_MANIFESTO.json; configure DATABASE_URL");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL não configurada");
  const manifestPath = resolve(manifestArg);
  const manifest = parseManifest(JSON.parse(await readFile(manifestPath, "utf8")));
  const path = join(dirname(manifestPath), manifest.file);
  if ((await stat(path)).size !== manifest.bytes) throw new Error("Tamanho do arquivo difere do manifesto");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  if (hash.digest("hex") !== manifest.sha256) throw new Error("SHA-256 do arquivo difere do manifesto");

  const result = await withDb(connectionString, (db) => stageBudgetImport(db, {
    source: manifest.entity, fiscalYear: manifest.year, resourceId: manifest.resourceId, resourceName: manifest.resourceName,
    sourceUrl: manifest.sourceUrl, sourceLastModified: manifest.sourceLastModified, collectedAt: new Date(manifest.collectedAt),
    sha256: manifest.sha256, byteCount: manifest.bytes, parserVersion: PARSER_VERSION, rawFile: path, rowCount: manifest.validation.rows,
  }, readRows(path, manifest)));
  console.log(result.imported ? `Staging concluído: ${result.count} linhas, importação ${result.importId}. Não publicado.` : "Versão já importada; nenhuma linha duplicada.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
