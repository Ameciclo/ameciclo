import { z } from "zod";

// ---------------------------------------------------------------------------
// Modelo do memorial de ciclistas vítimas de trânsito.
//
// Este é o formato canônico do documento, usado tanto pelo site quanto pelo
// painel do admin. Ele nasceu do JSON histórico (app/data/memorial/memorial.json)
// e é o mesmo formato que deve ser mantido ao migrar a fonte para o Strapi.
// ---------------------------------------------------------------------------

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
  // Retrato da pessoa: caminho em /images/memorial/ ou URL externa.
  foto: z.string().nullish(),
  // Fotos de contexto (ato, bicicleta branca, homenagem) — exibidas no detalhe.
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

// ---------------------------------------------------------------------------
// Contribuições enviadas pelo público (histórias, biografias, fotos e
// correções). Ficam pendentes até alguém do admin revisar no painel.
// ---------------------------------------------------------------------------

export const MemorialContribuicaoTipoSchema = z.enum([
  "historia",
  "biografia",
  "foto",
  "correcao",
  "bicicleta-branca",
]);

export const MemorialContribuicaoStatusSchema = z.enum([
  "pendente",
  "em-analise",
  "aprovada",
  "rejeitada",
]);

export const MemorialAnexoSchema = z.object({
  nome: z.string().max(200),
  tipo: z.string().max(100),
  // Data URL (base64). Limite de ~3 MB por arquivo, conferido no formulário.
  dados: z.string().max(4_500_000),
});

export const MemorialContribuicaoInputSchema = z.object({
  tipo: MemorialContribuicaoTipoSchema,
  alvoId: z.string().max(20).optional(),
  alvoNome: z.string().max(200).optional(),
  autorNome: z.string().trim().min(2).max(120),
  autorEmail: z.string().trim().email().max(200),
  autorTelefone: z.string().trim().max(40).optional(),
  relacao: z.string().trim().max(60).optional(),
  mensagem: z.string().trim().min(10).max(8000),
  fontes: z.array(z.string().trim().max(500)).max(10).default([]),
  fotos: z.array(z.string().trim().max(500)).max(10).default([]),
  anexos: z.array(MemorialAnexoSchema).max(3).default([]),
});

export type MemorialContribuicaoInput = z.infer<typeof MemorialContribuicaoInputSchema>;
export type MemorialContribuicaoTipo = z.infer<typeof MemorialContribuicaoTipoSchema>;
export type MemorialContribuicaoStatus = z.infer<typeof MemorialContribuicaoStatusSchema>;

export const MEMORIAL_TIPO_LABEL: Record<MemorialContribuicaoTipo, string> = {
  historia: "História",
  biografia: "Biografia",
  foto: "Foto",
  correcao: "Correção",
  "bicicleta-branca": "Bicicleta branca",
};

export const MEMORIAL_STATUS_LABEL: Record<MemorialContribuicaoStatus, string> = {
  pendente: "Pendente",
  "em-analise": "Em análise",
  aprovada: "Aprovada",
  rejeitada: "Rejeitada",
};

// Próximo identificador livre para uma vítima (C001...) ou bicicleta (GB001...).
export function proximoId(dados: MemorialDados, prefixo: "C" | "GB"): string {
  const ids =
    prefixo === "C"
      ? dados.vitimas.map((v) => v.id)
      : dados.vitimas.flatMap((v) => (v.bicicletaBranca ? [v.bicicletaBranca.id] : []));
  const maior = ids.reduce((max, id) => {
    const numero = Number(id.replace(/\D/g, ""));
    return Number.isFinite(numero) && numero > max ? numero : max;
  }, 0);
  return `${prefixo}${String(maior + 1).padStart(3, "0")}`;
}
