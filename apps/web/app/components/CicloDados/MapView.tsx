import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AmecicloMap } from "~/components/Commom/Maps/AmecicloMap";

import { MapPin, Bike, UserCheck, Search, X } from 'lucide-react';
import { createClusters } from './utils/clustering';
import { pieMarker } from './utils/pieMarker';
import { CountBubble, CountClusterBubble, CountDonut, CONTAGEM_METRICS, type CountSource } from './CountMarkers';
import { searchStreets, type StreetMatch } from './streets.service';

// Anel do marcador de perfil colorido pelo ano da edição.
const YEAR_COLORS: Record<string, string> = {
  "2018": "#0d9488",
  "2021": "#f97316",
  "2024": "#8B5CF6",
};
import { useBicicletarios } from './hooks/useBicicletarios';
import { useBikePE } from './hooks/useBikePE';
import { useCyclingMap } from './hooks/useCyclingMap';
import { buildCyclingLayers } from './utils/cyclingLayers';
import { usePontosContagem } from './hooks/usePontosContagem';
import { usePerfilPoints } from './hooks/usePerfilPoints';
import { sinistrosQueryOptions } from '~/queries/dados.ciclodados';
import { SINISTRO_LABEL, SINISTRO_STYLE, sinistroSeverity, type SinistroSeverity } from './utils/sinistros';
import { slugify } from '~/utils/slugify';
import { PointInfoPopup } from './PointInfoPopup';



interface MapViewProps {
  selectedInfra: string[];
  selectedPdc: string[];
  selectedContagem: string[];
  selectedEstacionamento: string[];
  selectedAno: string[];
  selectedArea?: string;
  selectedIdade?: string;
  selectedRaca?: string;
  selectedSocio?: string;
  selectedDias?: string;
  selectedPerfilMetric?: string;
  selectedContagemAnos?: string[];
  selectedContagemMetric?: string;
  selectedSinistro: string[];
  onErrorsChange?: (errors: { type: string; message: string }[]) => void;
  pdcOptions: Array<{ name: string; apiKey: string }>;
  contagemData: any;
  getContagemIcon: (count: number) => React.ReactNode;
  onPointClick?: (point: any) => void;
  externalViewState?: {latitude: number, longitude: number, zoom: number};
  onMapMove?: (viewState: {latitude: number, longitude: number, zoom: number}) => void;
  highlightedStreet?: any;
  onZoomToStreet?: (bounds: {north: number, south: number, east: number, west: number}, coordinates?: {lat: number, lng: number} | null, streetId?: string, streetName?: string) => void;
  perfilCiclistasData?: any;
  autoOpenPopup?: {lat: number, lng: number} | null;
  onPopupOpened?: () => void;
}

// O MapLibre entrega {lng, lat}; wrappers antigos entregavam [lng, lat].
const lngLatOf = (p: { lng: number; lat: number } | [number, number]): [number, number] => (Array.isArray(p) ? [p[0], p[1]] : [p.lng, p.lat]);

// Card de uma via na camada de Sinistros com vítima (hover e detalhe ao clicar/tocar).
function SinistroInfoCard({
  properties,
  from,
  to,
}: {
  properties: Record<string, any>;
  from?: number;
  to?: number;
}) {
  const calls = Number(properties.calls ?? 0);
  const severity: SinistroSeverity =
    properties.severity === 'high' || properties.severity === 'medium' || properties.severity === 'low'
      ? properties.severity
      : sinistroSeverity(calls);
  const style = SINISTRO_STYLE[severity];
  const callsPerKm = typeof properties.callsPerKm === 'number' ? properties.callsPerKm : null;
  const rank = typeof properties.rank === 'number' ? properties.rank : null;

  return (
    <div>
      <div className="flex items-start gap-2">
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: style.color }} aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-900">{properties.name ?? 'Via'}</p>
          <p className="text-[11px] text-gray-500">{SINISTRO_LABEL[severity]}</p>
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-gray-50 p-2">
          <p className="text-[10px] uppercase tracking-wide text-gray-500">Chamados</p>
          <p className="font-semibold tabular-nums text-gray-900">{calls.toLocaleString('pt-BR')}</p>
        </div>
        <div className="rounded-lg bg-gray-50 p-2">
          <p className="text-[10px] uppercase tracking-wide text-gray-500">Ranking</p>
          <p className="font-semibold tabular-nums text-gray-900">{rank !== null ? `${rank}º` : '—'}</p>
        </div>
        {callsPerKm !== null && (
          <div className="col-span-2 rounded-lg bg-gray-50 p-2">
            <p className="text-[10px] uppercase tracking-wide text-gray-500">Chamados por km</p>
            <p className="font-semibold tabular-nums text-gray-900">
              {callsPerKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}/km
            </p>
          </div>
        )}
      </div>
      {from !== undefined && to !== undefined && (
        <p className="mt-2 text-[11px] text-gray-400">Chamados do SAMU · {from}–{to}</p>
      )}
    </div>
  );
}

