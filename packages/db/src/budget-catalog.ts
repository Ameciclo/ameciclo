import { desc, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./index";
import { budgetCatalogVersion } from "./budget-schema";

const optionalText = z.string().max(20_000).nullish();
const itemSchema = z.object({
  id: z.string().min(1).max(200), ente: z.enum(["recife", "pernambuco"]), exercicio: z.number().int().min(1900).max(2100),
  nivel: z.enum(["acao", "subacao"]), programa_codigo: z.string().min(1).max(100), acao_codigo: z.string().min(1).max(100),
  acao_nome_original: z.string().min(1).max(1000), subacao_codigo: optionalText, subacao_nome_original: optionalText, orgao_codigo: optionalText,
  inclusao_proposta: z.enum(["incluída", "pendente", "fora_do_escopo"]),
  modos_propostos: z.array(z.enum(["pedestre", "bicicleta", "onibus", "transporte_coletivo", "trilhos", "automovel", "motocicleta", "mobilidade_ativa_sem_divisao", "multimodal_nao_desagregado", "infraestrutura_compartilhada_indeterminada", "indeterminado", "nenhum_identificado"])).min(1).max(5),
  status_revisao: z.string().max(200), justificativa_ia: optionalText, justificativa_configuracao: optionalText,
  evidencia: z.object({ url: optionalText, localizador: optionalText, trecho_curto: optionalText }).catchall(z.json()).nullish(),
  dotacao_loa_nominal_documentada_brl: z.string().regex(/^\d{1,20}\.\d{2}$/).nullish(),
  granularidade_do_valor: optionalText,
  evidencia_financeira: z.object({ url: optionalText, localizador: optionalText }).catchall(z.json()).nullish(),
  evidencia_configuracao_url: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]).nullish(),
  // Human review is explicit and never inferred from an AI proposal.
  status_validacao_humana: z.enum(["pendente", "aprovada", "rejeitada"]).nullish(),
  revisor: optionalText,
  data_revisao: optionalText,
  nota_validacao: optionalText,
}).catchall(z.json());
export const budgetCatalogSchema = z.object({
  metadata: z.record(z.string(), z.json()), fontes: z.array(z.json()).max(200), classificacoes: z.array(itemSchema).max(5000),
}).catchall(z.json()).superRefine((catalog, ctx) => {
  const ids = new Set<string>();
  catalog.classificacoes.forEach((item, index) => {
    if (ids.has(item.id)) ctx.addIssue({ code: "custom", path: ["classificacoes", index, "id"], message: "ID duplicado" });
    ids.add(item.id);
    if (item.nivel === "subacao" && !item.subacao_codigo) ctx.addIssue({ code: "custom", path: ["classificacoes", index, "subacao_codigo"], message: "Subação sem código" });
  });
});
export type BudgetCatalog = z.infer<typeof budgetCatalogSchema>;

export async function getBudgetCatalog(db: Db) {
  const [result] = await db.select().from(budgetCatalogVersion).orderBy(desc(budgetCatalogVersion.id)).limit(1);
  return result ? { id: result.id, catalog: budgetCatalogSchema.parse(result.catalog), editor: result.editor, createdAt: result.createdAt.toISOString() } : null;
}

export async function saveBudgetCatalog(db: Db, input: { expectedId: number | null; editor: string; catalog: BudgetCatalog }) {
  const catalog = budgetCatalogSchema.parse(input.catalog);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(10418001)`);
    const [latest] = await tx.select({ id: budgetCatalogVersion.id }).from(budgetCatalogVersion).orderBy(desc(budgetCatalogVersion.id)).limit(1);
    if ((latest?.id ?? null) !== input.expectedId) return { ok: false as const, reason: "conflict" as const };
    const [saved] = await tx.insert(budgetCatalogVersion).values({ catalog, editor: input.editor }).returning({ id: budgetCatalogVersion.id });
    return { ok: true as const, id: saved!.id };
  });
}
