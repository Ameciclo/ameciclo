import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

// ---------------------------------------------------------------------------
// Memorial de ciclistas vítimas de trânsito.
//
// O memorial é um documento curado (vítimas + bicicletas brancas) e não uma
// base relacional: cada linha guarda o documento inteiro, no mesmo formato do
// JSON histórico (ver packages/db/src/memorial/model.ts). O site lê a versão
// publicada e o admin edita o rascunho até publicar.
// ---------------------------------------------------------------------------

export type MemorialAnexo = {
  nome: string;
  tipo: string;
  // Data URL (base64) do arquivo enviado junto da contribuição.
  dados: string;
};

export const memorialDocumento = pgTable(
  "memorial_documento",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // "rascunho" | "publicado"
    status: text("status").notNull().default("rascunho"),
    // Bumped on every save; a save with a stale version is rejected.
    versao: integer("versao").notNull().default(1),
    autor: text("autor"),
    // Documento completo (metadados + vítimas), validado na aplicação.
    dados: jsonb("dados").$type<Record<string, unknown>>().notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("memorial_documento_status_idx").on(t.status)],
);

export const memorialContribuicao = pgTable(
  "memorial_contribuicao",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // historia | biografia | foto | correcao | bicicleta-branca
    tipo: text("tipo").notNull(),
    // Vítima (C041) ou bicicleta branca (GB012) alvo da contribuição.
    alvoId: text("alvo_id"),
    alvoNome: text("alvo_nome"),
    autorNome: text("autor_nome").notNull(),
    autorEmail: text("autor_email").notNull(),
    autorTelefone: text("autor_telefone"),
    // Relação com a vítima: familiar, amigo, pesquisador, morador, outro.
    relacao: text("relacao"),
    mensagem: text("mensagem").notNull(),
    // Links de onde a informação/foto veio (qualquer fonte).
    fontes: text("fontes").array().notNull().default(sql`'{}'::text[]`),
    // URLs de fotos (Drive, Instagram, acervo pessoal etc.).
    fotos: jsonb("fotos").$type<string[]>().notNull().default([]),
    // Arquivos enviados direto no formulário (base64), para moderação.
    anexos: jsonb("anexos").$type<MemorialAnexo[]>().notNull().default([]),
    // pendente | em-analise | aprovada | rejeitada
    status: text("status").notNull().default("pendente"),
    notaInterna: text("nota_interna"),
    ...timestamps,
  },
  (t) => [index("memorial_contribuicao_status_idx").on(t.status, t.createdAt)],
);
