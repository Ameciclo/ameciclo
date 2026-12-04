import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, numeric, pgTable, smallint, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// Private staging only. A validated file is not yet a reconciled publication.
export const budgetImport = pgTable("budget_import", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  source: text("source").notNull(),
  fiscalYear: smallint("fiscal_year").notNull(),
  resourceId: text("resource_id").notNull(),
  resourceName: text("resource_name").notNull(),
  sourceUrl: text("source_url").notNull(),
  sourceLastModified: text("source_last_modified"),
  collectedAt: timestamp("collected_at", { withTimezone: true }).notNull(),
  sha256: text("sha256").notNull(),
  byteCount: integer("byte_count").notNull(),
  parserVersion: text("parser_version").notNull(),
  rawFile: text("raw_file").notNull(),
  rowCount: integer("row_count").notNull(),
  status: text("status").notNull().default("staged"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("budget_import_version_idx").on(t.source, t.fiscalYear, t.resourceId, t.sha256, t.parserVersion),
  index("budget_import_source_year_idx").on(t.source, t.fiscalYear),
  check("budget_import_status_check", sql`${t.status} = 'staged'`),
]);

// One row per CSV row, not one row per action. Months, publications and sources
// must never be added together without a source-specific reconciliation.
export const budgetStagingRow = pgTable("budget_staging_row", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  importId: integer("import_id").notNull().references(() => budgetImport.id, { onDelete: "restrict" }),
  rowNumber: integer("row_number").notNull(),
  month: smallint("month"),
  agencyCode: text("agency_code"),
  agencyName: text("agency_name"),
  unitCode: text("unit_code"),
  commitmentNumber: text("commitment_number"),
  commitmentYearHint: smallint("commitment_year_hint"),
  functionCode: text("function_code"),
  subfunctionCode: text("subfunction_code"),
  programCode: text("program_code"),
  actionCode: text("action_code"),
  subactionCode: text("subaction_code"),
  actionTitle: text("action_title"),
  fundingCode: text("funding_code"),
  initial: numeric("initial", { precision: 24, scale: 2 }),
  approved: numeric("approved", { precision: 24, scale: 2 }),
  updated: numeric("updated", { precision: 24, scale: 2 }),
  committed: numeric("committed", { precision: 24, scale: 2 }),
  liquidated: numeric("liquidated", { precision: 24, scale: 2 }),
  paid: numeric("paid", { precision: 24, scale: 2 }),
  original: jsonb("original").$type<Record<string, string>>().notNull(),
}, (t) => [
  uniqueIndex("budget_staging_import_row_idx").on(t.importId, t.rowNumber),
  index("budget_staging_action_idx").on(t.importId, t.programCode, t.actionCode),
  check("budget_staging_month_check", sql`${t.month} is null or ${t.month} between 1 and 12`),
]);

// Append-only catalog versions. Editing the interpretation never changes source facts.
export const budgetCatalogVersion = pgTable("budget_catalog_version", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  catalog: jsonb("catalog").$type<Record<string, unknown>>().notNull(),
  editor: text("editor").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
