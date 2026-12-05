"use client";

// O mapa do observatório de paraciclos: camadas selecionáveis sobre o base map
// padrão da plataforma (OpenFreeMap, PRD §3.1: serviço de tiles para visualização,
// não fonte analítica). Cada camada é um Source/Layer do MapLibre; os dados vêm
// prontos do servidor em GeoJSON — nada é calculado no navegador (PRD §8).
//
// Camadas: pontos de estacionamento (agrupados em zoom baixo; cor por tipologia,
// acesso ou capacidade), bairros em coroplético, mancha de cobertura, malha de ruas
// coberta/descoberta, rede cicloviária classificada, destinos por categoria e
// grade hexagonal. Clique num ponto abre o painel de detalhes; clique num bairro
// aplica o filtro de território.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ReactMapGL, { Layer, NavigationControl, Source, type LayerProps, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";

import "~/lib/maplibre-worker";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection } from "@ameciclo/db/parking-read";
import { ACCESS_CLASS_COLORS, CAPACITY_COLOR, n } from "./shared";
import { MAP_STYLE } from "../Observatorio/map";

export type MapPointProperties = {
  osmType: string;
  osmId: number;
  name: string;
  capacity: number | null;
  parkingType: string | null;
  accessClass: string;
  inMunicipality: boolean;
  neighborhood: string | null;
};

export type NeighborhoodProperties = { name: string; areaKm2: number };

export type DestinationProperties = {
  name: string;
  osmType: string;
  osmId: number;
  nearestM: number | null;
  withinRadius: number;
  spacesWithinRadius: number | null;
  distanceMethod: string | null;
};

type PointCollection = { type: "FeatureCollection"; features: { type: "Feature"; properties: MapPointProperties; geometry: { type: "Point"; coordinates: number[] } }[] };
type DestinationCollection = { type: "FeatureCollection"; features: { type: "Feature"; properties: DestinationProperties; geometry: { type: "Point"; coordinates: number[] } }[] };
type AreaCollection = { type: "FeatureCollection"; features: { type: "Feature"; id?: number; properties: { name?: string; areaKm2?: number }; geometry: { type: string; coordinates: unknown } }[] };

export type EstacionamentoMapProps = {
  points: PointCollection;
  municipality: FeatureCollection;
  neighborhoods: AreaCollection;
  /** Chave do bairro → valor do coroplético. */
  neighborhoodMetric: Map<number, number>;
  metricLabel: string;
  coverage?: FeatureCollection | null;
  streetsQuery?: { queryKey: unknown[]; url: string; enabled: boolean };
  cyclingQuery?: { queryKey: unknown[]; url: string; enabled: boolean };
  destinations?: DestinationCollection | null;
  hex?: FeatureCollection | null;
  bbox: [number, number, number, number] | null;
  colorBy: "tipo" | "acesso" | "capacidade";
  layers: Record<string, boolean>;
  onParkingClick: (point: MapPointProperties) => void;
  onNeighborhoodClick?: (neighborhood: NeighborhoodProperties) => void;
  onDestinationClick?: (destination: DestinationProperties) => void;
  height?: string;
};

const PARKING_COLORS: Record<string, string> = {
  stands: "#0d9488",
  wide_stands: "#0f766e",
  wall_loops: "#2563eb",
  rack: "#7c3aed",
  wave: "#9333ea",
  bollard: "#64748b",
  shed: "#d97706",
  building: "#b45309",
  lockers: "#dc2626",
  "two-tier": "#e11d48",
};

const CYCLING_COLORS: Record<string, string> = {
  ciclovia: "#059669",
  ciclofaixa: "#2563eb",
  outras: "#d97706",
};

const CHOROPLETH_RAMP = ["#ccece6", "#99d9cd", "#66c6b3", "#33b29a", "#008080"];

