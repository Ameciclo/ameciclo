import { eq } from "drizzle-orm";

import type { Db } from "../index";
import { memorialContribuicao, memorialDocumento } from "../schema";
import {
  MemorialContribuicaoInputSchema,
  MemorialContribuicaoStatusSchema,
  MemorialSchema,
  type MemorialContribuicaoInput,
  type MemorialContribuicaoStatus,
  type MemorialDados,
} from "./model";

// Uma edição com versão desatualizada é recusada: duas pessoas não sobrescrevem
// o trabalho uma da outra sem perceber.
export class MemorialVersionConflictError extends Error {
  constructor(readonly versaoAtual: number) {
    super("version_conflict");
  }
}

export type SalvarMemorialOptions = {
  dados: MemorialDados;
  autor: string;
  // true = além de salvar o rascunho, publica no site.
  publicar: boolean;
  // Versão do rascunho que o editor carregou (0 quando ainda não existe).
  versaoEsperada?: number;
};

export async function salvarMemorial(
  db: Db,
  { dados, autor, publicar, versaoEsperada }: SalvarMemorialOptions,
): Promise<{ versao: number; publicado: boolean }> {
  const validado = MemorialSchema.parse(dados);

  return db.transaction(async (tx) => {
    const [rascunho] = await tx
      .select()
      .from(memorialDocumento)
      .where(eq(memorialDocumento.status, "rascunho"))
      .limit(1);

    if (versaoEsperada !== undefined && (rascunho?.versao ?? 0) !== versaoEsperada) {
      throw new MemorialVersionConflictError(rascunho?.versao ?? 0);
    }

    let versao = 1;
    if (rascunho) {
      versao = rascunho.versao + 1;
      await tx
        .update(memorialDocumento)
        .set({ dados: validado, autor, versao, updatedAt: new Date() })
        .where(eq(memorialDocumento.id, rascunho.id));
    } else {
      await tx.insert(memorialDocumento).values({
        status: "rascunho",
        dados: validado,
        autor,
        versao,
      });
    }

    if (publicar) {
      const [publicado] = await tx
        .select()
        .from(memorialDocumento)
        .where(eq(memorialDocumento.status, "publicado"))
        .limit(1);
      if (publicado) {
        await tx
          .update(memorialDocumento)
          .set({ dados: validado, autor, versao: publicado.versao + 1, updatedAt: new Date() })
          .where(eq(memorialDocumento.id, publicado.id));
      } else {
        await tx.insert(memorialDocumento).values({
          status: "publicado",
          dados: validado,
          autor,
          versao: 1,
        });
      }
    }

    return { versao, publicado: publicar };
  });
}

export async function criarContribuicao(db: Db, input: MemorialContribuicaoInput): Promise<number> {
  const dados = MemorialContribuicaoInputSchema.parse(input);
  const [row] = await db
    .insert(memorialContribuicao)
    .values({
      tipo: dados.tipo,
      alvoId: dados.alvoId,
      alvoNome: dados.alvoNome,
      autorNome: dados.autorNome,
      autorEmail: dados.autorEmail,
      autorTelefone: dados.autorTelefone,
      relacao: dados.relacao,
      mensagem: dados.mensagem,
      fontes: dados.fontes,
      fotos: dados.fotos,
      anexos: dados.anexos,
    })
    .returning({ id: memorialContribuicao.id });
  return row.id;
}

export async function atualizarContribuicao(
  db: Db,
  id: number,
  { status, notaInterna }: { status: MemorialContribuicaoStatus; notaInterna?: string | null },
): Promise<void> {
  await db
    .update(memorialContribuicao)
    .set({
      status: MemorialContribuicaoStatusSchema.parse(status),
      notaInterna: notaInterna ?? null,
      updatedAt: new Date(),
    })
    .where(eq(memorialContribuicao.id, id));
}
