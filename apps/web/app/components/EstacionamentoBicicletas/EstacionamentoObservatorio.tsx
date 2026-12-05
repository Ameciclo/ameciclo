"use client";

import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";

import { CAPACITY_BUCKETS, PARKING_TYPE_LABELS, type AccessClass } from "@ameciclo/db/parking-dictionary";
import { ACCESS_CLASSES } from "@ameciclo/db/parking-dictionary";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ameciclo/ui/components/select";

import { ACCESS_CLASS_STYLES, OsmAttribution, accessClassLabel, n } from "./shared";
import { DetalheDialog } from "./DetalheDialog";
import { Panorama } from "./Panorama";
import { Mapa } from "./Mapa";
import { Territorios } from "./Territorios";
import { Destinos } from "./Destinos";
import { Rede } from "./Rede";
import { Inventario } from "./Inventario";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";

// A página inteira: cabeçalho com a data do retrato OSM, filtros globais
// serializados na URL e as seis seções (PRD §2.1) como abas endereçáveis — trocar
// de aba mantém os filtros, porque tudo vive na query string.

export type MunicipalityMeta = { id: number; name: string; uf: string; sourceAsOf: string | null; locations: number; neighborhoods: number; areaKm2: number | null; bbox: [number, number, number, number] | null };
export type NeighborhoodOption = { id: number; name: string };

const TABS = [
  { key: "panorama", label: "Panorama" },
  { key: "mapa", label: "Mapa" },
  { key: "territorios", label: "Distribuição territorial" },
  { key: "destinos", label: "Destinos urbanos" },
  { key: "rede", label: "Infraestrutura cicloviária" },
  { key: "inventario", label: "Inventário e metodologia" },
] as const;

const COBERTURA_OPTIONS = [
  { value: "yes", label: "Coberto" },
  { value: "no", label: "A céu aberto" },
  { value: "__nao_informado", label: "Não informado" },
];
const GRATUIDADE_OPTIONS = [
  { value: "no", label: "Gratuito" },
  { value: "yes", label: "Pago" },
  { value: "__nao_informado", label: "Não informado" },
];

interface Props {
  municipalities: MunicipalityMeta[];
  neighborhoods: NeighborhoodOption[];
  search: EstacionamentoSearch;
}

