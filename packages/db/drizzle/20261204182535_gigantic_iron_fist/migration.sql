CREATE TABLE "memorial_contribuicao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "memorial_contribuicao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo" text NOT NULL,
	"alvo_id" text,
	"alvo_nome" text,
	"autor_nome" text NOT NULL,
	"autor_email" text NOT NULL,
	"autor_telefone" text,
	"relacao" text,
	"mensagem" text NOT NULL,
	"fontes" text[] DEFAULT '{}'::text[] NOT NULL,
	"fotos" jsonb DEFAULT '[]' NOT NULL,
	"anexos" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"nota_interna" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memorial_documento" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "memorial_documento_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" text DEFAULT 'rascunho' NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"autor" text,
	"dados" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "memorial_contribuicao_status_idx" ON "memorial_contribuicao" ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "memorial_documento_status_idx" ON "memorial_documento" ("status");