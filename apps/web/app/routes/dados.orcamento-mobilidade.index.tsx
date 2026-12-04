import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { budgetCatalogSchema, type BudgetCatalog } from "@ameciclo/db/budget-catalog";
import Banner from "~/components/Commom/Banner";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import { PageHeader } from "~/components/Observatorio/PageHeader";
import { StatCard } from "~/components/Observatorio/StatCard";
import { budgetSearchSchema } from "~/components/OrcamentoMobilidade/search";
import { ExploreBudget } from "~/components/OrcamentoMobilidade/ExploreBudget";
import { filterBudgetActions } from "~/components/OrcamentoMobilidade/filter";
import { budgetCurrency } from "~/components/OrcamentoMobilidade/format";
import { budgetCatalogQueryOptions } from "~/queries/dados.orcamento-mobilidade";
import { budgetSourcesQueryOptions } from "~/queries/dados.orcamento-fontes";
import { seo } from "~/utils/seo";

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
  { label: "O que acompanhamos?", text: "As escolhas orçamentárias para a mobilidade no Recife e em Pernambuco, desde a previsão até o pagamento." },
  { label: "Orçamento não é entrega", text: "Empenho, liquidação e pagamento são etapas financeiras. Obras e serviços precisam de evidência própria." },
];
const modes = [
  ["bicicleta", "Bicicleta"], ["pedestre", "A pé"], ["onibus", "Ônibus"],
  ["transporte_coletivo", "Transporte coletivo"], ["trilhos", "Trilhos"],
  ["automovel", "Automóvel"], ["motocicleta", "Motocicleta"],
  ["mobilidade_ativa_sem_divisao", "Mobilidade ativa sem divisão"],
  ["multimodal_nao_desagregado", "Multimodal sem divisão"],
  ["infraestrutura_compartilhada_indeterminada", "Infraestrutura compartilhada"],
  ["indeterminado", "Indeterminado"], ["nenhum_identificado", "Nenhum identificado"],
] as const;
const stages = [
  ["inicial", "Dotação inicial"], ["atualizada", "Dotação atualizada"],
  ["empenhado", "Empenhado"], ["liquidado", "Liquidado"], ["pago", "Pago"],
] as const;
const selectClass = "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";
const date = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "não informada" : parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

