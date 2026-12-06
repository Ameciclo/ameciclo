import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  ACCESS_CLASSES,
  CAPACITY_BUCKETS,
  CYCLING_RADII_M,
  DEFAULT_RADIUS,
  DESTINATION_CATEGORIES,
  DESTINATION_RADII_M,
  RADII_M,
  type DestinationCategoryKey,
  type OfferScenario,
} from "@ameciclo/db/parking-dictionary";
import type { CyclingClassFilter, ParkingQuery } from "@ameciclo/db/parking-analysis";

// Observatório de Paraciclos e Bicicletários (piloto: Recife). Os filtros viajam na
// URL (PRD §2.2): atributos como listas serializadas ("stands,shed"), território e
// parâmetros contextuais (raio, categoria) à parte, porque não alteram os totais do
// inventário. As camadas pesadas do mapa vêm por rota de API cacheada na borda.

// ---------------------------------------------------------------------------
// Filtros: o que a URL aceita
// ---------------------------------------------------------------------------

const list = (value: string | undefined) =>
  value
    ?.split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export type EstacionamentoSearch = {
  mun?: number;
  bairro?: number;
  tipo?: string;
  acesso?: string;
  capacidade?: string;
  cobertura?: string;
  gratuito?: string;
  /** Cenário das métricas de proximidade: qualquer | livre. */
  cen?: "qualquer" | "livre";
  aba?: "panorama" | "mapa" | "territorios" | "destinos" | "rede" | "inventario";
  /** Raio da cobertura viária/territorial. */
  raio?: number;
  /** Raio da cobertura de destinos. */
  raioDestinos?: number;
  /** Categoria de destinos em destaque. */
  categoria?: string;
  /** Recorte da rede cicloviária. */
  rede?: "combinada" | "ciclovia" | "ciclofaixa" | "outras" | "protecao";
  /** Lado dos hexágonos (m). */
  hex?: 100 | 250 | 500;
  pagina?: number;
  busca?: string;
  ordem?: "bairro" | "capacidade" | "nome";
  /** Tema de cor dos pontos no mapa. */
  temaPontos?: "acesso" | "tipo" | "capacidade";
  /** Ordenação da tabela de bairros (coluna + direção). */
  ordemBairros?: string;
  dirBairros?: "asc" | "desc";
  /** Ordenação da lista de destinos. */
  destinosOrdem?: "distancia" | "distancia_asc" | "nome";
  /** Filtro da lista de destinos por oferta no raio. */
  destinosFiltro?: "todos" | "com" | "sem";
  /** Camadas ligadas no mapa. */
  bairrosCamada?: boolean;
  coberturaCamada?: boolean;
  ruasCamada?: boolean;
  redeCamada?: boolean;
  destinosCamada?: boolean;
  hexCamada?: boolean;
};

export const EstacionamentoSearchSchema = z.object({
  mun: z.number().int().positive().optional().catch(undefined),
  bairro: z.number().int().positive().optional().catch(undefined),
  tipo: z.string().max(200).optional().catch(undefined),
  acesso: z.string().max(100).optional().catch(undefined),
  capacidade: z.string().max(100).optional().catch(undefined),
  cobertura: z.string().max(50).optional().catch(undefined),
  gratuito: z.string().max(50).optional().catch(undefined),
  cen: z.enum(["qualquer", "livre"]).optional().catch(undefined),
  aba: z.enum(["panorama", "mapa", "territorios", "destinos", "rede", "inventario"]).optional().catch(undefined),
  raio: z.number().int().min(25).max(1000).optional().catch(undefined),
  raioDestinos: z.number().int().min(25).max(1000).optional().catch(undefined),
  categoria: z.string().max(40).optional().catch(undefined),
  rede: z.enum(["combinada", "ciclovia", "ciclofaixa", "outras", "protecao"]).optional().catch(undefined),
  hex: z.union([z.literal(100), z.literal(250), z.literal(500)]).optional().catch(undefined),
  pagina: z.number().int().min(1).max(500).optional().catch(undefined),
  busca: z.string().max(80).optional().catch(undefined),
  ordem: z.enum(["bairro", "capacidade", "nome"]).optional().catch(undefined),
  temaPontos: z.enum(["acesso", "tipo", "capacidade"]).optional().catch(undefined),
  ordemBairros: z.string().max(30).optional().catch(undefined),
  dirBairros: z.enum(["asc", "desc"]).optional().catch(undefined),
  destinosOrdem: z.enum(["distancia", "distancia_asc", "nome"]).optional().catch(undefined),
  destinosFiltro: z.enum(["todos", "com", "sem"]).optional().catch(undefined),
  bairrosCamada: z.boolean().optional().catch(undefined),
  coberturaCamada: z.boolean().optional().catch(undefined),
  ruasCamada: z.boolean().optional().catch(undefined),
  redeCamada: z.boolean().optional().catch(undefined),
  destinosCamada: z.boolean().optional().catch(undefined),
  hexCamada: z.boolean().optional().catch(undefined),
});

