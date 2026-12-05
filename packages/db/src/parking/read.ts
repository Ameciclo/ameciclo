// Leitura das camadas do observatório para a interface: municípios importados com a
// data do snapshot, GeoJSON de cada camada do mapa e exportações (CSV/GeoJSON).
//
// Os GeoJSON saem em EPSG:4326 (RFC 7946), com propriedades explícitas e
// simplificação apenas na exibição — nunca nos cálculos (PRD §10).

import { sql } from "drizzle-orm";

import type { Db } from "../index";
import { attributeSql, coverageBufferSql, coverageBufferPiecesSql, originsSql, type ParkingQuery } from "./analysis";

// Tipos JSON serializáveis (server functions exigem tipos concretos, sem `unknown`):
// geometria em EPSG:4326 conforme RFC 7946, propriedades escalares do banco.
export type JsonCoordinate = number | JsonCoordinate[];
export type GeoJsonGeometry = { type: string; coordinates?: JsonCoordinate; geometries?: GeoJsonGeometry[] };
export type FeatureProperties = Record<string, string | number | boolean | null | (string | number | boolean | null)[]>;
export type GeoJsonFeature = { type: "Feature"; id?: number; properties: FeatureProperties; geometry: GeoJsonGeometry };
export type FeatureCollection = { type: "FeatureCollection"; features: GeoJsonFeature[]; meta?: FeatureProperties };

const empty: FeatureCollection = { type: "FeatureCollection", features: [] };
const SIMPLIFY_DEGREES = 0.00002;

// ---------------------------------------------------------------------------
// Municípios importados (PRD §8: GET /municipalities)
// ---------------------------------------------------------------------------

export type MunicipalityInfo = {
  id: number;
  name: string;
  uf: string;
  areaKm2: number | null;
  sourceAsOf: string | null;
  methodologyVersion: string | null;
  /** Contagens do retrato corrente, para o cabeçalho da página. */
  locations: number;
  neighborhoods: number;
  /** Envelope [oeste, sul, leste, norte] para enquadrar o mapa. */
  bbox: [number, number, number, number] | null;
};

export async function getParkingMunicipalities(db: Db): Promise<MunicipalityInfo[]> {
  const result = await db.execute<{
    id: number;
    name: string;
    uf: string;
    area_km2: number | null;
    source_as_of: string | null;
    methodology_version: string | null;
    locations: number;
    neighborhoods: number;
    x_min: number | null;
    y_min: number | null;
    x_max: number | null;
    y_max: number | null;
  }>(sql`
    SELECT m.id, m.name, m.uf, m.area_km2,
      to_char(run.source_as_of, 'YYYY-MM-DD') AS source_as_of,
      run.methodology_version,
      (SELECT count(*)::int FROM bicycle_parking p WHERE p.in_municipality AND p.run_id = run.id) AS locations,
      (SELECT count(*)::int FROM parking_neighborhood n WHERE n.municipality_id = m.id) AS neighborhoods,
      ST_XMin(m.geom)::float8 AS x_min, ST_YMin(m.geom)::float8 AS y_min,
      ST_XMax(m.geom)::float8 AS x_max, ST_YMax(m.geom)::float8 AS y_max
    FROM parking_municipality m
    LEFT JOIN LATERAL (
      SELECT * FROM parking_sync_run r
      WHERE r.municipality = m.name AND r.status = 'success'
      ORDER BY r.id DESC LIMIT 1
    ) run ON TRUE
    ORDER BY m.name`);
  return result.rows.map((r) => ({
    id: r.id,
    name: r.name,
    uf: r.uf,
    areaKm2: r.area_km2,
    sourceAsOf: r.source_as_of,
    methodologyVersion: r.methodology_version,
    locations: r.locations,
    neighborhoods: r.neighborhoods,
    bbox: r.x_min === null || r.y_min === null || r.x_max === null || r.y_max === null ? null : [r.x_min, r.y_min, r.x_max, r.y_max],
  }));
}

/** Bairros do município, para o filtro de território. */
export async function getNeighborhoodOptions(db: Db, municipalityId: number): Promise<{ id: number; name: string }[]> {
  const result = await db.execute<{ id: number; name: string }>(sql`
    SELECT id, name FROM parking_neighborhood WHERE municipality_id = ${municipalityId} ORDER BY name`);
  return result.rows;
}

// ---------------------------------------------------------------------------
// GeoJSON das camadas do mapa (PRD §2.4)
// ---------------------------------------------------------------------------

/**
 * Estacionamentos como pontos representativos (o mapa da oferta; a geometria
 * original vai na exportação e no zoom alto pela camada de geometrias).
 */
