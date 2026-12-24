import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type {
  CountLocation,
  CyclingMapGeojson,
  PerfilFilters,
  PerfilLocation,
  PerfilPointRow,
  PlacesFeatureCollection,
  PointInfo,
  StreetHit,
  StreetGeometry,
  UnsafeStreet,
} from "@ameciclo/db";

// CicloDados: as camadas do mapa e o resumo de um ponto, do banco. Cada camada é independente: se uma falha, só ela some
// (`null`), e a página não espera por ela. Tudo são agregados e geometrias; nada individual sai do servidor.

async function layer<T>(name: string, read: (db: import("~/lib/db.server").Db) => Promise<T>): Promise<T | null> {
  try {
    const { withDb } = await import("~/lib/db.server");
    return await withDb(read);
  } catch (error) {
    console.error(`Error loading the CicloDados layer "${name}" from the database:`, error);
    return null;
  }
}

const hour = 60 * 60 * 1000;

// ---- O que a rota precisa para abrir: as contagens da Ameciclo e os pontos da pesquisa de perfil -----------------

export type CicloDadosBase = {
  contagemData: { ameciclo: CountLocation[]; prefeitura: never[] };
  perfilCiclistas: { filters: Record<string, never>; total_locations: number; locations: PerfilLocation[] } | null;
};

const fetchCicloDados = createServerFn({ method: "GET" }).handler(async (): Promise<CicloDadosBase> => {
  const { getCountLocations, getPerfilLocations } = await import("@ameciclo/db");
  const [counts, perfil] = await Promise.all([layer("contagens", (db) => getCountLocations(db)), layer("perfil", (db) => getPerfilLocations(db))]);
  return { contagemData: { ameciclo: counts ?? [], prefeitura: [] }, perfilCiclistas: perfil };
});

export const ciclodadosQueryOptions = () =>
  queryOptions({ queryKey: ["dados", "ciclodados"], queryFn: () => fetchCicloDados(), staleTime: hour });

// ---- Infraestrutura e execução do PDC ----------------------------------------------------------------------------

const fetchCyclingMap = createServerFn({ method: "GET" }).handler(async (): Promise<{ map: CyclingMapGeojson | null }> => {
  const { getCyclingMapGeojson } = await import("@ameciclo/db");
  return { map: await layer("infraestrutura", (db) => getCyclingMapGeojson(db)) };
});

export const cyclingMapQueryOptions = () =>
  queryOptions({ queryKey: ["dados", "ciclodados", "infra"], queryFn: () => fetchCyclingMap(), staleTime: hour });

// ---- Bicicletários e Bike PE -------------------------------------------------------------------------------------

const fetchRacks = createServerFn({ method: "GET" }).handler(async (): Promise<{ places: PlacesFeatureCollection | null }> => {
  const { getBicycleRacksGeojson } = await import("@ameciclo/db");
  return { places: await layer("bicicletarios", (db) => getBicycleRacksGeojson(db)) };
});

const fetchStations = createServerFn({ method: "GET" }).handler(async (): Promise<{ places: PlacesFeatureCollection | null }> => {
  const { getBikeStationsGeojson } = await import("@ameciclo/db");
  return { places: await layer("bike-pe", (db) => getBikeStationsGeojson(db)) };
});

export const racksQueryOptions = () => queryOptions({ queryKey: ["dados", "ciclodados", "bicicletarios"], queryFn: () => fetchRacks(), staleTime: hour });
export const stationsQueryOptions = () => queryOptions({ queryKey: ["dados", "ciclodados", "bikepe"], queryFn: () => fetchStations(), staleTime: hour });

// ---- Pesquisa de perfil: pontos com o total que passa nos filtros ---------------------------------------------------

const PerfilInput = z.object({ anos: z.array(z.number().int().min(2000).max(2100)).max(20).optional(), genero: z.string().max(60).optional(), raca: z.string().max(60).optional(), socio: z.string().max(120).optional(), dias: z.string().max(20).optional() });

