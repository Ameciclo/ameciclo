import type { BudgetCatalog } from "@ameciclo/db/budget-catalog";
import type { z } from "zod";
import type { budgetSearchSchema } from "./search";

export function filterBudgetActions(catalog: BudgetCatalog, search: z.infer<typeof budgetSearchSchema>) {
  return catalog.classificacoes.filter((item) =>
    (!search.ente || item.ente === (search.ente === "pe" ? "pernambuco" : "recife")) &&
    (!search.ano || item.exercicio === search.ano) && (!search.modo || item.modos_propostos.includes(search.modo)) &&
    (!search.status || item.inclusao_proposta === search.status) &&
    (!search.nivel || item.nivel === search.nivel) &&
    (!search.programa || item.programa_codigo === search.programa) &&
    (!search.orgao || item.orgao_codigo === search.orgao) &&
    (!search.revisao || (search.revisao === "ia_nao_verificada" ? item.status_revisao === "ia_nao_verificada" : item.status_revisao !== "ia_nao_verificada")) &&
    (!search.validacao || (item.status_validacao_humana ?? "pendente") === search.validacao) &&
    (!search.busca || [item.acao_codigo, item.acao_nome_original, item.subacao_codigo ?? "", item.subacao_nome_original ?? ""].some((s) => s.toLocaleLowerCase("pt-BR").includes(search.busca!.toLocaleLowerCase("pt-BR")))));
}
