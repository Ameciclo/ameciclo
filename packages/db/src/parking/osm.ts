// Extração do OpenStreetMap para o Observatório de Paraciclos e Bicicletários,
// pela API Overpass (o padrão já usado pelo coletor de ciclovias).
//
// Diferente das camadas do CicloDados (que pedem `out center`), aqui cada consulta
// pede a geometria completa (`out geom`), com metadados (`meta`) quando a versão e a
// data de edição importam. Relações vêm com os membros e a geometria de cada um:
// os anéis são reconstruídos aqui em TypeScript (PRD §3.1: não usar o centróide
// da API como geometria de polígonos).
//
// Toda a extração usa uma faixa externa de EXTRACTION_BUFFER_M ao redor do
// município, para que as análises de proximidade tenham candidatos completos
// até o maior raio (1.000 m), e é julgada pela data do OSM que o Overpass
// informa (osm3s.timestamp_osm_base).

import { EXTRACTION_BUFFER_M } from "./dictionary";
import { OVERPASS_ENDPOINTS, OVERPASS_PRIMARY } from "../cycling/osm";

// ---------------------------------------------------------------------------
// Município piloto: o limite é configurado por relação e ID (PRD §3.1), o que
// permite trocar/estender sem depender de busca por nome. A importação valida
// que a relação trouxe mesmo o município esperado.
// ---------------------------------------------------------------------------
export const RECIFE_RELATION_ID = 303585;
export const RECIFE = { name: "Recife", uf: "PE", relationId: RECIFE_RELATION_ID } as const;

// Bairros do Recife: no OSM, os bairros são relações boundary com admin_level=10
// (validado na primeira extração; não é um admin_level universal — PRD §3.2).
export const NEIGHBORHOOD_ADMIN_LEVEL = 10;

const MAX_SIZE = 134_217_728; // 128 MiB, como nas consultas de ciclovias.
const DAY = 86_400_000;
const MIRROR_TIMEOUT_MS = 45_000;

// Graus de folga ao redor do bbox do município: 1,5 × a faixa externa garante que
// o bbox expandido contém o município com a faixa em toda a volta.
const MARGIN_DEG = (EXTRACTION_BUFFER_M / 111_320) * 1.5;

export type Bbox = readonly [south: number, west: number, north: number, east: number];

export function expandBbox(bbox: Bbox, marginDeg = MARGIN_DEG): Bbox {
  return [bbox[0] - marginDeg, bbox[1] - marginDeg, bbox[2] + marginDeg, bbox[3] + marginDeg];
}

export function bboxOf(points: readonly { lat: number; lon: number }[]): Bbox {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of points) {
    south = Math.min(south, p.lat);
    west = Math.min(west, p.lon);
    north = Math.max(north, p.lat);
    east = Math.max(east, p.lon);
  }
  return [south, west, north, east];
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

/** O polígono do município, com todos os membros e suas geometrias. */
export function municipalityQuery(relationId: number): string {
  return `[out:json][timeout:120][maxsize:${MAX_SIZE}];
rel(id:${relationId});
out geom meta;`;
}

/** Relações de bairro dentro da área do município (via map_to_area da relação). */
export function neighborhoodsQuery(relationId: number): string {
  return `[out:json][timeout:180][maxsize:${MAX_SIZE}];
rel(id:${relationId}); map_to_area -> .r;
rel["boundary"="administrative"]["admin_level"="${NEIGHBORHOOD_ADMIN_LEVEL}"](area.r);
out geom;`;
}

/** Estacionamentos de bicicleta (nodes, ways e relations) com geometria completa e metadados. */
export function parkingQuery(bbox: Bbox): string {
  return `[out:json][timeout:180][maxsize:${MAX_SIZE}][bbox:${bbox.join(",")}];
(
  node["amenity"="bicycle_parking"];
  way["amenity"="bicycle_parking"];
  relation["amenity"="bicycle_parking"];
);
out geom meta;`;
}