export async function getParkingGeojson(db: Db, q: ParkingQuery, options: { inMunicipalityOnly?: boolean } = {}): Promise<FeatureCollection> {
  const where = options.inMunicipalityOnly ? originsSql(q, "p") : sql`p.in_municipality OR TRUE`;
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', p.id,
        'properties', json_build_object(
          'osmType', p.osm_type, 'osmId', p.osm_id,
          'name', coalesce(p.name, 'Estacionamento de bicicletas'),
          'capacity', p.capacity, 'capacityRaw', p.capacity_raw,
          'parkingType', p.parking_type, 'accessClass', p.access_class, 'access', p.access,
          'covered', p.covered, 'fee', p.fee, 'lit', p.lit,
          'operator', p.operator, 'openingHours', p.opening_hours,
          'cargoBike', p.cargo_bike, 'cargoCapacity', p.cargo_capacity,
          'geomKind', p.geom_kind, 'inMunicipality', p.in_municipality,
          'neighborhood', n.name),
        'geometry', ST_AsGeoJSON(p.point_rep, 6)::json
      ) ORDER BY p.id), '[]'::json)) AS collection
      FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
      WHERE ${where}`)
  ).rows;
  return row?.collection ?? empty;
}

/** Limites dos bairros para o coroplético e o clique de território. */
export async function getNeighborhoodsGeojson(db: Db, municipalityId: number): Promise<FeatureCollection> {
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', n.id,
        'properties', json_build_object('name', n.name, 'areaKm2', n.area_km2),
        'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(n.geom, ${SIMPLIFY_DEGREES}), 5)::json
      ) ORDER BY n.id), '[]'::json)) AS collection
      FROM parking_neighborhood n WHERE n.municipality_id = ${municipalityId}`)
  ).rows;
  return row?.collection ?? empty;
}

/** Limite do município (moldura do mapa e camada de contexto). */
export async function getMunicipalityGeojson(db: Db, municipalityId: number): Promise<FeatureCollection> {
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', m.id,
        'properties', json_build_object('name', m.name),
        'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(m.geom, ${SIMPLIFY_DEGREES}), 5)::json
      )), '[]'::json)) AS collection
      FROM parking_municipality m WHERE m.id = ${municipalityId}`)
  ).rows;
  return row?.collection ?? empty;
}

/** Grade hexagonal (PRD §6.6): contagem por célula, recortada ao município. */
export async function getHexGridGeojson(db: Db, q: ParkingQuery, sideM: number = 250): Promise<FeatureCollection> {
  const offer = attributeSql(q, "p");
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      WITH grade AS MATERIALIZED (
        SELECT row_number() OVER (ORDER BY ST_X(ST_Centroid(ST_Transform(h.geom, 31985))), ST_Y(ST_Centroid(ST_Transform(h.geom, 31985)))) AS id,
               ST_Intersection(ST_Transform(h.geom, 31985), m.geom_m) AS geom_dentro
        FROM parking_municipality m,
             ST_HexagonGrid(${sideM}::float8, ST_Transform(ST_Expand(m.geom, 0.01), 31985)) h
        WHERE m.id = ${q.municipalityId} AND ST_Intersects(ST_Transform(h.geom, 31985), m.geom_m)
      ),
      contagens AS MATERIALIZED (
        SELECT g.id, count(p.id)::int AS n, coalesce(sum(p.capacity), 0)::int AS v
        FROM grade g JOIN bicycle_parking p
          ON p.in_municipality AND ${offer} AND ST_Covers(g.geom_dentro, p.point_m)
        GROUP BY g.id
      )
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', grade.id,
        'properties', json_build_object(
          'locations', coalesce(contagens.n, 0), 'knownSpaces', coalesce(contagens.v, 0),
          'areaKm2', ST_Area(grade.geom_dentro) / 1000000),
        'geometry', ST_AsGeoJSON(ST_Transform(grade.geom_dentro, 4326), 5)::json
      ) ORDER BY coalesce(contagens.n, 0) DESC), '[]'::json)) AS collection
      FROM grade LEFT JOIN contagens ON contagens.id = grade.id`)
  ).rows;
  return row?.collection ?? empty;
}

