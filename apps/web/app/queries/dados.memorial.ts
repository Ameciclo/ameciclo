import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import memorialJson from "~/data/memorial/memorial.json";

// Schema do memorial de ciclistas vítimas de trânsito. Os dados vivem
// temporariamente em `app/data/memorial/memorial.json` e devem migrar para o
// Strapi (ver `app/data/memorial/STRAPI.md`): ao migrar, mantenha este schema e
// troque apenas a fonte dentro de `fetchMemorial` por `strapiClient`.

export const CoordenadasSchema = z.object({
  lat: z.number(),
  lon: z.number(),
});

export const BicicletaBrancaSchema = z.object({
  id: z.string(),
  situacaoTipo: z.enum([
    "instalada",
    "instalada-retirada",
    "instalada-questionada",
    "relatada",
    "possivel",
    "proposta",
    "outra",
  ]),
  situacao: z.string(),
  local: z.string().nullish(),
  quando: z.string().nullish(),
  responsaveis: z.string().nullish(),
  midia: z.string().nullish(),
  coordenadas: CoordenadasSchema.nullish(),
});

export const VitimaSchema = z.object({
  id: z.string(),
  nome: z.string(),
  apelido: z.string().nullish(),
  // Rótulo de contexto para vítimas não identificadas, ex.: "Cais de Santa Rita".
  referencia: z.string().nullish(),
  nomeIncompleto: z.boolean(),
  nomeAlternativo: z.string().nullish(),
  identificado: z.boolean(),
  idade: z.number().nullish(),
  idadeTexto: z.string().nullish(),
  // Data conforme a pesquisa, com qualificador original, ex.: "2011-09-07 (provável)".
  dataTexto: z.string().nullish(),
  dataSort: z.string().nullish(),
  dataPrecisao: z.enum(["dia", "mes", "ano", "periodo", "desconhecida"]),
  dataQualificador: z.string().nullish(),
  dataFim: z.string().nullish(),
  modo: z.string().nullish(),
  local: z.string(),
  municipio: z.string().nullish(),
  coordenadas: CoordenadasSchema.nullish(),
  bio: z.string().nullish(),
  nota: z.string().nullish(),
  confianca: z.enum(["alta", "média", "baixa"]),
  fontes: z.array(z.string()),
  // Retrato da pessoa: caminho em /images/memorial/ ou URL do Strapi quando houver.
  foto: z.string().nullish(),
  // Fotos de contexto (ato, bicicleta branca, homenagem) — exibidas no detalhe, não no card.
  fotos: z.array(z.string()).default([]),
  bicicletaBranca: BicicletaBrancaSchema.nullish(),
});

export const MemorialSchema = z.object({
  metadados: z.object({
    titulo: z.string(),
    descricao: z.string(),
    fonte: z.string(),
    atualizadoEm: z.string(),
    origem: z.string(),
    avisoLocalizacao: z.string(),
    avisoDados: z.string(),
  }),
  vitimas: z.array(VitimaSchema),
});

export type Coordenadas = z.infer<typeof CoordenadasSchema>;
export type BicicletaBranca = z.infer<typeof BicicletaBrancaSchema>;
export type Vitima = z.infer<typeof VitimaSchema>;
export type MemorialDados = z.infer<typeof MemorialSchema>;

const fetchMemorial = createServerFn({ method: "GET" }).handler(async () => {
  // TODO(Strapi): substituir por consulta ao Strapi mantendo o schema acima.
  return MemorialSchema.parse(memorialJson);
});

export const memorialQueryOptions = () =>
  queryOptions({
    queryKey: ["dados", "memorial"],
    queryFn: () => fetchMemorial(),
    staleTime: 60 * 60 * 1000,
  });
