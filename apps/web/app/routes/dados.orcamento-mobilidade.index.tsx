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
import { Bars } from "~/components/OrcamentoMobilidade/Bars";
import { centsToDecimal, modeCountsByYear, modeGroups, modeSample, subtractDecimal } from "~/components/OrcamentoMobilidade/modes";
import { budgetCurrency } from "~/components/OrcamentoMobilidade/format";
import { budgetCatalogQueryOptions } from "~/queries/dados.orcamento-mobilidade";
import { budgetSourcesQueryOptions } from "~/queries/dados.orcamento-fontes";
import { budgetSeriesQueryOptions } from "~/queries/dados.orcamento-serie";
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
const modeLabel = (key: string) => modes.find(([value]) => value === key)?.[1] ?? (key === "multiplas_sem_divisao" ? "Vários modos, sem divisão" : key);
const selectClass = "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";
const date = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "não informada" : parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};
const stageValue = (row: Record<string, string | number | null>, etapa: string) =>
  etapa === "inicial" ? row.initial : etapa === "atualizada" ? row.updated : etapa === "empenhado" ? row.committed : etapa === "liquidado" ? row.liquidated : row.paid;

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
    {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
      className={`rounded-md px-3 py-1.5 text-xs font-medium ${value === v ? "bg-ameciclo text-white" : "text-gray-700 hover:bg-gray-200"}`}>{l}</button>)}
  </div>;
}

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
  const series = useQuery(budgetSeriesQueryOptions({ year: ano, program: "1304" }));
  const actions = filterBudgetActions(activeCatalog, { ...search, ente, ano });
  const scoped = filterBudgetActions(activeCatalog, { ente, ano });
  const sample = modeSample(activeCatalog.classificacoes, ente, ano);
  const validated = (status: string) => scoped.filter((item) => (item.status_validacao_humana ?? "pendente") === status).length;
  const matchingSources = sources.data?.sources.filter((source) =>
    source.year === ano && (ente === "recife" ? source.source === "recife" || source.source === "recife-detalhada" : source.source === "pe" || source.source === "pe-loa")) ?? [];
  const fileActions = ente === "recife"
    ? (series.data?.recife.find((row) => row.year === ano)?.actions ?? series.data?.recifeDetalhada.find((row) => row.year === ano)?.actions ?? null)
    : (series.data?.pe.find((row) => row.year === ano)?.actions ?? null);
  const evolution = ente === "recife"
    ? [...(series.data?.recifeDetalhada ?? []), ...(series.data?.recife ?? [])].sort((a, b) => a.year - b.year)
    : [...(series.data?.pe ?? [])].sort((a, b) => a.year - b.year);
  const evolutionBars = evolution.map((row) => ({ label: String(row.year), value: stageValue(row, etapa) as string | null, note: row.rows ? `${row.rows.toLocaleString("pt-BR")} linhas` : undefined }));
  const share = series.data?.share ?? null;
  const shareStage = share?.updated.total !== null && share?.updated.total !== undefined ? "atualizada" : "empenhado";
  const shareProgram = shareStage === "atualizada" ? share?.updated.program : share?.committed.program;
  const shareTotal = shareStage === "atualizada" ? share?.updated.total : share?.committed.total;
  const sharePct = shareProgram && shareTotal && Number(shareTotal) > 0 ? (Number(shareProgram) / Number(shareTotal)) * 100 : null;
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
        <div className="mt-3 grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="text-sm">Ente<Segmented label="Ente" value={ente} options={[["recife", "Recife"], ["pe", "Pernambuco"]] as const} onChange={(v) => update({ ente: v as typeof ente })} /></div>
          <div className="text-sm">Etapa financeira<Segmented label="Etapa financeira" value={etapa} options={stages.map(([value, labelText]) => [value, labelText] as [string, string])} onChange={(v) => update({ etapa: v as typeof etapa })} /></div>
          <label className="text-sm">Exercício<input className={selectClass} type="number" min="1900" max="2100" key={ano} defaultValue={ano} onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1900 && n <= 2100) update({ ano: n }); }} /></label>
          <label className="text-sm">Modo beneficiado<select className={selectClass} value={search.modo ?? ""} onChange={(e) => update({ modo: (e.target.value || undefined) as typeof search.modo })}><option value="">Todos</option>{modes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm">Situação da classificação<select className={selectClass} value={search.revisao ?? ""} onChange={(e) => update({ revisao: (e.target.value || undefined) as typeof search.revisao })}><option value="">Todas</option><option value="ia_nao_verificada">Geradas por IA — ainda não verificadas</option><option value="outras">Outras situações declaradas</option></select></label>
          <label className="text-sm">Validação humana<select className={selectClass} value={search.validacao ?? ""} onChange={(e) => update({ validacao: (e.target.value || undefined) as typeof search.validacao })}><option value="">Todas</option><option value="pendente">Pendente</option><option value="aprovada">Aprovada</option><option value="rejeitada">Rejeitada</option></select></label>
        </div>
        <p className="mt-2 text-sm text-gray-600">Recorte: {ente === "recife" ? "Recife" : "Pernambuco"} · {ano} · {stages.find(([key]) => key === etapa)?.[1]}. Os filtros são compartilháveis pela URL.</p>
        <div className="mt-2 text-sm text-gray-600" role="status">
          {sources.isLoading ? "Consultando situação das fontes…" : sources.data?.unavailable ? "Não foi possível consultar a situação das fontes no banco." : matchingSources.length === 0 ? "Nenhuma fonte importada para este ente e exercício neste ambiente." : matchingSources.map((source) => <p key={source.source}>
            {source.source === "pe-loa" ? "LOA estadual" : source.source === "pe" ? "Execução estadual" : source.source === "recife-detalhada" ? "Execução municipal detalhada (formato antigo)" : "Execução municipal"}: coletada em {date(source.collectedAt)}; metadado da fonte atualizado em {source.sourceModified ? date(source.sourceModified) : "data não informada"}; {source.latestMonth ? `último mês presente no arquivo: ${source.latestMonth} (competência a verificar)` : "competência efetiva não confirmada"}. Base não conciliada.
          </p>)}
        </div>
      </section>

      <section aria-labelledby="visao-geral">
        <h2 id="visao-geral" className="text-xl font-semibold">Visão geral da mobilidade</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Ações no arquivo oficial" value={fileActions === null ? "—" : fileActions.toLocaleString("pt-BR")} note={fileActions === null ? "Nenhum arquivo importado para este recorte" : `${ente === "recife" ? "Recife" : "Pernambuco"} · ${ano} · todas as áreas do orçamento`} />
          <StatCard label="Propostas de mobilidade na amostra" value={scoped.length.toLocaleString("pt-BR")} note="Classificadas por IA; não é o universo completo" />
          <StatCard label="Previsão LOA da amostra" value={sample.sampleTotal ? (budgetCurrency(sample.sampleTotal) ?? "—") : "—"} note={`${sample.withValue} propostas com valor documentado · não verificado`} />
          <StatCard label="Validação humana" value={`${validated("aprovada")}/${scoped.length}`} note={`${validated("rejeitada")} rejeitadas · ${validated("pendente")} pendentes · responsabilidade declaratória`} />
        </div>
      </section>

      <section aria-labelledby="distribuicao">
        <h2 id="distribuicao" className="text-xl font-semibold">Para quais modos vão os recursos?</h2>
        <div className="mt-3 rounded-xl border bg-white p-5">
          <h3 className="font-semibold">Distribuição por modo · {stages.find(([key]) => key === etapa)?.[1]}</h3>
          <p className="mt-2 text-sm text-gray-700">Soma das previsões documentadas na amostra {ente === "recife" ? "do Recife" : "de Pernambuco"} para {ano}. É um recorte parcial: {sample.totalProposals} propostas incluídas, {sample.withValue} com valor documentado, {sample.multiMode} com vários modos sem divisão. Não é o orçamento completo de mobilidade.</p>
          <div className="mt-4 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="min-w-0"><Bars rows={sample.rows.map((row) => ({ label: modeLabel(row.mode), value: row.sum, note: `${row.count} proposta${row.count > 1 ? "s" : ""}` }))} emptyText={sample.totalProposals === 0 ? "Sem propostas classificadas para este recorte; isso não significa ausência de despesas de mobilidade." : "Nenhuma proposta da amostra tem valor documentado para este recorte."} /></div>
            {(() => {
              const groups = modeGroups(sample);
              const donutTotal = groups.reduce((acc, g) => acc + (g.cents ?? 0n), 0n);
              if (!groups.length || donutTotal === 0n) return <p className="text-sm text-gray-600">Sem valores documentados na amostra para agrupar ativa+coletivo, individual motorizado e misto.</p>;
              let pos = 0;
              const segments = groups.filter((g) => g.cents).map((g) => { const start = pos; pos += Number(g.cents) / Number(donutTotal) * 100; return `${g.color} ${start.toFixed(2)}% ${pos.toFixed(2)}%`; });
              return <div className="flex flex-wrap items-center gap-6">
                <div className="relative h-44 w-44 flex-none rounded-full" style={{ background: `conic-gradient(${segments.join(",")})` }} role="img" aria-label={`Amostra agrupada: ${groups.map((g) => `${g.label} ${budgetCurrency(g.sum)}`).join(", ")}`}>
                  <div className="absolute inset-[27px] flex flex-col items-center justify-center rounded-full bg-white text-center">
                    <b className="text-lg tabular-nums text-gray-900">{budgetCurrency(centsToDecimal(donutTotal))}</b>
                    <small className="mt-1 text-[11px] text-gray-500">amostra com valor</small>
                  </div>
                </div>
                <div className="min-w-[170px] flex-1 space-y-3">{groups.map((g) => <div key={g.key} className="border-b border-gray-100 pb-3 last:border-b-0">
                  <div className="flex items-start justify-between gap-2 text-xs"><span className="flex items-start gap-2"><i className="mt-1 h-2.5 w-2.5 flex-none rounded-sm" style={{ background: g.color }} /><span><b className="block text-xs text-gray-800">{g.label}</b><small className="text-gray-500">{g.count} proposta{g.count > 1 ? "s" : ""} na amostra</small></span></span><strong className="whitespace-nowrap tabular-nums text-gray-900">{g.sum ? budgetCurrency(g.sum) : "—"}</strong></div>
                </div>)}</div>
              </div>;
            })()}
          </div>
          {share && sharePct !== null && <div className="mt-5 rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm">
            <h4 className="font-semibold">Mobilidade no orçamento geral · hipótese por programa</h4>
            <p className="mt-1">O programa 1304 (Mobilidade Urbana e Acessibilidade) representa {sharePct.toFixed(1).replace(".", ",")}% {shareStage === "atualizada" ? "da dotação atualizada" : "do valor empenhado"} do arquivo oficial {ente === "recife" ? "do Recife" : "de Pernambuco"} de {ano} ({share.actionsProgram} de {share.actionsTotal} ações). Corte por código de programa, não o universo definitivo de mobilidade; soma das linhas, não conciliação.</p>
          </div>}
          {(() => {
            const countsByYear = modeCountsByYear(activeCatalog.classificacoes, ente);
            const years = [...countsByYear.keys()].sort((a, b) => b - a);
            if (years.length < 2) return null;
            return <div className="mt-5 rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm">
              <h4 className="font-semibold">Propostas classificadas por modo e exercício</h4>
              <p className="mt-1 text-xs text-gray-600">Contagens da amostra por ano de exercício. Uma série financeira por modo depende de validação humana e conciliação; não é o total de mobilidade.</p>
              <div className="mt-2 space-y-1">{years.map((year) => <p key={year}><strong className="tabular-nums">{year}</strong>: {[...(countsByYear.get(year) ?? [])].map(([mode, count]) => `${modeLabel(mode)} ${count}`).join(" · ") || "sem propostas"}</p>)}</div>
            </div>;
          })()}
          <p className="mt-3 text-sm text-gray-600">Despesas multimodais não são divididas entre modos sem evidência. Modo beneficiado não comprova efeito climático.</p>
        </div>
      </section>

      <section aria-labelledby="evolucao">
        <h2 id="evolucao" className="text-xl font-semibold">O orçamento planejado está sendo executado?</h2>
        <div className="mt-3 rounded-xl border bg-white p-5">
          <h3 className="font-semibold">Evolução por exercício · {stages.find(([key]) => key === etapa)?.[1]}</h3>
          <p className="mt-2 text-sm text-gray-700">Soma das linhas de cada arquivo anual importado, por exercício. É uma hipótese de leitura, não uma série conciliada: no Recife, os arquivos de 2011 a 2023 são de execução detalhada e não trazem dotação; de 2024 em diante trazem dotação por crédito. Os valores não devem ser comparados entre formatos sem ressalva.</p>
          <div className="mt-4"><Bars rows={evolutionBars} emptyText={series.isLoading ? "Consultando série…" : series.data?.available === false ? "Banco local indisponível para a série." : "Nenhum arquivo importado para este ente."} /></div>
          {(() => {
            const yearRow = evolution.find((row) => row.year === ano) ?? null;
            if (!yearRow) return null;
            const money = (value: string | null) => value === null ? "—" : budgetCurrency(value) ?? "—";
            const pctOf = (value: string | null) => value && yearRow.updated && Number(yearRow.updated) !== 0 ? `${(Number(value) / Number(yearRow.updated) * 100).toFixed(1).replace(".", ",")}% da dotação atualizada` : null;
            const credits = yearRow.initial && yearRow.updated ? subtractDecimal(yearRow.updated, yearRow.initial) : null;
            return <div className="mt-6 border-t border-dashed border-gray-200 pt-4">
              <h4 className="font-semibold">Movimentações do exercício {ano} · {ente === "recife" ? "Recife" : "Pernambuco"}</h4>
              <p className="mt-1 text-xs text-gray-500">Soma das linhas do arquivo importado para o ano inteiro; hipótese não conciliada. Etapas distintas, nunca somadas entre si.</p>
              <div className="mt-3 max-w-xl">
                <div className="flex items-center justify-between border-b border-gray-100 py-2.5 text-sm"><span className="text-gray-600">Dotação inicial (soma do arquivo)</span><strong className="tabular-nums">{money(yearRow.initial)}</strong></div>
                <div className="flex items-center justify-between border-b border-gray-100 py-2.5 text-sm"><span className="text-gray-600">Alterações líquidas até {ano}</span><strong className="tabular-nums">{credits ? budgetCurrency(credits) : "—"}</strong></div>
                <div className="flex items-center justify-between border-b border-gray-100 py-2.5 text-sm"><span className="text-gray-600">Dotação atualizada</span><strong className="tabular-nums">{money(yearRow.updated)}</strong></div>
                <div className="flex items-center justify-between border-b border-gray-100 py-2.5 text-sm"><span className="text-gray-600">Empenhado</span><strong className="tabular-nums text-right">{money(yearRow.committed)}{pctOf(yearRow.committed) && <span className="block text-xs font-normal text-gray-500">{pctOf(yearRow.committed)}</span>}</strong></div>
                <div className="flex items-center justify-between border-b border-gray-100 py-2.5 text-sm"><span className="text-gray-600">Liquidado</span><strong className="tabular-nums text-right">{money(yearRow.liquidated)}{pctOf(yearRow.liquidated) && <span className="block text-xs font-normal text-gray-500">{pctOf(yearRow.liquidated)}</span>}</strong></div>
                <div className="flex items-center justify-between py-2.5 text-sm"><span className="text-gray-600">Pago</span><strong className="tabular-nums text-right">{money(yearRow.paid)}{pctOf(yearRow.paid) && <span className="block text-xs font-normal text-gray-500">{pctOf(yearRow.paid)}</span>}</strong></div>
              </div>
            </div>;
          })()}
          <p className="mt-3 text-sm text-gray-600">Dotação inicial e atualizada, empenho, liquidação e pagamento são etapas distintas e nunca somadas entre si. Pagamento não é comprovação de obra concluída. Séries mensais dependem de verificar se os valores são acumulados ou movimentação.</p>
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
              <p className="mt-1 text-sm text-gray-600">{item.nivel === "acao" ? "Ação" : "Subação"} · {item.inclusao_proposta.replaceAll("_", " ")} · {item.modos_propostos.map((mode) => modeLabel(mode)).join(", ")}</p>
              <p className="mt-1 text-xs text-gray-500">{item.status_revisao === "ia_nao_verificada" ? "Gerada por IA — ainda não verificada" : `Situação declarada: ${item.status_revisao}`} · {(item.status_validacao_humana ?? "pendente") === "pendente" ? "validação humana pendente" : (item.status_validacao_humana === "aprovada" ? `validação humana: aprovada${item.revisor ? ` por ${item.revisor}` : ""}` : "validação humana: rejeitada")}</p>
            </div><span className="text-sm text-gray-600">Execução conciliada: indisponível</span>
          </li>)}
        </ul>
        {!actions.length && <p className="mt-3 text-sm text-gray-600">Não há propostas para este recorte; isso não significa que não existam despesas de mobilidade.</p>}
        {actions.length > 8 && <button className="mt-3 text-sm text-ameciclo underline" onClick={() => setExpanded(!expanded)}>{expanded ? "Mostrar menos" : `Mostrar todas as ${actions.length} propostas`}</button>}
      </section>

      <section id="metodo" aria-labelledby="metodologia" className="scroll-mt-20 border-t pt-6">
        <h2 id="metodologia" className="text-xl font-semibold">Metodologia e transparência</h2>
        <div className="mt-3 space-y-3 text-sm text-gray-700">
          <p>O universo financeiro de mobilidade ainda não está delimitado. Não consideramos automaticamente todo o orçamento de um órgão como mobilidade; o corte por programa 1304 mostrado acima é uma hipótese explícita. A inclusão e o modo propostos são interpretações separadas dos dados oficiais; ações compartilhadas ou indeterminadas não são divididas sem evidência.</p>
          <p>O catálogo inicial é parcial, gerado por IA — ainda não verificado — e contém apenas propostas do Recife. A validação humana é registrada por proposta, com responsável e nota declarados; não substitui auditoria. A configuração é versionada no admin, sem alterar os dados oficiais, e mudanças nas fontes não apagam classificações nem histórico.</p>
          <p>Os arquivos oficiais são preservados por versão; a etapa de importação não equivale a conciliação. O Recife apresentou divergências em comparação com o RREO; Pernambuco ainda precisa de tratamento de restos a pagar e de vínculo entre LOA e execução. A coleta não comprova a competência efetiva dos dados.</p>
          <p>Fontes: <a className="text-ameciclo underline" href="https://dados.recife.pe.gov.br/dataset/despesas-orcamentarias">despesas do Recife (2002-2026)</a> · <a className="text-ameciclo underline" href="https://www.dados.pe.gov.br/dataset/todas-despesas-detalhadas">execução de Pernambuco (2008-2026)</a> · <a className="text-ameciclo underline" href="https://dados.pe.gov.br/dataset/lei-orcamentaria-anual-loa-2025-despesa-e-receita-estado-de-pernambuco">LOA estadual</a>. As fichas apresentam a evidência documental informada para cada proposta.</p>
          {!preview && <p><a className="text-ameciclo underline" href={`/api/dados/orcamento/export.csv?${csvParams.toString()}`} download>Baixar propostas filtradas em CSV</a> — não é exportação de execução conciliada.</p>}
          <details><summary className="cursor-pointer text-ameciclo underline">Testar catálogo exportado do admin</summary><label className="mt-2 block">Arquivo JSON <input className="block" type="file" accept=".json,application/json" onChange={(e) => { void previewFile(e.target.files?.[0]); e.target.value = ""; }} /></label>{preview && <button className="mt-2 underline" onClick={() => { setPreview(null); setMessage("Prévia encerrada."); }}>Voltar ao catálogo do site</button>}{message && <p role="status">{message}</p>}</details>
        </div>
      </section>
      {import.meta.env.DEV && <details id="dados-importados"><summary className="cursor-pointer text-base font-medium text-ameciclo underline">Consultar dados oficiais importados e gráficos por registro (desenvolvimento)</summary><ExploreBudget /></details>}
    </div>
  </>;
}
