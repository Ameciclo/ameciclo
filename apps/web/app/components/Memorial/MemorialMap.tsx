import { useEffect, useMemo, useRef, useState } from "react";
import MapView, {
  Layer,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import type {
  CircleLayerSpecification,
  GeoJSONSource,
  SymbolLayerSpecification,
} from "maplibre-gl";
import type { Vitima } from "~/queries/dados.memorial";
import { formatarData, nomeExibicao } from "./memorialUtils";

const MAPSTYLE = "https://tiles.openfreemap.org/styles/positron";

// Vítimas: círculos na cor institucional.
const vitimasLayer: CircleLayerSpecification = {
  id: "memorial-vitimas",
  type: "circle",
  source: "memorial-vitimas",
  filter: ["!", ["has", "point_count"]],
  paint: {
    "circle-radius": 7,
    "circle-color": "#008080",
    "circle-opacity": 0.9,
    "circle-stroke-width": 1.5,
    "circle-stroke-color": "#ffffff",
  },
};

// Bicicletas brancas: círculo branco maior com borda escura.
const bicicletasLayer: CircleLayerSpecification = {
  id: "memorial-bicicletas",
  type: "circle",
  source: "memorial-bicicletas",
  filter: ["!", ["has", "point_count"]],
  paint: {
    "circle-radius": 12,
    "circle-color": "#ffffff",
    "circle-opacity": 0.95,
    "circle-stroke-width": 2.5,
    "circle-stroke-color": "#1f2937",
  },
};

const vitimasClustersLayer: CircleLayerSpecification = {
  id: "memorial-vitimas-clusters",
  type: "circle",
  source: "memorial-vitimas",
  filter: ["has", "point_count"],
  paint: {
    "circle-radius": ["step", ["get", "point_count"], 16, 5, 20, 15, 26],
    "circle-color": "#008080",
    "circle-opacity": 0.9,
    "circle-stroke-width": 2,
    "circle-stroke-color": "#ffffff",
  },
};

const bicicletasClustersLayer: CircleLayerSpecification = {
  id: "memorial-bicicletas-clusters",
  type: "circle",
  source: "memorial-bicicletas",
  filter: ["has", "point_count"],
  paint: {
    "circle-radius": ["step", ["get", "point_count"], 16, 5, 20, 15, 26],
    "circle-color": "#ffffff",
    "circle-opacity": 0.95,
    "circle-stroke-width": 2.5,
    "circle-stroke-color": "#1f2937",
  },
};

const vitimasClusterCount: SymbolLayerSpecification = {
  id: "memorial-vitimas-cluster-count",
  type: "symbol",
  source: "memorial-vitimas",
  filter: ["has", "point_count"],
  layout: {
    "text-field": ["get", "point_count_abbreviated"],
    "text-size": 12,
  },
  paint: { "text-color": "#ffffff" },
};

const bicicletasClusterCount: SymbolLayerSpecification = {
  id: "memorial-bicicletas-cluster-count",
  type: "symbol",
  source: "memorial-bicicletas",
  filter: ["has", "point_count"],
  layout: {
    "text-field": ["get", "point_count_abbreviated"],
    "text-size": 12,
  },
  paint: { "text-color": "#1f2937" },
};

type Hover = {
  nome: string;
  data: string;
  local: string;
  bicicleta: boolean;
  situacao?: string;
  longitude: number;
  latitude: number;
};

interface MemorialMapProps {
  vitimas: Vitima[];
  onSelect: (vitima: Vitima) => void;
}

function Chip({
  label,
  onRemove,
  children,
}: {
  label: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ameciclo/10 px-2.5 py-1 text-xs font-medium text-ameciclo">
      {children}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-ameciclo/20 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo"
        aria-label={`Remover filtro ${label}`}
      >
        ×
      </button>
    </span>
  );
}

export default function MemorialMap({ vitimas, onSelect }: MemorialMapProps) {
  const mapRef = useRef<MapRef>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [mostrarVitimas, setMostrarVitimas] = useState(true);
  const [mostrarBicicletas, setMostrarBicicletas] = useState(true);
  const [municipio, setMunicipio] = useState("");
  const [ano, setAno] = useState("");

  const municipios = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const v of vitimas) {
      const nome = v.municipio ?? "Não informado";
      contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
    }
    return [...contagem.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"),
    );
  }, [vitimas]);

  const anos = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const v of vitimas) {
      const valor = v.dataSort?.slice(0, 4);
      if (valor) contagem.set(valor, (contagem.get(valor) ?? 0) + 1);
    }
    return [...contagem.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [vitimas]);

  // Filtros do mapa: município e ano. As camadas de camada (vítimas/bicicletas)
  // continuam sendo alternadas à parte.
  const filtradas = useMemo(
    () =>
      vitimas.filter((v) => {
        if (municipio && (v.municipio ?? "Não informado") !== municipio) return false;
        if (ano && v.dataSort?.slice(0, 4) !== ano) return false;
        return true;
      }),
    [vitimas, municipio, ano],
  );

  const vitimasComCoordenadas = filtradas.filter((v) => v.coordenadas);
  const bicicletasComCoordenadas = filtradas.filter((v) => v.bicicletaBranca?.coordenadas);

  const pontos = [
    ...vitimasComCoordenadas.map((v) => v.coordenadas!),
    ...bicicletasComCoordenadas.map((v) => v.bicicletaBranca!.coordenadas!),
  ];
  const bounds = useMemo<[[number, number], [number, number]] | null>(() => {
    if (pontos.length === 0) return null;
    return [
      [Math.min(...pontos.map((p) => p.lon)), Math.min(...pontos.map((p) => p.lat))],
      [Math.max(...pontos.map((p) => p.lon)), Math.max(...pontos.map((p) => p.lat))],
    ];
  }, [filtradas]);

  // Ao aplicar ou limpar filtros, reenquadra o mapa nos pontos visíveis.
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !bounds) return;
    map.fitBounds(bounds, { padding: 64, duration: 600, maxZoom: 13 });
  }, [bounds]);

  const vitimasData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: vitimasComCoordenadas.map((v) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [v.coordenadas!.lon, v.coordenadas!.lat] },
      properties: {
        id: v.id,
        nome: nomeExibicao(v),
        data: formatarData(v),
        local: v.local,
      },
    })),
  };

  const bicicletasData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: bicicletasComCoordenadas.map((v) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [
          v.bicicletaBranca!.coordenadas!.lon,
          v.bicicletaBranca!.coordenadas!.lat,
        ],
      },
      properties: {
        id: v.id,
        nome: nomeExibicao(v),
        data: formatarData(v),
        local: v.bicicletaBranca!.local ?? v.local,
        situacao: v.bicicletaBranca!.situacao,
      },
    })),
  };

  const layerAtivo = (e: MapLayerMouseEvent): Hover | null => {
    const f = e.features?.[0];
    if (!f || f.geometry.type !== "Point") return null;
    if (f.properties?.point_count !== undefined) return null;
    const [longitude, latitude] = f.geometry.coordinates;
    const p = f.properties ?? {};
    return {
      nome: String(p.nome),
      data: String(p.data),
      local: String(p.local),
      bicicleta: f.layer.id === "memorial-bicicletas",
      situacao: p.situacao ? String(p.situacao) : undefined,
      longitude,
      latitude,
    };
  };

  const onMove = (e: MapLayerMouseEvent) => setHover(layerAtivo(e));

  const onClick = (e: MapLayerMouseEvent) => {
    const feature = e.features?.[0];
    if (!feature) return;

    // Clique em aglomerado: aproxima até separar os pontos.
    if (feature.properties?.cluster_id !== undefined) {
      const sourceId = feature.layer.id.startsWith("memorial-bicicletas")
        ? "memorial-bicicletas"
        : "memorial-vitimas";
      const fonte = e.target.getSource(sourceId) as GeoJSONSource | undefined;
      const [lon, lat] = feature.geometry.type === "Point" ? feature.geometry.coordinates : [0, 0];
      void fonte
        ?.getClusterExpansionZoom(Number(feature.properties.cluster_id))
        .then((zoom) => {
          e.target.easeTo({ center: [lon, lat], zoom: Math.min(zoom, 16), duration: 500 });
        })
        .catch(() => {});
      return;
    }

    // Localiza a vítima pelo id guardado nas propriedades da feição.
    const id = feature.properties?.id;
    const selecionada = vitimas.find((v) => v.id === id);
    if (selecionada) onSelect(selecionada);
  };

  const interativos = [
    "memorial-bicicletas",
    "memorial-bicicletas-clusters",
    "memorial-vitimas",
    "memorial-vitimas-clusters",
  ];

  const temFiltro = Boolean(municipio || ano);
  const limparFiltros = () => {
    setMunicipio("");
    setAno("");
  };

  return (
    <div className="relative h-[520px] md:h-[640px] overflow-hidden rounded-lg shadow-2xl">
      <MapView
        ref={mapRef}
        initialViewState={
          bounds
            ? { bounds, fitBoundsOptions: { padding: 64 } }
            : { latitude: -8.0476, longitude: -34.877, zoom: 11 }
        }
        mapStyle={MAPSTYLE}
        interactiveLayerIds={interativos}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        onClick={onClick}
        cursor={hover ? "pointer" : undefined}
        style={{ width: "100%", height: "100%" }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {/* As bicicletas brancas ficam sempre ABAIXO das vítimas: as camadas
            são adicionadas primeiro e as duas permanecem montadas — só a
            visibilidade muda — para que a ordem nunca se inverta. */}
        <Source
          id="memorial-bicicletas"
          type="geojson"
          data={bicicletasData}
          cluster
          clusterMaxZoom={15}
          clusterRadius={50}
        >
          <Layer
            {...bicicletasClustersLayer}
            layout={{ visibility: mostrarBicicletas ? "visible" : "none" }}
          />
          <Layer
            {...bicicletasClusterCount}
            layout={{
              ...bicicletasClusterCount.layout,
              visibility: mostrarBicicletas ? "visible" : "none",
            }}
          />
          <Layer
            {...bicicletasLayer}
            layout={{ visibility: mostrarBicicletas ? "visible" : "none" }}
          />
        </Source>
        <Source
          id="memorial-vitimas"
          type="geojson"
          data={vitimasData}
          cluster
          clusterMaxZoom={15}
          clusterRadius={50}
        >
          <Layer
            {...vitimasClustersLayer}
            layout={{ visibility: mostrarVitimas ? "visible" : "none" }}
          />
          <Layer
            {...vitimasClusterCount}
            layout={{
              ...vitimasClusterCount.layout,
              visibility: mostrarVitimas ? "visible" : "none",
            }}
          />
          <Layer
            {...vitimasLayer}
            layout={{ visibility: mostrarVitimas ? "visible" : "none" }}
          />
        </Source>
        {hover && (
          <Popup
            longitude={hover.longitude}
            latitude={hover.latitude}
            closeButton={false}
            offset={14}
          >
            <div className="max-w-64 text-sm">
              <div className="font-medium">{hover.nome}</div>
              <div className="tabular-nums text-gray-600">{hover.data}</div>
              <div className="text-gray-600">{hover.local}</div>
              {hover.bicicleta && (
                <div className="mt-1 text-xs font-medium text-gray-800">
                  Bicicleta branca: {hover.situacao}
                </div>
              )}
            </div>
          </Popup>
        )}
      </MapView>

      {/* Painel flutuante: contagens, filtros aplicados e limpeza rápida. */}
      <div className="absolute left-3 top-3 z-10 w-72 max-w-[calc(100%-1.5rem)] rounded-lg border border-black/5 bg-white/95 p-4 shadow-xl backdrop-blur">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">No mapa</h3>
            <p className="mt-0.5 text-xs text-gray-500" aria-live="polite">
              {vitimasComCoordenadas.length} vítimas · {bicicletasComCoordenadas.length} bicicletas
            </p>
          </div>
          {temFiltro && (
            <button
              type="button"
              onClick={limparFiltros}
              className="text-xs font-medium text-ameciclo hover:underline focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo"
            >
              Limpar tudo
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setMostrarVitimas((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              mostrarVitimas
                ? "border-ameciclo bg-ameciclo text-white"
                : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
            }`}
            aria-pressed={mostrarVitimas}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-current" aria-hidden="true" />
            Vítimas
          </button>
          <button
            type="button"
            onClick={() => setMostrarBicicletas((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              mostrarBicicletas
                ? "border-gray-800 bg-gray-800 text-white"
                : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
            }`}
            aria-pressed={mostrarBicicletas}
          >
            <span
              className="h-3 w-3 rounded-full border-2 border-current bg-white"
              aria-hidden="true"
            />
            Bicicletas
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs font-medium text-gray-600">
            Município
            <select
              value={municipio}
              onChange={(e) => setMunicipio(e.target.value)}
              className="h-8 w-full rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-800 focus:outline-hidden focus:ring-2 focus:ring-ameciclo"
            >
              <option value="">Todos</option>
              {municipios.map(([nome, total]) => (
                <option key={nome} value={nome}>
                  {nome} ({total})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-gray-600">
            Ano
            <select
              value={ano}
              onChange={(e) => setAno(e.target.value)}
              className="h-8 w-full rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-800 focus:outline-hidden focus:ring-2 focus:ring-ameciclo"
            >
              <option value="">Todos</option>
              {anos.map(([valor, total]) => (
                <option key={valor} value={valor}>
                  {valor} ({total})
                </option>
              ))}
            </select>
          </label>
        </div>

        {temFiltro && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {municipio && (
              <Chip label="município" onRemove={() => setMunicipio("")}>
                Município: {municipio}
              </Chip>
            )}
            {ano && (
              <Chip label="ano" onRemove={() => setAno("")}>
                Ano: {ano}
              </Chip>
            )}
          </div>
        )}

        <p className="mt-3 text-[11px] leading-snug text-gray-500">
          Clique em um ponto para ver a história; clique em um aglomerado para aproximar.
        </p>
      </div>
    </div>
  );
}
