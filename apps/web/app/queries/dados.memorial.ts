import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import memorialJson from "~/data/memorial/memorial.json";
import {
  MemorialSchema,
  type MemorialDados,
} from "@ameciclo/db/memorial-model";

// Modelo e validação do memorial vivem em `@ameciclo/db/memorial-model`, para
// serem os mesmos no site e no painel do admin. Os dados vêm do banco (versão
// publicada); enquanto não houver documento publicado, o JSON empacotado em
// `app/data/memorial/memorial.json` continua sendo o fallback.

export {
  BicicletaBrancaSchema,
  CoordenadasSchema,
  MemorialSchema,
  VitimaSchema,
} from "@ameciclo/db/memorial-model";
export type {
  BicicletaBranca,
  Coordenadas,
  MemorialDados,
  Vitima,
} from "@ameciclo/db/memorial-model";

const fetchMemorial = createServerFn({ method: "GET" }).handler(async (): Promise<MemorialDados> => {
  try {
    const { withDb } = await import("~/lib/db.server");
    const { carregarMemorialPublicado } = await import("@ameciclo/db/memorial-read");
    const doBanco = await withDb((db) => carregarMemorialPublicado(db));
    if (doBanco) return doBanco;
  } catch (erro) {
    // Banco indisponível ou ainda sem a tabela: o site não pode ficar fora do ar.
    console.warn("memorial: usando o JSON empacotado", erro);
  }
  return MemorialSchema.parse(memorialJson);
});

export const memorialQueryOptions = () =>
  queryOptions({
    queryKey: ["dados", "memorial"],
    queryFn: () => fetchMemorial(),
    staleTime: 5 * 60 * 1000,
  });
