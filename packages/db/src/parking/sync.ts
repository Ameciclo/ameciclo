// Grava o retrato de um município extraído do OpenStreetMap: uma transação que
// substitui todas as camadas do observatório (PRD §7). Se qualquer coisa falhar,
// o retrato anterior continua de pé; o retrato novo só aparece completo.
//
// Depois de gravar as geometrias originais, o mesmo passo calcula em SQL os
// derivados de análise: ponto representativo (por tipo de geometria), projeção
// métrica (SIRGAS 2000 / UTM 25S no piloto), atribuição territorial com desempate
// determinístico, distância ao limite da área de extração garantida (para censurar
// KNN e proximidades na fronteira), comprimentos recortados e trechos por bairro.
//
// Respostas do Overpass silenciosamente incompletas não chegam até aqui: o script
// de importação recusa contagens abaixo do chão de sanity antes de abrir a
// transação, e este módulo também valida o mínimo.

import { eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { Db } from "../index";
import { bicycleParking, parkingDestination, parkingDestinationEntrance, parkingMunicipality, parkingNeighborhood, parkingStreetClip, parkingStreetSegment, parkingSyncRun } from "../schema";
import { EXTRACTION_BUFFER_M, METHODOLOGY_VERSION } from "./dictionary";
import type { ParkingSnapshot } from "./snapshot";
import type { DraftGeometry, EntranceDraft, ParkingDraft, Rejection, StreetDraft } from "./transform";
import { entranceEligible } from "./transform";

const BATCH = 500;

// Chãos de sanity (PRD §7): uma extração muito menor que isto é consulta que
// falhou em silêncio, não a cidade inteira. O piloto (Recife) tem ordens de
// grandeza acima: centenas de estacionamentos, dezenas de milhares de eixos.
export const MIN_PARKING = 30;
export const MIN_STREETS = 2000;
export const MIN_NEIGHBORHOODS = 10;
export const MIN_DESTINATIONS = 100;

export type SyncParkingSummary = {
  runId: number;
  municipalityId: number;
  osmTimestamp: string | null;
  report: {
    parking: { total: number; inMunicipality: number; withCapacity: number; knownSpaces: number; byAccessClass: Record<string, number> };
    provenDuplicateWays: number;
    neighborhoods: { total: number; insideMunicipality: number; coveragePercent: number | null; overlaps: number; withoutParking: number };
    streets: { total: number; kmInMunicipality: number };
    destinations: { total: number; inMunicipality: number; byEntranceMethod: Record<string, number> };
    entrances: { extracted: number; associated: number };
    rejections: Rejection[];
    possibleDuplicates: number;
  };
};

function* chunks<T>(items: T[]) {
  for (let i = 0; i < items.length; i += BATCH) yield items.slice(i, i + BATCH);
}

// ---------------------------------------------------------------------------
// Geometria como SQL: a expressão da geometria original (4326) e, derivada dela,
// o ponto representativo (PRD §4.2: o ponto do nó, o meio do comprimento da linha,
// um ponto da superfície do polígono).
// ---------------------------------------------------------------------------

function originalGeometrySql(geometry: DraftGeometry): SQL {
  if (geometry.kind === "point") return sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry.geojson)}), 4326)`;
  if (geometry.kind === "line") return sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry.geojson)}), 4326)`;
  const outer = sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry.outer)}), 4326)`;
  if (geometry.inner) {
    const inner = sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry.inner)}), 4326)`;
    return sql`ST_MakeValid(ST_Difference(${outer}, ${inner}))`;
  }
  return sql`ST_MakeValid(${outer})`;
}

function representativePointSql(geometry: DraftGeometry): SQL {
  const geom = originalGeometrySql(geometry);
  switch (geometry.kind) {
    case "point":
      return geom;
    case "line":
      return sql`ST_LineInterpolatePoint(${geom}, 0.5)`;
    case "polygon":
      return sql`ST_PointOnSurface(${geom})`;
  }
}

