import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { budgetExploreQueryOptions } from "~/queries/dados.orcamento-exploracao";
import { budgetCurrency } from "./format";
import { StageBars } from "./StageBars";

const names = { recife: "Recife · execução", "recife-detalhada": "Recife · execução detalhada (antigo)", "pe-loa": "Pernambuco · LOA", pe: "Pernambuco · execução" };

export function ExploreBudget() {
  const [importId, setImportId] = useState<number>();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [selectedRow, setSelectedRow] = useState<number>();
  const { data, isLoading } = useQuery(budgetExploreQueryOptions({ importId, page, search }));
  const result = data?.result;
  const amount = (value: string | null) => budgetCurrency(value) ?? "—";
  const row = result?.rows.find((item) => item.rowNumber === selectedRow)
    ?? result?.rows.find((item) => [item.initial, item.approved, item.updated, item.committed, item.liquidated, item.paid].some((value) => value !== null && Number(value) !== 0))
    ?? result?.rows[0];
  const stages = row ? [
    { label: "Dotação inicial", value: row.initial },
    { label: "Aprovado na LOA", value: row.approved },
    { label: "Dotação atualizada", value: row.updated },
    { label: "Empenhado", value: row.committed },
    { label: "Liquidado", value: row.liquidated },
    { label: "Pago", value: row.paid },
  ].filter((item) => item.value !== null) : [];
  return <section className="mt-8 rounded-xl border border-blue-200 bg-blue-50 p-5" aria-labelledby="dados-oficiais">
    <h2 id="dados-oficiais" className="text-xl font-semibold">Dados oficiais importados · exploração local</h2>
    <p className="mt-2 text-sm">Consulte os registros oficiais de Recife e Pernambuco. As bases ainda não estão conciliadas e incluem despesas de todas as áreas, não apenas de mobilidade. A busca abaixo filtra esta tabela; ela é independente da classificação por modo no fim da página.</p>
    {isLoading && <p className="mt-3">Carregando dados oficiais…</p>}
    {data && !data.available && <p className="mt-3">Banco local indisponível. Confira a conexão e as migrations.</p>}
    {result && !result.selected && <p className="mt-3">Nenhuma base importada no banco local.</p>}
    {result?.selected && <>
      <div className="mt-4 flex flex-wrap gap-3">
        <label className="text-sm">Base e ano <select className="ml-2 rounded border bg-white p-2" value={result.selected.id} onChange={(e) => { setImportId(Number(e.target.value)); setPage(0); setSelectedRow(undefined); }}>
          {result.imports.map((item) => <option key={item.id} value={item.id}>{names[item.source]} · {item.year}</option>)}
        </select></label>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(draft); setPage(0); setSelectedRow(undefined); }}>
          <input className="rounded border bg-white p-2 text-sm" placeholder="Código ou nome da ação" maxLength={100} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Buscar nas linhas oficiais" />
          <button className="rounded border bg-white px-3 text-sm" type="submit">Buscar</button>
        </form>
      </div>
      <p className="mt-3 text-sm">Fonte: <a href={result.selected.sourceUrl} target="_blank" rel="noreferrer" className="underline">arquivo oficial</a> · coletado em {new Date(result.selected.collectedAt).toLocaleString("pt-BR")} · {result.selected.rowCount.toLocaleString("pt-BR")} linhas no arquivo. Dados não conciliados.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-white p-3"><p className="text-xs text-gray-600">Base selecionada</p><p className="font-semibold">{names[result.selected.source]}</p></div>
        <div className="rounded-lg bg-white p-3"><p className="text-xs text-gray-600">Exercício do arquivo</p><p className="font-semibold">{result.selected.year}</p></div>
        <div className="rounded-lg bg-white p-3"><p className="text-xs text-gray-600">Registros no arquivo inteiro</p><p className="font-semibold">{result.selected.rowCount.toLocaleString("pt-BR")}</p></div>
      </div>
      <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Entenda as etapas financeiras</summary>
        <p className="mt-2">Inicial ou aprovado: previsão orçamentária. Atualizado: dotação após alterações. Empenhado: compromisso assumido. Liquidado: despesa reconhecida após verificação. Pago: valor registrado como pago. Esses campos não estão disponíveis em todas as fontes nem provam entregas físicas.</p>
      </details>
      {row && <div className="mt-5 rounded-lg border border-blue-100 bg-white p-4">
        <h3 className="font-semibold">Etapas financeiras de um registro</h3>
        <p className="mt-1 text-sm text-gray-700">{row.actionTitle ?? "Ação sem nome informado"} · ação {row.actionCode ?? "não informada"} · linha {row.rowNumber}{row.month !== null ? ` · mês ${row.month}` : ""}{row.fundingCode ? ` · fonte ${row.fundingCode}` : ""}</p>
        <p className="mt-1 text-xs text-gray-600">Gráfico da linha selecionada, não do total da ação. Selecione outra linha na tabela. As barras usam o maior valor absoluto da linha como referência; valores negativos são mostrados com sinal.</p>
        <div className="mt-3"><StageBars stages={stages} /></div>
        <p className="mt-3 text-xs text-gray-600">Aprovado e dotação são previsão; empenho, liquidação e pagamento são etapas diferentes. Nenhuma delas comprova obra ou serviço entregue.</p>
      </div>}
      <div className="mt-3 overflow-x-auto rounded border bg-white">
        <table className="w-full text-left text-xs"><thead><tr>{["Gráfico", "Linha / mês", "Programa / ação / subação", "Órgão / fonte", "Empenho", "Inicial", "Aprovado LOA", "Atualizado", "Empenhado", "Liquidado", "Pago"].map((title) => <th key={title} className="p-2">{title}</th>)}</tr></thead>
          <tbody>{result.rows.map((row) => <tr className="border-t align-top" key={row.rowNumber}>
            <td className="p-2"><button type="button" className="text-blue-700 underline" aria-label={`Visualizar gráfico da linha ${row.rowNumber}`} onClick={() => setSelectedRow(row.rowNumber)}>Ver</button></td>
            <td className="p-2">{row.rowNumber}{row.month !== null ? ` / ${row.month}` : ""}</td>
            <td className="p-2">{row.programCode ?? "—"} / {row.actionCode ?? "—"} / {row.subactionCode ?? "—"}<br />{row.actionTitle ?? "Nome não informado"}</td>
            <td className="p-2">{row.agencyName ?? row.agencyCode ?? "Não informado"}{row.unitCode ? ` / UO ${row.unitCode}` : ""}<br />Fonte {row.fundingCode ?? "não informada"}</td>
            <td className="p-2">{row.commitmentNumber ?? "—"}{row.commitmentYearHint !== null && row.commitmentYearHint < result.selected!.year && <><br />Ano anterior: indício, não classificação de restos a pagar</>}</td>
            <td className="whitespace-nowrap p-2">{amount(row.initial)}</td><td className="whitespace-nowrap p-2">{amount(row.approved)}</td><td className="whitespace-nowrap p-2">{amount(row.updated)}</td><td className="whitespace-nowrap p-2">{amount(row.committed)}</td><td className="whitespace-nowrap p-2">{amount(row.liquidated)}</td><td className="whitespace-nowrap p-2">{amount(row.paid)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!result.rows.length && <p className="mt-3 text-sm">Nenhuma linha encontrada nesta página.</p>}
      <div className="mt-3 flex items-center gap-3 text-sm"><button className="rounded border bg-white px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((n) => n - 1)}>Anterior</button><span>Página {page + 1}</span><button className="rounded border bg-white px-3 py-1 disabled:opacity-40" disabled={!result.hasMore} onClick={() => setPage((n) => n + 1)}>Próxima</button></div>
    </>}
  </section>;
}
