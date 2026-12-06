"use client";

// Distribuição territorial (PRD §2.5): a tabela de bairros (inclusive os sem
// nenhum local), a curva dos vizinhos com amostras, as alternativas por raio e a
// cobertura da malha — tudo com numerador e denominador visíveis.

import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { territoriosQueryOptions, RADII_LIST } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import type { MunicipalityMeta } from "./EstacionamentoObservatorio";
import { Indisponivel, Section, km, meters, n, n1, n2, perKm2, pct1, porKm } from "./shared";
import { StatCard } from "../Observatorio/StatCard";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
}

export function Territorios({ search, municipality }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  const raio = search.raio ?? 100;
  const { data } = useSuspenseQuery(
    territoriosQueryOptions({ municipalityId: municipality?.id ?? 1, neighborhoodId: search.bairro ?? null, scenario: search.cen ?? "qualquer", raio }),
  );
  const { knn, alternatives, coverage, hoods } = data;

  const first = knn.curve.find((c) => c.j === 1);
  const curveData = knn.curve.map((c) => ({ j: `${c.j}º`, media: c.averageM, mediana: c.medianM }));
  const totalLocations = hoods.reduce((sum, h) => sum + h.locations, 0);
  const withoutHoods = hoods.filter((h) => h.locations === 0);

  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), resetScroll: false });

  // Ordenação da tabela de bairros: coluna e direção viajam na URL (PRD §2.5 —
  // "tabela ordenável"; valores nulos ficam sempre no fim).
  const HOOD_COLUMNS = [
    { key: "name", label: "Bairro", align: "left" },
    { key: "areaKm2", label: "Área (km²)", align: "right" },
    { key: "streetKm", label: "Ruas (km)", align: "right" },
    { key: "locations", label: "Locais", align: "right" },
    { key: "knownSpaces", label: "Vagas conhecidas", align: "right" },
    { key: "densityPerKm2", label: "Locais/km²", align: "right" },
    { key: "perStreetKm", label: "Locais/km de rua", align: "right" },
    { key: "shareLocationsPct", label: "Participação nos locais", align: "right" },
    { key: "coveredStreetPct", label: "Ruas cobertas", align: "right" },
  ] as const;
  type HoodSortKey = (typeof HOOD_COLUMNS)[number]["key"];
  const sortKey = (HOOD_COLUMNS.find((c) => c.key === search.ordemBairros)?.key ?? "locations") as HoodSortKey;
  const sortDir = search.dirBairros ?? "desc";
  const sortedHoods = useMemo(() => {
    const value = (hood: (typeof hoods)[number]) => hood[sortKey] as number | string | null;
    return [...hoods].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (typeof va === "string" || typeof vb === "string") {
        return String(va).localeCompare(String(vb), "pt-BR") * (sortDir === "asc" ? 1 : -1);
      }
      const na = va === null || va === undefined;
      const nb = vb === null || vb === undefined;
      if (na && nb) return 0;
      if (na) return 1;
      if (nb) return -1;
      return ((va as number) - (vb as number)) * (sortDir === "asc" ? 1 : -1);
    });
  }, [hoods, sortKey, sortDir]);
  const toggleSort = (key: HoodSortKey) => {
    if (sortKey === key) {
      update({ dirBairros: sortDir === "asc" ? "desc" : "asc" });
    } else {
      update({ ordemBairros: key, dirBairros: key === "name" ? "asc" : "desc" });
    }
  };

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Bairros mapeados" value={n(hoods.length)} note={`${n(withoutHoods.length)} sem nenhum local registrado`} />
        <StatCard label="Ruas cobertas" value={pct1(coverage.streets.coveragePct)} note={`${km(coverage.streets.coveredM / 1000)} de ${km(coverage.streets.totalM / 1000)} no raio de ${meters(raio)}`} />
        <StatCard label="Área coberta" value={pct1(coverage.area.coveragePct)} note="Métrica secundária: inclui rios e áreas não urbanizáveis" />
        <StatCard
          label="Vizinho mais próximo"
          value={first?.medianM === null || first === undefined ? "—" : meters(first.medianM)}
          note={`Mediana de ${n(first?.n ?? 0)} locais com vizinho comprovável; média ${meters(first?.averageM)}`}
        />
      </div>

      <Section
        title="Bairros"
        description="Ordenável por qualquer coluna. Bairros sem locais mapeados continuam na lista — a ausência de registro não é inexistência. As participações usam como denominador o total municipal sob os mesmos filtros, sem recortar pelo bairro selecionado."
      >
        {hoods.length === 0 ? (
          <Indisponivel title="Distribuição por bairro indisponível" text="Não há polígonos de bairro validados para este município no OpenStreetMap. O panorama e as demais análises funcionam; esta tabela não." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  {HOOD_COLUMNS.map((column) => {
                    const active = sortKey === column.key;
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                        className={`sticky ${column.align === "right" ? "text-right" : ""} ${column.key === "name" ? "left-0 bg-white" : ""} px-3 py-3 first:px-4`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(column.key)}
                          className={`inline-flex items-center gap-1 hover:text-gray-900 ${column.align === "right" ? "flex-row-reverse" : ""}`}
                        >
                          {column.label}
                          {active ? (
                            sortDir === "asc" ? (
                              <ArrowUp className="size-3" aria-hidden />
                            ) : (
                              <ArrowDown className="size-3" aria-hidden />
                            )
                          ) : (
                            <ChevronsUpDown className="size-3 opacity-40" aria-hidden />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedHoods.map((hood) => (
                  <tr
                    key={hood.id}
                    className={`cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50 ${search.bairro === hood.id ? "bg-ameciclo/5" : ""}`}
                    onClick={() => update({ bairro: search.bairro === hood.id ? undefined : hood.id })}
                  >
                    <td className="sticky left-0 bg-inherit px-4 py-2.5 font-medium text-gray-900">{hood.name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{n1(hood.areaKm2)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{n1(hood.streetKm)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-900">{n(hood.locations)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{hood.knownSpaces > 0 ? n(hood.knownSpaces) : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{perKm2(hood.densityPerKm2)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{porKm(hood.perStreetKm)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{pct1(hood.shareLocationsPct)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{pct1(hood.coveredStreetPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalLocations > 0 && (
          <p className="mt-2 text-xs text-gray-500">
            {n(totalLocations)} locais nos bairros mapeados sob os filtros atuais. Clique no título de uma coluna para ordenar; clique num bairro para restringir o território, e de novo para voltar ao município.
          </p>
        )}
      </Section>

      <Section
        title="Vizinhança: distância ao j-ésimo vizinho"
        description="Média e mediana da distância em linha reta ao 1º, 2º, …, 8º vizinho elegível — inclui candidatos fora do bairro/município (faixa externa). Valores pequenos podem indicar concentração, não melhor qualidade."
      >
        {curveData.length === 0 ? (
          <Indisponivel title="Curva indisponível" text="Não há vizinhos com distância comprovável para os filtros atuais (conjunto pequeno demais ou cenário livre muito restrito)." />
        ) : (
          <>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={curveData} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                  <XAxis dataKey="j" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                  <YAxis tickFormatter={(v: number) => `${Math.round(v)} m`} tick={{ fontSize: 12 }} stroke="#9ca3af" width={56} />
                  <Tooltip formatter={(v) => meters(Number(v))} labelFormatter={(l) => `${l} vizinho`} />
                  <Line dataKey="mediana" name="Mediana" stroke="#008080" strokeWidth={2} dot={false} />
                  <Line dataKey="media" name="Média" stroke="#9ca3af" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                <h3 className="font-medium text-gray-900">Primeiro vizinho</h3>
                <dl className="mt-2 space-y-1 text-gray-700">
                  <div className="flex justify-between gap-4"><dt>Mediana</dt><dd className="tabular-nums">{meters(first?.medianM)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>Média</dt><dd className="tabular-nums">{meters(first?.averageM)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>P25 / P75</dt><dd className="tabular-nums">{meters(first?.p25M)} / {meters(first?.p75M)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>P90</dt><dd className="tabular-nums">{meters(first?.p90M)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>Amostra</dt><dd className="tabular-nums">{n(first?.n ?? 0)} de {n(knn.origins)}</dd></div>
                </dl>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                <h3 className="font-medium text-gray-900">Média aos oito vizinhos (D8)</h3>
                <p className="mt-2 text-gray-700">
                  {knn.d8 ? (
                    <>
                      {meters(knn.d8.averageM)} (mediana {meters(knn.d8.medianM)}), em {n(knn.d8.n)} locais com oito vizinhos comprováveis. Origens com menos de oito candidatos
                      não entram nesta métrica.
                    </>
                  ) : (
                    "Indisponível: nenhum local tem oito vizinhos comprováveis nos filtros atuais."
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                <h3 className="font-medium text-gray-900">Origens censuradas</h3>
                <p className="mt-2 text-gray-700">
                  {knn.censoredByJ.length === 0
                    ? "Nenhuma: todos os vizinhos encontrados estão dentro da área de extração garantida (município + 1 km)."
                    : knn.censoredByJ.map((c) => `${n(c.n)} sem ${c.j}º vizinho comprovável`).join("; ") +
                      ". Perto da divisa, a distância real pode ser maior do que a encontrada — não inventamos vizinho além do recorte."}
                </p>
              </div>
            </div>
          </>
        )}
      </Section>

      <Section
        title="Alternativas no entorno"
        description="Para cada local, quantos outros existem dentro de cada raio. Média das contagens e parcela dos locais sem nenhuma alternativa."
      >
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3">Raio</th>
                <th className="px-4 py-3 text-right">Média de alternativas</th>
                <th className="px-4 py-3 text-right">Mediana</th>
                <th className="px-4 py-3 text-right">Média de vagas</th>
                <th className="px-4 py-3 text-right">Sem alternativa</th>
              </tr>
            </thead>
            <tbody>
              {alternatives.map((row) => (
                <tr key={row.radiusM} className={`cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50 ${raio === row.radiusM ? "bg-ameciclo/5" : ""}`}>
                  <td className="px-4 py-2.5" onClick={() => update({ raio: row.radiusM })}>{meters(row.radiusM)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{row.averageLocations === null ? "—" : n2(row.averageLocations)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{row.medianLocations === null ? "—" : n(row.medianLocations)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{row.averageSpaces === null ? "—" : n1(row.averageSpaces)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{pct1(row.withoutAlternativePct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Raios de {RADII_LIST.map((r) => meters(r)).join(", ")} — parâmetros de análise, não padrões normativos. Clique numa linha para fixar o raio da cobertura viária.
        </p>
      </Section>
    </div>
  );
}