const PARKING_TYPES_VALID = new Set(["__nao_informado"]);
const ACCESS_VALID = new Set<string>(ACCESS_CLASSES);
const BUCKETS_VALID = new Set(CAPACITY_BUCKETS.map((b) => b.key));

/** Filtra valores reconhecidos; valores inválidos são ignorados, não dão erro. */
function parkingQueryFrom(search: EstacionamentoSearch, municipalityId: number, scenario: OfferScenario = "qualquer"): ParkingQuery {
  const types = list(search.tipo)?.filter((t) => PARKING_TYPES_VALID.has(t) || /^[a-z0-9_:.-]+$/i.test(t));
  const accessClasses = list(search.acesso)?.filter((a) => ACCESS_VALID.has(a));
  const capacityBuckets = list(search.capacidade)?.filter((c) => BUCKETS_VALID.has(c));
  return {
    municipalityId,
    neighborhoodId: search.bairro ?? null,
    parkingTypes: types?.length ? types : undefined,
    accessClasses: accessClasses?.length ? accessClasses : undefined,
    capacityBuckets: capacityBuckets?.length ? capacityBuckets : undefined,
    covered: list(search.cobertura)?.length ? list(search.cobertura) : undefined,
    fee: list(search.gratuito)?.length ? list(search.gratuito) : undefined,
    scenario,
  };
}

const validCategory = (value: string | undefined): DestinationCategoryKey =>
  DESTINATION_CATEGORIES.some((c) => c.key === value) ? (value as DestinationCategoryKey) : "escolas";

// ---------------------------------------------------------------------------
// Servidor: municípios e o retrato corrente (cabeçalho da página)
// ---------------------------------------------------------------------------

const fetchEstacionamentoMeta = createServerFn().handler(async () => {
  const { withDb } = await import("~/lib/db.server");
  const { getParkingMunicipalities, getNeighborhoodOptions } = await import("@ameciclo/db/parking-read");
  return withDb(async (db) => ({
    municipalities: await getParkingMunicipalities(db),
    neighborhoods: await getNeighborhoodOptions(db, 1),
  }));
});

export const estacionamentoMetaQueryOptions = () =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "meta"],
    queryFn: () => fetchEstacionamentoMeta(),
    staleTime: 60 * 60_000,
  });

// ---------------------------------------------------------------------------
// Panorama
// ---------------------------------------------------------------------------

const PanoramaInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
});

const fetchEstacionamentoPanorama = createServerFn()
  .inputValidator((input) => PanoramaInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getParkingSummary, getKnnCurve, getCoverage, getAlternatives, getDestinationMatrix, getNeighborhoodStats } = await import("@ameciclo/db/parking-analysis");
    const q = { municipalityId: data.municipalityId, neighborhoodId: data.neighborhoodId ?? null, scenario: data.scenario };
    return withDb(async (db) => {
      const [summary, knn, coverage, alternatives, escolas, hoods] = await Promise.all([
        getParkingSummary(db, q),
        getKnnCurve(db, q),
        getCoverage(db, q, DEFAULT_RADIUS.coverage),
        getAlternatives(db, q, [DEFAULT_RADIUS.alternatives]),
        getDestinationMatrix(db, q, [DEFAULT_RADIUS.destination]),
        getNeighborhoodStats(db, q),
      ]);
      return {
        summary,
        knn: { curve: knn.curve, d8: knn.d8, origins: knn.origins, censoredByJ: knn.censoredByJ },
        coverage,
        alternatives,
        escolas: escolas.find((m) => m.category === "escolas") ?? null,
        topHoods: hoods.slice(0, 6),
        hoodsWithoutParking: hoods.filter((h) => h.locations === 0).length,
        hoodsTotal: hoods.length,
      };
    });
  });

export const panoramaQueryOptions = (input: z.infer<typeof PanoramaInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "panorama", input],
    queryFn: () => fetchEstacionamentoPanorama({ data: input }),
  });

