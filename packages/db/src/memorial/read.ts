import { desc, eq, sql } from "drizzle-orm";

import type { Db } from "../index";
import { memorialContribuicao, memorialDocumento } from "../schema";
import {
  MemorialSchema,
  type MemorialContribuicaoStatus,
  type MemorialDados,
} from "./model";

export type MemorialDocumentoResumo = {
  dados: MemorialDados;
  versao: number;
  autor: string | null;
  atualizadoEm: Date;
};

export type MemorialContribuicaoRow = typeof memorialContribuicao.$inferSelect;

function resumo(row: typeof memorialDocumento.$inferSelect): MemorialDocumentoResumo {
  return {
    dados: MemorialSchema.parse(row.dados),
    versao: row.versao,
    autor: row.autor,
    atualizadoEm: row.updatedAt,
  };
}

// Documento que o site público exibe. `null` quando ainda não há nada
// publicado (o site cai no JSON histórico empacotado com o código).
export async function carregarMemorialPublicado(db: Db): Promise<MemorialDados | null> {
  const [row] = await db
    .select()
    .from(memorialDocumento)
    .where(eq(memorialDocumento.status, "publicado"))
    .limit(1);
  return row ? MemorialSchema.parse(row.dados) : null;
}

// Rascunho e versão publicada, para o painel do admin. O documento de trabalho
// é o rascunho; se ainda não existe, o admin parte do publicado.
export async function carregarMemorialAdmin(db: Db): Promise<{
  rascunho: MemorialDocumentoResumo | null;
  publicado: MemorialDocumentoResumo | null;
}> {
  const rows = await db.select().from(memorialDocumento);
  const rascunho = rows.find((r) => r.status === "rascunho");
  const publicado = rows.find((r) => r.status === "publicado");
  return {
    rascunho: rascunho ? resumo(rascunho) : null,
    publicado: publicado ? resumo(publicado) : null,
  };
}

export async function listarContribuicoes(
  db: Db,
  status?: MemorialContribuicaoStatus,
): Promise<MemorialContribuicaoRow[]> {
  const base = db.select().from(memorialContribuicao);
  if (status) {
    return base.where(eq(memorialContribuicao.status, status)).orderBy(desc(memorialContribuicao.createdAt));
  }
  return base.orderBy(desc(memorialContribuicao.createdAt));
}

export async function contarContribuicoesPendentes(db: Db): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(memorialContribuicao)
    .where(eq(memorialContribuicao.status, "pendente"));
  return row?.total ?? 0;
}
