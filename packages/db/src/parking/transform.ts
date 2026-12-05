// Normalização do que veio do Overpass para os rascunhos que a importação grava.
//
// Regras centrais do PRD que vivem aqui:
//  - identidade OSM = tipo + id (um node e um way com o mesmo número são objetos
//    distintos);
//  - capacidade: só número inteiro não negativo é válido; zero explícito é zero;
//    ausência/inválido é desconhecido, e o texto original sempre é preservado;
//  - capacidade de bicicletas de carga nunca soma na capacidade total;
//  - acesso em cinco classes, com valores originais preservados e restrições
//    condicionais impedindo o rótulo de livre incondicional;
//  - geometrias de relações reconstruídas dos membros (área externa menos interna).

import { CAPACITY_BUCKETS } from "./dictionary";
import type { AccessClass, DestinationCategoryKey } from "./dictionary";
import type { GeoPoint, RawNode, RawRelation, RawWay, Ring } from "./osm";
import { assembleRings } from "./osm";

export type PolygonParts = {
  kind: "polygon";
  outer: { type: "MultiPolygon"; coordinates: [number, number][][][] };
  inner: { type: "MultiPolygon"; coordinates: [number, number][][][] } | null;
};
export type DraftGeometry =
  | { kind: "point"; geojson: { type: "Point"; coordinates: [number, number] } }
  | { kind: "line"; geojson: { type: "LineString"; coordinates: [number, number][] } }
  | PolygonParts;

const multiPolygon = (rings: Ring[]) => ({ type: "MultiPolygon" as const, coordinates: rings.map((ring) => [ring]) });

export type Rejection = { osm: string; reason: string };

// ---------------------------------------------------------------------------
// Geometria
// ---------------------------------------------------------------------------

/** Ponto de um nó. */
export const pointGeometry = (lat: number, lon: number): DraftGeometry => ({ kind: "point", geojson: { type: "Point", coordinates: [lon, lat] } });

/**
 * Geometria de uma via: fechada (e sem area=no) é um polígono — a convenção do OSM
 * para amenity=* —; aberta é uma linha.
 */
export function wayGeometry(way: Pick<RawWay, "geometry" | "tags">): DraftGeometry {
  const coords = way.geometry.map((p) => [p.lon, p.lat] as [number, number]);
  const closed = coords.length > 3 && coords[0]!.join() === coords.at(-1)!.join();
  if (closed && way.tags.area !== "no") return { kind: "polygon", outer: multiPolygon([coords]), inner: null };
  return { kind: "line", geojson: { type: "LineString", coordinates: coords } };
}

/**
 * Geometria de uma relação: costura os anéis dos membros e separa os internos
 * (buracos) dos externos. Restos que não fecham anel são devolvidos como rejeição.
 */
export function relationGeometry(relation: RawRelation): { geometry: PolygonParts | null; rejection: Rejection | null } {
  const { outer, inner, leftovers } = assembleRings(relation.members);
  if (outer.length === 0) {
    return { geometry: null, rejection: { osm: `relation/${relation.id}`, reason: "sem anel externo fechado nos membros" } };
  }
  return {
    geometry: { kind: "polygon", outer: multiPolygon(outer), inner: inner.length ? multiPolygon(inner) : null },
    rejection: leftovers.length ? { osm: `relation/${relation.id}`, reason: `${leftovers.length} via(s) de membro sem anel fechado` } : null,
  };
}

// ---------------------------------------------------------------------------
// Atributos de estacionamento
// ---------------------------------------------------------------------------

const text = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

// "20" vira 20; "0" é zero mesmo; "10;5" ou "muitas" ficam sem número (o texto
// original continua em `capacityRaw` e em `tags`). Vagas de bicicleta, não suportes.
const count = (v: string | undefined) => (v && /^\d{1,5}$/.test(v.trim()) ? Number(v.trim()) : null);

/** Restrição condicional relevante para o acesso (PRD §4.3). */
function relevantConditional(tags: Record<string, string>): boolean {
  return Boolean((tags["access:conditional"] ?? "").trim() || (tags["bicycle:conditional"] ?? "").trim());
}

const CONDITIONED_ACCESS = ["customers", "members", "permit", "destination", "delivery"] as const;

/**
 * Classificação de acesso em cinco classes. A ausência de tag é "não informado" —
 * nunca vira acesso livre; valores não reconhecidos ficam em "outro", preservados.
 */