export function EstacionamentoObservatorio({ municipalities, neighborhoods, search }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  const [detalhe, setDetalhe] = useState<{ osmType: "node" | "way" | "relation"; osmId: number } | null>(null);

  const aba = search.aba ?? "panorama";
  const municipality = municipalities.find((m) => m.id === search.mun) ?? municipalities[0];
  const bairroName = search.bairro ? neighborhoods.find((x) => x.id === search.bairro)?.name : null;

  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch } as typeof prev), resetScroll: false });

  const toggleInList = (param: keyof EstacionamentoSearch, value: string) => {
    const current = ((search[param] as string | undefined) ?? "").split(",").filter(Boolean);
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    update({ [param]: next.length ? next.join(",") : undefined } as Partial<EstacionamentoSearch>);
  };

  const hasFilters = Boolean(search.tipo || search.acesso || search.capacidade || search.cobertura || search.gratuito || search.bairro);

  return (
    <div className="container mx-auto space-y-8 px-4 pb-16 pt-8">
      <header>
        <h1 className="text-3xl font-bold text-gray-900">Observatório de Paraciclos e Bicicletários</h1>
        <p className="mt-3 max-w-prose leading-relaxed text-gray-700">
          Conheça a infraestrutura de estacionamento de bicicletas mapeada na cidade e sua distribuição em relação às ruas, aos destinos urbanos e à rede cicloviária.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-600">
          {municipality && (
            <span>
              <strong className="font-semibold text-gray-800">{municipality.name}/{municipality.uf}</strong>
              {municipality.sourceAsOf && <> — dados OSM de {new Date(`${municipality.sourceAsOf}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</>}
            </span>
          )}
          <OsmAttribution />
        </div>
      </header>

      {/* Filtros globais (PRD §2.2): atributos definem a oferta elegível; município/bairro
          definem as origens. Os parâmetros contextuais (raio, categoria, cenário) ficam
          nas suas seções, porque não alteram os totais do inventário. */}
      <section aria-label="Filtros" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={String(municipality?.id ?? "")} onValueChange={(value) => update({ mun: Number(value), bairro: undefined })}>
            <SelectTrigger className="w-44" aria-label="Município">
              <SelectValue placeholder="Município" />
            </SelectTrigger>
            <SelectContent>
              {municipalities.map((m) => (
                <SelectItem key={m.id} value={String(m.id)}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={search.bairro ? String(search.bairro) : "todos"} onValueChange={(value) => update({ bairro: value === "todos" ? undefined : Number(value) })}>
            <SelectTrigger className="w-52" aria-label="Bairro">
              <SelectValue placeholder="Todos os bairros" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os bairros</SelectItem>
              {neighborhoods.map((x) => (
                <SelectItem key={x.id} value={String(x.id)}>
                  {x.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FilterDropdown legend="Tipo de estrutura" count={(search.tipo?.split(",").filter(Boolean) ?? []).length}>
            <FilterChecklist options={[{ value: "__nao_informado", label: "Não informado" }, ...Object.entries(PARKING_TYPE_LABELS).map(([value, label]) => ({ value, label }))]} selected={search.tipo?.split(",").filter(Boolean) ?? []} onToggle={(value) => toggleInList("tipo", value)} />
          </FilterDropdown>
          <FilterDropdown legend="Acesso" count={(search.acesso?.split(",").filter(Boolean) ?? []).length}>
            <FilterChecklist options={ACCESS_CLASSES.map((key) => ({ value: key, label: accessClassLabel(key) }))} selected={search.acesso?.split(",").filter(Boolean) ?? []} onToggle={(value) => toggleInList("acesso", value)} />
          </FilterDropdown>
          <FilterDropdown legend="Capacidade" count={(search.capacidade?.split(",").filter(Boolean) ?? []).length}>
            <FilterChecklist options={CAPACITY_BUCKETS.map((b) => ({ value: b.key, label: b.label }))} selected={search.capacidade?.split(",").filter(Boolean) ?? []} onToggle={(value) => toggleInList("capacidade", value)} />
          </FilterDropdown>
          <FilterDropdown legend="Cobertura" count={(search.cobertura?.split(",").filter(Boolean) ?? []).length}>
            <FilterChecklist options={COBERTURA_OPTIONS} selected={search.cobertura?.split(",").filter(Boolean) ?? []} onToggle={(value) => toggleInList("cobertura", value)} />
          </FilterDropdown>
          <FilterDropdown legend="Gratuidade" count={(search.gratuito?.split(",").filter(Boolean) ?? []).length}>
            <FilterChecklist options={GRATUIDADE_OPTIONS} selected={search.gratuito?.split(",").filter(Boolean) ?? []} onToggle={(value) => toggleInList("gratuito", value)} />
          </FilterDropdown>
          {hasFilters && (
            <button
              type="button"
              onClick={() => update({ tipo: undefined, acesso: undefined, capacidade: undefined, cobertura: undefined, gratuito: undefined, bairro: undefined })}
              className="text-sm text-ameciclo underline underline-offset-2"
            >
              Limpar filtros
            </button>
          )}
        </div>
        {bairroName && <p className="text-sm text-gray-600">Território selecionado: <strong>{bairroName}</strong>. Nas análises de proximidade, candidatos elegíveis fora do bairro continuam contando; nos totais do inventário, não.</p>}
      </section>

      <nav aria-label="Seções do observatório" className="scroll-mt-24">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 border-b border-gray-200 pb-2">
          {TABS.map((tab) => (
            <li key={tab.key}>
              <button
                type="button"
                onClick={() => update({ aba: tab.key })}
                aria-current={aba === tab.key ? "page" : undefined}
                className={`text-sm font-medium transition-colors ${aba === tab.key ? "text-ameciclo underline underline-offset-8" : "text-gray-600 hover:text-gray-900"}`}
              >
                {tab.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {aba === "panorama" && <Panorama search={search} municipality={municipality} />}
      {aba === "mapa" && <Mapa search={search} municipality={municipality} bairros={neighborhoods} onOpenDetalhe={setDetalhe} />}
      {aba === "territorios" && <Territorios search={search} municipality={municipality} />}
      {aba === "destinos" && <Destinos search={search} municipality={municipality} />}
      {aba === "rede" && <Rede search={search} municipality={municipality} />}
      {aba === "inventario" && <Inventario search={search} municipality={municipality} />}

      <DetalheDialog detalhe={detalhe} municipalityId={municipality?.id ?? 1} scenario={search.cen ?? "qualquer"} onClose={() => setDetalhe(null)} />
    </div>
  );
}

/** Lista de seleção multipla dentro de um details (acessível, sem popover extra). */
function FilterDropdown({ legend, count, children }: { legend: string; count: number; children: React.ReactNode }) {
  return (
    <details className="group relative">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:border-ameciclo">
        {legend}
        {count > 0 && <span className="rounded-full bg-ameciclo px-1.5 text-xs text-white">{count}</span>}
      </summary>
      <div className="absolute z-20 mt-1 max-h-72 w-64 overflow-auto rounded-md border border-gray-200 bg-white p-2 shadow-lg">{children}</div>
    </details>
  );
}

function FilterChecklist({ options, selected, onToggle }: { options: { value: string; label: string }[]; selected: string[]; onToggle: (value: string) => void }) {
  return (
    <ul className="space-y-1">
      {options.map((option) => {
        const checked = selected.includes(option.value);
        return (
          <li key={option.value}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50">
              <input type="checkbox" checked={checked} onChange={() => onToggle(option.value)} className="accent-ameciclo" />
              {option.label}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** Selo pequeno de classe de acesso, com rótulo (nunca só cor). */
export function AccessBadge({ value }: { value: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ACCESS_CLASS_STYLES[value] ?? ACCESS_CLASS_STYLES.outro}`}>{accessClassLabel(value as AccessClass)}</span>;
}

export const formatTotal = (total: number) => `${n(total)} locais mapeados`;
