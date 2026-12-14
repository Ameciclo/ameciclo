import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import type {
  MemorialContribuicaoStatus,
  MemorialDados,
} from "@ameciclo/db/memorial-model";

export type { MemorialContribuicaoRow, MemorialDocumentoResumo } from "@ameciclo/db/memorial-read";

// Documento de trabalho (rascunho) e versão publicada do memorial.
export const getMemorialAdminFn = createServerFn({ method: "GET" }).handler(async () => {
  const { withDb } = await import("~/lib/db.server");
  const { carregarMemorialAdmin } = await import("@ameciclo/db/memorial-read");
  return withDb((db) => carregarMemorialAdmin(db));
});

export const salvarMemorialFn = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { dados: MemorialDados; publicar: boolean; versaoEsperada: number }) => input,
  )
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { MemorialVersionConflictError, salvarMemorial } = await import("@ameciclo/db/memorial-write");
    try {
      const resultado = await withDb((db) =>
        salvarMemorial(db, { ...data, autor: "admin" }),
      );
      return { ok: true as const, ...resultado };
    } catch (erro) {
      if (erro instanceof MemorialVersionConflictError) {
        return { ok: false as const, problema: "versao", versaoAtual: erro.versaoAtual };
      }
      return {
        ok: false as const,
        problema: erro instanceof Error ? erro.message : String(erro),
      };
    }
  });

export const listarContribuicoesFn = createServerFn({ method: "GET" })
  .inputValidator((input: { status?: MemorialContribuicaoStatus }) => input)
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { listarContribuicoes } = await import("@ameciclo/db/memorial-read");
    return withDb((db) => listarContribuicoes(db, data.status));
  });

export const atualizarContribuicaoFn = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { id: number; status: MemorialContribuicaoStatus; notaInterna?: string }) => input,
  )
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { atualizarContribuicao } = await import("@ameciclo/db/memorial-write");
    await withDb((db) =>
      atualizarContribuicao(db, data.id, { status: data.status, notaInterna: data.notaInterna }),
    );
    return { ok: true as const };
  });

export const contarContribuicoesPendentesFn = createServerFn({ method: "GET" }).handler(async () => {
  const { withDb } = await import("~/lib/db.server");
  const { contarContribuicoesPendentes } = await import("@ameciclo/db/memorial-read");
  return withDb((db) => contarContribuicoesPendentes(db));
});

export const memorialAdminQueryKey = ["memorial", "admin"] as const;

export const memorialAdminQueryOptions = () =>
  queryOptions({
    queryKey: memorialAdminQueryKey,
    queryFn: () => getMemorialAdminFn(),
  });

export const contribuicoesQueryKey = (status?: MemorialContribuicaoStatus) =>
  ["memorial", "contribuicoes", status ?? "todas"] as const;

export const contribuicoesQueryOptions = (status?: MemorialContribuicaoStatus) =>
  queryOptions({
    queryKey: contribuicoesQueryKey(status),
    queryFn: () => listarContribuicoesFn({ data: { status } }),
  });