// ---------------------------------------------------------------------------
// Territórios
// ---------------------------------------------------------------------------

const TerritoriosInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
  raio: z.number().int().min(25).max(1000).default(DEFAULT_RADIUS.coverage),
});

const fetchEstacionamentoTerritorios = createServerFn()
  .inputValidator((input) => TerritoriosInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getKnnCurve, getAlternatives, getCoverage, getNeighborhoodStats } = await import("@ameciclo/db/parking-analysis");
    const q = { municipalityId: data.municipalityId, neighborhoodId: data.neighborhoodId ?? null, scenario: data.scenario };
    return withDb(async (db) => {
      const [knn, alternatives, coverage, hoods] = await Promise.all([
        getKnnCurve(db, q),
        getAlternatives(db, q, RADII_M),
        getCoverage(db, q, data.raio),
        getNeighborhoodStats(db, q, data.raio),
      ]);
      return { knn, alternatives, coverage, hoods };
    });
  });

export const territoriosQueryOptions = (input: z.infer<typeof TerritoriosInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "territorios", input],
    queryFn: () => fetchEstacionamentoTerritorios({ data: input }),
    staleTime: 5 * 60_000,
  });

// ---------------------------------------------------------------------------
// Destinos urbanos
// ---------------------------------------------------------------------------

const DestinosInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
  raio: z.number().int().min(25).max(1000).default(DEFAULT_RADIUS.destination),
  categoria: z.string().default("escolas"),
  pagina: z.number().int().min(1).max(500).default(1),
  ordem: z.enum(["distancia", "distancia_asc", "nome"]).default("distancia"),
  filtro: z.enum(["todos", "com", "sem"]).default("todos"),
});

const fetchEstacionamentoDestinos = createServerFn()
  .inputValidator((input) => DestinosInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getDestinationMatrix, getDestinationList } = await import("@ameciclo/db/parking-analysis");
    const q = { municipalityId: data.municipalityId, neighborhoodId: data.neighborhoodId ?? null, scenario: data.scenario };
    const category = validCategory(data.categoria);
    return withDb(async (db) => {
      const [matrix, list] = await Promise.all([
        getDestinationMatrix(db, q, DESTINATION_RADII_M),
        getDestinationList(db, q, category, data.raio, { page: data.pagina, pageSize: 25, sort: data.ordem, within: data.filtro }),
      ]);
      return { matrix, list, category };
    });
  });

export const destinosQueryOptions = (input: z.infer<typeof DestinosInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "destinos", input],
    queryFn: () => fetchEstacionamentoDestinos({ data: input }),
    staleTime: 5 * 60_000,
  });

// ---------------------------------------------------------------------------
// Infraestrutura cicloviária
// ---------------------------------------------------------------------------

const RedeInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
  rede: z.enum(["combinada", "ciclovia", "ciclofaixa", "outras", "protecao"]).default("combinada"),
});

const fetchEstacionamentoRede = createServerFn()
  .inputValidator((input) => RedeInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getCyclingStats } = await import("@ameciclo/db/parking-analysis");
    const q = { municipalityId: data.municipalityId, neighborhoodId: data.neighborhoodId ?? null, scenario: data.scenario };
    return withDb(async (db) => getCyclingStats(db, q, data.rede as CyclingClassFilter, CYCLING_RADII_M));
  });

export const redeQueryOptions = (input: z.infer<typeof RedeInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "rede", input],
    queryFn: () => fetchEstacionamentoRede({ data: input }),
    staleTime: 5 * 60_000,
  });

// ---------------------------------------------------------------------------
// Inventário (paginado no servidor) e completude
// ---------------------------------------------------------------------------

const InventarioInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  pagina: z.number().int().min(1).max(500).default(1),
  busca: z.string().max(80).optional(),
  ordem: z.enum(["bairro", "capacidade", "nome"]).default("bairro"),
  tipo: z.string().optional(),
  acesso: z.string().optional(),
  capacidade: z.string().optional(),
  cobertura: z.string().optional(),
  gratuito: z.string().optional(),
});

const fetchEstacionamentoInventario = createServerFn()
  .inputValidator((input) => InventarioInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getInventoryPage, getCompleteness } = await import("@ameciclo/db/parking-analysis");
    const q = parkingQueryFrom(data, data.municipalityId);
    return withDb(async (db) => ({
      inventory: await getInventoryPage(db, q, { page: data.pagina, pageSize: 25, search: data.busca, sort: data.ordem }),
      completeness: await getCompleteness(db, q),
    }));
  });

