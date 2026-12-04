import { sql } from "drizzle-orm";
import type { Db } from "./index";

export type BudgetSource = "recife" | "recife-detalhada" | "pe-loa" | "pe";
export type BudgetImportInfo = {
  id: number; source: BudgetSource; year: number; collectedAt: string;
  sourceUrl: string; rowCount: number;
};
export type BudgetRawRow = {
  rowNumber: number; month: number | null; agencyCode: string | null; agencyName: string | null;
  unitCode: string | null; programCode: string | null; actionCode: string | null;
  subactionCode: string | null; actionTitle: string | null; fundingCode: string | null;
  commitmentNumber: string | null; commitmentYearHint: number | null;
  initial: string | null; approved: string | null; updated: string | null;
  committed: string | null; liquidated: string | null; paid: string | null;
};

// Public provenance only; does not expose staging rows or claim reconciliation.
export async function getBudgetSourceStatus(db: Db) {
  const result = await db.execute<{
    source: BudgetSource; year: number; collectedAt: string; sourceModified: string | null;
    latestMonth: number | null; sourceUrl: string;
  }>(sql`
    SELECT i.source, i.fiscal_year AS "year", i.collected_at::text AS "collectedAt",
      i.source_last_modified AS "sourceModified", i.source_url AS "sourceUrl",
      CASE WHEN i.source IN ('recife', 'recife-detalhada') THEN (SELECT max(r.month) FROM budget_staging_row r WHERE r.import_id = i.id) END AS "latestMonth"
    FROM budget_import i
    WHERE i.id IN (SELECT DISTINCT ON (source, fiscal_year) id FROM budget_import
      ORDER BY source, fiscal_year, collected_at DESC, id DESC)
    ORDER BY i.source, i.fiscal_year DESC
  `);
  return result.rows;
}

// Recife does not supply agency or subaction in this file. Matches are candidates
// at the program/action level only, never a validated attribution to a unit.
export type BudgetActionTotals = {
  rows: number; months: number; sourceUrl: string;
  initial: string | null; updated: string | null; committed: string | null; liquidated: string | null; paid: string | null;
};

export async function getRecifeActionTotals(db: Db, input: { year: number; program: string; action: string }) {
  const imports = await db.execute<{ id: number; sourceUrl: string }>(sql`
    SELECT id, source_url AS "sourceUrl"
    FROM budget_import WHERE source = 'recife' AND fiscal_year = ${input.year}
    ORDER BY collected_at DESC, id DESC LIMIT 1
  `);
  const selected = imports.rows[0];
  if (!selected) return null;
  const result = await db.execute<BudgetActionTotals>(sql`
    SELECT count(*) AS rows, count(DISTINCT r.month) AS months,
      sum(r.initial) AS initial, sum(r.updated) AS updated, sum(r.committed) AS committed,
      sum(r.liquidated) AS liquidated, sum(r.paid) AS paid,
      ${selected.sourceUrl} AS "sourceUrl"
    FROM budget_staging_row r WHERE r.import_id = ${selected.id}
      AND r.program_code = ${input.program} AND r.action_code = ${input.action}
  `);
  return result.rows[0] ?? null;
}

export async function getRecifeActionRows(db: Db, input: { year: number; program: string; action: string }) {  const imports = await db.execute<{ id: number; sourceUrl: string; collectedAt: string }>(sql`
    SELECT id, source_url AS "sourceUrl", collected_at::text AS "collectedAt"
    FROM budget_import WHERE source = 'recife' AND fiscal_year = ${input.year}
    ORDER BY collected_at DESC, id DESC LIMIT 1
  `);
  const selected = imports.rows[0];
  if (!selected) return null;
  const rows = await db.execute<Pick<BudgetRawRow, "rowNumber" | "month" | "fundingCode" | "initial" | "updated" | "committed" | "liquidated" | "paid">>(sql`
    SELECT row_number AS "rowNumber", month, funding_code AS "fundingCode",
      initial, updated, committed, liquidated, paid
    FROM budget_staging_row
    WHERE import_id = ${selected.id} AND program_code = ${input.program} AND action_code = ${input.action}
    ORDER BY month DESC NULLS LAST, row_number
    LIMIT 21
  `);
  return { sourceUrl: selected.sourceUrl, collectedAt: selected.collectedAt, rows: rows.rows.slice(0, 20), hasMore: rows.rows.length > 20 };
}

