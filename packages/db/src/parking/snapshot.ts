// Orquestra a extração completa de um município: limite, bairros, estacionamentos,
// destinos, entradas e malha de ruas, com a faixa externa ao redor do município
// (PRD §3.2) para que as análises de proximidade tenham candidatos completos.
//
// A ordem importa: o limite do município vem primeiro e define o bbox expandido
// de todas as outras consultas.

import { RECIFE, bboxOf, expandBbox, fetchOsmGeo, municipalityQuery, neighborhoodsQuery, parkingQuery, destinationsQuery, entrancesQuery, streetsQuery, streetTiles, mergeOsmGeo, type OsmGeoData } from "./osm";
import { toAreaDraft, toDestinationDraft, toEntranceDraft, toParkingDraft, toStreetDraft, relationGeometry, type AreaDraft, type DestinationDraft, type EntranceDraft, type ParkingDraft, type Rejection, type StreetDraft, type PolygonParts } from "./transform";
import type { RawRelation } from "./osm";

export type MunicipalityDraft = {
  relationId: number;
  name: string;
  uf: string;
  geometry: PolygonParts;
  tags: Record<string, string>;
};

export type ParkingSnapshot = {
  /** Data do OSM por trás da extração, como o Overpass informa. */
  timestamp: string | null;
  endpoint: string;
  municipality: MunicipalityDraft;
  municipalityRejections: Rejection[];
  neighborhoods: AreaDraft[];
  neighborhoodRejections: Rejection[];
  parking: ParkingDraft[];
  parkingRejections: Rejection[];
  /** Vias que são membros de relações de estacionamento presentes: representação dupla comprovada. */
  parkingRelationMemberWayIds: Set<number>;
  destinations: DestinationDraft[];
  destinationRejections: Rejection[];
  entrances: EntranceDraft[];
  streets: StreetDraft[];
};

export type FetchSnapshotOptions = { contact?: string; log?: (message: string) => void };

/** A relação do município como rascunho de área: valida nome e admin_level=8. */
function toMunicipalityDraft(relations: RawRelation[], expected: { name: string; uf: string; relationId: number }): { draft: MunicipalityDraft | null; rejections: Rejection[] } {
  const relation = relations.find((r) => r.id === expected.relationId);
  if (!relation) return { draft: null, rejections: [{ osm: `relation/${expected.relationId}`, reason: "relação do município não voltou do Overpass" }] };
  if (relation.tags.admin_level !== "8" || relation.tags.boundary !== "administrative") {
    return { draft: null, rejections: [{ osm: `relation/${expected.relationId}`, reason: `não é um limite administrativo de município (admin_level=${relation.tags.admin_level ?? "?"})` }] };
  }
  const { geometry, rejection } = relationGeometry(relation);
  if (!geometry) return { draft: null, rejections: [rejection!] };
  return {
    draft: { relationId: relation.id, name: relation.tags.name ?? expected.name, uf: expected.uf, geometry, tags: relation.tags },
    rejections: rejection ? [rejection] : [],
  };
}

/**
 * A extração inteira de um município (piloto: Recife). Cada camada é uma consulta
 * separada ao Overpass, com retentativas próprias; a malha de ruas vem em tiles.
 */