/**
 * Destinos urbanos (PRD §5.1) com geometria completa. Um elemento pode responder a
 * mais de um seletor: a deduplicação por identidade OSM acontece no parser e as
 * categorias são atribuídas na transformação.
 */
export function destinationsQuery(bbox: Bbox): string {
  const selectors = [
    'nwr["amenity"="school"]',
    'nwr["amenity"="kindergarten"]',
    'nwr["amenity"="childcare"]',
    'nwr["amenity"="university"]',
    'nwr["amenity"="college"]',
    'nwr["amenity"="hospital"]',
    'nwr["healthcare"="hospital"]',
    'nwr["amenity"="clinic"]',
    'nwr["amenity"="doctors"]',
    'nwr["healthcare"="clinic"]',
    'nwr["healthcare"="doctor"]',
    'nwr["amenity"="pharmacy"]',
    'nwr["amenity"="marketplace"]',
    'nwr["shop"="supermarket"]',
    'nwr["shop"]["shop"!~"^(no|vacant)$"]',
    'nwr["amenity"="bank"]',
    'nwr["office"="government"]',
    'nwr["place"="square"]',
    'nwr["leisure"="park"]',
    'nwr["railway"="station"]',
    'nwr["railway"="halt"]',
    'nwr["public_transport"="station"]',
    'nwr["amenity"="bus_station"]',
    'nwr["amenity"="library"]',
    'nwr["tourism"="museum"]',
    'nwr["leisure"="sports_centre"]',
  ];
  return `[out:json][timeout:240][maxsize:${MAX_SIZE}][bbox:${bbox.join(",")}];
(
${selectors.map((s) => `  ${s};`).join("\n")}
);
out geom;`;
}

/** Entradas (entrance=*) da área: nós que podem estar dentro de um destino poligonal. */
export function entrancesQuery(bbox: Bbox): string {
  return `[out:json][timeout:180][maxsize:${MAX_SIZE}][bbox:${bbox.join(",")}];
node["entrance"];
out;`;
}

/**
 * Malha de ruas (PRD §6.5): apenas valores exatos de highway, um seletor por valor,
 * porque casamento exato usa o índice do Overpass (o coletor de ciclovias faz o
 * mesmo). service vem inteiro; as exclusões são aplicadas na transformação.
 */
export function streetsQuery(bbox: Bbox): string {
  const classes = [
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
  ];
  return `[out:json][timeout:240][maxsize:${MAX_SIZE}][bbox:${bbox.join(",")}];
(
${classes.map((c) => `  way["highway"="${c}"];`).join("\n")}
);
out geom;`;
}

/** A malha de ruas em tiles (2×2): respostas menores, uma falha repete só um pedaço. */
export function streetTiles(bbox: Bbox): Bbox[] {
  const [south, west, north, east] = bbox;
  const latStep = (north - south) / 2;
  const lonStep = (east - west) / 2;
  const tiles: Bbox[] = [];
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 2; column++) {
      tiles.push([south + latStep * row, west + lonStep * column, south + latStep * (row + 1), west + lonStep * (column + 1)]);
    }
  }
  return tiles;
}

// ---------------------------------------------------------------------------
// Resposta do Overpass com geometria
// ---------------------------------------------------------------------------

export type GeoPoint = { lat: number; lon: number };
export type Ring = [lon: number, lat: number][];

