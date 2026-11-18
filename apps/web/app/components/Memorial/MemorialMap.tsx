import { useState } from "react";
import Map, {
  Layer,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
} from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import type { CircleLayerSpecification } from "maplibre-gl";
import type { Vitima } from "~/queries/dados.memorial";
import { formatarData, nomeExibicao } from "./memorialUtils";

const MAPSTYLE = "https://tiles.openfreemap.org/styles/positron";

// Vítimas: círculos na cor institucional.
const vitimasLayer: CircleLayerSpecification = {
  id: "memorial-vitimas",
  type: "circle",
  source: "memorial-vitimas",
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
  paint: {
    "circle-radius": 12,
    "circle-color": "#ffffff",
    "circle-opacity": 0.95,
    "circle-stroke-width": 2.5,
    "circle-stroke-color": "#1f2937",
  },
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

export default function MemorialMap({ vitimas, onSelect }: MemorialMapProps) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [mostrarVitimas, setMostrarVitimas] = useState(true);
  const [mostrarBicicletas, setMostrarBicicletas] = useState(true);

  const vitimasComCoordenadas = vitimas.filter((v) => v.coordenadas);
  const bicicletasComCoordenadas = vitimas.filter(
    (v) => v.bicicletaBranca?.coordenadas
  );

  const pontos = [
    ...vitimasComCoordenadas.map((v) => v.coordenadas!),
    ...bicicletasComCoordenadas.map((v) => v.bicicletaBranca!.coordenadas!),
  ];
  const bounds: [[number, number], [number, number]] | null =
    pontos.length > 0
      ? [
          [Math.min(...pontos.map((p) => p.lon)), Math.min(...pontos.map((p) => p.lat))],
          [Math.max(...pontos.map((p) => p.lon)), Math.max(...pontos.map((p) => p.lat))],
        ]
      : null;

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
    // Localiza a vítima pelo id guardado nas propriedades da feição.
    const id = e.features?.[0]?.properties?.id;
    const selecionada = vitimas.find((v) => v.id === id);
    if (selecionada) onSelect(selecionada);
  };

  const interativos = ["memorial-bicicletas", "memorial-vitimas"];

  return (
    <div>
      {/* Legenda com alternância de camadas */}
      <div className="flex flex-wrap items-center justify-center gap-3 mb-4">
        <button
          onClick={() => setMostrarVitimas((v) => !v)}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            mostrarVitimas
              ? "bg-ameciclo text-white border-ameciclo"
              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
          }`}
          aria-pressed={mostrarVitimas}
        >
          <span className="w-3 h-3 rounded-full bg-current" aria-hidden="true" />
          Vítimas ({vitimasComCoordenadas.length})
        </button>
        <button
          onClick={() => setMostrarBicicletas((v) => !v)}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            mostrarBicicletas
              ? "bg-gray-800 text-white border-gray-800"
              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
          }`}
          aria-pressed={mostrarBicicletas}
        >
          <span
            className="w-3.5 h-3.5 rounded-full border-2 border-current bg-white"
            aria-hidden="true"
          />
          Bicicletas brancas ({bicicletasComCoordenadas.length})
        </button>
      </div>

      <div className="h-[420px] md:h-[520px] rounded-lg overflow-hidden shadow-2xl">
        <Map
          initialViewState={
            bounds
              ? { bounds, fitBoundsOptions: { padding: 48 } }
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
          {/* As bicicletas brancas ficam sempre ABAIXO das vítimas: a camada é
              adicionada primeiro e as duas permanecem montadas — só a
              visibilidade muda — para que a ordem nunca se inverta. */}
          <Source id="memorial-bicicletas" type="geojson" data={bicicletasData}>
            <Layer
              {...bicicletasLayer}
              layout={{ visibility: mostrarBicicletas ? "visible" : "none" }}
            />
          </Source>
          <Source id="memorial-vitimas" type="geojson" data={vitimasData}>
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
              <div className="text-sm max-w-64">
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
        </Map>
      </div>
    </div>
  );
}
