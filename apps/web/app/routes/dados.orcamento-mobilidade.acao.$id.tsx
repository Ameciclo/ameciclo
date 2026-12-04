import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import Banner from "~/components/Commom/Banner";
import { StatCard } from "~/components/Observatorio/StatCard";
import { budgetCatalogQueryOptions } from "~/queries/dados.orcamento-mobilidade";
import { budgetActionTotalsQuery } from "~/queries/dados.orcamento-acao-oficial";
import { seo } from "~/utils/seo";
import { budgetCurrency } from "~/components/OrcamentoMobilidade/format";
import { OfficialAction } from "~/components/OrcamentoMobilidade/OfficialAction";

export const Route = createFileRoute("/dados/orcamento-mobilidade/acao/$id")({
  loader: async ({ context: { queryClient }, params }) => {
    const result = await queryClient.ensureQueryData(budgetCatalogQueryOptions());
    if (!result.unavailable && !result.catalog?.classificacoes.some((item) => item.id === params.id)) throw notFound();
  },
  head: () => seo({ title: "Ação orçamentária - Ameciclo", description: "Ficha experimental de classificação de ação orçamentária.", pathname: "/dados/orcamento-mobilidade" }),
  component: BudgetAction,
});

const chipClass = "rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700";
const kvRow = (label: string, value: React.ReactNode) => (
  <div className="flex items-center justify-between gap-3 border-b border-gray-100 py-2.5 text-sm last:border-b-0">
    <span className="text-gray-600">{label}</span><strong className="text-right tabular-nums text-gray-900">{value}</strong>
  </div>
);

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
  const programName = typeof item.programa_nome_original === "string" ? item.programa_nome_original : null;
  const organName = typeof item.orgao_nome_original === "string" ? item.orgao_nome_original : null;
  const validacao = item.status_validacao_humana ?? "pendente";
  const totalsQuery = useQuery({
    ...budgetActionTotalsQuery({ year: item.exercicio, program: item.programa_codigo, action: item.acao_codigo.replaceAll(".", "") }),
    enabled: import.meta.env.DEV && item.ente === "recife" && item.nivel === "acao",
  });
  const totals = totalsQuery.data?.totals ?? null;
  const fileInitial = totals ? budgetCurrency(totals.initial) : null;
  const fileUpdated = totals ? budgetCurrency(totals.updated) : null;
  const fileCommitted = totals ? budgetCurrency(totals.committed) : null;
  const fileLiquidated = totals ? budgetCurrency(totals.liquidated) : null;
  const filePaid = totals ? budgetCurrency(totals.paid) : null;
  const execution = totals?.updated && totals.liquidated && Number(totals.updated) !== 0
    ? `${(Number(totals.liquidated) / Number(totals.updated) * 100).toFixed(1).replace(".", ",")}%` : null;
  const share = (value: string | null) => totals?.updated && value && Number(totals.updated) !== 0
    ? `${(Number(value) / Number(totals.updated) * 100).toFixed(1).replace(".", ",")}% da dotação atualizada` : null;
  const subacoes = data.catalog?.classificacoes.filter((s) =>
    s.ente === item.ente && s.exercicio === item.exercicio && s.programa_codigo === item.programa_codigo &&
    s.acao_codigo === item.acao_codigo && s.nivel === "subacao") ?? [];

  return <>
    <Banner image="/pages_covers/dom-cover.jpg" alt="Capa do Observatório do Orçamento da Mobilidade" />
    <Breadcrumb label={["Orçamento da mobilidade", `Ação ${item.acao_codigo}`]} slug={["/dados/orcamento-mobilidade", ""]} routes={["/", "/dados"]} />
    <main className="container mx-auto space-y-8 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl border-l-4 border-red-400 pl-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ameciclo">Ficha de acompanhamento · {item.ente === "recife" ? "Recife" : "Pernambuco"} · {item.exercicio}</p>
          <h1 className="mt-1 text-3xl font-bold text-gray-900">{item.subacao_nome_original || item.acao_nome_original}</h1>
          <p className="mt-2 text-gray-600">O que foi autorizado na lei, o que consta nos arquivos oficiais e o que ainda não tem comprovação. Acompanhamento experimental da {item.nivel === "acao" ? "ação" : "subação"} {item.acao_codigo}.</p>
        </div>
        <Link className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-ameciclo" to="/dados/orcamento-mobilidade">← Voltar ao observatório</Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <span className={`${chipClass} border-ameciclo bg-teal-50 text-ameciclo`}>{item.nivel === "acao" ? "Ação" : "Subação"} {item.acao_codigo}</span>
        <span className={chipClass}>Programa {item.programa_codigo}{programName ? ` · ${programName}` : ""}</span>
        {item.orgao_codigo && <span className={chipClass}>Órgão {item.orgao_codigo}{organName ? ` · ${organName}` : ""}</span>}
        <span className={chipClass}>Modo proposto: {item.modos_propostos.map((mode) => mode.replaceAll("_", " ")).join(", ")}</span>
        <span className={`${chipClass} border-amber-200 bg-amber-50 text-amber-800`}>{item.status_revisao === "ia_nao_verificada" ? "Classificação por IA — não verificada" : `Situação: ${item.status_revisao}`}</span>
      </div>

      <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm text-teal-900">
        <strong>Estado dos dados desta ficha:</strong> a dotação da LOA é uma referência documentada pela pesquisa; a execução abaixo é a <em>soma das linhas do arquivo oficial (hipótese de leitura, ainda não conciliada)</em>. Nada aqui comprova obra ou entrega física.
      </div>

      <section aria-labelledby="resumo-acao">
        <h2 id="resumo-acao" className="text-xl font-semibold text-gray-800">O resumo da ação</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Dotação inicial (LOA indicada)" value={amount ?? "—"} note={amount ? "Valor documentado pela pesquisa; não verificado" : "Sem valor documentado nesta proposta"} />
          <StatCard label="Dotação atualizada (arquivo)" value={fileUpdated ?? "—"} note={totals ? `${totals.rows} linhas somadas · hipótese` : "Soma do arquivo indisponível"} />
          <StatCard label="Empenhado (arquivo)" value={fileCommitted ?? "—"} note={totals ? "Soma das linhas · hipótese" : "Ainda não apurado"} />
          <StatCard label="Execução financeira" value={execution ?? "—"} note={execution ? "Liquidado ÷ dotação atualizada · hipótese" : "Liquidado ÷ dotação atualizada, ainda não apurado"} />
        </div>
      </section>

      <section aria-labelledby="autorizacao-pagamento" className="rounded-xl border bg-white p-5">
        <h2 id="autorizacao-pagamento" className="text-lg font-semibold">Da autorização ao pagamento</h2>
        <p className="mt-1 text-sm text-gray-600">Etapas distintas, nunca somadas entre si. Valores do arquivo oficial do exercício, somados como hipótese de leitura.</p>
        <div className="mt-3">
          {kvRow("Dotação inicial (LOA indicada pela pesquisa)", amount ?? "Não documentada")}
          {kvRow("Soma de dotação inicial no arquivo", fileInitial ?? "—")}
          {kvRow("Dotação atualizada", fileUpdated ?? "Não apurada")}
          {kvRow("Empenhado", <>{fileCommitted ?? "Não apurado"}{totals?.committed && <span className="block text-xs font-normal text-gray-500">{share(totals.committed)}</span>}</>)}
          {kvRow("Liquidado", <>{fileLiquidated ?? "Não apurado"}{totals?.liquidated && <span className="block text-xs font-normal text-gray-500">{share(totals.liquidated)}</span>}</>)}
          {kvRow("Pago", <>{filePaid ?? "Não apurado"}{totals?.paid && <span className="block text-xs font-normal text-gray-500">{share(totals.paid)}</span>}</>)}
        </div>
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">⚠ Pagamento não comprova entrega física. Empenho, liquidação, pagamento e dotação são etapas distintas.</p>
      </section>

      <section aria-labelledby="classificacao-acao" className="rounded-xl border bg-white p-5">
        <h2 id="classificacao-acao" className="text-lg font-semibold">Classificação proposta e validação</h2>
        <p className="mt-2">Inclusão: {item.inclusao_proposta.replaceAll("_", " ")}</p><p>Modo: {item.modos_propostos.map((mode) => mode.replaceAll("_", " ")).join(", ")}</p>
        <p className="mt-3">{item.justificativa_configuracao || item.justificativa_ia || "Justificativa não informada."}</p>
        <p className="mt-2 text-sm">Interpretação climática proposta: {typeof item.efeito_climatico_proposto === "string" ? item.efeito_climatico_proposto.replaceAll("_", " ") : "indeterminada"}. Não comprova redução ou aumento de emissões.</p>
        <div className="mt-4 rounded-lg bg-gray-50 p-4 text-sm">
          <h3 className="font-semibold">Validação humana</h3>
          <p className="mt-2">{validacao === "pendente" && "Pendente: proposta de IA ainda não validada por pessoa."}
            {validacao === "aprovada" && <>Aprovada{item.revisor ? ` por ${item.revisor}` : ""}{item.data_revisao ? ` em ${item.data_revisao}` : ""}. A aprovação é declaratória: registra a responsabilidade informada, não substitui auditoria.</>}
            {validacao === "rejeitada" && <>Rejeitada{item.revisor ? ` por ${item.revisor}` : ""}{item.data_revisao ? ` em ${item.data_revisao}` : ""}. A proposta não deve entrar em somas de mobilidade.</>}
          </p>
          {item.nota_validacao && <blockquote className="mt-3 border-l-2 border-gray-300 pl-3 text-gray-600">{item.nota_validacao}</blockquote>}
        </div>
      </section>

      {subacoes.length > 0 && <section aria-labelledby="subacoes-acao" className="rounded-xl border bg-white p-5">
        <h2 id="subacoes-acao" className="text-lg font-semibold">O que está dentro desta ação</h2>
        <p className="mt-1 text-sm text-gray-600">Subações identificadas na amostra. Sem rateio financeiro entre modos: o valor da ação não é dividido entre elas.</p>
        <ul className="mt-4 divide-y divide-gray-100">
          {subacoes.map((sub) => <li key={sub.id}>
            <Link className="flex items-center justify-between gap-3 p-3 hover:bg-gray-50" to="/dados/orcamento-mobilidade/acao/$id" params={{ id: sub.id }}>
              <span><strong className="text-sm text-gray-900">{sub.subacao_nome_original}</strong>
                <span className="mt-1 block text-xs text-gray-600">Subação {sub.subacao_codigo} · {sub.modos_propostos.map((m) => m.replaceAll("_", " ")).join(", ")} · {sub.inclusao_proposta.replaceAll("_", " ")}</span></span>
              <span className="text-ameciclo">›</span>
            </Link>
          </li>)}
        </ul>
        <p className="mt-3 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3 text-xs text-gray-600">O catálogo não comprova a parcela financeira de cada subação. Ratear o valor da ação por quantidade de subações distorceria os dados.</p>
      </section>}

      <section aria-labelledby="historico-acao" className="rounded-xl border bg-white p-5">
        <h2 id="historico-acao" className="text-lg font-semibold">O que aconteceu com esta ação?</h2>
        <div className="mt-4 border-l-2 border-teal-200 pl-5">
          <div className="relative mb-6"><span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-teal-500 bg-white" />
            <h3 className="text-sm font-semibold">{item.exercicio} · LOA indicada</h3>
            <p className="text-sm text-gray-600">{amount ? `Dotação inicial de ${amount} apontada pela pesquisa.` : "Dotação indicada na LOA, sem valor documentado nesta proposta."}</p>
            {financialHref && <a className="mt-1 inline-block text-sm font-medium text-ameciclo underline" href={financialHref} target="_blank" rel="noreferrer">Ver peça orçamentária indicada ↗</a>}
          </div>
          <div className="relative"><span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-gray-300 bg-white" />
            <h3 className="text-sm font-semibold text-gray-500">Aguardando fontes oficiais</h3>
            <p className="text-sm text-gray-500">Créditos adicionais, empenhos, licitações, contratos, medições ou entregas documentadas aparecerão aqui — nunca inferidos dos pagamentos.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="fontes-acao" className="rounded-xl border bg-white p-5">
        <h2 id="fontes-acao" className="text-lg font-semibold">Fontes, decisões e transparência</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border p-4"><h3 className="text-sm font-semibold">Evidência da classificação</h3>
            <p className="mt-2 text-sm">{href ? <a className="text-ameciclo underline" href={href} target="_blank" rel="noreferrer">Consultar documento ↗</a> : "Não informada."}</p>
            {!item.evidencia_configuracao_url && item.evidencia?.localizador && <p className="mt-1 text-xs text-gray-500">{item.evidencia.localizador}</p>}
            {!item.evidencia_configuracao_url && item.evidencia?.trecho_curto && <blockquote className="mt-2 border-l-2 border-gray-200 pl-3 text-xs text-gray-500">“{item.evidencia.trecho_curto}”</blockquote>}
          </div>
          <div className="rounded-lg border p-4"><h3 className="text-sm font-semibold">Evidência financeira (LOA indicada)</h3>
            <p className="mt-2 text-sm">{financialHref ? <a className="text-ameciclo underline" href={financialHref} target="_blank" rel="noreferrer">Abrir peça orçamentária ↗</a> : "Não informada."}</p>
            {item.granularidade_do_valor && <p className="mt-2 text-xs text-gray-500">{item.granularidade_do_valor}</p>}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <span className={`${chipClass} border-ameciclo bg-teal-50 text-ameciclo`}>Dotação inicial: documentada</span>
          <span className={`${chipClass} border-amber-200 bg-amber-50 text-amber-800`}>Modo: IA não verificada</span>
          <span className={chipClass}>Execução: soma hipótese</span>
          <span className={chipClass}>Entregas: não verificadas</span>
        </div>
        {typeof item.limites === "string" && <p className="mt-3 text-xs text-gray-500">{item.limites}</p>}
      </section>

      {import.meta.env.DEV && item.ente === "recife" && item.nivel === "acao" && <OfficialAction year={item.exercicio} program={item.programa_codigo} action={item.acao_codigo} />}
    </main>
  </>;
}
