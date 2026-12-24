import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CicloDadosErrorBoundary } from '~/components/CicloDados/ErrorBoundary';
import { ClientOnly, CicloDadosLoader } from '~/components/CicloDados/ClientOnly';
import { useCicloDadosMap } from '~/components/CicloDados/hooks/useCicloDadosMap';
import { useProcessedData } from '~/components/CicloDados/hooks/useProcessedData';
import {
  LeftSidebar,
  MapView,
  useLayerSelection,
  generateContagemData,
  getContagemIcon,
} from '~/components/CicloDados';
import { pdcOptions } from '~/components/CicloDados/layerCatalog';
import { seo } from '~/utils/seo';
import { ciclodadosQueryOptions, prefeituraCountsQueryOptions } from '~/queries/dados.ciclodados';
import { RouteErrorBoundary } from '~/components/Commom/RouteBoundaries';

type CicloDadosSearch = {
  lat?: number;
  lon?: number;
  zoom?: number;
  modal?: string;
  tab?: string;
  // Camadas desligadas no painel (ver useLayerSelection); guardado aqui para a URL não perdê-lo.
  off?: string;
};

// O roteador converte valores numéricos da URL em número ("-8.11" vira -8.11). Aceitamos número ou texto numérico e guardamos
// número: como texto, ele reescreveria o endereço entre aspas e a posição se perderia.
const number = (value: unknown) => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const text = (value: unknown) => (typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined);

export const Route = createFileRoute("/dados/ciclodados/")({
  validateSearch: (search: Record<string, unknown>): CicloDadosSearch => ({
    lat: number(search.lat),
    lon: number(search.lon),
    zoom: number(search.zoom),
    modal: text(search.modal),
    tab: text(search.tab),
    off: text(search.off),
  }),
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(ciclodadosQueryOptions()),
  head: () =>
    seo({
      title: "Atlas Cicloviário - Ameciclo",
      description:
        "Visualização de dados de ciclismo urbano, contagens, infraestrutura e perfil de ciclistas",
      pathname: "/dados/ciclodados",
    }),
  component: CicloDados,
  errorComponent: RouteErrorBoundary,
});

function CicloDados() {
  const { data: { contagemData, perfilCiclistas } } =
    useSuspenseQuery(ciclodadosQueryOptions());
  const { data: prefeituraCounts } = useQuery(prefeituraCountsQueryOptions());
  const { lat, lon, zoom } = Route.useSearch();

  const initialViewState = lat !== undefined && lon !== undefined && zoom !== undefined ? { latitude: lat, longitude: lon, zoom } : null;

  const {
    mapViewState,
    autoOpenPopup,
    selectedStreetGeometry,
    handlePointClick,
    handleZoomToStreet,
    handleMapMove,
    setAutoOpenPopup
  } = useCicloDadosMap(initialViewState);

  const { processedPerfilData, processedContagemData } = useProcessedData(contagemData, perfilCiclistas);

  const selection = useLayerSelection();
  const contagemMapData = generateContagemData(selection.selected('contagem'), processedContagemData);

  // Métrica de coloração dos pontos de perfil no mapa ("Colorir por" na sidebar).
  const [perfilMetric, setPerfilMetric] = useState('acidentes');

  // Métrica de coloração dos pontos de contagem no mapa ("Colorir por" na sidebar).
  const [contagemMetric, setContagemMetric] = useState('total');

  // Anos das contagens (Ameciclo + Prefeitura) disponíveis para o filtro na sidebar (mais recente primeiro).
  const contagemAnos = useMemo(() => {
    const years = new Set<string>();
    for (const local of contagemData.ameciclo ?? []) {
      for (const count of local.counts ?? []) {
        const year = String(count.date ?? '').slice(0, 4);
        if (/^\d{4}$/.test(year)) years.add(year);
      }
    }
    for (const ponto of prefeituraCounts ?? []) {
      const date = ponto.date ? new Date(ponto.date) : null;
      if (date && !Number.isNaN(date.getTime())) years.add(String(date.getFullYear()));
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [contagemData.ameciclo, prefeituraCounts]);
  const [anosContagemSelecionados, setAnosContagemSelecionados] = useState<string[] | null>(null);
  const selectedContagemAnos = anosContagemSelecionados ?? contagemAnos;
  const toggleContagemAno = (ano: string) => {
    setAnosContagemSelecionados((prev) => {
      const base = prev ?? contagemAnos;
      return base.includes(ano) ? base.filter((a) => a !== ano) : [...base, ano];
    });
  };

  // Status dos dados: o MapView reporta os erros das fontes e o rodapé da sidebar mostra/recarrega.
  const [dataErrors, setDataErrors] = useState<{ type: string; message: string }[]>([]);
  const queryClient = useQueryClient();
  const router = useRouter();
  const handleReloadData = () => {
    queryClient.invalidateQueries({ queryKey: ['dados', 'ciclodados'] });
    router.invalidate();
  };

  return (
    <CicloDadosErrorBoundary>
      <ClientOnly fallback={<CicloDadosLoader />}>
        <div className="flex w-full overflow-hidden" style={{height: 'calc(100vh - 56px)', maxHeight: 'calc(100vh - 56px)', maxWidth: '100vw'}}>
          <LeftSidebar
            selection={selection}
            perfilMetric={perfilMetric}
            onPerfilMetricChange={setPerfilMetric}
            contagemAnos={contagemAnos}
            selectedContagemAnos={selectedContagemAnos}
            onToggleContagemAno={toggleContagemAno}
            contagemMetric={contagemMetric}
            onContagemMetricChange={setContagemMetric}
            errors={dataErrors}
            onReload={handleReloadData}
          />

          <main className="flex-1 relative">
              <MapView
                selectedInfra={selection.selected('infra')}
                selectedPdc={selection.selected('pdc')}
                selectedContagem={selection.selected('contagem')}
                selectedEstacionamento={selection.selected('estacionamento')}
                selectedAno={selection.selected('perfil')}
                selectedPerfilMetric={perfilMetric}
                selectedContagemAnos={selectedContagemAnos}
                selectedContagemMetric={contagemMetric}
                selectedSinistro={selection.selected('sinistro')}
                onErrorsChange={setDataErrors}
                pdcOptions={pdcOptions}
                contagemData={contagemMapData}
                getContagemIcon={getContagemIcon}
                onPointClick={handlePointClick}
                externalViewState={mapViewState}
                onMapMove={handleMapMove}
                highlightedStreet={selectedStreetGeometry}
                perfilCiclistasData={processedPerfilData}
                autoOpenPopup={autoOpenPopup}
                onPopupOpened={() => setAutoOpenPopup(null)}
                onZoomToStreet={handleZoomToStreet}
              />
            </main>
        </div>
      </ClientOnly>
    </CicloDadosErrorBoundary>
  );
}