export async function fetchParkingSnapshot(options: FetchSnapshotOptions = {}): Promise<ParkingSnapshot> {
  const { contact, log = () => {} } = options;
  const timestamps: string[] = [];
  let endpoint = "";
  const seen = (data: OsmGeoData & { endpoint: string }, label: string) => {
    if (data.timestamp) timestamps.push(data.timestamp);
    endpoint = data.endpoint;
    log(`${label}: ${data.nodes.length + data.ways.length + data.relations.length} elementos (OSM de ${data.timestamp})`);
  };

  // 1. O limite do município, que define o recorte de todo o resto.
  const municipalityData = await fetchOsmGeo(municipalityQuery(RECIFE.relationId), { contact, log });
  seen(municipalityData, "município");
  const municipality = toMunicipalityDraft(municipalityData.relations, RECIFE);
  if (!municipality.draft) throw new Error(`Limite do município inválido: ${municipality.rejections.map((r) => r.reason).join("; ")}`);

  // 2. O bbox do município expandido pela faixa externa (§3.2): o resto é extraído daí.
  const outerPoints = municipality.draft.geometry.outer.coordinates.flat(2).map(([lon, lat]) => ({ lat, lon }));
  const bbox = expandBbox(bboxOf(outerPoints));

  // 3. Bairros dentro da área do município.
  const neighborhoodsData = await fetchOsmGeo(neighborhoodsQuery(RECIFE.relationId), { contact, log });
  seen(neighborhoodsData, "bairros");
  const neighborhoods: AreaDraft[] = [];
  const neighborhoodRejections: Rejection[] = [];
  for (const relation of neighborhoodsData.relations) {
    const { draft, rejection } = toAreaDraft(relation);
    if (draft) neighborhoods.push(draft);
    if (rejection) neighborhoodRejections.push(rejection);
  }

  // 4. Estacionamentos com geometria completa; as vias membro de relações que
  //    também vieram marcadas com amenity=bicycle_parking são duplicidade comprovada.
  const parkingData = await fetchOsmGeo(parkingQuery(bbox), { contact, log });
  seen(parkingData, "estacionamentos");
  const parking: ParkingDraft[] = [];
  const parkingRejections: Rejection[] = [...municipality.rejections];
  const parkingRelationMemberWayIds = new Set<number>();
  for (const relation of parkingData.relations) {
    const { geometry, rejection } = relationGeometry(relation);
    if (rejection) parkingRejections.push(rejection);
    if (geometry) parking.push(toParkingDraft({ ...relation, members: relation.members }));
    for (const member of relation.members) if (member.type === "way") parkingRelationMemberWayIds.add(member.ref);
  }
  for (const way of parkingData.ways) parking.push(toParkingDraft(way));
  for (const node of parkingData.nodes) parking.push(toParkingDraft(node));

  // 5. Destinos urbanos com geometria completa.
  const destinationsData = await fetchOsmGeo(destinationsQuery(bbox), { contact, log });
  seen(destinationsData, "destinos");
  const destinations: DestinationDraft[] = [];
  const destinationRejections: Rejection[] = [];
  for (const relation of destinationsData.relations) {
    const { geometry, rejection } = relationGeometry(relation);
    if (rejection) destinationRejections.push(rejection);
    if (geometry) {
      const draft = toDestinationDraft({ ...relation, members: relation.members });
      if (draft) destinations.push(draft);
    }
  }
  for (const way of destinationsData.ways) {
    const draft = toDestinationDraft(way);
    if (draft) destinations.push(draft);
  }
  for (const node of destinationsData.nodes) {
    const draft = toDestinationDraft(node);
    if (draft) destinations.push(draft);
  }

  // 6. Entradas (nós entrance=* da área de extração).
  const entrancesData = await fetchOsmGeo(entrancesQuery(bbox), { contact, log });
  seen(entrancesData, "entradas");
  const entrances = entrancesData.nodes.map(toEntranceDraft);

  // 7. Malha de ruas em tiles: respostas menores, cada uma com retentativa própria.
  const streetParts: OsmGeoData[] = [];
  for (const [i, tile] of streetTiles(bbox).entries()) {
    const part = await fetchOsmGeo(streetsQuery(tile), { contact, log });
    seen(part, `ruas (tile ${i + 1}/4)`);
    streetParts.push(part);
  }
  const streetsData = mergeOsmGeo(streetParts);
  const streets = streetsData.ways.map(toStreetDraft).filter((s): s is StreetDraft => s !== null);

  return {
    timestamp: timestamps.sort().at(0) ?? null,
    endpoint,
    municipality: municipality.draft,
    municipalityRejections: municipality.rejections,
    neighborhoods,
    neighborhoodRejections,
    parking,
    parkingRejections,
    parkingRelationMemberWayIds,
    destinations,
    destinationRejections,
    entrances,
    streets,
  };
}
