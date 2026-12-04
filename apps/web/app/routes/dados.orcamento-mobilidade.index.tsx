import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { budgetCatalogSchema, type BudgetCatalog } from "@ameciclo/db/budget-catalog";
import Banner from "~/components/Commom/Banner";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import { PageHeader } from "~/components/Observatorio/PageHeader";
import { budgetSearchSchema } from "~/components/OrcamentoMobilidade/search";
import { seo } from "~/utils/seo";
import { budgetCatalogQueryOptions } from "~/queries/dados.orcamento-mobilidade";
import { filterBudgetActions } from "~/components/OrcamentoMobilidade/filter";
import { budgetCurrency } from "~/components/OrcamentoMobilidade/format";

export const Route = createFileRoute("/dados/orcamento-mobilidade/")({
  validateSearch: budgetSearchSchema,
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(budgetCatalogQueryOptions()),
  head: () => seo({
    title: "Orçamento da Mobilidade - Ameciclo",
    description: "Monitoramento do orçamento público da mobilidade no Recife e em Pernambuco.",
    pathname: "/dados/orcamento-mobilidade",
  }),
  component: OrcamentoMobilidade,
});

const explanations = [
  { label: "O que queremos acompanhar?", text: "Para onde vão os recursos públicos destinados à mobilidade e quanto foi efetivamente executado no Recife e em Pernambuco." },
  { label: "Orçamento é entrega?", text: "Não. Empenho, liquidação e pagamento são etapas financeiras. Uma entrega física precisa ser comprovada por sua própria fonte." },
  { label: "Como serão classificados os dados?", text: "A classificação da Ameciclo será apresentada separadamente dos dados oficiais, com justificativa e fonte. O que não puder ser classificado ficará indeterminado." },
];