export function accessClass(tags: Record<string, string>): AccessClass {
  const access = text(tags.access)?.toLowerCase();
  const conditional = relevantConditional(tags);
  if (!access) return conditional ? "outro" : "nao_informado";
  if (access === "yes" || access === "permissive") return conditional ? "condicionado" : "livre";
  if ((CONDITIONED_ACCESS as readonly string[]).includes(access) || conditional) return "condicionado";
  if (access === "private" || access === "no") return "restrito";
  return "outro";
}

export type ParkingDraft = {
  osmType: "node" | "way" | "relation";
  osmId: number;
  osmVersion: number | null;
  osmTimestamp: string | null;
  name: string | null;
  parkingType: string | null;
  capacity: number | null;
  capacityRaw: string | null;
  access: string | null;
  accessClass: AccessClass;
  covered: string | null;
  indoor: string | null;
  fee: string | null;
  lit: string | null;
  surveillance: string | null;
  operator: string | null;
  operatorType: string | null;
  ownership: string | null;
  openingHours: string | null;
  maxstay: string | null;
  cargoBike: string | null;
  cargoCapacity: number | null;
  geometry: DraftGeometry;
  tags: Record<string, string>;
};

export function toParkingDraft(el: RawNode | RawWay | RawRelation): ParkingDraft {
  const tags = el.tags;
  const geometry =
    el.type === "node" ? pointGeometry(el.lat, el.lon) : el.type === "way" ? wayGeometry(el) : (relationGeometry(el).geometry ?? pointGeometry(NaN, NaN));
  return {
    osmType: el.type,
    osmId: el.id,
    osmVersion: el.version ?? null,
    osmTimestamp: el.timestamp ?? null,
    name: text(tags.name),
    parkingType: text(tags.bicycle_parking),
    capacity: count(tags.capacity),
    capacityRaw: text(tags.capacity),
    access: text(tags.access),
    accessClass: accessClass(tags),
    covered: text(tags.covered),
    indoor: text(tags.indoor),
    fee: text(tags.fee),
    lit: text(tags.lit),
    surveillance: text(tags.surveillance),
    operator: text(tags.operator),
    operatorType: text(tags["operator:type"]),
    ownership: text(tags.ownership),
    openingHours: text(tags.opening_hours),
    maxstay: text(tags.maxstay),
    cargoBike: text(tags.cargo_bike),
    cargoCapacity: count(tags["capacity:cargo_bike"]),
    geometry,
    tags,
  };
}

// ---------------------------------------------------------------------------
// Bairros e município
// ---------------------------------------------------------------------------

export type AreaDraft = {
  osmType: "relation";
  osmId: number;
  name: string;
  adminLevel: number | null;
  geometry: PolygonParts;
  tags: Record<string, string>;
};

/** Uma relação de limite administrativo como bairro: exige nome e anel fechado. */
export function toAreaDraft(relation: RawRelation): { draft: AreaDraft | null; rejection: Rejection | null } {
  const name = text(relation.tags.name) ?? text(relation.tags["name:pt"]);
  const { geometry, rejection } = relationGeometry(relation);
  if (!name || !geometry) return { draft: null, rejection: rejection ?? { osm: `relation/${relation.id}`, reason: "sem nome ou sem geometria utilizável" } };
  return {
    draft: {
      osmType: "relation",
      osmId: relation.id,
      name,
      adminLevel: relation.tags.admin_level ? Number(relation.tags.admin_level) : null,
      geometry,
      tags: relation.tags,
    },
    rejection,
  };
}

// ---------------------------------------------------------------------------
// Malha de ruas
// ---------------------------------------------------------------------------

export type StreetDraft = {
  osmId: number;
  name: string | null;
  highwayClass: string;
  serviceType: string | null;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  tags: Record<string, string>;
};

const STREET_CLASSES = new Set([
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
  "service",
]);
const STREET_SERVICE_EXCLUDED = new Set(["parking_aisle", "driveway"]);
const STREET_ACCESS_EXCLUDED = new Set(["no", "private"]);

/**
 * Um eixo da malha analítica (PRD §6.5), ou null quando a via fica fora do recorte:
 * classe fora da lista, service de estacionamento/entrada de lote, acesso
 * privado/proibido ou área (praça mapeada como pedestrian com area=yes).
 */