export type RawNode = { type: "node"; id: number; lat: number; lon: number; version?: number; timestamp?: string; tags: Record<string, string> };
export type RawWay = { type: "way"; id: number; version?: number; timestamp?: string; tags: Record<string, string>; geometry: GeoPoint[] };
export type RawRelation = {
  type: "relation";
  id: number;
  version?: number;
  timestamp?: string;
  tags: Record<string, string>;
  members: { type: string; ref: number; role: string; geometry?: GeoPoint[] }[];
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const parseTags = (v: unknown): Record<string, string> => {
  const tags: Record<string, string> = {};
  if (isObject(v)) for (const [k, val] of Object.entries(v)) if (typeof val === "string") tags[k] = val;
  return tags;
};

export type OsmGeoData = {
  /** Quando o OSM por trás da resposta foi atualizado, como o Overpass informa. */
  timestamp: string | null;
  nodes: RawNode[];
  ways: RawWay[];
  relations: RawRelation[];
};

/** Lê uma resposta `out geom [meta]`: nós com posição, vias e relações com geometria. */
export function parseOsmGeo(json: unknown): OsmGeoData {
  if (!isObject(json) || !Array.isArray(json.elements)) throw new Error("Resposta do Overpass sem `elements`");
  // O Overpass responde 200 com um `remark` quando faltou tempo ou memória: os
  // elementos vêm incompletos, e uma extração parcial não serve de retrato.
  if (typeof json.remark === "string" && json.remark.trim()) throw new Error(`Overpass: ${json.remark}`);

  const data: OsmGeoData = { timestamp: null, nodes: [], ways: [], relations: [] };
  if (isObject(json.osm3s) && typeof json.osm3s.timestamp_osm_base === "string") {
    data.timestamp = json.osm3s.timestamp_osm_base;
  }

  for (const el of json.elements) {
    if (!isObject(el) || !finite(el.id) || typeof el.type !== "string") continue;
    if (el.type === "node" && finite(el.lat) && finite(el.lon)) {
      data.nodes.push({ type: "node", id: el.id, lat: el.lat, lon: el.lon, version: finite(el.version) ? el.version : undefined, timestamp: typeof el.timestamp === "string" ? el.timestamp : undefined, tags: parseTags(el.tags) });
      continue;
    }
    if (el.type === "way" && Array.isArray(el.geometry)) {
      const geometry = el.geometry.filter((p): p is GeoPoint => isObject(p) && finite(p.lat) && finite(p.lon));
      if (geometry.length >= 2) data.ways.push({ type: "way", id: el.id, version: finite(el.version) ? el.version : undefined, timestamp: typeof el.timestamp === "string" ? el.timestamp : undefined, tags: parseTags(el.tags), geometry });
      continue;
    }
    if (el.type === "relation" && Array.isArray(el.members)) {
      const members = el.members
        .filter(isObject)
        .map((m) => ({ type: typeof m.type === "string" ? m.type : "", ref: finite(m.ref) ? m.ref : 0, role: typeof m.role === "string" ? m.role : "", geometry: Array.isArray(m.geometry) ? m.geometry.filter((p): p is GeoPoint => isObject(p) && finite(p.lat) && finite(p.lon)) : undefined }));
      data.relations.push({ type: "relation", id: el.id, version: finite(el.version) ? el.version : undefined, timestamp: typeof el.timestamp === "string" ? el.timestamp : undefined, tags: parseTags(el.tags), members });
    }
  }
  return data;
}

/**
 * Monta os anéis de uma relação: costura as vias membro pela ponta compartilhada
 * (invertendo quando preciso), separando externos e internos por papel.
 * Restos que não fecham um anel são devolvidos para o relatório da importação.
 */
export function assembleRings(
  members: { type: string; role: string; geometry?: GeoPoint[] }[],
): { outer: Ring[]; inner: Ring[]; leftovers: Ring[] } {
  const byRole = (role: string) =>
    members.filter((m) => m.type === "way" && m.geometry && m.geometry.length >= 2 && (m.role === role || (role === "outer" && m.role === "")));

  const stitch = (pieces: Ring[]): { rings: Ring[]; leftovers: Ring[] } => {
    const remaining = [...pieces];
    const rings: Ring[] = [];
    const leftovers: Ring[] = [];
    while (remaining.length) {
      let ring = remaining.shift()!;
      let open = true;
      while (open) {
        if (samePoint(ring[0]!, ring[ring.length - 1]!)) {
          rings.push(ring);
          open = false;
          break;
        }
        const tail = ring[ring.length - 1]!;
        const head = ring[0]!;
        const index = remaining.findIndex((p) => samePoint(p[0]!, tail) || samePoint(p[p.length - 1]!, tail) || samePoint(p[0]!, head) || samePoint(p[p.length - 1]!, head));
        if (index === -1) {
          leftovers.push(ring);
          open = false;
          continue;
        }
        const piece = remaining.splice(index, 1)[0]!;
        if (samePoint(piece[0]!, tail)) ring = [...ring, ...piece.slice(1)];
        else if (samePoint(piece[piece.length - 1]!, tail)) ring = [...ring, ...[...piece].reverse().slice(1)];
        else if (samePoint(piece[piece.length - 1]!, head)) ring = [...piece.slice(0, -1), ...ring];
        else ring = [...[...piece].reverse().slice(0, -1), ...ring];
      }
    }
    return { rings, leftovers };
  };

  const toRings = (ms: { geometry?: GeoPoint[] }[]) => ms.map((m) => m.geometry!.map((p) => [p.lon, p.lat] as [number, number]));
  const outer = stitch(toRings(byRole("outer")));
  const inner = stitch(toRings(byRole("inner")));
  return { outer: outer.rings, inner: inner.rings, leftovers: [...outer.leftovers, ...inner.leftovers] };
}

const samePoint = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];