/** A mancha de cobertura espacial: a união dos buffers dos candidatos elegíveis. */
export async function getCoverageGeojson(db: Db, q: ParkingQuery, radius: number): Promise<FeatureCollection> {
  const buffer = coverageBufferSql(q, radius);
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      WITH zona AS MATERIALIZED ${buffer}
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature',
        'properties', json_build_object('radiusM', ${radius}::int),
        'geometry', ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(zona.buffer, 1), 4326), 5)::json
      )), '[]'::json)) AS collection
      FROM zona`)
  ).rows;
  return row?.collection ?? empty;
}

/**
 * Malha de ruas recortada ao município, com o trecho coberto ou não pelo buffer
 * dos candidatos no raio escolhido (PRD §2.4: cobertura viária). Simplificada para
 * exibição; a cobertura em si já foi calculada nos indicadores.
 */
export async function getStreetsCoverageGeojson(db: Db, q: ParkingQuery, radius: number): Promise<FeatureCollection> {
  const pieces = coverageBufferPiecesSql(q, radius);
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      WITH pecas AS MATERIALIZED ${pieces}
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', c.id,
        'properties', json_build_object('covered', EXISTS (SELECT 1 FROM pecas pe WHERE pe.geom && c.geom_m AND ST_Intersects(c.geom_m, pe.geom)), 'class', s.highway_class),
        'geometry', ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(c.geom_m, ${SIMPLIFY_DEGREES * 10}), 4326), 5)::json
      )), '[]'::json)) AS collection
      FROM parking_street_clip c
      JOIN parking_street_segment s ON s.id = c.street_id
      WHERE c.neighborhood_id IS NULL`)
  ).rows;
  return row?.collection ?? empty;
}

/** Destinos de uma categoria com a oferta no raio (camada de destinos do mapa). */
export async function getDestinationGeojson(db: Db, q: ParkingQuery, category: string, radius: number): Promise<FeatureCollection> {
  const candidates = sql`(${attributeSql(q, "p")})`;
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', d.id,
        'properties', json_build_object(
          'osmType', d.osm_type, 'osmId', d.osm_id,
          'name', coalesce(d.name, 'Destino sem nome'), 'categories', d.categories,
          'distanceMethod', d.distance_method,
          'nearestM', near.dist_m, 'withinRadius', near.n, 'spacesWithinRadius', near.v),
        'geometry', ST_AsGeoJSON(d.point_rep, 6)::json
      ) ORDER BY near.dist_m ASC NULLS FIRST), '[]'::json)) AS collection
      FROM parking_destination d
      LEFT JOIN LATERAL (
        SELECT min(ST_Distance(d.geom_m, p.geom_m)) AS dist_m,
               count(p.id) FILTER (WHERE ST_Distance(d.geom_m, p.geom_m) <= ${radius}::float8)::int AS n,
               sum(p.capacity) FILTER (WHERE ST_Distance(d.geom_m, p.geom_m) <= ${radius}::float8)::int AS v
        FROM bicycle_parking p
        WHERE ${candidates} AND ST_DWithin(d.point_m, p.point_m, 700)
      ) near ON TRUE
      WHERE d.in_municipality AND ${category} = ANY(d.categories)`)
  ).rows;
  return row?.collection ?? empty;
}

/** A rede cicloviária classificada pelas tags do OSM (PRD §6.7), recortada ao município. */
export async function getCyclingGeojson(db: Db, municipalityId: number): Promise<FeatureCollection> {
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      WITH rede AS (
        SELECT w.id, w.geom,
          CASE
            WHEN w.highway = 'cycleway' THEN 'ciclovia'
            WHEN w.tags->>'cycleway' IN ('track','opposite_track')
              OR w.tags->>'cycleway:left' IN ('track','opposite_track')
              OR w.tags->>'cycleway:right' IN ('track','opposite_track')
              OR w.tags->>'cycleway:both' IN ('track','opposite_track') THEN 'ciclovia'
            WHEN w.tags->>'cycleway' IN ('lane','opposite_lane')
              OR w.tags->>'cycleway:left' IN ('lane','opposite_lane')
              OR w.tags->>'cycleway:right' IN ('lane','opposite_lane')
              OR w.tags->>'cycleway:both' IN ('lane','opposite_lane') THEN 'ciclofaixa'
            ELSE 'outras'
          END AS classe,
          (w.tags ? 'cycleway:separation' OR w.tags ? 'cycleway:left:separation'
            OR w.tags ? 'cycleway:right:separation' OR w.tags ? 'cycleway:both:separation'
            OR w.tags ? 'separation') AS protecao
        FROM cycling_way w
        JOIN parking_municipality m ON m.id = ${municipalityId} AND w.geom && m.geom AND ST_Intersects(w.geom, m.geom)
        WHERE w.removed_at IS NULL AND w.has_cycleway
          AND coalesce(w.highway, w.tags->>'highway', '') NOT IN ('construction', 'proposed')
      )
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', rede.id,
        'properties', json_build_object('classe', rede.classe, 'protecao', rede.protecao),
        'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(ST_Intersection(rede.geom, m.geom), ${SIMPLIFY_DEGREES}), 5)::json
      )), '[]'::json)) AS collection
      FROM rede, parking_municipality m WHERE m.id = ${municipalityId} AND rede.geom && m.geom`)
  ).rows;
  return row?.collection ?? empty;
}

