"use client";

// Panorama (PRD §2.3): os cartões principais primeiro, depois a síntese de cada
// análise com link para a seção detalhada — nada de gráfico decorativo.

import { useSuspenseQuery } from "@tanstack/react-query";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { n, pct1, meters, perKm2, accessClassLabel, parkingTypeLabel, capacityBucketLabel, Distribution, Section,  OsmAttribution, Indisponivel, ACCESS_CLASS_COLORS } from "./shared";
import { StatCard } from "../Observatorio/StatCard";
import { panoramaQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import type { MunicipalityMeta } from "./EstacionamentoObservatorio";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
}

export function Panorama({ search, municipality }: Props) {
  const { data } = useSuspenseQuery(
    panoramaQueryOptions({ municipalityId: municipality?.id ?? 1, neighborhoodId: search.bairro ?? null, scenario: search.cen ?? "qualquer" }),
  );
  const { summary, knn, coverage, alternatives, escolas, topHoods, hoodsWithoutParking, hoodsTotal } = data;

  const first = knn.curve.find((c) => c.j === 1);
  const areaKm2 = municipality?.areaKm2 ?? null;
  const curveData = knn.curve.map((c) => ({ j: `${c.j}º`, media: c.averageM, mediana: c.medianM }));

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Locais mapeados" value={n(summary.total)} note="Retrato do OpenStreetMap" />
        <StatCard label="Vagas conhecidas" value={summary.knownSpaces === null ? "—" : n(summary.knownSpaces)} note={`Apenas onde o OSM informa capacidade (${pct1(summary.capacityCompleteness)} dos locais)`} />
        <StatCard label="Livre acesso explícito" value={n(summary.freeAccess)} note={summary.freeAccessSpaces !== null ? `${n(summary.freeAccessSpaces)} vagas de livre acesso` : "Vagas não informadas nestes locais"} />
        <StatCard
          label="Densidade territorial"
          value={perKm2(densidade(summary.total, areaKm2))}
          note={areaKm2 ? `${n(summary.total)} locais em ${n1(areaKm2)} km²` : "Área do município indisponível"}
        />
        <StatCard label="Vizinho mais próximo (mediana)" value={first?.medianM === null || first === undefined ? "—" : meters(first.medianM)} note={`Média de ${meters(first?.averageM)} entre os ${n(first?.n ?? 0)} locais com vizinho comprovável`} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard label="Capacidade média" value={summary.capacityAverage === null ? "—" : `${n1(summary.capacityAverage)} vagas`} note={`Em ${n(summary.withCapacity)} locais com número válido`} />
        <StatCard label="Malha de ruas coberta" value={pct1(coverage.streets.coveragePct)} note={`Trecho a até ${meters(coverage.radiusM)} de um local elegível (cenário ${search.cen ?? "qualquer"})`} />
        <StatCard label="Sem alternativa próxima" value={pct1(alternatives[0]?.withoutAlternativePct)} note={`${meters(alternatives[0]?.radiusM)} — cenário ${search.cen ?? "qualquer"}`} />
      </div>

      <Section
        title="Características da oferta"
        description="Como o OSM descreve os locais mapeados. 'Não informado' é ausência de tag no próprio inventário — um diagnóstico de dados, não do estacionamento."
      >
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ameciclo">Acesso</h3>
            <Distribution
              rows={summary.byAccessClass.map((r) => ({ label: accessClassLabel(r.key), value: r.n, color: ACCESS_CLASS_COLORS[r.key] }))}
              total={summary.total}
            />
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ameciclo">Tipos de estrutura</h3>
            <Distribution rows={summary.byParkingType.slice(0, 8).map((r) => ({ label: parkingTypeLabel(r.key), value: r.n }))} total={summary.total} />
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ameciclo">Capacidade informada</h3>
            <Distribution rows={summary.byCapacityBucket.map((r) => ({ label: capacityBucketLabel(r.key), value: r.n }))} total={summary.total} />
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ameciclo">Cobertura e gratuidade</h3>
            <Distribution rows={summary.byCovered.slice(0, 4).map((r) => ({ label: r.key === "yes" ? "Coberto" : r.key === "no" ? "A céu aberto" : "Não informado", value: r.n }))} total={summary.total} />
            <div className="mt-4">
              <Distribution rows={summary.byFee.slice(0, 3).map((r) => ({ label: r.key === "no" ? "Gratuito" : r.key === "yes" ? "Pago" : "Não informado", value: r.n }))} />
            </div>
          </div>
        </div>
      </Section>

      <Section
        title="Distribuição territorial"
        description={`Bairros com mais locais mapeados${hoodsTotal > 0 ? `; ${n(hoodsWithoutParking)} dos ${n(hoodsTotal)} bairros mapeados não têm nenhum registro` : ""}. Valores pequenos podem indicar concentração, não qualidade.`}
      >
        {topHoods.length === 0 ? (
          <Indisponivel title="Distribuição por bairro indisponível" text="Não há polígonos de bairro validados para este município no OpenStreetMap." />
        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-3">Bairro</th>
                  <th className="px-4 py-3 text-right">Locais</th>
                  <th className="px-4 py-3 text-right">Vagas conhecidas</th>
                  <th className="px-4 py-3 text-right">Locais/km²</th>
                </tr>
              </thead>
              <tbody>
                {topHoods.map((hood) => (
                  <tr key={hood.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-2.5 text-gray-900">{hood.name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{n(hood.locations)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{hood.knownSpaces > 0 ? n(hood.knownSpaces) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-800">{perKm2(hood.densityPerKm2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Vizinhança" description="Distância média e mediana ao j-ésimo vizinho mais próximo, em linha reta (cenário qualquer; livre acesso recalcula na seção de territórios).">
        {curveData.length === 0 ? (
          <Indisponivel title="Vizinhos indisponíveis" text="Não há pares de locais elegíveis com distância comprovável para os filtros atuais." />
        ) : (
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="h-56">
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
            <p className="mt-2 text-xs text-gray-500">
              {knn.d8 ? `Média aos oito vizinhos (D8, ${n(knn.d8.n)} locais com oito vizinhos comprováveis): ${meters(knn.d8.averageM)}.` : "Distância média aos oito vizinhos indisponível: nenhum local tem oito vizinhos comprováveis."}
            </p>
          </div>
        )}
      </Section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Section title="Destinos urbanos" description="Escolas com estacionamento mapeado a até 50 m — a pergunta prioritária; a matriz completa está na seção de destinos.">
          {escolas && escolas.destinations > 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-3xl font-bold tabular-nums text-ameciclo">{pct1(escolas.coverage[0]?.coveragePct)}</p>
              <p className="mt-1 text-sm text-gray-700">
                {n(escolas.coverage[0]?.within)} de {n(escolas.destinations)} escolas mapeadas têm algum estacionamento elegível no raio de 50 m (cenário {search.cen ?? "qualquer"}).
              </p>
              <p className="mt-1 text-xs text-gray-500">Denominador: escolas mapeadas no OSM no território selecionado — não é o total de escolas da cidade.</p>
            </div>
          ) : (
            <Indisponivel title="Sem escolas mapeadas" text="Não há escolas no OpenStreetMap para os filtros atuais; a cobertura percentual fica indisponível." />
          )}
        </Section>

        <Section title="Como medimos" description="Fonte, recorte e regras de cálculo — os detalhes completos estão no inventário e metodologia.">
          <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
            <p>
              Unidade de análise: o <strong>local de estacionamento mapeado</strong> (tag OSM <code className="rounded bg-gray-100 px-1">amenity=bicycle_parking</code>), não o número de
              suportes. Capacidade é o que a tag <code className="rounded bg-gray-100 px-1">capacity</code> informa, em vagas.
            </p>
            <p>
              Nas análises de proximidade, consideramos também a oferta elegível fora do bairro ou município (faixa externa de 1 km extraída); nos totais do inventário, contam apenas os
              locais atribuídos ao território selecionado. Distâncias em linha reta, projetadas em SIRGAS 2000 / UTM 25S.
            </p>
            <OsmAttribution />
          </div>
        </Section>
      </div>
    </div>
  );
}

const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function densidade(total: number, areaKm2: number | null): number | null {
  return areaKm2 && areaKm2 > 0 ? total / areaKm2 : null;
}