function OrcamentoMobilidade() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(budgetCatalogQueryOptions());
  const sources = useQuery(budgetSourcesQueryOptions());
  const [preview, setPreview] = useState<BudgetCatalog | null>(null);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(false);
  const ente = search.ente ?? "recife";
  const ano = search.ano ?? 2026;
  const etapa = search.etapa ?? "inicial";
  const activeCatalog = preview ?? data.catalog;
  const actions = filterBudgetActions(activeCatalog, { ...search, ente, ano });
  const matchingSources = sources.data?.sources.filter((source) =>
    source.year === ano && (ente === "recife" ? source.source === "recife" : source.source === "pe" || source.source === "pe-loa")) ?? [];
  const csvParams = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ente, ano })) if (value !== undefined && key !== "etapa") csvParams.set(key, String(value));
  const update = (change: Partial<typeof search>) => navigate({ search: (prev) => ({ ...prev, ...change }), resetScroll: false, replace: true });
  async function previewFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error("Arquivo muito grande");
      setPreview(budgetCatalogSchema.parse(JSON.parse(await file.text())));
      setMessage("Prévia local não publicada. Ela será perdida ao recarregar a página.");
    } catch { setMessage("Arquivo inválido. Exporte o JSON da configuração e tente novamente."); }
  }

  return <>
    <Banner image="/pages_covers/dom-cover.jpg" alt="Capa do Orçamento da Mobilidade" />
    <Breadcrumb label="Orçamento da Mobilidade" slug="/dados/orcamento-mobilidade" routes={["/", "/dados"]} />
    <PageHeader title="Orçamento da Mobilidade" explanations={explanations} />
    <div className="container mx-auto space-y-10 px-4 pb-12 pt-6">
      <p className="max-w-3xl text-lg text-gray-700">Como o poder público distribui e executa os recursos destinados aos diferentes modos de transporte?</p>

      <section aria-labelledby="filtros">
        <h2 id="filtros" className="text-xl font-semibold">Escolha o recorte</h2>
        <div className="mt-3 grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">Ente<select className={selectClass} value={ente} onChange={(e) => update({ ente: e.target.value as typeof ente })}><option value="recife">Recife</option><option value="pe">Pernambuco</option></select></label>
          <label className="text-sm">Exercício<input className={selectClass} type="number" min="1900" max="2100" key={ano} defaultValue={ano} onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1900 && n <= 2100) update({ ano: n }); }} /></label>
          <label className="text-sm">Etapa financeira<select className={selectClass} value={etapa} onChange={(e) => update({ etapa: e.target.value as typeof etapa })}>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm">Modo beneficiado<select className={selectClass} value={search.modo ?? ""} onChange={(e) => update({ modo: (e.target.value || undefined) as typeof search.modo })}><option value="">Todos</option>{modes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm">Situação da classificação<select className={selectClass} value={search.revisao ?? ""} onChange={(e) => update({ revisao: (e.target.value || undefined) as typeof search.revisao })}><option value="">Todas</option><option value="ia_nao_verificada">Geradas por IA — ainda não verificadas</option><option value="outras">Outras situações declaradas</option></select></label>
        </div>
        <p className="mt-2 text-sm text-gray-600">Recorte: {ente === "recife" ? "Recife" : "Pernambuco"} · {ano} · {stages.find(([key]) => key === etapa)?.[1]}. Os filtros são compartilháveis pela URL.</p>
        <div className="mt-2 text-sm text-gray-600" role="status">
          {sources.isLoading ? "Consultando situação das fontes…" : sources.data?.unavailable ? "Não foi possível consultar a situação das fontes no banco." : matchingSources.length === 0 ? "Nenhuma fonte importada para este ente e exercício neste ambiente." : matchingSources.map((source) => <p key={source.source}>
            {source.source === "pe-loa" ? "LOA estadual" : source.source === "pe" ? "Execução estadual" : "Execução municipal"}: coletada em {date(source.collectedAt)}; metadado da fonte atualizado em {source.sourceModified ? date(source.sourceModified) : "data não informada"}; {source.latestMonth ? `último mês presente no arquivo: ${source.latestMonth} (competência a verificar)` : "competência efetiva não confirmada"}. Base não conciliada.
          </p>)}
        </div>
      </section>

      <section aria-labelledby="visao-geral">
        <h2 id="visao-geral" className="text-xl font-semibold">Visão geral da mobilidade</h2>
        <p className="mt-2 text-sm text-gray-600">Ainda não é possível delimitar e conciliar o universo financeiro da mobilidade neste recorte. Os indicadores não são zero; estão indisponíveis.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Orçamento de mobilidade" value="—" note="Universo financeiro ainda não delimitado" />
          <StatCard label="Valor executado" value="—" note="Etapas financeiras ainda não conciliadas" />
          <StatCard label="Cobertura da classificação" value="—" note="Denominador ainda não definido" />
          <StatCard label="Montante indeterminado" value="—" note="Sem atribuição modal comprovada" />
        </div>
      </section>

      <section aria-labelledby="distribuicao">
        <h2 id="distribuicao" className="text-xl font-semibold">Para quais modos vão os recursos?</h2>
        <div className="mt-3 rounded-xl border bg-white p-5">
          <h3 className="font-semibold">Distribuição por modo · {stages.find(([key]) => key === etapa)?.[1]}</h3>
          <p className="mt-2 text-gray-700">Distribuição e percentuais indisponíveis. O catálogo é parcial e ainda não está vinculado a valores conciliados; não há denominador confiável para comparar bicicleta, pedestres, transporte coletivo, automóveis, motocicletas, compartilhados e indeterminados.</p>
          <p className="mt-2 text-sm text-gray-600">Quando houver base suficiente, apresentaremos separadamente a participação no universo delimitado e no montante classificado, com cobertura. Despesas multimodais não serão atribuídas integralmente a um único grupo. Modo beneficiado não comprova efeito climático.</p>
        </div>
      </section>

      <section aria-labelledby="evolucao">
        <h2 id="evolucao" className="text-xl font-semibold">O orçamento planejado está sendo executado?</h2>
        <div className="mt-3 rounded-xl border bg-white p-5">
          <h3 className="font-semibold">Evolução da previsão e da execução</h3>
          <p className="mt-2 text-gray-700">Séries anuais e mensais indisponíveis: ainda é necessário conciliar as fontes e verificar se os valores mensais são acumulados ou movimentações. Não é possível identificar cortes, suplementações ou paralisações com segurança.</p>
          <p className="mt-2 text-sm text-gray-600">Dotação inicial e atualizada, empenho, liquidação e pagamento são etapas distintas e não devem ser somadas. Pagamento não é comprovação de obra concluída.</p>
        </div>
      </section>

      <section aria-labelledby="acoes">
        <h2 id="acoes" className="text-xl font-semibold">Acompanhamento das ações</h2>
        <p className="mt-2 text-sm text-gray-600">Propostas de classificação, não uma lista completa de ações de mobilidade. A situação de execução, contratos e entregas ainda não foi vinculada a estas fichas.</p>
        {import.meta.env.DEV && <p className="mt-2 text-sm text-gray-700">Para consultar valores reais por linha, abra uma ação do Recife: a ficha busca possíveis correspondências no arquivo oficial, ainda não conciliadas.</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">Buscar ação<input type="search" className={selectClass} value={search.busca ?? ""} maxLength={200} placeholder="Nome ou código" onChange={(e) => update({ busca: e.target.value || undefined })} /></label>
          <label className="text-sm">Órgão (código)<input className={selectClass} value={search.orgao ?? ""} maxLength={200} onChange={(e) => update({ orgao: e.target.value || undefined })} /></label>
          <label className="text-sm">Programa (código)<input className={selectClass} value={search.programa ?? ""} maxLength={100} onChange={(e) => update({ programa: e.target.value || undefined })} /></label>
          <label className="text-sm">Nível<select className={selectClass} value={search.nivel ?? ""} onChange={(e) => update({ nivel: (e.target.value || undefined) as typeof search.nivel })}><option value="">Todos</option><option value="acao">Ação</option><option value="subacao">Subação</option></select></label>
          <label className="text-sm">Inclusão proposta<select className={selectClass} value={search.status ?? ""} onChange={(e) => update({ status: (e.target.value || undefined) as typeof search.status })}><option value="">Todas</option><option value="incluída">Incluída</option><option value="pendente">Pendente</option><option value="fora_do_escopo">Fora do escopo</option></select></label>
        </div>
        <p className="mt-3 text-sm text-gray-600">{preview ? "Prévia local não publicada" : data.origin === "inicial" ? "Catálogo inicial experimental" : `Catálogo compartilhado, versão ${data.version}`} · {actions.length} propostas no recorte. Os registros gerados por IA ainda não foram verificados.</p>
        <ul className="mt-3 divide-y rounded-xl border bg-white">
          {(expanded ? actions : actions.slice(0, 8)).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-medium">{preview ? item.subacao_nome_original || item.acao_nome_original : <Link className="text-ameciclo underline" to="/dados/orcamento-mobilidade/acao/$id" params={{ id: item.id }}>{item.subacao_nome_original || item.acao_nome_original}</Link>}</p>
              <p className="mt-1 text-sm text-gray-600">{item.nivel === "acao" ? "Ação" : "Subação"} · {item.inclusao_proposta.replaceAll("_", " ")} · {item.modos_propostos.map((mode) => modes.find(([value]) => value === mode)?.[1] ?? mode).join(", ")}</p>
              <p className="mt-1 text-xs text-gray-500">{item.status_revisao === "ia_nao_verificada" ? "Gerada por IA — ainda não verificada" : `Situação declarada: ${item.status_revisao}`}</p>
            </div><div className="text-sm text-gray-600">{item.nivel === "acao" && budgetCurrency(item.dotacao_loa_nominal_documentada_brl) ? <><span className="font-semibold text-gray-900">{budgetCurrency(item.dotacao_loa_nominal_documentada_brl)}</span><br />Previsão LOA indicada por IA · não verificada</> : "Valor não informado"}<br />Execução conciliada: indisponível</div>
          </li>)}
        </ul>
        {!actions.length && <p className="mt-3 text-sm text-gray-600">Não há propostas para este recorte; isso não significa que não existam despesas de mobilidade.</p>}
        {actions.length > 8 && <button className="mt-3 text-sm text-ameciclo underline" onClick={() => setExpanded(!expanded)}>{expanded ? "Mostrar menos" : `Mostrar todas as ${actions.length} propostas`}</button>}
      </section>

      <section id="metodo" aria-labelledby="metodologia" className="scroll-mt-20 border-t pt-6">
        <h2 id="metodologia" className="text-xl font-semibold">Metodologia e transparência</h2>
        <div className="mt-3 space-y-3 text-sm text-gray-700">
          <p>O universo financeiro de mobilidade ainda não está delimitado. Não consideramos automaticamente todo o orçamento de um órgão como mobilidade. A inclusão e o modo propostos são interpretações separadas dos dados oficiais; ações compartilhadas ou indeterminadas não são divididas sem evidência.</p>
          <p>O catálogo inicial é parcial, gerado por IA — ainda não verificado — e contém apenas propostas do Recife. A configuração pode ser versionada no admin, sem alterar os dados oficiais. Mudanças nas fontes não devem apagar a classificação nem seu histórico.</p>
          <p>Os arquivos oficiais são preservados por versão; a etapa de importação não equivale a conciliação. O Recife apresentou divergências em comparação com o RREO; Pernambuco ainda precisa de tratamento de restos a pagar e de vínculo entre LOA e execução. A coleta não comprova a competência efetiva dos dados.</p>
          <p>Fontes: <a className="text-ameciclo underline" href="https://dados.recife.pe.gov.br/dataset/despesas-orcamentarias">despesas do Recife</a> · <a className="text-ameciclo underline" href="https://www.dados.pe.gov.br/dataset/todas-despesas-detalhadas">execução de Pernambuco</a> · <a className="text-ameciclo underline" href="https://dados.pe.gov.br/dataset/lei-orcamentaria-anual-loa-2025-despesa-e-receita-estado-de-pernambuco">LOA estadual</a>. As fichas apresentam a evidência documental informada para cada proposta.</p>
          {!preview && <p><a className="text-ameciclo underline" href={`/api/dados/orcamento/export.csv?${csvParams.toString()}`} download>Baixar propostas filtradas em CSV</a> — não é exportação de execução conciliada.</p>}
          <details><summary className="cursor-pointer text-ameciclo underline">Testar catálogo exportado do admin</summary><label className="mt-2 block">Arquivo JSON <input className="block" type="file" accept=".json,application/json" onChange={(e) => { void previewFile(e.target.files?.[0]); e.target.value = ""; }} /></label>{preview && <button className="mt-2 underline" onClick={() => { setPreview(null); setMessage("Prévia encerrada."); }}>Voltar ao catálogo do site</button>}{message && <p role="status">{message}</p>}</details>
        </div>
      </section>
      {import.meta.env.DEV && <details id="dados-importados"><summary className="cursor-pointer text-base font-medium text-ameciclo underline">Consultar dados oficiais importados e gráficos por registro (desenvolvimento)</summary><ExploreBudget /></details>}
    </div>
  </>;
}