// ---------------------------------------------------------------------------
// Exportações (PRD §9): mesmos filtros e mesma semântica da tela.
// ---------------------------------------------------------------------------

export type ParkingExportRow = {
  osm_type: string;
  osm_id: number;
  name: string | null;
  neighborhood: string | null;
  parking_type: string | null;
  capacity: number | null;
  capacity_raw: string | null;
  access: string | null;
  access_class: string;
  covered: string | null;
  indoor: string | null;
  fee: string | null;
  lit: string | null;
  surveillance: string | null;
  operator: string | null;
  opening_hours: string | null;
  maxstay: string | null;
  cargo_bike: string | null;
  cargo_capacity: number | null;
  geom_kind: string;
  osm_version: number | null;
  osm_timestamp: string | null;
  latitude: number | null;
  longitude: number | null;
};

/** Linhas do inventário para CSV: território e filtros de atributo, sem o cenário. */
export async function getParkingExportRows(db: Db, q: ParkingQuery): Promise<ParkingExportRow[]> {
  const attrs = attributeSql(q, "p");
  const territory =
    q.neighborhoodId != null
      ? sql`p.in_municipality AND p.neighborhood_id = ${q.neighborhoodId}`
      : sql`p.in_municipality`;
  const result = await db.execute<ParkingExportRow>(sql`
    SELECT p.osm_type, p.osm_id, p.name, n.name AS neighborhood, p.parking_type,
      p.capacity, p.capacity_raw, p.access, p.access_class, p.covered, p.indoor,
      p.fee, p.lit, p.surveillance, p.operator, p.opening_hours, p.maxstay,
      p.cargo_bike, p.cargo_capacity, p.geom_kind, p.osm_version,
      to_char(p.osm_timestamp, 'YYYY-MM-DD') AS osm_timestamp,
      ST_Y(p.point_rep) AS latitude, ST_X(p.point_rep) AS longitude
    FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
    WHERE ${territory} AND ${attrs}
    ORDER BY n.name NULLS LAST, p.name NULLS LAST, p.osm_id`);
  return result.rows;
}

/** O inventário com a geometria original em EPSG:4326 (RFC 7946). */
export async function getParkingExportGeojson(db: Db, q: ParkingQuery, meta: FeatureProperties): Promise<FeatureCollection> {
  const rows = await getParkingExportRows(db, q);
  const collection = await getParkingGeojsonOriginal(db, q);
  return { ...collection, meta: { ...meta, featureCount: rows.length } };
}

async function getParkingGeojsonOriginal(db: Db, q: ParkingQuery): Promise<FeatureCollection> {
  const attrs = attributeSql(q, "p");
  const territory =
    q.neighborhoodId != null
      ? sql`p.in_municipality AND p.neighborhood_id = ${q.neighborhoodId}`
      : sql`p.in_municipality`;
  const [row] = (
    await db.execute<{ collection: FeatureCollection }>(sql`
      SELECT json_build_object('type', 'FeatureCollection', 'features', coalesce(json_agg(json_build_object(
        'type', 'Feature', 'id', p.id,
        'properties', json_build_object(
          'osmType', p.osm_type, 'osmId', p.osm_id, 'name', p.name, 'neighborhood', n.name,
          'parkingType', p.parking_type, 'capacity', p.capacity, 'capacityRaw', p.capacity_raw,
          'access', p.access, 'accessClass', p.access_class, 'covered', p.covered, 'indoor', p.indoor,
          'fee', p.fee, 'lit', p.lit, 'surveillance', p.surveillance, 'operator', p.operator,
          'openingHours', p.opening_hours, 'maxstay', p.maxstay,
          'cargoBike', p.cargo_bike, 'cargoCapacity', p.cargo_capacity,
          'geomKind', p.geom_kind, 'osmVersion', p.osm_version, 'osmTimestamp', to_char(p.osm_timestamp, 'YYYY-MM-DD'),
          'tags', p.tags),
        'geometry', ST_AsGeoJSON(p.geom, 6)::json
      ) ORDER BY p.id), '[]'::json)) AS collection
      FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
      WHERE ${territory} AND ${attrs}`)
  ).rows;
  return row?.collection ?? empty;
}