function OrcamentoMobilidade() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(budgetCatalogQueryOptions());
  const [preview, setPreview] = useState<BudgetCatalog | null>(null);
  const [previewMessage, setPreviewMessage] = useState("");
  const activeCatalog = preview ?? data.catalog;
  const actions = filterBudgetActions(activeCatalog, search);
  const csvParams = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (value !== undefined && key !== "etapa") csvParams.set(key, String(value));
  const selectClass = "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800";
  async function previewFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error("Arquivo muito grande");
      const result = budgetCatalogSchema.parse(JSON.parse(await file.text()));
      setPreview(result);
      setPreviewMessage("Prévia local carregada. Ela não foi publicada e será perdida ao recarregar a página.");
    } catch { setPreviewMessage("Arquivo inválido. Exporte o JSON da tela de configuração e tente novamente."); }
  }

  return (
    <>
      <Banner image="/pages_covers/dom-cover.jpg" alt="Capa do Orçamento da Mobilidade" />
      <Breadcrumb label="Orçamento da Mobilidade" slug="/dados/orcamento-mobilidade" routes={["/", "/dados"]} />
      <PageHeader title="Orçamento da Mobilidade" explanations={explanations} />
      <section className="container mx-auto px-4 pb-12" aria-labelledby="orcamento-subtitulo">
        <h2 id="orcamento-subtitulo" className="text-xl font-semibold text-gray-800">Para onde vai o dinheiro público do transporte?</h2>
        <p className="mt-2 text-gray-600">Explore as propostas de classificação por ente, ano e modo. Os filtros ficam salvos no endereço da página. A etapa financeira ainda não está disponível para consulta.</p>
        <div className="mt-6 grid gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm font-medium text-gray-700">Ente
            <select className={selectClass} value={search.ente ?? ""} onChange={(e) => navigate({ search: (prev) => ({ ...prev, ente: e.target.value as typeof search.ente || undefined }), resetScroll: false })}>
              <option value="">Todos</option><option value="recife">Recife</option><option value="pe">Pernambuco</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700">Ano
            <input key={search.ano ?? "all"} className={selectClass} type="number" min="1900" max="2100" placeholder="Todos" defaultValue={search.ano ?? ""} onBlur={(e) => navigate({ search: (prev) => ({ ...prev, ano: e.target.value ? Number(e.target.value) : undefined }), resetScroll: false })} />
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700">Etapa financeira
            <select className={selectClass} value={search.etapa ?? ""} disabled title="Filtro disponível após conciliação dos valores">
              <option value="">Todas</option><option value="inicial">Dotação inicial</option><option value="atualizada">Dotação atualizada</option><option value="empenhado">Empenho</option><option value="liquidado">Liquidação</option><option value="pago">Pagamento</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700">Modo
            <select className={selectClass} value={search.modo ?? ""} onChange={(e) => navigate({ search: (prev) => ({ ...prev, modo: e.target.value as typeof search.modo || undefined }), resetScroll: false })}>
              <option value="">Todos</option><option value="bicicleta">Bicicleta</option><option value="pedestre">A pé</option><option value="onibus">Ônibus</option><option value="transporte_coletivo">Transporte coletivo</option><option value="trilhos">Trilhos</option><option value="automovel">Automóvel</option><option value="motocicleta">Motocicleta</option><option value="mobilidade_ativa_sem_divisao">Mobilidade ativa sem divisão</option><option value="multimodal_nao_desagregado">Multimodal sem divisão</option><option value="infraestrutura_compartilhada_indeterminada">Infraestrutura compartilhada</option><option value="nenhum_identificado">Nenhum identificado</option><option value="indeterminado">Indeterminado</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700">Inclusão no recorte
            <select className={selectClass} value={search.status ?? ""} onChange={(e) => navigate({ search: (prev) => ({ ...prev, status: e.target.value as typeof search.status || undefined }), resetScroll: false })}>
              <option value="">Todas</option><option value="incluída">Incluída</option><option value="pendente">Pendente</option><option value="fora_do_escopo">Fora do escopo</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700">Busca
            <input className={selectClass} type="search" maxLength={200} placeholder="Código ou nome da ação" value={search.busca ?? ""} onChange={(e) => navigate({ search: (prev) => ({ ...prev, busca: e.target.value || undefined }), resetScroll: false, replace: true })} />
          </label>
        </div>
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5 text-gray-800" role="status">
          <h2 className="text-lg font-semibold">Amostra experimental · não é o orçamento completo</h2>
          <p className="mt-2 text-sm">As classificações e os valores de referência foram levantados por IA e não foram verificados pela Ameciclo. Os valores indicados são previsões apontadas na LOA, não pagamentos nem obras entregues. Não estão conciliados e não devem ser somados como total de mobilidade.</p>
          {!preview && data.origin === "inicial" && <p className="mt-2 text-sm">Você está vendo a amostra inicial de 24 registros do Recife. A configuração compartilhada ainda não foi publicada ou não está acessível; Pernambuco não foi classificado nesta amostra.</p>}
        </div>
        <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4 text-sm">
          <label className="font-medium text-gray-800">Testar uma configuração exportada do admin <input className="mt-2 block w-full text-sm" type="file" accept=".json,application/json" onChange={(e) => { void previewFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {preview && <button type="button" className="mt-2 text-ameciclo underline" onClick={() => { setPreview(null); setPreviewMessage("Prévia encerrada."); }}>Voltar ao catálogo do site</button>}
          {previewMessage && <p role="status" className="mt-2 text-gray-600">{previewMessage}</p>}
        </div>
        <section className="mt-8" aria-labelledby="acoes-orcamento">
          <h2 id="acoes-orcamento" className="text-xl font-semibold text-gray-800">Ações e subações em análise</h2>
          {activeCatalog ? <>
            <p className="mt-2 text-sm text-gray-600">{preview ? "Prévia local não publicada" : data.origin === "inicial" ? "Amostra inicial IA v0.1" : `Versão compartilhada ${data.version}`} · {actions.length} registros neste recorte. Valores são exibidos somente nas ações em que a pesquisa apontou uma dotação específica; não são atribuídos às subações.</p>
            {!preview && <a className="mt-3 inline-block text-sm text-ameciclo underline" href={`/api/dados/orcamento/export.csv?${csvParams.toString()}`} download>Baixar propostas filtradas (CSV)</a>}
            <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr><th className="p-3">Ente / ano</th><th className="p-3">Programa / ação / subação</th><th className="p-3">Inclusão</th><th className="p-3">Modo proposto</th><th className="p-3">Previsão LOA indicada pela IA</th><th className="p-3">Evidência</th></tr></thead>
                <tbody>{actions.map((item) => {
                  const evidenceUrl = item.evidencia_configuracao_url || item.evidencia?.url;
                  const href = evidenceUrl && /^https?:\/\//i.test(evidenceUrl) ? evidenceUrl : null;
                  const financialUrl = item.evidencia_financeira?.url;
                  const financialHref = financialUrl && /^https?:\/\//i.test(financialUrl) ? financialUrl : null;
                  const amount = item.nivel === "acao" ? budgetCurrency(item.dotacao_loa_nominal_documentada_brl) : null;
                  return <tr key={item.id} className="border-t border-gray-200 align-top"><td className="p-3">{item.ente === "recife" ? "Recife" : "Pernambuco"} · {item.exercicio}</td><td className="p-3">{item.programa_codigo} / {item.acao_codigo}{item.subacao_codigo ? ` / ${item.subacao_codigo}` : ""}<br />{preview ? (item.subacao_nome_original || item.acao_nome_original) : <Link className="text-ameciclo underline" to="/dados/orcamento-mobilidade/acao/$id" params={{ id: item.id }}>{item.subacao_nome_original || item.acao_nome_original}</Link>}</td><td className="p-3">{item.inclusao_proposta.replaceAll("_", " ")}</td><td className="p-3">{item.modos_propostos.map((mode) => mode.replaceAll("_", " ")).join(", ")}</td><td className="p-3">{amount ?? (item.nivel === "acao" ? "Não informada" : "Não atribuída")}{amount && financialHref && <><br /><a className="text-ameciclo underline" href={financialHref} target="_blank" rel="noreferrer">Fonte LOA indicada</a></>}</td><td className="p-3">{href ? <a className="text-ameciclo underline" href={href} target="_blank" rel="noreferrer">Fonte indicada</a> : "Não informada"}</td></tr>;
                })}</tbody>
              </table>
            </div>
            {!actions.length && <p className="mt-3 text-sm text-gray-600">Não há propostas para os filtros selecionados.</p>}
          </> : <p className="mt-3 text-sm text-gray-600">{data.unavailable ? "Não foi possível carregar a configuração compartilhada." : "Nenhum catálogo foi compartilhado ainda."}</p>}
        </section>
        <div className="mt-8 text-sm text-gray-600">
          <h2 className="text-lg font-semibold text-gray-800">Fontes oficiais</h2>
          <p className="mt-2">Consulte os catálogos de <a className="text-ameciclo underline" href="https://dados.recife.pe.gov.br/dataset/despesas-orcamentarias">despesas orçamentárias do Recife</a> e de <a className="text-ameciclo underline" href="https://www.dados.pe.gov.br/dataset/todas-despesas-detalhadas">despesas detalhadas de Pernambuco</a>. Estes links não indicam que os dados já foram importados ou conciliados.</p>
        </div>
      </section>
    </>
  );
}