export function EstacionamentoMap(props: EstacionamentoMapProps) {
  const { points, municipality, neighborhoods, neighborhoodMetric, colorBy, layers } = props;
  const [hover, setHover] = useState<{ longitude: number; latitude: number; text: string } | null>(null);

  // O coroplético é o GeoJSON dos bairros com a métrica casada por id.
  const choropleth = useMemo(() => {
    const values = [...neighborhoodMetric.values()].filter((v) => v > 0).sort((a, b) => a - b);
    const cuts = values.length > 0 ? [...new Set([0.25, 0.5, 0.75].map((q) => values[Math.min(values.length - 1, Math.floor(q * values.length))]))] : [];
    return {
      collection: {
        ...neighborhoods,
        features: neighborhoods.features.map((f) => ({ ...f, properties: { ...f.properties, metric: neighborhoodMetric.get(Number(f.id)) ?? 0 } })),
      } as AreaCollection,
      cuts,
    };
  }, [neighborhoods, neighborhoodMetric]);

  const streets = useQuery({
    queryKey: props.streetsQuery?.queryKey ?? ["sem-ruas"],
    queryFn: async (): Promise<FeatureCollection> => {
      const response = await fetch(props.streetsQuery!.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    },
    enabled: Boolean(props.streetsQuery?.enabled && props.streetsQuery?.url),
    staleTime: 60 * 60_000,
  });

  const cycling = useQuery({
    queryKey: props.cyclingQuery?.queryKey ?? ["sem-rede"],
    queryFn: async (): Promise<FeatureCollection> => {
      const response = await fetch(props.cyclingQuery!.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    },
    enabled: Boolean(props.cyclingQuery?.enabled && props.cyclingQuery?.url),
    staleTime: 60 * 60_000,
  });

  // MapLibre espera os tipos globais de GeoJSON; a fronteira fica nestes casts.
  const asGeoJson = (collection: FeatureCollection | AreaCollection | PointCollection | DestinationCollection) => collection as unknown as GeoJSON.FeatureCollection;

  const pointColor: unknown =
    colorBy === "acesso"
      ? ["match", ["get", "accessClass"], ...Object.entries(ACCESS_CLASS_COLORS).flatMap(([k, v]) => [k, v]), "#9ca3af"]
      : colorBy === "capacidade"
        ? ["case", ["==", ["get", "capacity"], null], "#9ca3af", ["step", ["get", "capacity"], "#cdeeee", 6, "#99d9cd", 11, "#66c6b3", 21, "#33b29a", 51, CAPACITY_COLOR]]
        : ["match", ["get", "parkingType"], ...Object.entries(PARKING_COLORS).flatMap(([k, v]) => [k, v]), "#9ca3af"];

  const pointsSource = { type: "geojson" as const, data: asGeoJson(points), cluster: true, clusterRadius: 45, clusterMaxZoom: 14 };
  const clusters: LayerProps = {
    id: "parking-clusters",
    type: "circle",
    filter: ["has", "point_count"],
    paint: { "circle-color": "#008080", "circle-radius": ["step", ["get", "point_count"], 14, 20, 18, 60, 22] as never, "circle-opacity": 0.85 },
  };
  const clusterCount: LayerProps = {
    id: "parking-clusters-count",
    type: "symbol",
    filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"] as never, "text-size": 12 },
    paint: { "text-color": "#ffffff" },
  };
  const pointLayer: LayerProps = {
    id: "parking-points",
    type: "circle",
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": pointColor as never,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3, 14, 6, 18, 10] as never,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.2,
    },
  };
  const municipalityLayer: LayerProps = { id: "municipality-outline", type: "line", paint: { "line-color": "#1f2937", "line-width": 1.5, "line-dasharray": [2, 2] } };
  const choroplethFill: LayerProps = {
    id: "neighborhoods-fill",
    type: "fill",
    paint: {
      "fill-color": [
        "case",
        ["==", ["get", "metric"], 0],
        "#f3f4f6",
        ["step", ["get", "metric"], CHOROPLETH_RAMP[0], ...(choropleth.cuts.flatMap((c, i) => [c, CHOROPLETH_RAMP[i + 1]]) as unknown[])],
      ] as never,
      "fill-opacity": 0.75,
    },
  };
  const choroplethOutline: LayerProps = { id: "neighborhoods-outline", type: "line", paint: { "line-color": "#ffffff", "line-width": 0.8 } };
  const coverageLayer: LayerProps = { id: "coverage-fill", type: "fill", paint: { "fill-color": CAPACITY_COLOR, "fill-opacity": 0.18 } };
  const uncoveredStreets: LayerProps = { id: "streets-uncovered", type: "line", filter: ["==", ["get", "covered"], false], paint: { "line-color": "#d1d5db", "line-width": 1 } };
  const coveredStreets: LayerProps = { id: "streets-covered", type: "line", filter: ["==", ["get", "covered"], true], paint: { "line-color": CAPACITY_COLOR, "line-width": 2 } };
  const cyclingLayer: LayerProps = {
    id: "cycling-lines",
    type: "line",
    paint: { "line-color": ["match", ["get", "classe"], ...Object.entries(CYCLING_COLORS).flatMap(([k, v]) => [k, v]), "#6b7280"] as never, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.4, 16, 3.5] as never },
  };
  const destinationLayer: LayerProps = {
    id: "destinations-points",
    type: "circle",
    paint: { "circle-color": ["case", [">", ["get", "withinRadius"], 0], "#2563eb", "#f59e0b"] as never, "circle-radius": 4, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1 },
  };
  const hexLayer: LayerProps = {
    id: "hex-fill",
    type: "fill",
    paint: { "fill-color": ["step", ["get", "locations"], "#f0fdfa", 1, "#99d9cd", 4, "#66c6b3", 10, "#33b29a", 25, CAPACITY_COLOR] as never, "fill-opacity": 0.7, "fill-outline-color": "#ffffff" },
  };

  const onMove = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) return setHover(null);
    const data = feature.properties as Record<string, unknown> | null;
    if (feature.layer?.id === "parking-points" && data) {
      setHover({ longitude: event.lngLat.lng, latitude: event.lngLat.lat, text: String(data.name) });
    } else if (feature.layer?.id === "neighborhoods-fill" && data) {
      setHover({ longitude: event.lngLat.lng, latitude: event.lngLat.lat, text: `${data.name}: ${n(Number(data.metric))} ${props.metricLabel}` });
    } else if (feature.layer?.id === "destinations-points" && data) {
      setHover({ longitude: event.lngLat.lng, latitude: event.lngLat.lat, text: String(data.name) });
    } else {
      setHover(null);
    }
  };

  const onClick = (event: MapLayerMouseEvent, map: MapRef | null) => {
    const feature = event.features?.[0];
    if (!feature || !feature.layer) return;
    const data = feature.properties as unknown;
    if (feature.layer.id === "parking-points") {
      props.onParkingClick(data as MapPointProperties);
      map?.flyTo({ center: event.lngLat, zoom: Math.max(map.getZoom(), 16) });
    } else if (feature.layer.id === "neighborhoods-fill") {
      props.onNeighborhoodClick?.(data as NeighborhoodProperties);
    } else if (feature.layer.id === "destinations-points") {
      props.onDestinationClick?.(data as DestinationProperties);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-gray-200" style={{ height: props.height ?? "520px" }}>
      <ReactMapGL
        mapStyle={MAP_STYLE}
        initialViewState={{ bounds: props.bbox ?? undefined, fitBoundsOptions: { padding: 40, maxZoom: 13 } }}
        interactiveLayerIds={["parking-points", "neighborhoods-fill", "destinations-points"]}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        onClick={(event: MapLayerMouseEvent) => onClick(event, event.target as unknown as MapRef)}
        cooperativeGestures
      >
        <NavigationControl position="top-right" showCompass={false} />

        {layers.bairros && (
          <Source id="neighborhoods-src" type="geojson" data={asGeoJson(choropleth.collection)}>
            <Layer {...choroplethFill} />
            <Layer {...choroplethOutline} />
          </Source>
        )}

        {layers.cobertura && props.coverage && (
          <Source id="coverage-src" type="geojson" data={asGeoJson(props.coverage)}>
            <Layer {...coverageLayer} />
          </Source>
        )}

        {layers.hex && props.hex && (
          <Source id="hex-src" type="geojson" data={asGeoJson(props.hex)}>
            <Layer {...hexLayer} />
          </Source>
        )}

        {layers.ruas && streets.data && (
          <Source id="streets-src" type="geojson" data={asGeoJson(streets.data)}>
            <Layer {...uncoveredStreets} />
            <Layer {...coveredStreets} />
          </Source>
        )}

        {layers.rede && cycling.data && (
          <Source id="cycling-src" type="geojson" data={asGeoJson(cycling.data)}>
            <Layer {...cyclingLayer} />
          </Source>
        )}

        {props.destinations && layers.destinos && (
          <Source id="destinations-src" type="geojson" data={asGeoJson(props.destinations)}>
            <Layer {...destinationLayer} />
          </Source>
        )}

        <Source id="municipality-src" type="geojson" data={asGeoJson(municipality)}>
          <Layer {...municipalityLayer} />
        </Source>

        <Source id="parking-src" {...pointsSource}>
          <Layer {...clusters} />
          <Layer {...clusterCount} />
          <Layer {...pointLayer} />
        </Source>

        {hover && (
          <div className="pointer-events-none absolute left-1/2 top-2 z-10 max-w-56 truncate rounded-lg bg-gray-900/90 px-2.5 py-1.5 text-xs text-white" style={{ transform: "translateX(-50%)" }}>
            {hover.text}
          </div>
        )}
      </ReactMapGL>
    </div>
  );
}