// Development inspection only: do not expose staging as a reconciled publication.
// Explicit projection deliberately excludes original JSON and creditor information.
export async function exploreBudgetImports(db: Db, input: { importId?: number; page: number; search: string }) {
  const imports = await db.execute<BudgetImportInfo>(sql`
    SELECT DISTINCT ON (source, fiscal_year) id, source, fiscal_year AS "year",
      collected_at::text AS "collectedAt", source_url AS "sourceUrl", row_count AS "rowCount"
    FROM budget_import
    ORDER BY source, fiscal_year DESC, collected_at DESC, id DESC
  `);
  const selected = imports.rows.find((item) => item.id === input.importId)
    ?? imports.rows.find((item) => item.source === "recife")
    ?? imports.rows[0];
  if (!selected) return { imports: imports.rows, selected: null, rows: [], hasMore: false };
  const search = input.search.trim().replace(/[\\%_]/g, "\\$&");
  const pattern = `%${search}%`;
  const rows = await db.execute<BudgetRawRow>(sql`
    SELECT row_number AS "rowNumber", month, agency_code AS "agencyCode", agency_name AS "agencyName",
      unit_code AS "unitCode", program_code AS "programCode", action_code AS "actionCode",
      subaction_code AS "subactionCode", action_title AS "actionTitle", funding_code AS "fundingCode",
      commitment_number AS "commitmentNumber", commitment_year_hint AS "commitmentYearHint",
      initial, approved, updated, committed, liquidated, paid
    FROM budget_staging_row
    WHERE import_id = ${selected.id}
      AND (${search} = '' OR action_code ILIKE ${pattern} OR action_title ILIKE ${pattern}
        OR program_code ILIKE ${pattern} OR subaction_code ILIKE ${pattern})
    ORDER BY row_number
    LIMIT 26 OFFSET ${input.page * 25}
  `);
  return { imports: imports.rows, selected, rows: rows.rows.slice(0, 25), hasMore: rows.rows.length > 25 };
}

export type BudgetYearRow = {
  year: number; rows: number; actions: number; months: number;
  initial: string | null; approved: string | null; updated: string | null;
  committed: string | null; liquidated: string | null; paid: string | null;
  collectedAt: string; sourceUrl: string;
};

// Per-year sums of the latest imported file of each fiscal year. Sums are a
// working hypothesis over the official rows, never a reconciled publication.
export async function getBudgetYearSeries(db: Db, source: BudgetSource) {
  const result = await db.execute<BudgetYearRow>(sql`
    WITH latest AS (
      SELECT DISTINCT ON (fiscal_year) id, fiscal_year, collected_at, source_url
      FROM budget_import WHERE source = ${source}
      ORDER BY fiscal_year, collected_at DESC, id DESC
    )
    SELECT l.fiscal_year AS year, count(r.id) AS rows,
      count(DISTINCT r.action_code) AS actions, count(DISTINCT r.month) AS months,
      sum(r.initial) AS initial, sum(r.approved) AS approved, sum(r.updated) AS updated,
      sum(r.committed) AS committed, sum(r.liquidated) AS liquidated, sum(r.paid) AS paid,
      l.collected_at::text AS "collectedAt", l.source_url AS "sourceUrl"
    FROM latest l JOIN budget_staging_row r ON r.import_id = l.id
    GROUP BY l.fiscal_year, l.collected_at, l.source_url
    ORDER BY l.fiscal_year
  `);
  return result.rows;
}

export type BudgetProgramShare = {
  actionsProgram: number; actionsTotal: number;
  initialProgram: string | null; initialTotal: string | null;
  updatedProgram: string | null; updatedTotal: string | null;
  committedProgram: string | null; committedTotal: string | null;
  liquidatedProgram: string | null; liquidatedTotal: string | null;
  paidProgram: string | null; paidTotal: string | null;
};

// A program-code cut of one imported year. Choosing a program as a proxy for
// mobility is a hypothesis made explicit by the caller, never a final universe.
export async function getBudgetProgramShare(db: Db, input: { source: BudgetSource; year: number; program: string }) {
  const imports = await db.execute<{ id: number }>(sql`
    SELECT id FROM budget_import WHERE source = ${input.source} AND fiscal_year = ${input.year}
    ORDER BY collected_at DESC, id DESC LIMIT 1
  `);
  const selected = imports.rows[0];
  if (!selected) return null;
  const result = await db.execute<BudgetProgramShare>(sql`
    SELECT
      count(DISTINCT r.action_code) FILTER (WHERE r.program_code = ${input.program}) AS "actionsProgram",
      count(DISTINCT r.action_code) AS "actionsTotal",
      sum(r.initial) FILTER (WHERE r.program_code = ${input.program}) AS "initialProgram",
      sum(r.initial) AS "initialTotal",
      sum(r.updated) FILTER (WHERE r.program_code = ${input.program}) AS "updatedProgram",
      sum(r.updated) AS "updatedTotal",
      sum(r.committed) FILTER (WHERE r.program_code = ${input.program}) AS "committedProgram",
      sum(r.committed) AS "committedTotal",
      sum(r.liquidated) FILTER (WHERE r.program_code = ${input.program}) AS "liquidatedProgram",
      sum(r.liquidated) AS "liquidatedTotal",
      sum(r.paid) FILTER (WHERE r.program_code = ${input.program}) AS "paidProgram",
      sum(r.paid) AS "paidTotal"
    FROM budget_staging_row r WHERE r.import_id = ${selected.id}
  `);
  const row = result.rows[0];
  if (!row) return null;
  return {
    actionsProgram: row.actionsProgram, actionsTotal: row.actionsTotal,
    initial: { program: row.initialProgram, total: row.initialTotal },
    updated: { program: row.updatedProgram, total: row.updatedTotal },
    committed: { program: row.committedProgram, total: row.committedTotal },
    liquidated: { program: row.liquidatedProgram, total: row.liquidatedTotal },
    paid: { program: row.paidProgram, total: row.paidTotal },
  };
}