export function MapView({
  selectedInfra,
  selectedPdc,
  selectedContagem,
  selectedEstacionamento,
  selectedAno,
  selectedRaca,
  selectedSocio,
  selectedDias,
  selectedPerfilMetric,
  selectedContagemAnos,
  selectedContagemMetric,
  selectedSinistro,
  onErrorsChange,
  contagemData,
  pdcOptions,
  externalViewState,
  onMapMove,
  highlightedStreet,
  onZoomToStreet,
  perfilCiclistasData,
  autoOpenPopup,
  onPopupOpened
}: MapViewProps & { perfilCiclistasData?: any }) {

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedPoints, setSelectedPoints] = useState<Array<{ lat: number; lng: number; id: string }>>([]);
  const [selectedCircles, setSelectedCircles] = useState<Array<{ lat: number; lng: number; radius: number; id: string }>>([]);
  const [hoverPoint, setHoverPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [showPointInfo, setShowPointInfo] = useState<{ lat: number; lng: number; initialTab?: string; extraData?: any; streetKey?: string } | null>(null);
  const [sinistroHover, setSinistroHover] = useState<{ properties: Record<string, any>; point: { x: number; y: number } } | null>(null);
  const [sinistroSelected, setSinistroSelected] = useState<{ properties: Record<string, any> } | null>(null);
  const [dragPanEnabled, setDragPanEnabled] = useState(true);

  // Busca de rua (antes na barra superior do CicloDados; agora no canto do mapa).
  const [searchTerm, setSearchTerm] = useState('');
  const [streetSuggestions, setStreetSuggestions] = useState<StreetMatch[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedStreet, setSelectedStreet] = useState('');
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      const query = searchTerm.trim();
      if (query.length < 2) {
        setStreetSuggestions([]);
        return;
      }
      setIsSearching(true);
      try {
        setStreetSuggestions(await searchStreets(query));
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleStreetSelect = (street: StreetMatch) => {
    setSelectedStreet(street.name);
    setSearchTerm('');
    setShowSuggestions(false);
    if (street.bounds) {
      onZoomToStreet?.(street.bounds, street.coordinates ?? null, street.id, street.name);
    }
  };

  const clearStreetSelection = () => {
    setSelectedStreet('');
    onZoomToStreet?.({ north: -8.04, south: -8.06, east: -34.87, west: -34.89 }, null, '', '');
  };

  const [mapViewState, setMapViewState] = useState(() => externalViewState || { latitude: -8.0476, longitude: -34.8770, zoom: 11 });

  const [loadingLayers, setLoadingLayers] = useState<Set<string>>(new Set());

  // Sync with external view state
  useEffect(() => {
    if (externalViewState) {
      setMapViewState(externalViewState);
    }
  }, [externalViewState]);

  // Auto-open popup from URL
  useEffect(() => {
    if (autoOpenPopup && !showPointInfo) {
      setShowPointInfo({ lat: autoOpenPopup.lat, lng: autoOpenPopup.lng });
      setSelectedPoints([{ lat: autoOpenPopup.lat, lng: autoOpenPopup.lng, id: 'url-point' }]);
      setSelectedCircles([{ lat: autoOpenPopup.lat, lng: autoOpenPopup.lng, radius: 50, id: 'url-circle' }]);
      onPopupOpened?.();
    }
  }, [autoOpenPopup, showPointInfo, onPopupOpened]);

  // O hover não fica visível atrás do modal; o card de detalhe volta quando o modal fecha.
  useEffect(() => {
    if (showPointInfo) setSinistroHover(null);
  }, [showPointInfo]);

  const lastLoggedCircle = useRef<string | null>(null);
  const lastClickTime = useRef<number>(0);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Calcular bounds do viewport atual
  const viewportBounds = useMemo(() => {
    if (typeof window === 'undefined') return null;
    
    const { latitude, longitude, zoom } = mapViewState;
    const metersPerPixel = 156543.03392 * Math.cos(latitude * Math.PI / 180) / Math.pow(2, zoom);
    const mapWidth = window.innerWidth;
    const mapHeight = window.innerHeight;
    
    const deltaLng = (mapWidth / 2) * metersPerPixel / 111320;
    const deltaLat = (mapHeight / 2) * metersPerPixel / 110540;
    
    return {
      north: latitude + deltaLat,
      south: latitude - deltaLat,
      east: longitude + deltaLng,
      west: longitude - deltaLng
    };
  }, [mapViewState]);

  // Verificar se está no cliente
  const [isClient, setIsClient] = useState(false);
  
  useEffect(() => {
    setIsClient(true);
  }, []);
  
  // Usar hooks com bounds para filtrar dados apenas no cliente
  const { data: filteredBicicletarios, error: bicicletariosError } = useBicicletarios(isClient ? viewportBounds : undefined);
  const { data: filteredBikePE, error: bikePEError } = useBikePE(isClient ? viewportBounds : undefined);
  const { data: cyclingMap, error: cyclingError } = useCyclingMap();
  const infraCicloviaria = cyclingMap;
  const execucaoCicloviaria = cyclingMap;
  const infraError = cyclingError;
  const execucaoError = cyclingError;
  const selectedPdcKeys = selectedPdc.flatMap((name) => pdcOptions.find((opt) => opt.name === name)?.apiKey ?? []);
  const { data: pontosContagem, error: pontosContagemError } = usePontosContagem(); // Sem filtro de bounds
  const { error: perfilError } = usePerfilPoints(
    isClient ? viewportBounds : undefined,
    {
      anos: selectedAno,
      raca: selectedRaca,
      socio: selectedSocio,
      dias: selectedDias
    }
  );
  // Use data from props instead of hook to avoid CORS
  const perfilCiclistas = perfilCiclistasData;
  const perfilCiclistasError = null;
  const perfilCiclistasLoading = false;

  // Sinistros com vítima: vias inseguras (chamados do SAMU) do banco.
  const { data: sinistrosResult, error: sinistrosError } = useQuery(sinistrosQueryOptions());
  const sinistrosData = sinistrosResult?.data ?? null;
  


  // Track loading state based on data availability
  useEffect(() => {
    const newLoadingLayers = new Set<string>();

    // Infrastructure loading/rendered state
    if (selectedInfra.length > 0) {
      if (infraError) {
        // If there's an error, consider it "rendered" (failed)
      } else if ((infraCicloviaria?.features?.length ?? 0) > 0) {
        // Data loaded successfully
      } else {
        // Still loading
        newLoadingLayers.add('infraestrutura');
      }
    }

    // PDC loading/rendered state
    if (selectedPdc.length > 0) {
      if (execucaoError) {
        // If there's an error, consider it "rendered" (failed)
      } else if ((execucaoCicloviaria?.features?.length ?? 0) > 0) {
        // Data loaded successfully
      } else {
        // Still loading
        newLoadingLayers.add('pdc');
      }
    }

    // Estacionamento loading/rendered state
    if (selectedEstacionamento.length > 0) {
      const hasBicicletarios = (filteredBicicletarios?.features?.length ?? 0) > 0;
      const hasBikePE = (filteredBikePE?.features?.length ?? 0) > 0;
      const hasEstacionamentoError = bicicletariosError || bikePEError;
      
      if (hasEstacionamentoError) {
      } else if (hasBicicletarios || hasBikePE) {
      } else {
        newLoadingLayers.add('estacionamento');
      }
    }

    // Contagem loading/rendered state
    if (selectedContagem.length > 0) {
      const hasContagemData = ((contagemData?.features?.length ?? 0) > 0) || ((pontosContagem?.features?.length ?? 0) > 0);
      const hasContagemError = pontosContagemError;
      
      if (hasContagemError) {
      } else if (hasContagemData) {
      } else {
        newLoadingLayers.add('contagem');
      }
    }

    // Perfil loading/rendered state
    if (selectedAno.length > 0) {
      if (perfilCiclistasError) {
      } else if (perfilCiclistas?.features?.length > 0) {
      } else if (perfilCiclistasLoading) {
        newLoadingLayers.add('perfil');
      }
    }

    // Sinistros com vítima
    if (selectedSinistro.length > 0 && !sinistrosError && !sinistrosData) {
      newLoadingLayers.add('sinistros');
    }

    setLoadingLayers(newLoadingLayers);
  }, [
    selectedInfra, selectedPdc, selectedEstacionamento, selectedContagem, selectedAno, selectedSinistro,
    infraCicloviaria, execucaoCicloviaria, filteredBicicletarios, filteredBikePE, pontosContagem, contagemData, perfilCiclistas,
    infraError, execucaoError, bicicletariosError, bikePEError, pontosContagemError, perfilCiclistasError, perfilCiclistasLoading,
    sinistrosError, sinistrosData
  ]);
  

  
  // Coletar erros para exibir avisos
  const dataErrors: { type: string; message: string }[] = [];
  if (bicicletariosError) dataErrors.push({ type: 'bicicletarios', message: bicicletariosError });
  if (bikePEError) dataErrors.push({ type: 'bikepe', message: bikePEError });
  if (infraError) dataErrors.push({ type: 'infraestrutura', message: infraError });
  if (pontosContagemError) dataErrors.push({ type: 'pontos-contagem', message: pontosContagemError });
  if (execucaoError) dataErrors.push({ type: 'execucao-cicloviaria', message: execucaoError });
  if (perfilError) dataErrors.push({ type: 'perfil', message: perfilError });
  if (perfilCiclistasError) dataErrors.push({ type: 'perfil-ciclistas', message: perfilCiclistasError });
  if (sinistrosError) dataErrors.push({ type: 'sinistros', message: sinistrosError.message });

  // Reporta os erros das fontes para o rodapé de status da sidebar (só quando a lista muda).
  const errorsSignature = dataErrors.map((e) => `${e.type}:${e.message}`).join('|');
  useEffect(() => {
    onErrorsChange?.(dataErrors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorsSignature, onErrorsChange]);

  const handleMapViewChange = (viewState: any) => {
    setMapViewState(viewState);
    
    // Debounce apenas para chamar onMapMove
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    
    saveTimeoutRef.current = setTimeout(() => {
      onMapMove?.(viewState);
    }, 500);
  };

  // Track selected points for URL updates
  useEffect(() => {
    if (selectedPoints.length > 0) {
      const point = selectedPoints[0];
      const pointKey = `${point.lat}-${point.lng}`;
      
      if (lastLoggedCircle.current !== pointKey) {
        lastLoggedCircle.current = pointKey;
      }
    }
  }, [selectedPoints]);

  const handleMapMouseMove = (event: any) => {
    if (!isSelectionMode) {
      setHoverPoint(null);
      return;
    }
    
    if (event?.lngLat) {
      const [lng, lat] = lngLatOf(event.lngLat);
      setHoverPoint({ lat, lng });
    }
  };

  const handleMapClick = (event: any) => {
    const now = Date.now();
    if (now - lastClickTime.current < 100) return;
    lastClickTime.current = now;
    
    // Verificar se o clique veio de um botão ou controle
    if (event.srcEvent) {
      const target = event.srcEvent.target;
      const clickedElement = target.closest('button') || 
                           target.closest('[role="button"]') ||
                           target.closest('input[type="range"]') ||
                           target.matches('input[type="range"]');
      if (clickedElement) {
        return;
      }
    }
    
    setSinistroSelected(null);
    setSinistroHover(null);

    if (!isSelectionMode) return;
    
    const [lng, lat] = lngLatOf(event.lngLat);
    
    const newPoint = {
      lat,
      lng,
      id: `point-${Date.now()}`
    };
    
    setSelectedPoints([newPoint]);
    setSelectedCircles([{ lat, lng, radius: 200, id: `circle-${Date.now()}` }]);
    setShowPointInfo({ lat, lng });
    
    // Update URL
    const url = new URL(window.location.href);
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lng.toFixed(6));
    url.searchParams.set('zoom', mapViewState.zoom.toString());
    window.history.pushState({}, '', url.toString());
    
  };

  const toggleSelectionMode = () => {
    const newSelectionMode = !isSelectionMode;
    setIsSelectionMode(newSelectionMode);
    
    if (newSelectionMode) {
      // Ao ativar seleção, desabilitar drag pan
      setDragPanEnabled(false);
    } else {
      // Ao desativar seleção, reabilitar drag pan
      setDragPanEnabled(true);
      setHoverPoint(null);
      setSelectedPoints([]);
      setSelectedCircles([]);
      setShowPointInfo(null);
    }
  };
  
  const toggleDragPan = () => {
    const newDragPanEnabled = !dragPanEnabled;
    setDragPanEnabled(newDragPanEnabled);
    
    if (newDragPanEnabled) {
      // Ao ativar drag pan, desabilitar modo de seleção
      setIsSelectionMode(false);
      setHoverPoint(null);
      setSelectedPoints([]);
      setSelectedCircles([]);
      setShowPointInfo(null);
    }
  };
  
  // Função para lidar com clique em cluster - zoom in +2 na coordenada do cluster
  const handleClusterClick = (item: any) => {
    const newViewState = {
      latitude: item.geometry.coordinates[1],
      longitude: item.geometry.coordinates[0],
      zoom: Math.min(mapViewState.zoom + 2, 22)
    };
    setMapViewState(newViewState);
    handleMapViewChange(newViewState);
  };

  // Pontos de contagem: bolhas proporcionais ao total, por fonte, com agrupamento por local (Ameciclo + Prefeitura)
  // e cluster por número de pontos. Da Ameciclo entra a edição mais recente de cada local dentro dos anos escolhidos.
  const countMarkers = (() => {
    if (!isClient || selectedContagem.length === 0) return [];

    const showPrefeitura = selectedContagem.includes('Contagem da Prefeitura');
    const showAmeciclo = selectedContagem.includes('Contagem da Ameciclo');

    const byLocation = new Map<string, any>();
    if (showAmeciclo && contagemData?.features) {
      for (const feature of contagemData.features) {
        const p = feature.properties ?? {};
        const year = String(p.year ?? p.date ?? '').slice(0, 4);
        if (selectedContagemAnos && !selectedContagemAnos.includes(year)) continue;
        const locationKey = String(p.location_id ?? p.name ?? feature.id);
        const prev = byLocation.get(locationKey);
        const date = String(p.date ?? p.last_count_date ?? '');
        if (!prev || date > String(prev.properties?.date ?? prev.properties?.last_count_date ?? '')) {
          byLocation.set(locationKey, feature);
        }
      }
    }
    const amecicloFeatures = [...byLocation.values()].map((f) => ({
      ...f,
      properties: { ...f.properties, source: 'ameciclo' },
    }));

    const prefeituraFeatures = showPrefeitura && pontosContagem?.features
      ? pontosContagem.features
          .filter((f: any) => !selectedContagemAnos || selectedContagemAnos.includes(String(f.properties.year ?? '')))
          .map((f: any) => ({ ...f, properties: { ...f.properties, source: 'prefeitura' } }))
      : [];

    // Ameciclo e Prefeitura no mesmo local (até 100 m) viram uma bolha mista.
    const usedPrefeitura = new Set<number>();
    const points: any[] = [];
    for (const a of amecicloFeatures) {
      const [aLng, aLat] = a.geometry.coordinates;
      let bestIndex = -1;
      let bestDistance = Infinity;
      prefeituraFeatures.forEach((p: any, index: number) => {
        if (usedPrefeitura.has(index)) return;
        const [pLng, pLat] = p.geometry.coordinates;
        const dLat = (aLat - pLat) * 111320;
        const dLng = (aLng - pLng) * 111320 * Math.cos((aLat * Math.PI) / 180);
        const distance = Math.hypot(dLat, dLng);
        if (distance <= 100 && distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });
      if (bestIndex >= 0) {
        usedPrefeitura.add(bestIndex);
        const p = prefeituraFeatures[bestIndex];
        points.push({
          ...a,
          properties: {
            ...a.properties,
            mixed: true,
            amecicloTotal: a.properties.total_cyclists ?? a.properties.count ?? 0,
            amecicloYear: a.properties.year ?? '',
            prefeituraTotal: p.properties.total_cyclists ?? p.properties.count ?? 0,
            prefeituraYear: p.properties.year ?? '',
            prefeituraProps: p.properties,
            total_cyclists: Math.max(a.properties.total_cyclists ?? 0, p.properties.total_cyclists ?? 0),
          },
        });
      } else {
        points.push(a);
      }
    }
    prefeituraFeatures.forEach((p: any, index: number) => {
      if (!usedPrefeitura.has(index)) points.push(p);
    });

    return createClusters(points, mapViewState.zoom, mapViewState).map((item: any) => {
      const base = {
        key: `contagem-${item.id}`,
        latitude: item.geometry.coordinates[1],
        longitude: item.geometry.coordinates[0],
        type: 'Contagem',
        isCluster: item.isCluster,
        onClick: () => {
          if (item.isCluster) {
            handleClusterClick(item);
          } else {
            setShowPointInfo({ lat: item.geometry.coordinates[1], lng: item.geometry.coordinates[0], initialTab: 'counts' });
            setSelectedCircles([{ lat: item.geometry.coordinates[1], lng: item.geometry.coordinates[0], radius: 50, id: `contagem-circle-${Date.now()}` }]);
          }
        },
      };

      if (item.isCluster) {
        const clusterSources = new Set(
          item.properties.items.map((f: any) =>
            f.properties?.mixed ? 'mixed' : f.properties?.source === 'prefeitura' ? 'prefeitura' : 'ameciclo',
          ),
        );
        const clusterSource: CountSource =
          clusterSources.has('mixed') || clusterSources.size > 1
            ? 'mixed'
            : clusterSources.has('prefeitura')
              ? 'prefeitura'
              : 'ameciclo';
        return {
          ...base,
          popup: {
            name: `${item.properties.count} pontos de contagem`,
            city: 'Recife',
            latitude: item.geometry.coordinates[1],
            longitude: item.geometry.coordinates[0],
          },
          customIcon: (
            <div style={{ transform: 'translateY(50%)' }}>
              <CountClusterBubble count={item.properties.count} source={clusterSource} />
            </div>
          ),
        };
      }

      const p = item.properties.items?.[0]?.properties ?? {};
      const source: CountSource = p.mixed ? 'mixed' : p.source === 'prefeitura' ? 'prefeitura' : 'ameciclo';
      const total = p.total_cyclists ?? p.count ?? 0;
      const fmt = (v: number) => v.toLocaleString('pt-BR');

      const metricConfig = CONTAGEM_METRICS.find((m) => m.key === (selectedContagemMetric || 'total')) ?? CONTAGEM_METRICS[0];
      const metric = metricConfig.key;
      let percentage: number | null = null;
      if (metric !== 'total') {
        if (source === 'prefeitura') {
          const raw = metricConfig.prefeituraProp ? p[metricConfig.prefeituraProp] : undefined;
          percentage = typeof raw === 'number' ? raw : null;
        } else {
          const value = metricConfig.amecicloProp ? p[metricConfig.amecicloProp] : undefined;
          const baseTotal = source === 'mixed' ? (p.amecicloTotal ?? 0) : total;
          if (typeof value === 'number' && baseTotal > 0) {
            percentage = (value / baseTotal) * 100;
          } else if (p.mixed && metricConfig.prefeituraProp) {
            const raw = p.prefeituraProps?.[metricConfig.prefeituraProp];
            percentage = typeof raw === 'number' ? raw : null;
          }
        }
      }

      const metricLine =
        metric !== 'total' ? (
          <>
            <br />
            <span className="text-gray-300">
              {metricConfig.label}: {percentage === null ? 'sem dado' : `${(Math.round(percentage * 10) / 10).toFixed(1).replace('.', ',')}%`}
            </span>
          </>
        ) : null;

      const tooltip = p.mixed ? (
        <>
          <strong className="block text-xs">{p.name}</strong>
          Ameciclo: {fmt(p.amecicloTotal ?? 0)} · {p.amecicloYear || '—'}
          <br />
          Prefeitura: {fmt(p.prefeituraTotal ?? 0)} · {p.prefeituraYear || '—'}
          {metricLine}
        </>
      ) : (
        <>
          <strong className="block text-xs">{p.name}</strong>
          {fmt(total)} ciclistas · {p.year || '—'}
          <br />
          <span className="text-gray-300">{source === 'prefeitura' ? 'Prefeitura' : 'Ameciclo'}</span>
          {metricLine}
        </>
      );

      return {
        ...base,
        popup: {
          name: p.name,
          total,
          date: p.date,
          city: p.city,
          created_at: p.date,
          latitude: item.geometry.coordinates[1],
          longitude: item.geometry.coordinates[0],
        },
        cargo_percent: p.cargo_percent,
        wrong_way_percent: p.wrong_way_percent,
        customIcon: (
          <div style={{ transform: 'translateY(50%)' }}>
            {metric === 'total' ? (
              <CountBubble total={total} source={source} tooltip={tooltip} />
            ) : (
              <CountDonut percentage={percentage} color={metricConfig.color} source={source} tooltip={tooltip} />
            )}
          </div>
        ),
      };
    });
  })();

  // Sinistros com vítima: traçado das vias inseguras, colorido pela severidade (chamados do SAMU).
  const sinistroEnabled: Record<SinistroSeverity, boolean> = {
    high: selectedSinistro.some((s) => s.startsWith('Alta')),
    medium: selectedSinistro.some((s) => s.startsWith('Média')),
    low: selectedSinistro.some((s) => s.startsWith('Baixa')),
  };
  const sinistroFeatures =
    sinistrosData && selectedSinistro.length > 0
      ? sinistrosData.streets.flatMap((street) => {
          const geometry = sinistrosData.geometries[street.key];
          if (!geometry) return [];
          return [
            {
              type: 'Feature' as const,
              geometry,
              properties: {
                key: street.key,
                name: street.name,
                calls: street.calls,
                rank: street.rank,
                callsPerKm: street.callsPerKm,
                severity: sinistroSeverity(street.calls),
              },
            },
          ];
        })
      : [];
  const sinistroLayers = (Object.keys(SINISTRO_STYLE) as SinistroSeverity[])
    .filter((sev) => sinistroEnabled[sev])
    .map((sev) => ({
      id: `vias-perigosas-${sev}`,
      type: 'line' as const,
      filter: ['==', ['get', 'severity'], sev] as any,
      paint: {
        'line-color': SINISTRO_STYLE[sev].color,
        'line-width': SINISTRO_STYLE[sev].width,
        'line-opacity': SINISTRO_STYLE[sev].opacity,
      },
      layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const },
    }));

  const sinistroSelectionKey = selectedSinistro.join('|');
  useEffect(() => {
    setSinistroSelected(null);
    setSinistroHover(null);
  }, [sinistroSelectionKey, sinistrosData]);

  return (
    <div 
      style={{height: '100%'}}
      className="relative flex flex-col"
      role="application"
      aria-label="Mapa interativo de dados de ciclomobilidade do Recife"
      aria-describedby="map-description"
    >
      <div id="map-description" className="sr-only">
        Mapa interativo mostrando infraestrutura cicloviária, contagens de ciclistas,
        bicicletários, estações Bike PE e dados de segurança viária. 
        Use os filtros na lateral para visualizar diferentes camadas de dados.
        Clique em pontos do mapa para ver informações detalhadas.
      </div>
      {/* Botão e busca de rua no canto superior esquerdo */}
      <div className="absolute top-4 left-4 right-16 z-60 flex flex-col gap-2 sm:right-auto sm:w-56">
        <div className="flex items-start gap-2 sm:contents">
          <button
            onClick={toggleSelectionMode}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 font-medium shadow-lg transition-all duration-200 sm:px-4 ${
              isSelectionMode
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
            }`}
            aria-label={isSelectionMode ? 'Cancelar seleção' : 'Selecionar ponto'}
            title={isSelectionMode ? 'Cancelar seleção' : 'Selecionar ponto'}
          >
            <MapPin size={18} className={isSelectionMode ? 'text-white' : 'text-red-500'} />
            <span className="hidden text-sm sm:inline">
              {isSelectionMode ? 'Cancelar seleção' : 'Selecionar ponto'}
            </span>
          </button>

          {/* No celular a busca fica ao lado do botão; no desktop, embaixo */}
          <div className="relative min-w-0 flex-1 sm:w-full" ref={searchRef}>
            <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-400 z-10" size={14} />
            <input
              type="text"
              placeholder="Buscar rua/avenida..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              className="pl-8 pr-2 py-2 sm:py-1.5 rounded-lg border border-gray-200 text-gray-800 bg-white shadow-lg focus:outline-hidden focus:ring-2 focus:ring-teal-500 text-xs w-full"
              aria-label="Buscar rua ou avenida no mapa"
            />

            {showSuggestions && searchTerm && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-9999 max-h-48 overflow-y-auto">
                {isSearching ? (
                  <div className="px-3 py-2 text-gray-500 text-xs flex items-center gap-2">
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-gray-500"></div>
                    Buscando...
                  </div>
                ) : streetSuggestions.length > 0 ? (
                  streetSuggestions.map((street) => (
                    <button
                      key={street.id}
                      onClick={() => handleStreetSelect(street)}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 text-gray-700 text-xs border-b border-gray-100 last:border-b-0"
                    >
                      <div className="font-medium">{street.name}</div>
                      <div className="text-gray-500 text-xs">{street.municipality}</div>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2 text-gray-500 text-xs">Nenhuma via encontrada</div>
                )}
              </div>
            )}
          </div>
        </div>

        {selectedStreet && (
          <div className="bg-red-500 text-white px-3 py-1 rounded-full text-sm font-medium border-2 border-red-600 shadow-lg flex items-center gap-2 w-fit">
            <span>📍 {selectedStreet}</span>
            <button
              onClick={clearStreetSelection}
              className="hover:bg-red-600 rounded-full p-1 transition-colors"
              title="Limpar seleção"
              aria-label="Limpar seleção de rua"
            >
              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 md:h-full">
        <AmecicloMap
          selectedCircles={selectedCircles}
          hoverPoint={hoverPoint}
          radius={400}
          onPointClick={(point) => {
          // Bicicletários e Bike PE mantêm popup antigo, outros usam popup completo
          if (point.type === 'bicicletario' || point.type === 'bikepe') {
            return; // Deixa o popup padrão do mapa funcionar
          }
          
          // Não processar cliques em clusters - eles têm seu próprio onClick
          if (point.isCluster) {
            return;
          }
          
          // Determinar a aba baseada no tipo do ponto
          let initialTab = 'overview';
          if (point.type === 'perfil') initialTab = 'profile';
          else if (point.type === 'Contagem') initialTab = 'counts';

          // Buscar dados da prefeitura próximos para qualquer ponto clicado
          let extraData = null;
          if (pontosContagem?.features) {
            // Buscar pontos da prefeitura num raio de 200m
            const nearbyPrefeituraPoints = pontosContagem.features.filter((feature: any) => {
              const [lng, lat] = feature.geometry.coordinates;
              const distance = Math.sqrt(
                Math.pow((lat - point.latitude) * 111320, 2) + 
                Math.pow((lng - point.longitude) * 111320 * Math.cos(point.latitude * Math.PI / 180), 2)
              );
              return distance <= 200; // 200m de raio
            });
            
            if (nearbyPrefeituraPoints.length > 0) {
              extraData = {
                prefeituraData: nearbyPrefeituraPoints.map((feature: any) => ({
                  name: feature.properties.name,
                  total_cyclists: feature.properties.total_cyclists,
                  date: feature.properties.date,
                  city: feature.properties.city,
                  cargo_percent: feature.properties.cargo_percent,
                  wrong_way_percent: feature.properties.wrong_way_percent,
                  latitude: feature.geometry.coordinates[1],
                  longitude: feature.geometry.coordinates[0],
                  source: 'prefeitura',
                  distance_meters: Math.round(Math.sqrt(
                    Math.pow((feature.geometry.coordinates[1] - point.latitude) * 111320, 2) + 
                    Math.pow((feature.geometry.coordinates[0] - point.longitude) * 111320 * Math.cos(point.latitude * Math.PI / 180), 2)
                  ))
                }))
              };
            }
          }

          setShowPointInfo({ 
            lat: point.latitude, 
            lng: point.longitude, 
            initialTab,
            extraData
          });
          
          // Add circle to show coverage area
          setSelectedCircles([{ lat: point.latitude, lng: point.longitude, radius: 200, id: `point-circle-${Date.now()}` }]);
          
          // Update URL
          const url = new URL(window.location.href);
          url.searchParams.set('lat', point.latitude.toFixed(6));
          url.searchParams.set('lon', point.longitude.toFixed(6));
          url.searchParams.set('zoom', mapViewState.zoom.toString());
          window.history.pushState({}, '', url.toString());
        }}
          layerData={(() => {
            // Os trechos de via entram uma vez só; cada camada (utils/cyclingLayers.ts) filtra pelo que está marcado.
            const cyclingFeatures = (cyclingMap?.features ?? []).filter(
              ({ properties: { infra_type, status } }) =>
                (infra_type !== null && selectedInfra.includes(infra_type)) || (status !== null && selectedPdcKeys.includes(status)),
            );
            
            
            
            const allFeatures = [
              ...(highlightedStreet?.features || []),
              ...cyclingFeatures,
              ...sinistroFeatures,
            ];
            
            return allFeatures.length > 0 ? {
              type: "FeatureCollection",
              features: allFeatures
            } : undefined;
          })()}
        layersConf={[
          ...buildCyclingLayers(selectedInfra, selectedPdcKeys),
          ...sinistroLayers,
        ]}
        pointsData={[
          ...countMarkers,

          ...(isClient && selectedEstacionamento.includes('Bicicletários') && filteredBicicletarios?.features && Array.isArray(filteredBicicletarios.features) ? 
            createClusters(
              filteredBicicletarios.features, 
              mapViewState.zoom, 
              mapViewState
            )
              .map((item: any) => {
                const props = item.isCluster ? null : item.properties.items?.[0]?.properties;
                return {
                  key: `bicicletario-${item.id}`,
                  latitude: item.geometry.coordinates[1],
                  longitude: item.geometry.coordinates[0],
                  type: 'bicicletario',
                  isCluster: item.isCluster,
                  popup: {
                    name: item.isCluster ? `${item.properties.count} Bicicletários` : (props?.name || 'Bicicletário'),
                    total: item.isCluster ? 'Cluster' : 'Estacionamento de bicicletas',
                    capacity: props?.capacity || 'Não informada',
                    covered: props?.covered === 'yes' ? 'Sim' : props?.covered === 'no' ? 'Não' : 'Não informado',
                    access: props?.access === 'yes' ? 'Público' : props?.access === 'customers' ? 'Clientes' : props?.access === 'permissive' ? 'Permitido' : 'Não informado',
                    operator: props?.operator || 'Não informado',
                    parking_type: props?.bicycle_parking || 'Não informado'
                  },
                  customIcon: item.isCluster ? 
                    <div className="bg-blue-600 text-white rounded-lg min-w-[20px] h-[20px] px-[3px] flex flex-col items-center justify-center shadow-lg border border-white">
                      <span className="text-[8px] font-black leading-none" style={{textShadow: '0 0 1px white'}}>∩</span>
                      <span className="text-[8px] font-black leading-none" style={{textShadow: '0 0 1px white'}}>{item.properties.count}</span>
                    </div> :
                    <div className="bg-blue-500 rounded-full w-4 h-4 flex items-center justify-center shadow-md">
                      <span className="text-white font-black text-[10px]" style={{textShadow: '0 0 1px white'}}>∩</span>
                    </div>,
                  onClick: () => {
                    if (item.isCluster) {
                      handleClusterClick(item);
                    } else {
                      setShowPointInfo({ 
                        lat: item.geometry.coordinates[1], 
                        lng: item.geometry.coordinates[0], 
                        initialTab: 'infrastructure' 
                      });
                      
                      // Add circle to show coverage area
                      setSelectedCircles([{ lat: item.geometry.coordinates[1], lng: item.geometry.coordinates[0], radius: 50, id: `bicicletario-circle-${Date.now()}` }]);
                    }
                  }
                };
              }) : []),
          ...(isClient && selectedEstacionamento.includes('Estações de Bike PE') && filteredBikePE?.features && Array.isArray(filteredBikePE.features) ? 
            createClusters(
              filteredBikePE.features, 
              mapViewState.zoom, 
              mapViewState
            )
              .map((item: any) => {
                const props = item.isCluster ? null : item.properties.items?.[0]?.properties;
                return {
                  key: `bikepe-${item.id}`,
                  latitude: item.geometry.coordinates[1],
                  longitude: item.geometry.coordinates[0],
                  type: 'bikepe',
                  isCluster: item.isCluster,
                  popup: {
                    name: item.isCluster ? `${item.properties.count} Estações Bike PE` : (props?.name || 'Estação Bike PE'),
                    total: item.isCluster ? 'Cluster' : 'Bicicletas compartilhadas',
                    ref: props?.ref || 'Não informada',
                    capacity: props?.capacity || 'Não informada',
                    network: props?.network || 'Não informada',
                    operator: props?.operator || 'Não informado',
                    payment_credit: props?.payment_credit_cards ? 'Aceita' : 'Não aceita',
                    fee: props?.fee ? 'Sim' : 'Não'
                  },
                  customIcon: item.isCluster ? 
                    <div className="bg-orange-500 text-white rounded-lg min-w-[20px] h-[20px] px-[3px] flex flex-col items-center justify-center shadow-lg border border-white">
                      <Bike size={8} className="text-white" />
                      <span className="text-[8px] font-black leading-none" style={{textShadow: '0 0 1px white'}}>{item.properties.count}</span>
                    </div> :
                    <div className="bg-orange-500 rounded-full w-4 h-4 flex items-center justify-center shadow-md">
                      <Bike size={10} className="text-white" />
                    </div>,
                  onClick: () => {
                    if (item.isCluster) {
                      handleClusterClick(item);
                    } else {
                      setShowPointInfo({ 
                        lat: item.geometry.coordinates[1], 
                        lng: item.geometry.coordinates[0], 
                        initialTab: 'infrastructure' 
                      });
                      
                      // Add circle to show coverage area
                      setSelectedCircles([{ lat: item.geometry.coordinates[1], lng: item.geometry.coordinates[0], radius: 50, id: `bikepe-circle-${Date.now()}` }]);
                    }
                  }
                };
              }) : []),

          // Pontos de Perfil de Ciclistas (Nova API)
          ...(isClient && selectedAno.length > 0 && perfilCiclistas?.features && Array.isArray(perfilCiclistas.features) ? (() => {
            const filteredFeatures = perfilCiclistas.features.filter((point: any) => selectedAno.includes(point.properties.survey_year));
            
            return createClusters(
              filteredFeatures, 
              mapViewState.zoom, 
              mapViewState
            ).map((item: any) => {
              const scaleSize = mapViewState.zoom < 12 ? 0.7 : mapViewState.zoom < 14 ? 0.85 : 1;
              const totalResponses = item.isCluster ? 
                item.properties.items.reduce((sum: number, f: any) => sum + (f.properties.total_responses || 0), 0) :
                (item.properties.items?.[0]?.properties?.total_responses || 0);
              
              return {
                key: `perfil-ciclistas-${item.id}`,
                latitude: item.geometry.coordinates[1],
                longitude: item.geometry.coordinates[0],
                type: 'perfil',
                isCluster: item.isCluster,
                popup: {
                  name: item.isCluster ? `${item.properties.count} Pontos de Perfil` : 
                        (item.properties.items?.[0]?.properties?.name || 'Ponto de Perfil'),
                  total: `${totalResponses} respostas`,
                  survey_year: item.properties.items?.[0]?.properties?.survey_year,
                  area: item.properties.items?.[0]?.properties?.area,
                  avg_age: item.properties.items?.[0]?.properties?.avg_age,
                  male_percentage: item.properties.items?.[0]?.properties?.male_percentage,
                  female_percentage: item.properties.items?.[0]?.properties?.female_percentage,
                  accidents_percentage: item.properties.items?.[0]?.properties?.accidents_percentage,
                  top_motivation: item.properties.items?.[0]?.properties?.top_motivation,
                  latitude: item.geometry.coordinates[1],
                  longitude: item.geometry.coordinates[0]
                },
                customIcon: (() => {
                  if (item.isCluster) {
                    return (
                      <div className="relative" style={{ transform: `scale(${scaleSize})` }}>
                        <div className="bg-purple-500 text-white px-2 py-1 rounded-full shadow-lg border-2 border-purple-700 flex items-center gap-1 min-w-[44px] justify-center">
                          <UserCheck size={12} className="text-white" />
                          <span className="text-xs font-bold">{item.properties.count}</span>
                        </div>
                        <div className="absolute top-full left-1/2 transform -translate-x-1/2">
                          <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent border-t-purple-500"></div>
                        </div>
                      </div>
                    );
                  }

                  const metric = selectedPerfilMetric || 'acidentes';
                  const pointProps = item.properties.items?.[0]?.properties || {};
                  const surveyYear = pointProps.survey_year || '';
                  const ringColor = YEAR_COLORS[surveyYear] || 'white';
                  const svgSize = 72;
                  const noDataSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgSize}" height="${svgSize}" viewBox="0 0 ${svgSize} ${svgSize}"><circle cx="${svgSize/2}" cy="${svgSize/2}" r="26" fill="#e5e7eb" /><circle cx="${svgSize/2}" cy="${svgSize/2}" r="26" fill="none" stroke="${ringColor}" stroke-width="2" /><text x="${svgSize/2}" y="${svgSize/2}" text-anchor="middle" dominant-baseline="central" font-size="14" font-family="sans-serif" fill="#9ca3af">?</text></svg>`;
                  const svgStr = (() => {
                    if (metric === 'acidentes') {
                      const pct = pointProps.accidents_percentage || 0;
                      return pieMarker([
                        { label: 'Sinistro', value: pct },
                        { label: 'Sem sinistro', value: 100 - pct },
                      ], 26, svgSize, ['#F97316', '#d1d5db'], ringColor);
                    }
                    if (metric === 'idades' && pointProps.age_ranges && Object.keys(pointProps.age_ranges).length > 0) {
                      const items = Object.entries(pointProps.age_ranges as Record<string, number>)
                        .sort(([a], [b]) => {
                          const order = ['18-25','26-35','36-45','46-60','60+'];
                          return order.indexOf(a) - order.indexOf(b);
                        })
                        .map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#3B82F6', '#60A5FA', '#93C5FD', '#BFDBFE', '#DBEAFE'], ringColor);
                    }
                    if (metric === 'motivacao' && pointProps.motivations && Object.keys(pointProps.motivations).length > 0) {
                      const items = Object.entries(pointProps.motivations as Record<string, number>).map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#F97316', '#8B5CF6', '#3B82F6', '#10B981', '#6B7280'], ringColor);
                    }
                    if (metric === 'problemas' && pointProps.issues && Object.keys(pointProps.issues).length > 0) {
                      const items = Object.entries(pointProps.issues as Record<string, number>).map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#EF4444', '#F97316', '#EAB308', '#8B5CF6', '#6B7280', '#9CA3AF'], ringColor);
                    }
                    if (metric === 'renda' && pointProps.income_distribution && Object.keys(pointProps.income_distribution).length > 0) {
                      const items = Object.entries(pointProps.income_distribution as Record<string, number>).map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#F59E0B', '#F97316', '#EF4444', '#10B981'], ringColor);
                    }
                    if (metric === 'escolaridade' && pointProps.schooling_distribution && Object.keys(pointProps.schooling_distribution).length > 0) {
                      const items = Object.entries(pointProps.schooling_distribution as Record<string, number>).map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#6366F1', '#8B5CF6', '#A78BFA', '#C4B5FD'], ringColor);
                    }
                    if (metric === 'raca' && pointProps.color_race_distribution && Object.keys(pointProps.color_race_distribution).length > 0) {
                      const items = Object.entries(pointProps.color_race_distribution as Record<string, number>).map(([label, value]) => ({ label, value }));
                      if (items.length > 0) return pieMarker(items, 26, svgSize, ['#1f2937', '#78350f', '#fef3c7', '#92400e'], ringColor);
                    }
                    return noDataSvg;
                  })();

                  return (
                    <div className="relative" style={{ transform: `scale(${scaleSize})` }}>
                      <div
                        className="rounded-full shadow-lg border-2 flex items-center justify-center bg-white"
                        style={{ width: svgSize, height: svgSize, borderColor: ringColor }}
                        dangerouslySetInnerHTML={{ __html: svgStr }}
                      />
                      <div className="absolute top-full left-1/2 transform -translate-x-1/2">
                        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent border-t-gray-400"></div>
                      </div>
                    </div>
                  );
                })(),
                onClick: () => {
                  if (item.isCluster) {
                    handleClusterClick(item);
                  } else {
                    const lat = item.geometry.coordinates[1];
                    const lng = item.geometry.coordinates[0];
                    const point = item.properties.items?.[0]?.properties;
                    
                    const extraData = {
                      selectedProfileId: item.properties.items?.[0]?.id,
                      selectedProfileData: {
                        name: point?.name,
                        total_responses: point?.total_responses,
                        survey_year: point?.survey_year,
                        area: point?.area,
                        avg_age: point?.avg_age,
                        male_percentage: point?.male_percentage,
                        female_percentage: point?.female_percentage,
                        accidents_percentage: point?.accidents_percentage,
                        top_motivation: point?.top_motivation,
                        top_issue: point?.top_issue,
                        motivations: point?.motivations,
                        issues: point?.issues,
                        age_ranges: point?.age_ranges,
                        income_distribution: point?.income_distribution,
                        schooling_distribution: point?.schooling_distribution,
                        color_race_distribution: point?.color_race_distribution,
                      }
                    };
                    
                    setShowPointInfo({ lat, lng, initialTab: 'profile', extraData });
                    
                    setSelectedCircles([{ lat, lng, radius: 50, id: `perfil-circle-${Date.now()}` }]);
                    
                    const url = new URL(window.location.href);
                    url.searchParams.set('lat', lat.toFixed(6));
                    url.searchParams.set('lon', lng.toFixed(6));
                    url.searchParams.set('zoom', mapViewState.zoom.toString());
                    window.history.pushState({}, '', url.toString());
                  }
                }
              };
            });
          })() : []),


          
        
        ]}
        showLayersPanel={false}
        width="100%" 
        height="100%" 
        defaultDragPan={dragPanEnabled}
        isSelectionMode={isSelectionMode}
        toggleSelectionMode={toggleSelectionMode}
        toggleDragPan={toggleDragPan}
        dragPanEnabled={dragPanEnabled}
        onMapClick={handleMapClick}
        selectedPoints={selectedPoints.map(point => ({
          ...point,
          customIcon: (
            <div className="relative">
              <div className="bg-red-500 rounded-full w-6 h-6 flex items-center justify-center shadow-lg border-2 border-white">
                <div className="bg-white rounded-full w-2 h-2"></div>
              </div>
              <div className="absolute top-full left-1/2 transform -translate-x-1/2">
                <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-8 border-l-transparent border-r-transparent border-t-red-500"></div>
              </div>
            </div>
          )
        }))}
        onMouseMove={handleMapMouseMove}
        initialViewState={mapViewState}
        onViewStateChange={handleMapViewChange}
        featureLayers={sinistroLayers.length > 0 ? sinistroLayers.map((layer) => layer.id) : undefined}
        onFeatureHover={(feature) => setSinistroHover(feature ? { properties: feature.properties, point: feature.point } : null)}
        onFeatureClick={(feature) => {
          setSinistroSelected({ properties: feature.properties });
          setSinistroHover(null);
          const streetKey = typeof feature.properties.key === 'string' && feature.properties.key ? feature.properties.key : undefined;
          setShowPointInfo({
            lat: feature.lngLat.lat,
            lng: feature.lngLat.lng,
            initialTab: 'seguranca',
            streetKey,
          });
        }}
        />
        

      </div>
      

      
      {/* Loading discreto no canto inferior esquerdo */}
      {(() => {
        const loadingLayerNames = [];
        if (loadingLayers.has('infraestrutura')) loadingLayerNames.push('Infraestrutura');
        if (loadingLayers.has('pdc')) loadingLayerNames.push('Plano Diretor');
        if (loadingLayers.has('estacionamento')) loadingLayerNames.push('Estacionamentos');
        if (loadingLayers.has('contagem')) loadingLayerNames.push('Contagem');
        if (loadingLayers.has('perfil')) loadingLayerNames.push('Perfil de Ciclistas');
        if (loadingLayers.has('sinistros')) loadingLayerNames.push('Sinistros com vítima');
        
        return loadingLayerNames.length > 0 ? (
          <div className="absolute bottom-4 left-4 z-60 bg-black/75 text-white px-3 py-2 rounded-lg flex items-center gap-2 text-sm">
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            <span>Carregando {loadingLayerNames.join(', ')}...</span>
          </div>
        ) : null;
      })()}
      
      {/* Hover numa via de Sinistros: card rápido perto do cursor */}
      {sinistroHover && !sinistroSelected && !showPointInfo && (
        <div
          className="pointer-events-none absolute z-70 w-56"
          style={{
            left: sinistroHover.point.x,
            top: sinistroHover.point.y,
            transform: 'translate(-50%, calc(-100% - 12px))',
          }}
        >
          <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-2xl">
            <SinistroInfoCard properties={sinistroHover.properties} from={sinistrosData?.from} to={sinistrosData?.to} />
          </div>
        </div>
      )}

      {/* Clique/toque numa via de Sinistros: card de detalhe com link para Vias Inseguras */}
      {sinistroSelected && !showPointInfo && (
        <div className="absolute bottom-4 left-4 right-4 z-50 flex justify-center sm:left-1/2 sm:right-auto sm:-translate-x-1/2">
          <div className="relative w-full max-w-sm rounded-xl border border-gray-200 bg-white p-4 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                setSinistroSelected(null);
                setSinistroHover(null);
              }}
              className="absolute right-2 top-2 rounded-sm p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
              aria-label="Fechar detalhes da via"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
            <SinistroInfoCard properties={sinistroSelected.properties} from={sinistrosData?.from} to={sinistrosData?.to} />
            {typeof sinistroSelected.properties.name === 'string' && sinistroSelected.properties.name && (
              <a
                href={`/dados/viasinseguras/${slugify(sinistroSelected.properties.name)}`}
                className="mt-3 inline-block text-xs font-medium text-ameciclo underline underline-offset-2"
              >
                Ver via em Vias Inseguras
              </a>
            )}
          </div>
        </div>
      )}

      {/* Point Info Popup */}
      {showPointInfo && (
        <PointInfoPopup
          lat={showPointInfo.lat}
          lng={showPointInfo.lng}
          initialTab={showPointInfo.initialTab}
          initialStreetKey={showPointInfo.streetKey}
          onClose={() => {
            setShowPointInfo(null);
            // Keep the point and circle visible when closing popup from URL
            if (autoOpenPopup) {
              setSelectedPoints([{ lat: autoOpenPopup.lat, lng: autoOpenPopup.lng, id: 'url-point' }]);
              setSelectedCircles([{ lat: autoOpenPopup.lat, lng: autoOpenPopup.lng, radius: 200, id: 'url-circle' }]);
            } else {
              setSelectedCircles([]);
            }
          }}
        />
      )}
    </div>
  );
}