export function toStreetDraft(way: RawWay): StreetDraft | null {
  const highwayClass = way.tags.highway ?? "";
  if (!STREET_CLASSES.has(highwayClass)) return null;
  if (highwayClass === "service") {
    const service = way.tags.service ? way.tags.service.trim() : null;
    if (service && STREET_SERVICE_EXCLUDED.has(service)) return null;
  }
  const access = way.tags.access?.trim().toLowerCase();
  if (access && STREET_ACCESS_EXCLUDED.has(access)) return null;
  if (way.tags.area === "yes") return null;
  const coords = way.geometry.map((p) => [p.lon, p.lat] as [number, number]);
  if (coords.length < 2) return null;
  return { osmId: way.id, name: text(way.tags.name), highwayClass, serviceType: text(way.tags.service), geometry: { type: "LineString", coordinates: coords }, tags: way.tags };
}

// ---------------------------------------------------------------------------
// Destinos urbanos
// ---------------------------------------------------------------------------

export type DestinationDraft = {
  osmType: "node" | "way" | "relation";
  osmId: number;
  name: string | null;
  categories: DestinationCategoryKey[];
  geometry: DraftGeometry;
  tags: Record<string, string>;
};

/** As categorias de um destino, do dicionário do PRD §5.1 (um destino pode ter mais de uma). */
export function destinationCategories(tags: Record<string, string>): DestinationCategoryKey[] {
  const categories: DestinationCategoryKey[] = [];
  const add = (key: DestinationCategoryKey) => {
    if (!categories.includes(key)) categories.push(key);
  };
  const amenity = tags.amenity;
  const shop = tags.shop;
  switch (amenity) {
    case "school": add("escolas"); break;
    case "kindergarten":
    case "childcare": add("creches"); break;
    case "university":
    case "college": add("ensino_superior"); break;
    case "hospital": add("hospitais"); break;
    case "clinic":
    case "doctors": add("clinicas"); break;
    case "pharmacy": add("farmacias"); break;
    case "marketplace": add("mercados"); break;
    case "bank": add("bancos"); break;
    case "bus_station": add("terminais_onibus"); break;
    case "library": add("bibliotecas"); break;
  }
  if (tags.healthcare === "hospital") add("hospitais");
  if (tags.healthcare === "clinic" || tags.healthcare === "doctor") add("clinicas");
  if (shop && shop !== "no" && shop !== "vacant") {
    add("comercio");
    if (shop === "supermarket") add("supermercados");
  }
  if (tags.office === "government") add("governo");
  if (tags.place === "square") add("pracas");
  if (tags.leisure === "park") add("parques");
  if (tags.leisure === "sports_centre") add("esportes");
  if (tags.railway === "station" || tags.railway === "halt") add("metro_trem");
  // Outras estações: public_transport=station quando não já em categoria anterior.
  if (tags.public_transport === "station" && !tags.railway && amenity !== "bus_station") add("estacoes");
  if (tags.tourism === "museum") add("museus");
  return categories;
}

export function toDestinationDraft(el: RawNode | RawWay | RawRelation): DestinationDraft | null {
  const categories = destinationCategories(el.tags);
  if (categories.length === 0) return null;
  const geometry = el.type === "node" ? pointGeometry(el.lat, el.lon) : el.type === "way" ? wayGeometry(el) : (relationGeometry(el).geometry ?? pointGeometry(NaN, NaN));
  return { osmType: el.type, osmId: el.id, name: text(el.tags.name), categories, geometry, tags: el.tags };
}

// ---------------------------------------------------------------------------
// Entradas
// ---------------------------------------------------------------------------

export type EntranceDraft = { osmId: number; access: string | null; lat: number; lon: number };

/** Uma entrada é elegível a menos que o próprio nó diga access=no/private. */
export function toEntranceDraft(node: RawNode): EntranceDraft {
  const access = text(node.tags.access);
  return { osmId: node.id, access, lat: node.lat, lon: node.lon };
}

export const entranceEligible = (entrance: { access: string | null }) => entrance.access?.toLowerCase() !== "no" && entrance.access?.toLowerCase() !== "private";

// ---------------------------------------------------------------------------
// Faixas de capacidade (distribuição e filtros)
// ---------------------------------------------------------------------------

export function capacityBucketKey(capacity: number | null): string {
  if (capacity === null) return "nao_informada";
  const bucket = CAPACITY_BUCKETS.find((b) => b.min !== null && b.max !== null && capacity >= b.min && capacity <= b.max);
  return bucket?.key ?? "50+";
}
