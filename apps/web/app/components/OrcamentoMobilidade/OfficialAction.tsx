import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { budgetOfficialActionQuery } from "~/queries/dados.orcamento-acao-oficial";
import { budgetCurrency } from "./format";
import { StageBars } from "./StageBars";

export function OfficialAction({ year, program, action }: { year: number; program: string; action: string }) {
  const cleanAction = action.replaceAll(".", "");
  const valid = /^\d{1,12}$/.test(program) && /^\d{1,12}$/.test(cleanAction);
  const { data, isLoading } = useQuery({
    ...budgetOfficialActionQuery({ year, program, action: cleanAction }),
    enabled: valid,
  });
  const result = data?.result;
  const [selectedRow, setSelectedRow] = useState<number>();
  const selected = result?.rows.find((row) => row.rowNumber === selectedRow) ?? result?.rows[0];
  const amount = (value: string | null) => budgetCurrency(value) ?? "Não informado";
  return <section className="rounded-lg border border-blue-200 bg-blue-50 p-5">
    <h2 className="text-lg font-semibold">Registros oficiais encontrados · consulta local</h2>
    <p className="mt-2 text-sm">Busca pelo código do programa e da ação no arquivo da Prefeitura, sem somar linhas. O arquivo não identifica unidade orçamentária nem subação: a correspondência é apenas uma candidata, não comprova vínculo com esta unidade nem com uma classificação modal. Valores não conciliados; mês não implica movimento ou acumulado.</p>
    {!valid && <p className="mt-3 text-sm">Os códigos desta proposta não permitem uma busca exata.</p>}
    {isLoading && valid && <p className="mt-3 text-sm">Consultando registros…</p>}
    {data && !data.available && <p className="mt-3 text-sm">Banco local indisponível.</p>}
    {data?.available && !result && <p className="mt-3 text-sm">Não há arquivo do Recife importado para este exercício.</p>}
    {result && <>
      <p className="mt-3 text-sm"><a href={result.sourceUrl} target="_blank" rel="noreferrer" className="text-ameciclo underline">Arquivo oficial consultado</a> · {result.rows.length} {result.hasMore ? "primeiras linhas" : "linhas"} encontradas.</p>
      {!result.rows.length && <p className="mt-3 text-sm">Nenhuma linha encontrada para os dois códigos. Isto não prova ausência de despesas.</p>}
      {selected && <div className="mt-4 rounded-lg border bg-white p-4">
        <h3 className="font-semibold">Previsão e execução na linha selecionada</h3>
        <label className="mt-3 block text-sm">Registro do arquivo
          <select className="mt-1 block w-full max-w-lg rounded-md border bg-white p-2" value={selected.rowNumber} onChange={(e) => setSelectedRow(Number(e.target.value))}>
            {result.rows.map((row) => <option key={row.rowNumber} value={row.rowNumber}>Mês {row.month ?? "não informado"} · fonte {row.fundingCode ?? "não informada"} · linha {row.rowNumber}</option>)}
          </select>
        </label>
        <p className="mb-3 mt-2 text-xs text-gray-600">Valores desta linha, não totais da ação. As barras usam o maior valor absoluto da linha como escala; valor negativo aparece em laranja e com sinal. Etapas são distintas e não devem ser somadas.</p>
        <StageBars stages={[{ label: "Dotação inicial", value: selected.initial }, { label: "Dotação atualizada", value: selected.updated }, { label: "Empenhado", value: selected.committed }, { label: "Liquidado", value: selected.liquidated }, { label: "Pago", value: selected.paid }]} />
      </div>}
      <div className="mt-3 space-y-3">{result.rows.map((row) => <article key={row.rowNumber} className="rounded-lg bg-white p-4 text-sm">
        <p className="font-semibold">Mês {row.month ?? "não informado"} · fonte de recursos {row.fundingCode ?? "não informada"} · linha {row.rowNumber}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {[["Inicial", row.initial], ["Atualizada", row.updated], ["Empenhado", row.committed], ["Liquidado", row.liquidated], ["Pago", row.paid]].map(([label, value]) => <div key={label}><dt className="text-gray-600">{label}</dt><dd className="font-medium">{amount(value)}</dd></div>)}
        </dl>
      </article>)}</div>
      {result.hasMore && <p className="mt-3 text-sm">Há mais registros no arquivo; esta não é uma soma nem uma visão completa da ação.</p>}
    </>}
  </section>;
}
