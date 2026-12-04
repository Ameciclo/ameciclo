import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import Banner from "~/components/Commom/Banner";
import { budgetCatalogQueryOptions } from "~/queries/dados.orcamento-mobilidade";
import { seo } from "~/utils/seo";
import { budgetCurrency } from "~/components/OrcamentoMobilidade/format";
import { OfficialAction } from "~/components/OrcamentoMobilidade/OfficialAction";

export const Route = createFileRoute("/dados/orcamento-mobilidade/acao/$id")({
  loader: async ({ context: { queryClient }, params }) => {
    const result = await queryClient.ensureQueryData(budgetCatalogQueryOptions());
    if (!result.unavailable && !result.catalog?.classificacoes.some((item) => item.id === params.id)) throw notFound();
  },
  head: () => seo({ title: "Ação orçamentária - Ameciclo", description: "Proposta experimental de classificação de ação orçamentária.", pathname: "/dados/orcamento-mobilidade" }),
  component: BudgetAction,
});

function BudgetAction() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(budgetCatalogQueryOptions());
  const item = data.catalog?.classificacoes.find((entry) => entry.id === id);
  if (!item) return <main className="container mx-auto p-6">O catálogo está indisponível no momento.</main>;
  const url = item.evidencia_configuracao_url || item.evidencia?.url;
  const href = url && /^https?:\/\//i.test(url) ? url : null;
  const amount = item.nivel === "acao" ? budgetCurrency(item.dotacao_loa_nominal_documentada_brl) : null;
  const financialUrl = item.evidencia_financeira?.url;
  const financialHref = financialUrl && /^https?:\/\//i.test(financialUrl) ? financialUrl : null;
  return <>
    <Banner image="/pages_covers/dom-cover.jpg" alt="Capa do Observatório do Orçamento da Mobilidade" />
    <Breadcrumb label={["Orçamento da mobilidade", "Ação orçamentária"]} slug={["/dados/orcamento-mobilidade", ""]} routes={["/", "/dados"]} />
    <main className="container mx-auto space-y-6 px-4 py-8">
      <Link className="text-ameciclo underline" to="/dados/orcamento-mobilidade">← Voltar ao orçamento</Link>
      <div><h1 className="text-3xl font-bold text-gray-900">{item.subacao_nome_original || item.acao_nome_original}</h1><p className="mt-2 text-gray-600">{item.ente === "recife" ? "Recife" : "Pernambuco"} · {item.exercicio} · programa {item.programa_codigo} · ação {item.acao_codigo}{item.subacao_codigo ? ` · subação ${item.subacao_codigo}` : ""}</p></div>
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-gray-800"><strong>{item.status_revisao === "ia_nao_verificada" ? "Gerada por IA — ainda não verificada." : `Situação declarada: ${item.status_revisao}.`}</strong> O catálogo é experimental e parcial; os dados financeiros não foram conciliados. Uma ação ou subação listada aqui não comprova uma entrega física.</div>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Identificação e origem</h2>
        <p className="mt-2">Órgão ou unidade indicada: {typeof item.orgao_nome_original === "string" ? item.orgao_nome_original : item.orgao_codigo || "não informado"}</p>
        <p>Programa {item.programa_codigo} · ação {item.acao_codigo}{item.subacao_codigo ? ` · subação ${item.subacao_codigo}` : ""}</p>
        <p className="mt-2 text-sm text-gray-600">Identificação registrada na pesquisa; vínculo com os registros financeiros oficiais ainda não confirmado.</p>
      </section>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Classificação proposta</h2>
        <p className="mt-2">Inclusão: {item.inclusao_proposta.replaceAll("_", " ")}</p><p>Modo: {item.modos_propostos.map((mode) => mode.replaceAll("_", " ")).join(", ")}</p>
        <p className="mt-3">{item.justificativa_configuracao || item.justificativa_ia || "Justificativa não informada."}</p>
        <p className="mt-2 text-sm">Interpretação climática proposta: {typeof item.efeito_climatico_proposto === "string" ? item.efeito_climatico_proposto.replaceAll("_", " ") : "indeterminada"}. Não comprova redução ou aumento de emissões.</p>
      </section>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Validação humana</h2>
        <p className="mt-2">{(item.status_validacao_humana ?? "pendente") === "pendente" && "Pendente: proposta de IA ainda não validada por pessoa."}
          {item.status_validacao_humana === "aprovada" && <>Aprovada{item.revisor ? ` por ${item.revisor}` : ""}{item.data_revisao ? ` em ${item.data_revisao}` : ""}. A aprovação é declaratória: registra a responsabilidade informada, não substitui auditoria.</>}
          {item.status_validacao_humana === "rejeitada" && <>Rejeitada{item.revisor ? ` por ${item.revisor}` : ""}{item.data_revisao ? ` em ${item.data_revisao}` : ""}. A proposta não deve entrar em somas de mobilidade.</>}
        </p>
        {item.nota_validacao && <blockquote className="mt-3 border-l-2 border-gray-300 pl-3 text-gray-600">{item.nota_validacao}</blockquote>}
      </section>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Evidência indicada</h2>
        {href ? <p className="mt-2"><a className="text-ameciclo underline" href={href} target="_blank" rel="noreferrer">Consultar documento</a>{!item.evidencia_configuracao_url && item.evidencia?.localizador ? ` · ${item.evidencia.localizador}` : ""}</p> : <p className="mt-2">Não informada.</p>}
        {!item.evidencia_configuracao_url && item.evidencia?.trecho_curto && <blockquote className="mt-3 border-l-2 border-gray-300 pl-3 text-gray-600">{item.evidencia.trecho_curto}</blockquote>}
      </section>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Previsão na LOA indicada pela pesquisa de IA</h2>
        {amount ? <><p className="mt-2 text-2xl font-semibold">{amount}</p><p className="mt-2 text-sm text-gray-600">{item.granularidade_do_valor ?? "Detalhamento não informado"}. Valor não verificado nem conciliado; não representa execução ou entrega.</p>
          {financialHref && <p className="mt-2 text-sm"><a className="text-ameciclo underline" href={financialHref} target="_blank" rel="noreferrer">Ver LOA indicada</a>{item.evidencia_financeira?.localizador ? ` · ${item.evidencia_financeira.localizador}` : ""}</p>}</> : <p className="mt-2 text-gray-600">Nenhum valor de previsão foi atribuído a este registro.</p>}
      </section>
      <section className="rounded-lg border p-5"><h2 className="text-lg font-semibold">Execução, histórico e entregas</h2><p className="mt-2 text-gray-600">Variações de dotação, empenho, liquidação, pagamentos, histórico de alterações desta ação, contratos e entregas físicas não estão disponíveis nesta ficha. Não há vínculo confirmado com os registros financeiros.</p></section>
      {import.meta.env.DEV && item.ente === "recife" && item.nivel === "acao" && <OfficialAction year={item.exercicio} program={item.programa_codigo} action={item.acao_codigo} />}
    </main>
  </>;
}
