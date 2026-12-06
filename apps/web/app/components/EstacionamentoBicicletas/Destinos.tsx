"use client";

// Destinos urbanos (PRD §2.6, §5, §6.8): escolas primeiro, matriz categoria × raio
// com numerador e denominador, cenário de oferta (qualquer mapeado vs livre acesso
// explícito) e a lista paginada — destinos mais distantes primeiro, sem transformar
// em ranking de prioridade.

import { useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import { DESTINATION_CATEGORIES } from "@ameciclo/db/parking-dictionary";
import { destinosQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import type { MunicipalityMeta } from "./EstacionamentoObservatorio";
import { Indisponivel, Section,  meters, n, n1, osmUrl, pct1 } from "./shared";
import { StatCard } from "../Observatorio/StatCard";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
}

const MATRIX_RADII = [25, 50, 100, 200, 500];

export function Destinos({ search, municipality }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  const raio = search.raioDestinos ?? 50;
  const categoria = search.categoria ?? "escolas";
  const scenario = search.cen ?? "qualquer";
  const ordemLista = search.destinosOrdem ?? "distancia";
  const filtroLista = search.destinosFiltro ?? "todos";

  const { data } = useSuspenseQuery(
    destinosQueryOptions({
      municipalityId: municipality?.id ?? 1,
      neighborhoodId: search.bairro ?? null,
      scenario,
      raio,
      categoria,
      pagina: search.pagina ?? 1,
      ordem: ordemLista,
      filtro: filtroLista,
    }),
  );
  const { matrix, list, category } = data;

  const escolas = matrix.find((m) => m.category === "escolas");
  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, pagina: undefined }), resetScroll: false });

  const current = matrix.find((m) => m.category === category) ?? null;
  const totalPages = Math.max(1, Math.ceil(list.total / 25));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-gray-700">Cenário de oferta:</span>
          <select value={scenario} onChange={(event) => update({ cen: event.target.value as "qualquer" | "livre" })} className="rounded-md border border-gray-200 bg-white px-2 py-1">
            <option value="qualquer">Qualquer estacionamento mapeado</option>
            <option value="livre">Livre acesso explícito</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Raio:
          <select value={raio} onChange={(event) => update({ raioDestinos: Number(event.target.value) })} className="rounded-md border border-gray-200 bg-white px-2 py-1">
            {MATRIX_RADII.map((r) => (
              <option key={r} value={r}>
                {meters(r)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Categoria:
          <select value={categoria} onChange={(event) => update({ categoria: event.target.value })} className="max-w-56 rounded-md border border-gray-200 bg-white px-2 py-1">
            {DESTINATION_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm text-gray-600">
        No cenário “qualquer”, capacidade zero explícita e <code className="rounded bg-gray-100 px-1">access=no</code> ficam fora; acesso condicionado e desconhecido contam, com
        ressalva. No cenário “livre”, só o acesso livre explícito sem restrição condicional. Estacionamentos privados não são presumidos utilizáveis por alunos, pacientes ou
        visitantes.
      </p>

      {escolas && escolas.destinations > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Escolas mapeadas" value={n(escolas.destinations)} note="Denominador: escolas no OSM no território selecionado" />
          <StatCard
            label="Com estacionamento a 50 m"
            value={pct1(escolas.coverage.find((c) => c.radiusM === 50)?.coveragePct)}
            note={`${n(escolas.coverage.find((c) => c.radiusM === 50)?.within)} escolas com algum local elegível no raio`}
          />
          <StatCard
            label="Distância mediana à escola mais próxima com oferta"
            value={meters(escolas.medianNearestM)}
            note={escolas.medianNearestM === null ? "Nenhuma escola tem estacionamento elegível próximo" : `Entre escolas com oferta próxima; ${n(escolas.destinations - escolas.withDistance)} sem qualquer candidato no recorte`}
          />
        </div>
      )}

      <Section
        title="Matriz de cobertura"
        description="Cada célula mostra os destinos da categoria com pelo menos um estacionamento elegível no raio — passe o mouse para ver numerador e denominador. Categorias se sobrepõem (supermercado também é comércio): os subtotais não se somam."
      >
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="sticky left-0 bg-white px-4 py-3">Categoria</th>
                {MATRIX_RADII.map((r) => (
                  <th key={r} className="px-3 py-3 text-right">
                    {meters(r)}
                  </th>
                ))}
                <th className="px-3 py-3 text-right">Mediana ao mais próximo</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.category} className={`border-b border-gray-100 last:border-0 ${row.category === "escolas" ? "bg-ameciclo/5 font-medium" : ""}`}>
                  <td className="sticky left-0 bg-inherit px-4 py-2.5 text-gray-900">
                    {DESTINATION_CATEGORIES.find((c) => c.key === row.category)?.label ?? row.category}
                    <span className="ml-2 text-xs text-gray-500">({n(row.destinations)} mapeados)</span>
                  </td>
                  {MATRIX_RADII.map((r) => {
                    const cell = row.coverage.find((c) => c.radiusM === r);
                    const tooltip = cell ? `${cell.within} de ${row.destinations} destinos mapeados` : "";
                    return (
                      <td key={r} className="px-3 py-2.5 text-right tabular-nums text-gray-800" title={tooltip}>
                        {row.destinations === 0 ? "—" : cell?.coveragePct === null || cell?.coveragePct === undefined ? "—" : pct1(cell.coveragePct)}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{row.destinations === 0 ? "—" : meters(row.medianNearestM)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Categorias sem destinos mapeados ficam indisponíveis (“—”), nunca 0%: sem denominador não há cobertura. Métodos de distância no cenário atual:{" "}
          {current ? methodSummary(current.byMethod) : "—"}.
        </p>
      </Section>

      <Section
        title={`Destinos: ${DESTINATION_CATEGORIES.find((c) => c.key === category)?.label ?? category}`}
        description={`Ordenação e filtro aplicam-se à lista; trocar de página mantém os dois. Não é um ranking de prioridade de investimento. Clique num destino para vê-lo no OpenStreetMap.`}
        aside={
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2 text-gray-700">
              Ordenar por:
              <select
                value={ordemLista}
                onChange={(event) => update({ destinosOrdem: event.target.value as "distancia" | "distancia_asc" | "nome" })}
                className="rounded-md border border-gray-200 bg-white px-2 py-1.5"
                aria-label="Ordenação da lista de destinos"
              >
                <option value="distancia">Mais distantes primeiro</option>
                <option value="distancia_asc">Mais próximos primeiro</option>
                <option value="nome">Nome</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-gray-700">
              Mostrar:
              <select
                value={filtroLista}
                onChange={(event) => update({ destinosFiltro: event.target.value as "todos" | "com" | "sem" })}
                className="rounded-md border border-gray-200 bg-white px-2 py-1.5"
                aria-label="Filtro por estacionamento no raio"
              >
                <option value="todos">Todos</option>
                <option value="com">Com estacionamento no raio de {meters(raio)}</option>
                <option value="sem">Sem estacionamento no raio de {meters(raio)}</option>
              </select>
            </label>
          </div>
        }
      >
        {list.rows.length === 0 ? (
          <Indisponivel title="Nenhum destino mapeado nesta categoria" text="Sem registros no OpenStreetMap para o território e filtros atuais; a cobertura fica indisponível, não zero." />
        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-3">Destino</th>
                  <th className="px-4 py-3 text-right">Mais próximo</th>
                  <th className="px-4 py-3 text-right">Locais em {meters(raio)}</th>
                  <th className="px-4 py-3 text-right">Vagas no raio</th>
                  <th className="px-4 py-3">OSM</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((row) => (
                  <tr key={`${row.osmType}/${row.osmId}`} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-2.5 text-gray-900">{row.name ?? "Destino sem nome"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.nearestM === null ? "—" : meters(row.nearestM)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.withinRadius > 0 ? n(row.withinRadius) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.spacesWithinRadius === null ? "—" : n(row.spacesWithinRadius)}</td>
                    <td className="px-4 py-2.5">
                      <a href={osmUrl(row.osmType, row.osmId)} target="_blank" rel="noreferrer" className="text-ameciclo underline underline-offset-2">
                        ver
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={(search.pagina ?? 1) <= 1}
              onClick={() => update({ pagina: (search.pagina ?? 1) - 1 })}
              className="rounded-md border border-gray-200 px-3 py-1.5 disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="tabular-nums text-gray-600">
              Página {n1(search.pagina ?? 1)} de {n(totalPages)} · {n(list.total)} destinos
            </span>
            <button
              type="button"
              disabled={(search.pagina ?? 1) >= totalPages}
              onClick={() => update({ pagina: (search.pagina ?? 1) + 1 })}
              className="rounded-md border border-gray-200 px-3 py-1.5 disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}

function methodSummary(byMethod: { entrance: number; geometry: number; point: number }) {
  const parts: string[] = [];
  if (byMethod.entrance > 0) parts.push(`${n(byMethod.entrance)} por entradas identificadas`);
  if (byMethod.geometry > 0) parts.push(`${n(byMethod.geometry)} pela geometria`);
  if (byMethod.point > 0) parts.push(`${n(byMethod.point)} por ponto`);
  return parts.join(", ") || "—";
}
