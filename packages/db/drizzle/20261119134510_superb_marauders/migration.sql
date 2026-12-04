CREATE TABLE "budget_import" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "budget_import_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source" text NOT NULL,
	"fiscal_year" smallint NOT NULL,
	"resource_id" text NOT NULL,
	"resource_name" text NOT NULL,
	"source_url" text NOT NULL,
	"source_last_modified" text,
	"collected_at" timestamp with time zone NOT NULL,
	"sha256" text NOT NULL,
	"byte_count" integer NOT NULL,
	"parser_version" text NOT NULL,
	"raw_file" text NOT NULL,
	"row_count" integer NOT NULL,
	"status" text DEFAULT 'staged' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_import_status_check" CHECK ("status" = 'staged')
);
--> statement-breakpoint
CREATE TABLE "budget_staging_row" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "budget_staging_row_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"import_id" integer NOT NULL,
	"row_number" integer NOT NULL,
	"month" smallint,
	"agency_code" text,
	"unit_code" text,
	"function_code" text,
	"subfunction_code" text,
	"program_code" text,
	"action_code" text,
	"subaction_code" text,
	"action_title" text,
	"funding_code" text,
	"initial" numeric(24,2),
	"updated" numeric(24,2),
	"committed" numeric(24,2),
	"liquidated" numeric(24,2),
	"paid" numeric(24,2),
	"original" jsonb NOT NULL,
	CONSTRAINT "budget_staging_month_check" CHECK ("month" is null or "month" between 1 and 12)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "budget_import_version_idx" ON "budget_import" ("source","fiscal_year","resource_id","sha256","parser_version");--> statement-breakpoint
CREATE INDEX "budget_import_source_year_idx" ON "budget_import" ("source","fiscal_year");--> statement-breakpoint
CREATE UNIQUE INDEX "budget_staging_import_row_idx" ON "budget_staging_row" ("import_id","row_number");--> statement-breakpoint
CREATE INDEX "budget_staging_action_idx" ON "budget_staging_row" ("import_id","program_code","action_code");--> statement-breakpoint
ALTER TABLE "budget_staging_row" ADD CONSTRAINT "budget_staging_row_import_id_budget_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "budget_import"("id") ON DELETE RESTRICT;