"use client";

// A seção Mapa (PRD §2.4): exploração geográfica com camadas temáticas. O tema de
// cor dos pontos, o raio da cobertura, a categoria de destinos e o recorte da rede
// são filtros contextuais — mudam a leitura do mapa, não os totais do inventário.

import { useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ToggleGroup, ToggleGroupItem } from "@ameciclo/ui/components/toggle-group";

import { DESTINATION_CATEGORIES } from "@ameciclo/db/parking-dictionary";
import { camadasQueryOptions, RADII_LIST } from "~/queries/dados.estacionamento-bicicletas";
import type { EstacionamentoSearch } from "~/queries/dados.estacionamento-bicicletas";
import type { MunicipalityMeta, NeighborhoodOption } from "./EstacionamentoObservatorio";
import { EstacionamentoMap, type MapPointProperties } from "./EstacionamentoMap";
import { meters, n, OsmAttribution } from "./shared";

interface Props {
  search: EstacionamentoSearch;
  municipality: MunicipalityMeta | undefined;
  bairros: NeighborhoodOption[];
  onOpenDetalhe: (detalhe: { osmType: "node" | "way" | "relation"; osmId: number }) => void;
}

const LAYER_LABELS: { key: string; label: string }[] = [
  { key: "pontos", label: "Locais de estacionamento" },
  { key: "bairros", label: "Bairros (coroplético)" },
  { key: "cobertura", label: "Mancha de cobertura" },
  { key: "ruas", label: "Malha de ruas coberta/descoberta" },
  { key: "rede", label: "Rede cicloviária" },
  { key: "destinos", label: "Destinos urbanos" },
  { key: "hex", label: "Grade hexagonal" },
];

export function Mapa({ search, municipality, bairros, onOpenDetalhe }: Props) {
  const navigate = useNavigate({ from: "/dados/estacionamento-de-bicicletas/" });
  // O clique num bairro no coroplético fixa o território (PRD §2.4).
  const neighborhoodIdByName = (name: string) => bairros.find((b) => b.name === name)?.id;
  const input = {
    municipalityId: municipality?.id ?? 1,
    neighborhoodId: search.bairro ?? null,
    scenario: search.cen ?? "qualquer",
    raio: search.raio ?? 100,
    hex: search.hex ?? 250,
    categoria: search.categoria ?? "escolas",
    raioDestinos: search.raioDestinos ?? 50,
    tipo: search.tipo,
    acesso: search.acesso,
    capacidade: search.capacidade,
    cobertura: search.cobertura,
    gratuito: search.gratuito,
  } as const;
  const { data, error, isPending } = useSuspenseQuery(camadasQueryOptions(input));

  const update = (patch: Partial<EstacionamentoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), resetScroll: false });

  const layers: Record<string, boolean> = {
    pontos: true,
    bairros: search.bairrosCamada ?? true,
    cobertura: search.coberturaCamada ?? false,
    ruas: search.ruasCamada ?? false,
    rede: search.redeCamada ?? false,
    destinos: search.destinosCamada ?? false,
    hex: search.hexCamada ?? false,
  };

  if (error) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">Camadas indisponíveis no momento. Tente recarregar a página.</div>;
  }
  if (isPending || !data) return <div aria-busy className="h-[520px] animate-pulse rounded-xl border border-gray-200 bg-gray-50" />;

  const points = data.points;
  const destinations = data.destinations;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ToggleGroup
          type="single"
          value={search.temaPontos ?? "acesso"}
          onValueChange={(value) => value && update({ temaPontos: value as EstacionamentoSearch["temaPontos"] })}
          aria-label="Tema de cor dos pontos"
        >
          <ToggleGroupItem value="acesso">Acesso</ToggleGroupItem>
          <ToggleGroupItem value="tipo">Tipologia</ToggleGroupItem>
          <ToggleGroupItem value="capacidade">Capacidade</ToggleGroupItem>
        </ToggleGroup>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          Raio de cobertura:
          <select
            value={search.raio ?? 100}
            onChange={(event) => update({ raio: Number(event.target.value) })}
            className="rounded-md border border-gray-200 bg-white px-2 py-1 text-sm"
          >
            {RADII_LIST.map((r) => (
              <option key={r} value={r}>
                {meters(r)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          Destinos:
          <select
            value={search.categoria ?? "escolas"}
            onChange={(event) => update({ categoria: event.target.value })}
            className="max-w-52 rounded-md border border-gray-200 bg-white px-2 py-1 text-sm"
          >
            {DESTINATION_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          Hexágonos de lado:
          <select value={search.hex ?? 250} onChange={(event) => update({ hex: Number(event.target.value) as 100 | 250 | 500 })} className="rounded-md border border-gray-200 bg-white px-2 py-1 text-sm">
            <option value={100}>100 m</option>
            <option value={250}>250 m</option>
            <option value={500}>500 m</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {LAYER_LABELS.filter((l) => l.key !== "pontos").map((layer) => (
          <label key={layer.key} className="flex cursor-pointer items-center gap-1.5 text-gray-700">
            <input
              type="checkbox"
              checked={layers[layer.key]}
              onChange={() => update({ [`${layer.key}Camada`]: !layers[layer.key] } as Partial<EstacionamentoSearch>)}
              className="accent-ameciclo"
            />
            {layer.label}
          </label>
        ))}
      </div>

      <EstacionamentoMap
        points={points as unknown as Parameters<typeof EstacionamentoMap>[0]["points"]}
        municipality={data.municipality}
        neighborhoods={data.neighborhoods as unknown as Parameters<typeof EstacionamentoMap>[0]["neighborhoods"]}
        neighborhoodMetric={new Map(data.hoods.map((hood) => [hood.id, hood.locations]))}
        metricLabel="locais mapeados"
        coverage={data.coverage}
        destinations={destinations as unknown as Parameters<typeof EstacionamentoMap>[0]["destinations"]}
        hex={data.hex}
        streetsQuery={{
          queryKey: ["dados", "estacionamento-bicicletas", "ruas", input.municipalityId, input.raio, input.scenario],
          url: `/api/estacionamento-bicicletas/mapa?camada=ruas&mun=${input.municipalityId}&raio=${input.raio}&cen=${input.scenario}`,
          enabled: layers.ruas,
        }}
        cyclingQuery={{
          queryKey: ["dados", "estacionamento-bicicletas", "rede", input.municipalityId],
          url: `/api/estacionamento-bicicletas/mapa?camada=rede&mun=${input.municipalityId}`,
          enabled: layers.rede,
        }}
        bbox={municipality?.bbox ?? null}
        colorBy={(search.temaPontos as "tipo" | "acesso" | "capacidade") ?? "acesso"}
        layers={layers}
        onParkingClick={(point: MapPointProperties) => onOpenDetalhe({ osmType: point.osmType as "node" | "way" | "relation", osmId: point.osmId })}
        onNeighborhoodClick={(neighborhood) => update({ bairro: neighborhoodIdByName(neighborhood.name) })}
        height="600px"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {n(points.features.length)} locais no recorte extraído (inclusive a faixa externa de 1 km). A mancha de cobertura usa a geometria completa de cada local no raio de{" "}
          {meters(input.raio)}; as distâncias são em linha reta. <OsmAttribution compact />
        </p>
      </div>
    </div>
  );
}