export const inventarioQueryOptions = (input: z.infer<typeof InventarioInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "inventario", input],
    queryFn: () => fetchEstacionamentoInventario({ data: input }),
    // Trocar de página mantém a tabela na tela enquanto a próxima carrega.
    placeholderData: (previous: Awaited<ReturnType<typeof fetchEstacionamentoInventario>> | undefined) => previous,
  });

// ---------------------------------------------------------------------------
// Camadas do mapa: os leves vêm por server fn, os pesados por rota de API
// ---------------------------------------------------------------------------

const MapaInput = z.object({
  municipalityId: z.number().int().positive(),
  neighborhoodId: z.number().int().positive().nullable().optional(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
  raio: z.number().int().min(25).max(1000).default(DEFAULT_RADIUS.coverage),
  hex: z.union([z.literal(100), z.literal(250), z.literal(500)]).default(250),
  categoria: z.string().default("escolas"),
  raioDestinos: z.number().int().min(25).max(1000).default(DEFAULT_RADIUS.destination),
  tipo: z.string().optional(),
  acesso: z.string().optional(),
  capacidade: z.string().optional(),
  cobertura: z.string().optional(),
  gratuito: z.string().optional(),
});

const fetchEstacionamentoCamadas = createServerFn()
  .inputValidator((input) => MapaInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const read = await import("@ameciclo/db/parking-read");
    const { getNeighborhoodStats } = await import("@ameciclo/db/parking-analysis");
    const q = parkingQueryFrom(data, data.municipalityId, data.scenario);
    const all = { ...q, scenario: data.scenario };
    return withDb(async (db) => ({
      points: await read.getParkingGeojson(db, all),
      municipality: await read.getMunicipalityGeojson(db, data.municipalityId),
      neighborhoods: await read.getNeighborhoodsGeojson(db, data.municipalityId),
      // Métrica do coroplético: locais por bairro sob os filtros de atributo.
      hoods: await getNeighborhoodStats(db, q),
      coverage: await read.getCoverageGeojson(db, all, data.raio),
      destinations: await read.getDestinationGeojson(db, all, validCategory(data.categoria), data.raioDestinos),
      hex: await read.getHexGridGeojson(db, all, data.hex),
    }));
  });

export const camadasQueryOptions = (input: z.infer<typeof MapaInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "camadas", input],
    queryFn: () => fetchEstacionamentoCamadas({ data: input }),
    staleTime: 5 * 60_000,
  });

// ---------------------------------------------------------------------------
// Detalhe de um local (o painel de clique no mapa)
// ---------------------------------------------------------------------------

const DetalheInput = z.object({
  municipalityId: z.number().int().positive(),
  scenario: z.enum(["qualquer", "livre"]).default("qualquer"),
  osmType: z.enum(["node", "way", "relation"]),
  osmId: z.number().int().positive(),
});

const fetchEstacionamentoDetalhe = createServerFn()
  .inputValidator((input) => DetalheInput.parse(input))
  .handler(async ({ data }) => {
    const { withDb } = await import("~/lib/db.server");
    const { getParkingDetail } = await import("@ameciclo/db/parking-analysis");
    return withDb((db) => getParkingDetail(db, { municipalityId: data.municipalityId, scenario: data.scenario }, data.osmType, data.osmId));
  });

export const detalheQueryOptions = (input: z.infer<typeof DetalheInput>) =>
  queryOptions({
    queryKey: ["dados", "estacionamento-bicicletas", "detalhe", input],
    queryFn: () => fetchEstacionamentoDetalhe({ data: input }),
    staleTime: 5 * 60_000,
  });

/** A URL de exportação com os filtros atuais (o endpoint aplica a mesma semântica). */
export function exportUrl(search: EstacionamentoSearch, format: "csv" | "geojson"): string {
  const params = new URLSearchParams({ formato: format });
  for (const key of ["mun", "bairro", "tipo", "acesso", "capacidade", "cobertura", "gratuito"] as const) {
    const value = search[key];
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return `/api/estacionamento-bicicletas/exportar?${params}`;
}

/** Os filtros de atributo como ParkingQuery, para reuso entre abas. */
export function toParkingQuery(search: EstacionamentoSearch, municipalityId: number, scenario: OfferScenario = "qualquer"): ParkingQuery {
  return parkingQueryFrom(search, municipalityId, scenario);
}

export const RADII_LIST = [25, 50, 100, 150, 200, 300, 500, 1000] as const;