// ---------------------------------------------------------------------------
// Consulta ao Overpass
// ---------------------------------------------------------------------------

export type FetchParkingOptions = {
  timeoutMs?: number;
  /** Respostas com OSM mais velho que isto são recusadas (como no coletor de ciclovias). */
  maxAgeMs?: number;
  contact?: string;
  log?: (message: string) => void;
  now?: () => number;
};

const USER_AGENT = "ameciclo-paraciclos/1.0 (+https://ameciclo.org; observatório de estacionamento de bicicletas)";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchOsmGeo(query: string, options: FetchParkingOptions = {}): Promise<OsmGeoData & { endpoint: string }> {
  const { timeoutMs = 260_000, maxAgeMs = 3 * DAY, contact, log = () => {}, now = Date.now } = options;
  const errors: string[] = [];
  for (const endpoint of OVERPASS_ENDPOINTS) {
    // O espelho responde rápido ou não responde: esperar demais só atrasa o servidor principal.
    const limit = endpoint === OVERPASS_PRIMARY ? timeoutMs : Math.min(timeoutMs, MIRROR_TIMEOUT_MS);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", ...(contact ? { From: contact } : {}) },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(limit),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = parseOsmGeo(await response.json());
        if (!data.timestamp) throw new Error("Overpass não informou a data do OSM");
        const age = now() - Date.parse(data.timestamp);
        if (!(age <= maxAgeMs)) throw new Error(`dado do OSM de ${data.timestamp}, velho demais (limite ${Math.round(maxAgeMs / DAY)} dias)`);
        log(`${endpoint}: OSM de ${data.timestamp} (${data.nodes.length + data.ways.length + data.relations.length} elementos)`);
        return { ...data, endpoint };
      } catch (error) {
        const message = `${endpoint} (tentativa ${attempt}): ${error instanceof Error ? error.message : String(error)}`;
        errors.push(message);
        log(message);
        // Dado velho não fica fresco por tentar de novo: passa para a próxima instância.
        if (error instanceof Error && error.message.includes("velho demais")) break;
        if (attempt < 2) await sleep(attempt * 5_000);
      }
    }
  }
  throw new Error(`Overpass não respondeu:\n${errors.join("\n")}`);
}

/** Une respostas da mesma extração: cada elemento uma vez (pela identidade OSM). */
export function mergeOsmGeo(parts: readonly OsmGeoData[]): OsmGeoData {
  const nodes = new Map<string, RawNode>();
  const ways = new Map<string, RawWay>();
  const relations = new Map<string, RawRelation>();
  for (const part of parts) {
    for (const node of part.nodes) nodes.set(`node/${node.id}`, node);
    for (const way of part.ways) ways.set(`way/${way.id}`, way);
    for (const relation of part.relations) relations.set(`relation/${relation.id}`, relation);
  }
  const timestamp = parts.map((p) => p.timestamp).filter((t): t is string => t !== null).sort().at(0) ?? null;
  return { timestamp, nodes: [...nodes.values()], ways: [...ways.values()], relations: [...relations.values()] };
}
