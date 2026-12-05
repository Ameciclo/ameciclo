"use client";

// Inventário e metodologia (PRD §2.8): tabela paginada no servidor com busca e
// ordenação, completude por atributo (diagnóstico de dados), exportações com os
// mesmos filtros e a metodologia completa com a ressalva obrigatória.

import { useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Input } from "@ameciclo/ui/components/input";

import { exportUrl, inventarioQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import { AccessBadge } from "./EstacionamentoObservatorio";
import type { MunicipalityMeta } from "./EstacionamentoObservatorio";
import { Ressalva, Section,  capacityLabel, n, osmUrl, pct1, parkingTypeLabel } from "./shared";
import { StatCard } from "../Observatorio/StatCard";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
}

export function Inventario({ search, municipality }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  const pagina = search.pagina ?? 1;

  const { data } = useSuspenseQuery(
    inventarioQueryOptions({
      municipalityId: municipality?.id ?? 1,
      neighborhoodId: search.bairro ?? null,
      pagina,
      busca: search.busca,
      ordem: search.ordem ?? "bairro",
      tipo: search.tipo,
      acesso: search.acesso,
      capacidade: search.capacidade,
      cobertura: search.cobertura,
      gratuito: search.gratuito,
    }),
  );
  const { inventory, completeness } = data;
  const totalPages = Math.max(1, Math.ceil(inventory.total / 25));

  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, pagina: patch.pagina ?? prev.pagina }), resetScroll: false });

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Registros no filtro" value={n(inventory.total)} note="No território selecionado, atributos como vieram do OSM (sem o cenário de proximidade)" />
        <StatCard label="Páginas" value={`${n(pagina)} de ${n(totalPages)}`} note="Paginação no servidor; 25 por página" />
        <StatCard label="Bairros mapeados" value={n(municipality?.neighborhoods ?? 0)} note="Polígonos validados no OSM para este município" />
      </div>

      <Section
        title="Inventário"
        description="Cada local mapeado, com bairro e atributos normalizados. Capacidade é a tag capacity do OSM: “Não informada” é ausência de dado, distinta de zero. Clique num registro para vê-lo no OpenStreetMap."
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative max-w-xs">
              <Input
                type="search"
                value={search.busca ?? ""}
                onChange={(event) => update({ busca: event.target.value || undefined, pagina: 1 })}
                placeholder="Buscar por nome, bairro ou operador…"
                aria-label="Buscar no inventário"
                className="w-64"
              />
            </div>
            <select value={search.ordem ?? "bairro"} onChange={(event) => update({ ordem: event.target.value as "bairro" | "capacidade" | "nome" })} className="rounded-md border border-gray-200 bg-white px-2 py-2 text-sm">
              <option value="bairro">Ordenar por bairro</option>
              <option value="capacidade">Ordenar por capacidade</option>
              <option value="nome">Ordenar por nome</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="sticky left-0 bg-white px-4 py-3">Nome</th>
                <th className="px-3 py-3">Bairro</th>
                <th className="px-3 py-3">Tipo</th>
                <th className="px-3 py-3">Capacidade</th>
                <th className="px-3 py-3">Acesso</th>
                <th className="px-3 py-3">Cobertura</th>
                <th className="px-3 py-3">Gratuidade</th>
                <th className="px-3 py-3">OSM</th>
              </tr>
            </thead>
            <tbody>
              {inventory.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-gray-500">
                    Nenhum registro para os filtros atuais.
                  </td>
                </tr>
              ) : (
                inventory.rows.map((row) => (
                  <tr key={`${row.osmType}/${row.osmId}`} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="sticky left-0 bg-inherit px-4 py-2.5 font-medium text-gray-900">{row.name ?? "Estacionamento de bicicletas"}</td>
                    <td className="px-3 py-2.5 text-gray-700">{row.neighborhood ?? "Sem bairro identificado"}</td>
                    <td className="px-3 py-2.5 text-gray-700">{parkingTypeLabel(row.parkingType)}</td>
                    <td className="px-3 py-2.5 text-gray-700">{capacityLabel(row.capacity)}</td>
                    <td className="px-3 py-2.5">
                      <AccessBadge value={row.accessClass} />
                    </td>
                    <td className="px-3 py-2.5 text-gray-700">{row.covered === "yes" ? "Coberto" : row.covered === "no" ? "A céu aberto" : "—"}</td>
                    <td className="px-3 py-2.5 text-gray-700">{row.fee === "no" ? "Gratuito" : row.fee === "yes" ? "Pago" : "—"}</td>
                    <td className="px-3 py-2.5">
                      <a href={osmUrl(row.osmType, row.osmId)} target="_blank" rel="noreferrer" className="text-ameciclo underline underline-offset-2">
                        ver
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <button type="button" disabled={pagina <= 1} onClick={() => update({ pagina: pagina - 1 })} className="rounded-md border border-gray-200 px-3 py-1.5 disabled:opacity-40">
              Anterior
            </button>
            <span className="tabular-nums text-gray-600">Página {n(pagina)} de {n(totalPages)}</span>
            <button type="button" disabled={pagina >= totalPages} onClick={() => update({ pagina: pagina + 1 })} className="rounded-md border border-gray-200 px-3 py-1.5 disabled:opacity-40">
              Próxima
            </button>
          </div>
        )}
      </Section>

      <Section
        title="Completude do inventário"
        description="Diagnóstico de dados: quanto de cada atributo o mapeamento colaborativo informa. Registros sem capacidade, acesso ou tipo aparecem nos filtros correspondentes — não são descartados."
      >
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3">Atributo</th>
                <th className="px-3 py-3 text-right">Preenchido</th>
                <th className="px-3 py-3 text-right">Inválido/indeterminado</th>
                <th className="px-3 py-3 text-right">Ausente</th>
                <th className="px-3 py-3 text-right">% preenchido</th>
              </tr>
            </thead>
            <tbody>
              {completeness.map((row) => (
                <tr key={row.attribute} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2.5 text-gray-900">{row.label}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-800">{n(row.filled)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-800">{row.invalid > 0 ? n(row.invalid) : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-800">{n(row.missing)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-800">{pct1(row.total > 0 ? (row.filled / row.total) * 100 : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Exportações" description="Os mesmos registros e a mesma semântica da tela, com identidade OSM e data do snapshot. GeoJSON em EPSG:4326 com a geometria original e as tags brutas.">
        <div className="flex flex-wrap gap-3">
          <a href={exportUrl(search, "csv")} className="rounded-md bg-ameciclo px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Baixar CSV
          </a>
          <a href={exportUrl(search, "geojson")} className="rounded-md border border-ameciclo px-4 py-2 text-sm font-medium text-ameciclo hover:bg-ameciclo/5">
            Baixar GeoJSON
          </a>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          CSV em UTF-8 com cabeçalhos estáveis (valores ausentes em branco, capacidade zero como 0); o GeoJSON carrega um bloco `meta` com fonte, data e versão metodológica.
        </p>
      </Section>

      <Section title="Metodologia" description="Como o retrato é construído e o que cada número significa.">
        <div className="space-y-4">
          <Ressalva />
          <div className="grid grid-cols-1 gap-6 text-sm text-gray-700 md:grid-cols-2">
            <div>
              <h3 className="font-semibold text-gray-900">Fonte e recorte</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Toda a análise vem exclusivamente do OpenStreetMap (extração Overpass com geometria completa e faixa externa de 1 km ao redor do município, para raios de até 1.000 m).</li>
                <li>Município e bairros são limites administrativos do próprio OSM, validados na importação; bairros sem cobertura do município são descartados e reportados.</li>
                <li>A unidade é o local mapeado (<code className="rounded bg-gray-100 px-1">amenity=bicycle_parking</code>): um nó, uma linha ou uma área — identificada por tipo + id do OSM.</li>
                <li>Ponto representativo: o próprio nó, o meio da linha ou um ponto da superfície do polígono. Contagens, densidades e atribuição territorial usam o ponto; buffers de cobertura usam a geometria completa.</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Regras de cálculo</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Capacidade é a tag <code className="rounded bg-gray-100 px-1">capacity</code> quando é inteiro não negativo: zero explícito é zero; ausência ou texto inválido é desconhecido (o valor bruto é preservado). Vagas de carga não somam na capacidade total.</li>
                <li>Ausência da tag <code className="rounded bg-gray-100 px-1">access</code> é “não informado” — nunca tratada como público confirmado. Restrições condicionais impedem o rótulo de livre incondicional.</li>
                <li>Distâncias em linha reta sobre projeção métrica (SIRGAS 2000 / UTM 25S para o Recife, configurável por município). Não é roteamento nem percurso real.</li>
                <li>Malha de ruas: eixos OSM <code className="rounded bg-gray-100 px-1">highway</code> em vias primárias à residenciais, mais <code className="rounded bg-gray-100 px-1">service</code> sem corredores de estacionamento/entrada de lote e sem acesso privado explícito; comprimentos recortados ao território.</li>
                <li>Vizinhos (KNN) usam pontos representativos; na fronteira, vizinhos só contam quando comprováveis dentro da área de extração garantida — o resto é censurado, não estimado.</li>
                <li>Destinos: as categorias do dicionário (§5.1 do PRD); distância pela entrada elegível quando o destino tem entradas identificadas, senão pela geometria. Um destino conta uma vez por categoria; subtotais não se somam.</li>
                <li>Rede cicloviária: classificada das tags (ciclovia/ciclofaixa/outras); <code className="rounded bg-gray-100 px-1">separate</code> não cria ciclovia no eixo da rua; <code className="rounded bg-gray-100 px-1">segregated=yes</code> sozinho não é proteção física contra carros.</li>
              </ul>
            </div>
          </div>
          <p className="text-xs text-gray-500">
            Atualização: importação semanal agendada (Dagu, <code>osm-paraciclos</code>); a data de referência do OSM aparece no cabeçalho. A execução pública nunca dispara extrações
            novas.
          </p>
        </div>
      </Section>
    </div>
  );
}
