import { createFileRoute, defaultParseSearch } from "@tanstack/react-router";
import { budgetSearchSchema } from "~/components/OrcamentoMobilidade/search";
import { filterBudgetActions } from "~/components/OrcamentoMobilidade/filter";
import { csvCell } from "~/components/OrcamentoMobilidade/csv";

export const Route = createFileRoute("/api/dados/orcamento/export.csv")({
  server: { handlers: { GET: async ({ request }) => {
    const { readBudgetCatalog } = await import("~/lib/budget.server");
    try {
      const result = await readBudgetCatalog();
      const filters = budgetSearchSchema.parse(defaultParseSearch(new URL(request.url).search));
      const rows = filterBudgetActions(result.catalog, filters);
      const header = ["versao", "ente", "exercicio", "programa", "acao", "subacao", "nome_acao", "nome_subacao", "inclusao", "modos", "status", "justificativa", "fonte", "previsao_loa_indicada_pela_ia_nao_verificada_brl", "granularidade_do_valor", "fonte_financeira", "validacao_humana", "revisor", "data_revisao", "nota_validacao", "limitacao"];
      const lines = rows.map((item) => [result.version ?? "amostra IA v0.1", item.ente, item.exercicio, item.programa_codigo, item.acao_codigo, item.subacao_codigo,
        item.acao_nome_original, item.subacao_nome_original, item.inclusao_proposta, item.modos_propostos.join(", "),
        item.status_revisao, item.justificativa_configuracao || item.justificativa_ia, item.evidencia_configuracao_url || item.evidencia?.url,
        item.nivel === "acao" ? item.dotacao_loa_nominal_documentada_brl : null, item.granularidade_do_valor, item.evidencia_financeira?.url,
        item.status_validacao_humana ?? "pendente", item.revisor, item.data_revisao, item.nota_validacao,
        "Proposta experimental não verificada; previsão não conciliada não é execução nem pode ser somada como total de mobilidade."]);
      const csv = [header, ...lines].map((line) => line.map(csvCell).join(";")).join("\r\n");
      return new Response(`\uFEFF${csv}\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="orcamento-classificacoes.csv"', "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    } catch (error) {
      console.error("Erro ao exportar orçamento:", error);
      return new Response("Catálogo indisponível.", { status: 503 });
    }
  } } },
});