const fetchPerfilPoints = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => PerfilInput.parse(input))
  .handler(async ({ data }): Promise<{ points: PerfilPointRow[] | null }> => {
    const { getPerfilPoints } = await import("@ameciclo/db");
    return { points: await layer("perfil-pontos", (db) => getPerfilPoints(db, data)) };
  });

export const perfilPointsQueryOptions = (filters: PerfilFilters) =>
  queryOptions({ queryKey: ["dados", "ciclodados", "perfil-pontos", filters], queryFn: () => fetchPerfilPoints({ data: filters }), staleTime: hour });

// ---- O resumo de um ponto clicado ----------------------------------------------------------------------------------

const PointInput = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), radius: z.number().min(50).max(1000).optional(), streetKey: z.string().min(1).max(160).optional() });

const fetchPointInfo = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => PointInput.parse(input))
  .handler(async ({ data }): Promise<{ info: PointInfo | null }> => {
    const { getPointInfo } = await import("@ameciclo/db");
    const { withDb } = await import("~/lib/db.server");
    try {
      // Cada consulta do resumo abre a sua conexão e roda em paralelo (ver getPointInfo).
      return { info: await getPointInfo((fn) => withDb(fn), data) };
    } catch (error) {
      console.error('Error loading the CicloDados layer "ponto" from the database:', error);
      return { info: null };
    }
  });

export const pointInfoQueryOptions = (lat: number, lng: number, radius = 200, streetKey?: string) =>
  queryOptions({ queryKey: ["dados", "ciclodados", "ponto", lat, lng, radius, streetKey ?? null], queryFn: () => fetchPointInfo({ data: { lat, lng, radius, streetKey } }), staleTime: hour });

// Contagens da Prefeitura do Recife: um arquivo estático servido pelo site (mapa e popup do ponto o leem).
export type PrefeituraCount = {
  name: string;
  date: string;
  location: { coordinates: [number, number] };
  summary?: { total?: number; cargo_percent?: number; wrong_way_percent?: number };
};

export const prefeituraCountsQueryOptions = () =>
  queryOptions({
    queryKey: ["dados", "ciclodados", "contagens-prefeitura"],
    queryFn: async (): Promise<PrefeituraCount[]> => {
      const response = await fetch("/dbs/PCR_CONTAGENS.json");
      if (!response.ok) throw new Error(`Erro ${response.status} ao carregar as contagens da Prefeitura`);
      return response.json();
    },
    staleTime: Infinity,
  });

// ---- Sinistros com vítima: vias inseguras (chamados do SAMU) e os seus traçados -------------------------------

export type CicloDadosSinistros = {
  from: number;
  to: number;
  streets: UnsafeStreet[];
  geometries: Record<string, StreetGeometry["geometry"]>;
};

const fetchSinistros = createServerFn({ method: "GET" }).handler(async (): Promise<{ data: CicloDadosSinistros | null }> => {
  const { getUnsafeStreets, getStreetGeometries } = await import("@ameciclo/db");
  const data = await layer("sinistros", async (db) => {
    const ranking = await getUnsafeStreets(db, { limit: 150 });
    if (ranking.streets.length === 0) return null;
    const geometries = await getStreetGeometries(db, ranking.streets.map((s) => s.key));
    return {
      from: ranking.from,
      to: ranking.to,
      streets: ranking.streets,
      geometries: Object.fromEntries(geometries.map((g) => [g.key, g.geometry])),
    };
  });
  return { data };
});

export const sinistrosQueryOptions = () =>
  queryOptions({ queryKey: ["dados", "ciclodados", "sinistros"], queryFn: () => fetchSinistros(), staleTime: hour });

// ---- Busca de rua (malha viária da Prefeitura, no banco) -------------------------------------------------------------

const StreetSearchInput = z.object({ query: z.string().min(2).max(80) });

export const searchStreetsFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => StreetSearchInput.parse(input))
  .handler(async ({ data }): Promise<StreetHit[]> => {
    const { searchStreets } = await import("@ameciclo/db");
    return (await layer("busca-de-rua", (db) => searchStreets(db, data.query))) ?? [];
  });