const pointM = (point: SQL) => sql`ST_Transform(${point}, 31985)`;

const geometrySqlOfPolygonParts = originalGeometrySql;

// ---------------------------------------------------------------------------
// A importação
// ---------------------------------------------------------------------------

export async function syncParking(
  db: Db,
  snapshot: ParkingSnapshot,
  options: { triggeredBy: string; dryRun?: boolean; minCounts?: { parking?: number; streets?: number; neighborhoods?: number; destinations?: number } },
): Promise<SyncParkingSummary> {
  const { triggeredBy, dryRun } = options;
  const min = {
    parking: options.minCounts?.parking ?? MIN_PARKING,
    streets: options.minCounts?.streets ?? MIN_STREETS,
    neighborhoods: options.minCounts?.neighborhoods ?? MIN_NEIGHBORHOODS,
    destinations: options.minCounts?.destinations ?? MIN_DESTINATIONS,
  };

  // Chão de sanity antes de abrir a transação: contagens absurdamente baixas
  // indicam resposta parcial do Overpass, e um retrato parcial não é retrato.
  if (snapshot.parking.length < min.parking) {
    throw new Error(`${snapshot.parking.length} estacionamentos é pouco demais (chão ${min.parking}): resposta incompleta, nada foi gravado.`);
  }
  if (snapshot.streets.length < min.streets) {
    throw new Error(`${snapshot.streets.length} eixos de rua é pouco demais (chão ${min.streets}): resposta incompleta, nada foi gravado.`);
  }
  if (snapshot.neighborhoods.length < min.neighborhoods) {
    throw new Error(`${snapshot.neighborhoods.length} bairros é pouco demais (chão ${min.neighborhoods}): resposta incompleta, nada foi gravado.`);
  }
  if (snapshot.destinations.length < min.destinations) {
    throw new Error(`${snapshot.destinations.length} destinos é pouco demais (chão ${min.destinations}): resposta incompleta, nada foi gravado.`);
  }

  // Duplicidade comprovada (PRD §4.2): via membro de uma relação de estacionamento
  // que também veio marcada com amenity=bicycle_parking é a mesma instalação.
  const memberWays = snapshot.parkingRelationMemberWayIds;
  const parking = snapshot.parking.filter((p) => !(p.osmType === "way" && memberWays.has(p.osmId)));
  const provenDuplicateWays = snapshot.parking.length - parking.length;

  const summary = await db.transaction(async (tx) => {
    const [run] = await tx
      .insert(parkingSyncRun)
      .values({
        municipality: snapshot.municipality.name,
        status: "running",
        source: `overpass (${snapshot.endpoint}), OSM de ${snapshot.timestamp ?? "data desconhecida"}`,
        sourceAsOf: snapshot.timestamp ? new Date(snapshot.timestamp) : null,
        methodologyVersion: METHODOLOGY_VERSION,
        bufferM: EXTRACTION_BUFFER_M,
        triggeredBy,
      })
      .returning({ id: parkingSyncRun.id });
    if (!run) throw new Error("parking_sync_run não criou linha");

    // O retrato anterior sai inteiro: a ordem respeita as chaves estrangeiras
    // (estacionamentos e destinos referenciam bairros; trechos têm recortes).
    await tx.delete(bicycleParking);
    await tx.delete(parkingDestination);
    await tx.delete(parkingStreetSegment);
    await tx.delete(parkingNeighborhood);
    await tx.delete(parkingMunicipality);

    // Município: o limite com geometria métrica e a área em km².
    const municipalityGeom = geometrySqlOfPolygonParts(snapshot.municipality.geometry);
    await tx.insert(parkingMunicipality).values({
      osmRelationId: snapshot.municipality.relationId,
      name: snapshot.municipality.name,
      uf: snapshot.municipality.uf,
      sridMetric: 31985,
      geom: municipalityGeom,
      geomM: pointM(sql`ST_MakeValid(${geometrySqlOfPolygonParts(snapshot.municipality.geometry)})`),
      areaKm2: sql`ST_Area(${pointM(sql`ST_MakeValid(${geometrySqlOfPolygonParts(snapshot.municipality.geometry)})`)}) / 1000000`,
    });
    const [{ mid }] = (await tx.execute<{ mid: number }>(sql`SELECT id::int AS mid FROM parking_municipality`)).rows;

    // Bairros: polígonos validados dentro do município (o que cair fora fica fora
    // e entra no relatório, PRD §3.2: não fabricar bairro).
    for (const batch of chunks(snapshot.neighborhoods)) {
      await tx.insert(parkingNeighborhood).values(
        batch.map((n) => {
          const geom = sql`ST_MakeValid(${geometrySqlOfPolygonParts(n.geometry)})`;
          return {
            municipalityId: sql`(SELECT id FROM parking_municipality)`,
            osmType: n.osmType,
            osmId: n.osmId,
            name: n.name,
            adminLevel: n.adminLevel,
            geom,
            geomM: sql`ST_Transform(${geom}, 31985)`,
            areaKm2: sql`ST_Area(ST_Transform(${geom}, 31985)) / 1000000`,
            tags: n.tags,
          };
        }),
      );
    }
    const outsideNeighborhoods = await tx.execute<{ name: string }>(sql`
      DELETE FROM parking_neighborhood n
      WHERE NOT ST_Covers((SELECT geom_m FROM parking_municipality), ST_PointOnSurface(n.geom_m))
      RETURNING n.name`);

    // Estacionamentos: identidade OSM, atributos normalizados, geometria original
    // e ponto representativo (com projeção métrica). O território vem depois, em
    // um UPDATE único, porque depende do município e dos bairros já gravados.
    for (const batch of chunks(parking)) {
      await tx.insert(bicycleParking).values(
        batch.map((p: ParkingDraft) => {
          const geom = originalGeometrySql(p.geometry);
          const rep = representativePointSql(p.geometry);
          return {
            runId: run.id,
            osmType: p.osmType,
            osmId: p.osmId,
            osmVersion: p.osmVersion,
            osmTimestamp: p.osmTimestamp ? new Date(p.osmTimestamp) : null,
            name: p.name,
            parkingType: p.parkingType,
            capacity: p.capacity,
            capacityRaw: p.capacityRaw,
            access: p.access,
            accessClass: p.accessClass,
            covered: p.covered,
            indoor: p.indoor,
            fee: p.fee,
            lit: p.lit,
            surveillance: p.surveillance,
            operator: p.operator,
            operatorType: p.operatorType,
            ownership: p.ownership,
            openingHours: p.openingHours,
            maxstay: p.maxstay,
            cargoBike: p.cargoBike,
            cargoCapacity: p.cargoCapacity,
            geomKind: p.geometry.kind,
            geom,
            geomM: pointM(sql`${originalGeometrySql(p.geometry)}`),
            pointRep: rep,
            pointM: pointM(sql`${representativePointSql(p.geometry)}`),
            inMunicipality: false,
            distanceToEdgeM: 0,
            tags: p.tags,
          };
        }),
      );
    }
    await tx.execute(sql`
      UPDATE bicycle_parking p SET in_municipality = ST_Covers(m.geom, p.point_rep)
      FROM parking_municipality m`);
    await tx.execute(sql`
      WITH zona AS MATERIALIZED (SELECT ST_Buffer(geom_m, ${EXTRACTION_BUFFER_M}) AS buffer FROM parking_municipality)
      UPDATE bicycle_parking p SET distance_to_edge_m = ST_Distance(p.point_m, ST_Boundary(zona.buffer))
      FROM zona`);
    await tx.execute(sql`
      UPDATE bicycle_parking p SET
        neighborhood_id = (
          SELECT n.id FROM parking_neighborhood n
          WHERE n.geom && p.point_rep AND ST_Covers(n.geom, p.point_rep)
          ORDER BY ST_Area(n.geom_m), n.id LIMIT 1),
        neighborhood_conflict = (
          SELECT count(*) > 1 FROM parking_neighborhood n
          WHERE n.geom && p.point_rep AND ST_Covers(n.geom, p.point_rep))`);

    // Destinos: mesma estrutura, com as categorias do dicionário.
    for (const batch of chunks(snapshot.destinations)) {
      await tx.insert(parkingDestination).values(
        batch.map((d) => {
          const geom = originalGeometrySql(d.geometry);
          const rep = representativePointSql(d.geometry);
          return {
            osmType: d.osmType,
            osmId: d.osmId,
            name: d.name,
            categories: d.categories,
            geom,
            geomM: pointM(sql`${originalGeometrySql(d.geometry)}`),
            pointRep: rep,
            pointM: pointM(sql`${representativePointSql(d.geometry)}`),
            geomKind: d.geometry.kind,
            inMunicipality: false,
            distanceToEdgeM: 0,
            tags: d.tags,
          };
        }),
      );
    }
    await tx.execute(sql`
      UPDATE parking_destination d SET in_municipality = ST_Covers(m.geom, d.point_rep)
      FROM parking_municipality m`);
    await tx.execute(sql`
      WITH zona AS MATERIALIZED (SELECT ST_Buffer(geom_m, ${EXTRACTION_BUFFER_M}) AS buffer FROM parking_municipality)
      UPDATE parking_destination d SET distance_to_edge_m = ST_Distance(d.point_m, ST_Boundary(zona.buffer))
      FROM zona`);
    await tx.execute(sql`
      UPDATE parking_destination d SET neighborhood_id = (
        SELECT n.id FROM parking_neighborhood n
        WHERE n.geom && d.point_rep AND ST_Covers(n.geom, d.point_rep)
        ORDER BY ST_Area(n.geom_m), n.id LIMIT 1)`);

    // Entradas: nós entrance=* cobertos pela geometria do próprio destino
    // (PRD §5.2), com a flag de elegibilidade (access=no/private fica fora do
    // cálculo principal, mas continua visível).
    await tx.execute(sql`
      CREATE TEMP TABLE entrance_stage (
        osm_id bigint PRIMARY KEY, access text, eligible boolean,
        geom geometry(Point,4326) NOT NULL, point_m geometry(Point,31985) NOT NULL
      ) ON COMMIT DROP`);
    for (const batch of chunks(snapshot.entrances)) {
      await tx.execute(sql`
        INSERT INTO entrance_stage (osm_id, access, eligible, geom, point_m)
        VALUES ${sql.join(
          batch.map(
            (e: EntranceDraft) =>
              sql`(${e.osmId}, ${e.access}, ${entranceEligible(e)},
                   ST_SetSRID(ST_MakePoint(${e.lon}, ${e.lat}), 4326),
                   ST_Transform(ST_SetSRID(ST_MakePoint(${e.lon}, ${e.lat}), 4326), 31985))`,
          ),
          sql`, `,
        )}
        ON CONFLICT (osm_id) DO NOTHING`);
    }
    await tx.execute(sql`
      INSERT INTO parking_destination_entrance (destination_id, osm_id, access, eligible, geom, point_m)
      SELECT d.id, e.osm_id, e.access, e.eligible, e.geom, e.point_m
      FROM entrance_stage e
      JOIN parking_destination d ON d.geom && e.geom AND ST_Covers(d.geom, e.geom)`);
    await tx.execute(sql`
      UPDATE parking_destination d SET distance_method = CASE
        WHEN EXISTS (SELECT 1 FROM parking_destination_entrance e WHERE e.destination_id = d.id AND e.eligible) THEN 'entrance'
        WHEN d.geom_kind <> 'point' THEN 'geometry'
        ELSE 'point'
      END`);

    // Malha de ruas: eixos com projeção métrica, comprimento total e o recorte no
    // município (o denominador L das densidades, PRD §6.2/6.5).
    for (const batch of chunks(snapshot.streets)) {
      await tx.insert(parkingStreetSegment).values(
        batch.map((s: StreetDraft) => {
          const geom = sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(s.geometry)}), 4326)`;
          const geomM = sql`ST_Transform(${geom}, 31985)`;
          return {
            osmId: s.osmId,
            name: s.name,
            highwayClass: s.highwayClass,
            serviceType: s.serviceType,
            geom,
            geomM,
            lengthM: sql`ST_Length(${geomM})`,
            lengthInMunicipalityM: 0,
            inMunicipality: false,
            tags: s.tags,
          };
        }),
      );
    }
    await tx.execute(sql`
      WITH m AS MATERIALIZED (SELECT geom_m AS zone FROM parking_municipality)
      UPDATE parking_street_segment s SET
        length_in_municipality_m = ST_Length(ST_Intersection(s.geom_m, m.zone)),
        in_municipality = true
      FROM m
      WHERE s.geom_m && m.zone AND ST_Intersects(s.geom_m, m.zone)`);

    // Trechos recortados por território: um por (rua × bairro) e um por rua para o
    // município (neighborhood_id nulo). É o denominador por bairro e a base da
    // cobertura viária, gravado uma vez para não refazer a interseção por consulta.
    await tx.execute(sql`
      WITH m AS MATERIALIZED (SELECT geom_m AS zone FROM parking_municipality)
      INSERT INTO parking_street_clip (street_id, neighborhood_id, geom_m, length_m)
      SELECT s.id, NULL::integer, clip.geom, ST_Length(clip.geom)
      FROM parking_street_segment s
      CROSS JOIN m
      CROSS JOIN LATERAL (SELECT ST_Intersection(s.geom_m, m.zone) AS geom) clip
      WHERE s.geom_m && m.zone AND ST_Length(clip.geom) > 0
      ON CONFLICT (street_id, neighborhood_id) DO NOTHING`);
    await tx.execute(sql`
      INSERT INTO parking_street_clip (street_id, neighborhood_id, geom_m, length_m)
      SELECT s.id, n.id, clip.geom, ST_Length(clip.geom)
      FROM parking_street_segment s
      JOIN parking_neighborhood n ON s.geom && n.geom
      CROSS JOIN LATERAL (SELECT ST_Intersection(s.geom_m, n.geom_m) AS geom) clip
      WHERE ST_Length(clip.geom) > 0
      ON CONFLICT (street_id, neighborhood_id) DO NOTHING`);

    // -------------------------------------------------------------------------
    // Relatório da importação (PRD §7: contagens, ambiguidades, rejeições,
    // cobertura dos polígonos de bairros).
    // -------------------------------------------------------------------------
    const [parkingStats] = (
      await tx.execute<{
        total: number;
        in_municipality: number;
        with_capacity: number;
        known_spaces: number;
      }>(sql`
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE in_municipality)::int AS in_municipality,
               count(capacity)::int AS with_capacity,
               coalesce(sum(capacity), 0)::int AS known_spaces
        FROM bicycle_parking`)
    ).rows;
    const accessRows = await tx.execute<{ access_class: string; n: number }>(sql`
      SELECT access_class, count(*)::int AS n FROM bicycle_parking GROUP BY access_class`);
    const [neighborhoodStats] = (
      await tx.execute<{ total: number; coverage: number | null; overlaps: number; without_parking: number }>(sql`
        SELECT count(*)::int AS total,
               CASE WHEN ST_Area((SELECT geom_m FROM parking_municipality)) > 0
                    THEN (100 * ST_Area(ST_UnaryUnion(ST_Collect(n.geom_m))) / ST_Area((SELECT geom_m FROM parking_municipality)))::float8
                    ELSE NULL END AS coverage,
               (SELECT count(*)::int FROM parking_neighborhood a JOIN parking_neighborhood b
                  ON a.id < b.id AND a.geom && b.geom AND ST_Area(ST_Intersection(a.geom_m, b.geom_m)) > 1) AS overlaps,
               (SELECT count(*)::int FROM parking_neighborhood n WHERE NOT EXISTS (
                  SELECT 1 FROM bicycle_parking p WHERE p.neighborhood_id = n.id)) AS without_parking
        FROM parking_neighborhood n`)
    ).rows;
    const [streetStats] = (
      await tx.execute<{ total: number; km: number }>(sql`
        SELECT count(*)::int AS total, coalesce(sum(length_in_municipality_m), 0) / 1000 AS km
        FROM parking_street_segment WHERE in_municipality`)
    ).rows;
    const [destinationStats] = (
      await tx.execute<{ total: number; in_municipality: number }>(sql`
        SELECT count(*)::int AS total, count(*) FILTER (WHERE in_municipality)::int AS in_municipality FROM parking_destination`)
    ).rows;
    const methodRows = await tx.execute<{ distance_method: string; n: number }>(sql`
      SELECT distance_method, count(*)::int AS n FROM parking_destination GROUP BY distance_method`);
    const [entranceStats] = (
      await tx.execute<{ associated: number }>(sql`SELECT count(*)::int AS associated FROM parking_destination_entrance`)
    ).rows;
    const [duplicates] = (
      await tx.execute<{ n: number }>(sql`
        SELECT count(*)::int AS n FROM bicycle_parking a JOIN bicycle_parking b
          ON a.id < b.id AND a.name IS NOT NULL AND a.name = b.name
             AND ST_DWithin(a.point_m, b.point_m, 2)`)
    ).rows;

    const result: SyncParkingSummary = {
      runId: run.id,
      municipalityId: mid,
      osmTimestamp: snapshot.timestamp,
      report: {
        parking: {
          total: parkingStats?.total ?? 0,
          inMunicipality: parkingStats?.in_municipality ?? 0,
          withCapacity: parkingStats?.with_capacity ?? 0,
          knownSpaces: parkingStats?.known_spaces ?? 0,
          byAccessClass: Object.fromEntries(accessRows.rows.map((r) => [r.access_class, r.n])),
        },
        provenDuplicateWays,
        neighborhoods: {
          total: snapshot.neighborhoods.length,
          insideMunicipality: neighborhoodStats?.total ?? 0,
          coveragePercent: neighborhoodStats?.coverage ?? null,
          overlaps: neighborhoodStats?.overlaps ?? 0,
          withoutParking: neighborhoodStats?.without_parking ?? 0,
        },
        streets: { total: streetStats?.total ?? 0, kmInMunicipality: Number(streetStats?.km ?? 0) },
        destinations: {
          total: destinationStats?.total ?? 0,
          inMunicipality: destinationStats?.in_municipality ?? 0,
          byEntranceMethod: Object.fromEntries(methodRows.rows.filter((r) => r.distance_method).map((r) => [r.distance_method, r.n])),
        },
        entrances: { extracted: snapshot.entrances.length, associated: entranceStats?.associated ?? 0 },
        rejections: [...snapshot.municipalityRejections, ...snapshot.neighborhoodRejections, ...snapshot.parkingRejections, ...snapshot.destinationRejections, ...outsideNeighborhoods.rows.map((r) => ({ osm: "bairro", reason: `fora do município: ${r.name}` }))],
        possibleDuplicates: duplicates?.n ?? 0,
      },
    };

    await tx
      .update(parkingSyncRun)
      .set({ status: "success", finishedAt: sql`now()`, report: result.report })
      .where(eq(parkingSyncRun.id, run.id));

    if (dryRun) {
      // Desfaz tudo, a linha da execução inclusive (como no sync de ciclovias).
      throw new DryRun(result);
    }
    return result;
  }).catch((error: unknown) => {
    if (error instanceof DryRun) return error.summary;
    throw error;
  });

  // Estatísticas de tabela para o planejador (os índices GiST agradecem).
  await db.execute(sql`
    ANALYZE bicycle_parking, parking_destination, parking_destination_entrance,
              parking_neighborhood, parking_municipality, parking_street_segment, parking_street_clip`);

  return summary;
}

class DryRun extends Error {
  constructor(readonly summary: SyncParkingSummary) {
    super("dry run");
  }
}
