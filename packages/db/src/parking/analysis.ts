// Indicadores do Observatório de Paraciclos e Bicicletários, calculados no PostGIS.
//
// Semântica transversal (PRD §6): os filtros de atributo (tipo, acesso, capacidade,
// cobertura, gratuidade) definem a OFERTA ELEGÍVEL; o município/bairro define as
// ORIGENS e os denominadores; os candidatos das análises de proximidade incluem a
// faixa externa extraída (não recortar candidatos na fronteira). Nas métricas de
// oferta por proximidade, o cenário "qualquer" exclui access=no e capacidade zero
// explícita, mantendo desconhecidos; o cenário "livre" exige acesso livre explícito
// sem restrição condicional. Distâncias em linha reta, em projeção métrica (nunca
// graus, nunca Web Mercator); KNN e proximidades na fronteira são censurados quando
// a distância encontrada não é comprovável dentro da área de extração garantida.

import { sql, type SQL } from "drizzle-orm";

import type { Db } from "../index";
import { CAPACITY_BUCKETS, DEFAULT_RADIUS, type OfferScenario } from "./dictionary";

// ---------------------------------------------------------------------------
// Consulta: território + filtros de atributo + cenário
// ---------------------------------------------------------------------------

export type ParkingQuery = {
  municipalityId: number;
  /** Sub-território: null/undefined = município inteiro. */
  neighborhoodId?: number | null;
  parkingTypes?: string[];
  /** Classes de acesso; a chave "nao_informado" filtra os sem tag de acesso. */
  accessClasses?: string[];
  /** Faixas de capacidade (chaves de CAPACITY_BUCKETS). */
  capacityBuckets?: string[];
  covered?: string[];
  fee?: string[];
  /** Cenário das métricas de proximidade/cobertura (não altera o inventário). */
  scenario?: OfferScenario;
};

const aliasRef = (alias: string) => sql.raw(alias);

// O driver manda um array JS como um único parâmetro `record`; para qualquer literal
// de array no SQL, os valores entram um a um dentro de ARRAY[...].
const intList = (values: readonly number[]): SQL => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::int[]`;
const textList = (values: readonly string[]): SQL => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`;

const inArrayOrUnknown = (column: string, alias: string, values: string[], unknownKey: string): SQL => {
  const known = values.filter((v) => v !== unknownKey);
  const ref = sql`${aliasRef(alias)}.${sql.raw(column)}`;
  if (known.length && values.includes(unknownKey)) return sql`(${ref} = ANY(${textList(known)}) OR ${ref} IS NULL)`;
  if (values.includes(unknownKey)) return sql`${ref} IS NULL`;
  return sql`${ref} = ANY(${textList(known)})`;
};

/** Filtros de atributo: a oferta elegível (independentemente do território). */
export function attributeSql(q: ParkingQuery, alias: string): SQL {
  const parts: SQL[] = [];
  if (q.parkingTypes?.length) parts.push(inArrayOrUnknown("parking_type", alias, q.parkingTypes, "__nao_informado"));
  if (q.accessClasses?.length) parts.push(inArrayOrUnknown("access_class", alias, q.accessClasses, "nao_informado"));
  if (q.covered?.length) parts.push(inArrayOrUnknown("covered", alias, q.covered, "__nao_informado"));
  if (q.fee?.length) parts.push(inArrayOrUnknown("fee", alias, q.fee, "__nao_informado"));
  if (q.capacityBuckets?.length) {
    const or = q.capacityBuckets.map((key) => {
      if (key === "nao_informada") return sql`${aliasRef(alias)}.capacity IS NULL`;
      const bucket = CAPACITY_BUCKETS.find((b) => b.key === key);
      if (!bucket || bucket.min === null) return sql`FALSE`;
      if (bucket.max === null) return sql`${aliasRef(alias)}.capacity >= ${bucket.min}`;
      if (bucket.min === 0 && bucket.max === 0) return sql`${aliasRef(alias)}.capacity = 0`;
      return sql`${aliasRef(alias)}.capacity BETWEEN ${bucket.min} AND ${bucket.max}`;
    });
    parts.push(sql`(${sql.join(or, sql` OR `)})`);
  }
  if (!parts.length) return sql`TRUE`;
  return sql.join(parts, sql` AND `);
}

/**
 * Universo de candidatos das métricas de proximidade (PRD §6): cenário qualquer
 * exclui access=no e capacidade zero explícita; cenário livre exige acesso livre
 * explícito. Os candidatos são todo o recorte extraído (inclusive a faixa externa).
 */
export function offerSql(q: ParkingQuery, alias: string): SQL {
  const attrs = attributeSql(q, alias);
  if (q.scenario === "livre") {
    return sql`(${attrs} AND ${aliasRef(alias)}.access_class = 'livre')`;
  }
  return sql`(${attrs} AND ${aliasRef(alias)}.access IS DISTINCT FROM 'no' AND (${aliasRef(alias)}.capacity IS NULL OR ${aliasRef(alias)}.capacity > 0))`;
}

/** Origens: a oferta elegível atribuída ao território selecionado (PRD §2.2). */
export function originsSql(q: ParkingQuery, alias: string): SQL {
  const territory =
    q.neighborhoodId != null
      ? sql`${aliasRef(alias)}.in_municipality AND ${aliasRef(alias)}.neighborhood_id = ${q.neighborhoodId}`
      : sql`${aliasRef(alias)}.in_municipality`;
  return sql`(${territory} AND ${offerSql(q, alias)})`;
}

/**
 * Território + filtros de atributo, sem o cenário de oferta: o universo do
 * inventário e dos indicadores de característica (PRD §6: "para o inventário,
 * manter todos os registros" — capacidade zero e access=no continuam contando).
 */
export function territoryAttributesSql(q: ParkingQuery, alias: string): SQL {
  const territory =
    q.neighborhoodId != null
      ? sql`${aliasRef(alias)}.in_municipality AND ${aliasRef(alias)}.neighborhood_id = ${q.neighborhoodId}`
      : sql`${aliasRef(alias)}.in_municipality`;
  return sql`(${territory} AND ${attributeSql(q, alias)})`;
}

/** Candidatos: todo o recorte extraído, elegíveis — inclusive fora do município. */
export const candidatesSql = (q: ParkingQuery, alias: string) => offerSql(q, alias);

// ---------------------------------------------------------------------------
// Panorama (PRD §2.3, §6.1)
// ---------------------------------------------------------------------------

export type ParkingSummary = {
  total: number;
  knownSpaces: number | null;
  withCapacity: number;
  freeAccess: number;
  freeAccessSpaces: number | null;
  capacityCompleteness: number | null;
  capacityAverage: number | null;
  /** Mediana da distância ao vizinho mais próximo (rotulada como mediana). */
  medianFirstNeighborM: number | null;
  averageFirstNeighborM: number | null;
  byAccessClass: { key: string; n: number; spaces: number | null }[];
  byParkingType: { key: string | null; n: number }[];
  byCovered: { key: string | null; n: number }[];
  byFee: { key: string | null; n: number }[];
  byCapacityBucket: { key: string; n: number }[];
  concentrationTop10Pct: number | null;
  geography: { point: number; line: number; polygon: number };
};

export async function getParkingSummary(db: Db, q: ParkingQuery): Promise<ParkingSummary> {
  // Indicadores de característica: todo registro no território que passa pelos
  // filtros de atributo (não o cenário de oferta, PRD §6.1).
  const where = territoryAttributesSql(q, "p");
  const [totals] = (
    await db.execute<{
      total: number;
      known_spaces: number | null;
      with_capacity: number;
      free_access: number;
      free_access_spaces: number | null;
      top10_spaces: number | null;
      point: number;
      line: number;
      polygon: number;
    }>(sql`
      SELECT count(*)::int AS total,
        sum(p.capacity)::int AS known_spaces,
        count(p.capacity)::int AS with_capacity,
        count(*) FILTER (WHERE p.access_class = 'livre')::int AS free_access,
        sum(p.capacity) FILTER (WHERE p.access_class = 'livre')::int AS free_access_spaces,
        sum(p.capacity) FILTER (WHERE p.rank_top10)::int AS top10_spaces,
        count(*) FILTER (WHERE p.geom_kind = 'point')::int AS point,
        count(*) FILTER (WHERE p.geom_kind = 'line')::int AS line,
        count(*) FILTER (WHERE p.geom_kind = 'polygon')::int AS polygon
      FROM (
        SELECT p.*, (row_number() OVER (ORDER BY p.capacity DESC NULLS LAST, p.id))
          <= NULLIF(ceil(count(p.capacity) OVER () * 0.1), 0) AS rank_top10
        FROM bicycle_parking p WHERE ${where}
      ) p`)
  ).rows;

  const access = await db.execute<{ key: string; n: number; spaces: number | null }>(sql`
    SELECT p.access_class AS key, count(*)::int AS n, sum(p.capacity)::int AS spaces
    FROM bicycle_parking p WHERE ${where} GROUP BY p.access_class`);
  const types = await db.execute<{ key: string | null; n: number }>(sql`
    SELECT p.parking_type AS key, count(*)::int AS n FROM bicycle_parking p WHERE ${where}
    GROUP BY p.parking_type ORDER BY n DESC`);
  const covered = await db.execute<{ key: string | null; n: number }>(sql`
    SELECT p.covered AS key, count(*)::int AS n FROM bicycle_parking p WHERE ${where}
    GROUP BY p.covered ORDER BY n DESC`);
  const fee = await db.execute<{ key: string | null; n: number }>(sql`
    SELECT p.fee AS key, count(*)::int AS n FROM bicycle_parking p WHERE ${where}
    GROUP BY p.fee ORDER BY n DESC`);
  const buckets = await db.execute<{ key: string; n: number }>(sql`
    SELECT CASE
        WHEN p.capacity IS NULL THEN 'nao_informada'
        WHEN p.capacity = 0 THEN '0'
        WHEN p.capacity <= 2 THEN '1-2'
        WHEN p.capacity <= 5 THEN '3-5'
        WHEN p.capacity <= 10 THEN '6-10'
        WHEN p.capacity <= 20 THEN '11-20'
        WHEN p.capacity <= 50 THEN '21-50'
        ELSE '50+' END AS key,
      count(*)::int AS n
    FROM bicycle_parking p WHERE ${where} GROUP BY key`);

  const summary: ParkingSummary = {
    total: totals?.total ?? 0,
    knownSpaces: totals?.known_spaces ?? null,
    withCapacity: totals?.with_capacity ?? 0,
    freeAccess: totals?.free_access ?? 0,
    freeAccessSpaces: totals?.free_access_spaces ?? null,
    capacityCompleteness: totals && totals.total > 0 ? (totals.with_capacity / totals.total) * 100 : null,
    capacityAverage: totals && totals.with_capacity > 0 ? (totals.known_spaces ?? 0) / totals.with_capacity : null,
    byAccessClass: access.rows.map((r) => ({ key: r.key, n: r.n, spaces: r.spaces })),
    byParkingType: types.rows.map((r) => ({ key: r.key, n: r.n })),
    byCovered: covered.rows.map((r) => ({ key: r.key, n: r.n })),
    byFee: fee.rows.map((r) => ({ key: r.key, n: r.n })),
    byCapacityBucket: CAPACITY_BUCKETS.map((b) => ({ key: b.key, n: buckets.rows.find((r) => r.key === b.key)?.n ?? 0 })),
    concentrationTop10Pct:
      totals && totals.known_spaces !== null && totals.known_spaces > 0 && totals.top10_spaces !== null
        ? (totals.top10_spaces / totals.known_spaces) * 100
        : null,
    geography: { point: totals?.point ?? 0, line: totals?.line ?? 0, polygon: totals?.polygon ?? 0 },
    medianFirstNeighborM: null,
    averageFirstNeighborM: null,
  };

  // Cartão do panorama: mediana/média ao vizinho mais próximo (rotulada).
  const knn = await getKnnCurve(db, q, 1);
  const first = knn.curve.find((c) => c.j === 1);
  summary.medianFirstNeighborM = first?.medianM ?? null;
  summary.averageFirstNeighborM = first?.averageM ?? null;
  return summary;
}

// ---------------------------------------------------------------------------
// Vizinhos mais próximos (PRD §6.3)
// ---------------------------------------------------------------------------

export type KnnCurveRow = { j: number; n: number; averageM: number | null; medianM: number | null; p25M: number | null; p75M: number | null; p90M: number | null };

export type KnnStats = {
  curve: KnnCurveRow[];
  /** Origens com os oito vizinhos comprováveis: média/mediana das médias D8(i). */
  d8: { n: number; averageM: number | null; medianM: number | null } | null;
  origins: number;
  /** Origens sem j-ésimo vizinho comprovável (censuradas), por j. */
  censoredByJ: { j: number; n: number }[];
};

export async function getKnnCurve(db: Db, q: ParkingQuery, maxJ: number = 8): Promise<KnnStats> {
  const origins = originsSql(q, "a");
  const candidates = candidatesSql(q, "p");
  const curve = await db.execute<{ j: number; n: number; average_m: number | null; median_m: number | null; p25: number | null; p75: number | null; p90: number | null }>(sql`
    WITH origens AS MATERIALIZED (SELECT id, point_m, distance_to_edge_m FROM bicycle_parking a WHERE ${origins}),
    knn AS (
      SELECT a.id, b.id AS vizinho, b.dist_m,
        row_number() OVER (PARTITION BY a.id ORDER BY b.dist_m, b.id)::int AS j
      FROM origens a
      CROSS JOIN LATERAL (
        -- Censura de borda (PRD §3.2/§6.3): só são prováveis os vizinhos dentro da
        -- área de extração garantida (município + faixa externa).
        SELECT p.id, ST_Distance(a.point_m, p.point_m) AS dist_m
        FROM bicycle_parking p
        WHERE ${candidates} AND p.id <> a.id
          AND ST_DWithin(a.point_m, p.point_m, a.distance_to_edge_m)
        ORDER BY p.point_m <-> a.point_m, p.id
        LIMIT ${maxJ}
      ) b
    )
    SELECT j, count(*)::int AS n,
      avg(dist_m)::float8 AS average_m,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY dist_m) AS median_m,
      percentile_cont(0.25) WITHIN GROUP (ORDER BY dist_m) AS p25,
      percentile_cont(0.75) WITHIN GROUP (ORDER BY dist_m) AS p75,
      percentile_cont(0.9) WITHIN GROUP (ORDER BY dist_m) AS p90
    FROM knn GROUP BY j ORDER BY j`);

  const [originsCount] = (await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM bicycle_parking a WHERE ${origins}`)).rows;
  const withJ = await db.execute<{ j: number; n: number }>(sql`
    WITH origens AS MATERIALIZED (SELECT id, point_m, distance_to_edge_m FROM bicycle_parking a WHERE ${origins}),
    vizinhos AS (
      SELECT a.id, count(b.id)::int AS n
      FROM origens a
      CROSS JOIN LATERAL (
        SELECT p.id FROM bicycle_parking p
        WHERE ${candidates} AND p.id <> a.id
          AND ST_DWithin(a.point_m, p.point_m, a.distance_to_edge_m)
        ORDER BY p.point_m <-> a.point_m, p.id
        LIMIT ${maxJ}
      ) b GROUP BY a.id
    )
    SELECT g.j, ((SELECT count(*) FROM origens) - count(v.id))::int AS n
    FROM generate_series(1, ${maxJ}) g(j)    LEFT JOIN vizinhos v ON v.n >= g.j
    GROUP BY g.j ORDER BY g.j`);

  let d8: KnnStats["d8"] = null;
  if (maxJ >= 8) {
    const [row] = (
      await db.execute<{ n: number; average_m: number | null; median_m: number | null }>(sql`
        WITH origens AS MATERIALIZED (SELECT id, point_m, distance_to_edge_m FROM bicycle_parking a WHERE ${origins}),
        knn AS (
          SELECT a.id, b.dist_m FROM origens a
          CROSS JOIN LATERAL (
            SELECT ST_Distance(a.point_m, p.point_m) AS dist_m
            FROM bicycle_parking p
            WHERE ${candidates} AND p.id <> a.id
              AND ST_DWithin(a.point_m, p.point_m, a.distance_to_edge_m)
            ORDER BY p.point_m <-> a.point_m, p.id
            LIMIT 8
          ) b
        ),
        d8 AS (
          SELECT id, avg(dist_m)::float8 AS media FROM knn GROUP BY id HAVING count(*) = 8
        )
        SELECT count(*)::int AS n, avg(media)::float8 AS average_m,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY media) AS median_m
        FROM d8`)
    ).rows;
    if (row && row.n > 0) d8 = { n: row.n, averageM: row.average_m, medianM: row.median_m };
  }

  return {
    curve: curve.rows.map((r) => ({ j: r.j, n: r.n, averageM: r.average_m, medianM: r.median_m, p25M: r.p25, p75M: r.p75, p90M: r.p90 })),
    d8,
    origins: originsCount?.n ?? 0,
    censoredByJ: withJ.rows.filter((r) => r.n > 0).map((r) => ({ j: r.j, n: r.n })),
  };
}

// ---------------------------------------------------------------------------
// Alternativas no entorno (PRD §6.4)
// ---------------------------------------------------------------------------

export type AlternativesRow = { radiusM: number; averageLocations: number | null; medianLocations: number | null; averageSpaces: number | null; withoutAlternativePct: number | null; origins: number };

export async function getAlternatives(
  db: Db,
  q: ParkingQuery,
  radii: readonly number[] = [25, 50, 100, 150, 200, 300, 500, 1000],
): Promise<AlternativesRow[]> {
  if (!radii.length) return [];
  const origins = originsSql(q, "a");
  const candidates = candidatesSql(q, "p");
  const result = await db.execute<{
    raio: number;
    origins: number;
    media_locais: number | null;
    mediana_locais: number | null;
    media_vagas: number | null;
    sem_pct: number | null;
  }>(sql`
    WITH origens AS MATERIALIZED (SELECT id, point_m FROM bicycle_parking a WHERE ${origins}),
    pares AS (
      SELECT a.id AS origem, r.raio, count(p.id)::int AS locais, coalesce(sum(p.capacity), 0)::int AS vagas
      FROM origens a CROSS JOIN (SELECT unnest(${intList(radii)}) AS raio) r
      LEFT JOIN bicycle_parking p
        ON ${candidates} AND p.id <> a.id AND ST_DWithin(a.point_m, p.point_m, r.raio)
      GROUP BY a.id, r.raio
    )
    SELECT raio, count(*)::int AS origins,
      avg(locais)::float8 AS media_locais,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY locais) AS mediana_locais,
      avg(vagas)::float8 AS media_vagas,
      (100.0 * count(*) FILTER (WHERE locais = 0) / count(*))::float8 AS sem_pct
    FROM pares GROUP BY raio ORDER BY raio`);
  return result.rows.map((r) => ({
    radiusM: r.raio,
    origins: r.origins,
    averageLocations: r.media_locais,
    medianLocations: r.mediana_locais,
    averageSpaces: r.media_vagas,
    withoutAlternativePct: r.sem_pct,
  }));
}

// ---------------------------------------------------------------------------
// Cobertura espacial e viária (PRD §6.5, §6.6)
// ---------------------------------------------------------------------------

export type CoverageStats = {
  radiusM: number;
  streets: { coveredM: number; totalM: number; coveragePct: number | null };
  area: { coveragePct: number | null };
};

/** A união dos buffers dos candidatos elegíveis (geometria completa, PRD §4.2). */
export const coverageBufferSql = (q: ParkingQuery, radius: number, alias = "p") =>
  sql`(SELECT ST_UnaryUnion(ST_Collect(ST_Buffer(p.geom_m, ${radius}))) AS buffer FROM bicycle_parking p WHERE ${candidatesSql(q, alias)})`;

/**
 * A mesma zona de cobertura, subdividida em peças pequenas: interseções de
 * malha com um multipolígono gigante custam segundos por via; com peças
 * pequenas e pré-filtro de caixa, a cobertura viária fica interativa
 * (PRD §10: agregação no servidor). O cálculo não muda — só a forma de
 * organizar a mesma geometria.
 */
export const coverageBufferPiecesSql = (q: ParkingQuery, radius: number, alias = "p") =>
  sql`(SELECT (ST_Dump(ST_Subdivide(ST_UnaryUnion(ST_Collect(ST_Buffer(p.geom_m, ${radius}))), 256))).geom AS geom FROM bicycle_parking p WHERE ${candidatesSql(q, alias)})`;

export async function getCoverage(db: Db, q: ParkingQuery, radius: number = DEFAULT_RADIUS.coverage): Promise<CoverageStats> {
  const buffer = coverageBufferSql(q, radius);
  const pieces = coverageBufferPiecesSql(q, radius);
  const [row] = (
    await db.execute<{ coberto_m: number; malha_m: number; area_pct: number | null }>(sql`
      WITH zona AS MATERIALIZED ${buffer},
      pecas AS MATERIALIZED ${pieces},
      malha AS MATERIALIZED (SELECT coalesce(sum(length_m), 0) AS total FROM parking_street_clip WHERE neighborhood_id IS NULL)
      SELECT
        (SELECT coalesce(sum(ST_Length(ST_Intersection(c.geom_m, pecas.geom))), 0)
         FROM parking_street_clip c
         JOIN pecas ON c.geom_m && pecas.geom AND ST_Intersects(c.geom_m, pecas.geom)
         WHERE c.neighborhood_id IS NULL) AS coberto_m,
        (SELECT total FROM malha) AS malha_m,
        (SELECT (100.0 * ST_Area(ST_Intersection(m.geom_m, (SELECT buffer FROM zona))) / ST_Area(m.geom_m))::float8
         FROM parking_municipality m WHERE m.id = ${q.municipalityId}) AS area_pct`)
  ).rows;
  const totalM = row?.malha_m ?? 0;
  return {
    radiusM: radius,
    streets: {
      coveredM: row?.coberto_m ?? 0,
      totalM,
      coveragePct: totalM > 0 ? ((row?.coberto_m ?? 0) / totalM) * 100 : null,
    },
    area: { coveragePct: row?.area_pct ?? null },
  };
}

// ---------------------------------------------------------------------------
// Distribuição territorial (PRD §6.2)
// ---------------------------------------------------------------------------

export type NeighborhoodRow = {
  id: number;
  name: string;
  areaKm2: number;
  streetKm: number;
  locations: number;
  knownSpaces: number;
  withCapacity: number;
  densityPerKm2: number | null;
  spacesPerKm2: number | null;
  perStreetKm: number | null;
  spacesPerStreetKm: number | null;
  shareLocationsPct: number | null;
  shareSpacesPct: number | null;
  coveredStreetPct: number | null;
};

export async function getNeighborhoodStats(db: Db, q: ParkingQuery, radius: number = DEFAULT_RADIUS.coverage): Promise<NeighborhoodRow[]> {
  // Indicadores por bairro (PRD §6.2): registros no território pelos filtros de
  // atributo; a cobertura viária usa o cenário de oferta nos buffers. O denominador
  // municipal das participações não recebe o filtro de bairro.
  const attrs = attributeSql(q, "p");
  const buffer = coverageBufferPiecesSql(q, radius);
  const result = await db.execute<{
    id: number;
    name: string;
    area_km2: number;
    street_km: number;
    locations: number;
    known_spaces: number;
    with_capacity: number;
    covered_m: number;
    mun_locations: number;
    mun_spaces: number | null;
  }>(sql`
    WITH mun AS MATERIALIZED (
      SELECT count(*)::int AS locations, sum(p.capacity)::int AS spaces
      FROM bicycle_parking p WHERE p.in_municipality AND ${attrs}
    ),
    pecas AS MATERIALIZED ${buffer}
    SELECT n.id, n.name, n.area_km2,
      coalesce((SELECT sum(c.length_m) / 1000 FROM parking_street_clip c WHERE c.neighborhood_id = n.id), 0) AS street_km,
      count(p.id)::int AS locations,
      coalesce(sum(p.capacity), 0)::int AS known_spaces,
      count(p.capacity)::int AS with_capacity,
      coalesce((SELECT sum(ST_Length(ST_Intersection(c.geom_m, pecas.geom)))
                FROM parking_street_clip c
                JOIN pecas ON c.geom_m && pecas.geom AND ST_Intersects(c.geom_m, pecas.geom)
                WHERE c.neighborhood_id = n.id), 0) AS covered_m,
      (SELECT locations FROM mun) AS mun_locations,
      (SELECT spaces FROM mun) AS mun_spaces
    FROM parking_neighborhood n
    LEFT JOIN bicycle_parking p ON p.neighborhood_id = n.id AND ${attrs}
    WHERE n.municipality_id = ${q.municipalityId}
    GROUP BY n.id, n.name, n.area_km2
    ORDER BY locations DESC, n.name`);

  return result.rows.map((r) => {
    const streetM = r.street_km * 1000;
    return {
      id: r.id,
      name: r.name,
      areaKm2: r.area_km2,
      streetKm: r.street_km,
      locations: r.locations,
      knownSpaces: r.known_spaces,
      withCapacity: r.with_capacity,
      densityPerKm2: r.area_km2 > 0 ? r.locations / r.area_km2 : null,
      spacesPerKm2: r.area_km2 > 0 && r.known_spaces > 0 ? r.known_spaces / r.area_km2 : null,
      perStreetKm: streetM > 0 ? r.locations / r.street_km : null,
      spacesPerStreetKm: streetM > 0 && r.known_spaces > 0 ? r.known_spaces / r.street_km : null,
      shareLocationsPct: r.mun_locations > 0 ? (r.locations / r.mun_locations) * 100 : null,
      shareSpacesPct: r.mun_spaces !== null && r.mun_spaces > 0 ? (r.known_spaces / r.mun_spaces) * 100 : null,
      coveredStreetPct: streetM > 0 ? (r.covered_m / streetM) * 100 : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Cobertura de destinos (PRD §5.2, §6.8)
// ---------------------------------------------------------------------------

export type DestinationCategoryStats = {
  category: string;
  destinations: number;
  withDistance: number;
  averageNearestM: number | null;
  medianNearestM: number | null;
  byMethod: { entrance: number; geometry: number; point: number };
  coverage: { radiusM: number; within: number; spaces: number | null; coveragePct: number | null }[];
};

const radiusColumn = (r: number, prefix: string) => sql.raw(`"${prefix}${r}"`);

/**
 * Pares (destino × estacionamento) com a distância exata conforme o método do
 * destino: entradas elegíveis quando existem, senão a geometria (PRD §5.2). O
 * estacionamento conta uma vez por destino, não uma por entrada (AC-14). Por
 * destino ficam também as contagens/vagas em cada raio.
 */
function destinationPairsCte(q: ParkingQuery, radii: readonly number[]): SQL {
  const candidates = candidatesSql(q, "p");
  const neighborhood = q.neighborhoodId != null ? sql`d.neighborhood_id = ${q.neighborhoodId}` : sql`TRUE`;
  const radiusColumns = radii.map(
    (r) =>
      sql`count(pares.parking) FILTER (WHERE pares.dist_m <= ${r})::int AS ${radiusColumn(r, "r")}, sum(pares.capacity) FILTER (WHERE pares.dist_m <= ${r})::int AS ${radiusColumn(r, "v")}`,
  );
  return sql`
    WITH cand AS MATERIALIZED (SELECT id, capacity, geom_m, point_m FROM bicycle_parking p WHERE ${candidates}),
    dest AS MATERIALIZED (
      SELECT d.id, d.categories, d.distance_method, d.point_m, d.geom_m
      FROM parking_destination d WHERE d.in_municipality AND ${neighborhood}
    ),
    pares AS MATERIALIZED (
      SELECT dest.id, dest.categories, dest.distance_method, p.id AS parking, p.capacity,
        CASE WHEN dest.distance_method = 'entrance'
          THEN (SELECT min(ST_Distance(e.point_m, p.geom_m))
                FROM parking_destination_entrance e
                WHERE e.destination_id = dest.id AND e.eligible)
          ELSE ST_Distance(dest.geom_m, p.geom_m)
        END AS dist_m
      FROM dest JOIN cand p ON ST_DWithin(dest.point_m, p.point_m, 700)
    ),
    por_destino AS (
      SELECT dest.id, dest.categories, dest.distance_method,
        min(pares.dist_m) AS nearest_m,
        ${sql.join(radiusColumns, sql`, `)}
      FROM dest LEFT JOIN pares ON pares.id = dest.id
      GROUP BY dest.id, dest.categories, dest.distance_method
    )`;
}

export async function getDestinationMatrix(
  db: Db,
  q: ParkingQuery,
  radii: readonly number[] = [25, 50, 100, 200, 500],
): Promise<DestinationCategoryStats[]> {
  if (!radii.length) return [];
  const withinColumns = radii.map(
    (r) => sql`count(*) FILTER (WHERE por_destino.${radiusColumn(r, "r")} > 0)::int AS ${radiusColumn(r, "w")}, sum(por_destino.${radiusColumn(r, "v")}) FILTER (WHERE por_destino.${radiusColumn(r, "r")} > 0)::int AS ${radiusColumn(r, "s")}`,
  );
  const result = await db.execute<{
    category: string;
    radius_m: number;
    destinations: number;
    with_distance: number;
    average_m: number | null;
    median_m: number | null;
    entrance: number;
    geometry: number;
    point: number;
    [key: string]: unknown;
  }>(sql`
    ${destinationPairsCte(q, radii)}
    SELECT cat AS category, r.raio AS radius_m,
      count(*)::int AS destinations,
      count(*) FILTER (WHERE por_destino.nearest_m IS NOT NULL)::int AS with_distance,
      avg(por_destino.nearest_m)::float8 AS average_m,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY por_destino.nearest_m) AS median_m,
      count(*) FILTER (WHERE por_destino.distance_method = 'entrance')::int AS entrance,
      count(*) FILTER (WHERE por_destino.distance_method = 'geometry')::int AS geometry,
      count(*) FILTER (WHERE por_destino.distance_method = 'point')::int AS point,
      ${sql.join(withinColumns, sql`, `)}
    FROM por_destino
    CROSS JOIN LATERAL unnest(por_destino.categories) cat,
    (SELECT unnest(${intList(radii)}) AS raio) r
    GROUP BY cat, r.raio
    ORDER BY cat, r.raio`);

  const byCategory = new Map<string, DestinationCategoryStats>();
  for (const row of result.rows) {
    // As colunas de contagem por raio vêm como w{raio}/s{raio}: cada linha carrega
    // a da sua própria faixa.
    const within = Number(row[`w${row.radius_m}`] ?? 0);
    const spaces = row[`s${row.radius_m}`] === null ? null : Number(row[`s${row.radius_m}`] ?? 0);
    let stats = byCategory.get(row.category);
    if (!stats) {
      stats = {
        category: row.category,
        destinations: row.destinations,
        withDistance: row.with_distance,
        averageNearestM: row.average_m,
        medianNearestM: row.median_m,
        byMethod: { entrance: row.entrance, geometry: row.geometry, point: row.point },
        coverage: [],
      };
      byCategory.set(row.category, stats);
    }
    stats.coverage.push({
      radiusM: row.radius_m,
      within,
      spaces,
      coveragePct: row.destinations > 0 ? (within / row.destinations) * 100 : null,
    });
  }
  return [...byCategory.values()];
}

export type DestinationListRow = {
  id: number;
  osmType: string;
  osmId: number;
  name: string | null;
  categories: string[];
  distanceMethod: string | null;
  nearestM: number | null;
  withinRadius: number;
  spacesWithinRadius: number | null;
};

/** Destinos de uma categoria, paginados: ordenáveis e filtráveis por oferta no raio. */
export async function getDestinationList(
  db: Db,
  q: ParkingQuery,
  category: string,
  radius: number = DEFAULT_RADIUS.destination,
  options: { page?: number; pageSize?: number; sort?: "distancia" | "distancia_asc" | "nome"; within?: "todos" | "com" | "sem" } = {},
): Promise<{ rows: DestinationListRow[]; total: number }> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(200, Math.max(10, options.pageSize ?? 50));
  const orderBy =
    options.sort === "nome"
      ? sql`d.name NULLS LAST, por_destino.nearest_m ASC NULLS LAST`
      : options.sort === "distancia_asc"
        ? sql`por_destino.nearest_m ASC NULLS LAST, d.name NULLS LAST`
        : sql`por_destino.nearest_m DESC NULLS FIRST, d.name NULLS LAST`;
  // “Sem estacionamento no raio” é ausência de registro mapeado dentro do raio —
  // distância maior que o raio conta como sem, não como desconhecido (PRD §6.8).
  const withinCondition =
    options.within === "com"
      ? sql`AND por_destino.${radiusColumn(radius, "r")} > 0`
      : options.within === "sem"
        ? sql`AND por_destino.${radiusColumn(radius, "r")} = 0`
        : sql``;

  const [count] = (
    await db.execute<{ n: number }>(sql`
      ${destinationPairsCte(q, [radius])}
      SELECT count(*)::int AS n FROM por_destino
      WHERE ${category} = ANY(por_destino.categories) ${withinCondition}`)
  ).rows;

  const rows = await db.execute<{
    id: number;
    osm_type: string;
    osm_id: number;
    name: string | null;
    categories: string[];
    distance_method: string | null;
    nearest_m: number | null;
    within: number;
    spaces: number | null;
  }>(sql`
    ${destinationPairsCte(q, [radius])}
    SELECT d.id, d.osm_type, d.osm_id, d.name, d.categories, por_destino.distance_method,
      por_destino.nearest_m,
      por_destino.${radiusColumn(radius, "r")} AS within,
      por_destino.${radiusColumn(radius, "v")} AS spaces
    FROM por_destino
    JOIN parking_destination d ON d.id = por_destino.id
    WHERE ${category} = ANY(d.categories) ${withinCondition}
    ORDER BY ${orderBy}
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);

  return {
    total: count?.n ?? 0,
    rows: rows.rows.map((r) => ({
      id: r.id,
      osmType: r.osm_type,
      osmId: r.osm_id,
      name: r.name,
      categories: r.categories,
      distanceMethod: r.distance_method,
      nearestM: r.nearest_m,
      withinRadius: r.within,
      spacesWithinRadius: r.spaces,
    })),
  };
}

// ---------------------------------------------------------------------------
// Infraestrutura cicloviária (PRD §6.7) — reutiliza cycling_way, classificando
// exclusivamente pelas tags OSM: ciclovia (via dedicada/track), ciclofaixa (lane)
// e outras estruturas não segregadas (shared_lane, share_busway, compartilhada
// com pedestres). `separate` não cria ciclovia no eixo da rua (AC-17);
// `segregated=yes` sozinho não prova proteção física (AC-18).
// ---------------------------------------------------------------------------

export type CyclingClassFilter = "combinada" | "ciclovia" | "ciclofaixa" | "outras" | "protecao";

export type CyclingStats = {
  kmByClass: { classe: string; km: number }[];
  totalKm: number;
  protectedKm: number;
  parking: {
    locations: number;
    averageM: number | null;
    medianM: number | null;
    censored: number;
    spaces: number | null;
    withinR: { radiusM: number; locations: number; locationsPct: number | null; spaces: number | null; spacesPct: number | null }[];
  };
  /** Extensão da rede dentro dos buffers dos estacionamentos (raio de proximidade). */
  networkInBuffersKm: number | null;
};

function cyclingNetworkCte(q: ParkingQuery, classFilter: CyclingClassFilter): SQL {
  const protecao = sql`(
    w.tags ? 'cycleway:separation' OR w.tags ? 'cycleway:left:separation' OR w.tags ? 'cycleway:right:separation'
    OR w.tags ? 'cycleway:both:separation' OR w.tags ? 'separation')`;
  const classCondition =
    classFilter === "protecao"
      ? sql`AND ${protecao}`
      : classFilter === "combinada"
        ? sql``
        : sql`AND ${cyclingClassOfWay()} = ${classFilter}`;
  return sql`
    WITH rede AS MATERIALIZED (
      SELECT w.id,
        ST_Transform(w.geom, 31985) AS geom_m,
        ${cyclingClassOfWay()} AS classe,
        ${protecao} AS protecao
      FROM cycling_way w
      JOIN parking_municipality m ON m.id = ${q.municipalityId} AND w.geom && m.geom AND ST_Intersects(w.geom, m.geom)
      WHERE w.removed_at IS NULL
        AND w.has_cycleway
        AND coalesce(w.highway, w.tags->>'highway', '') NOT IN ('construction', 'proposed')
        ${classCondition}
    )`;
}

function cyclingClassOfWay(): SQL {
  return sql`CASE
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
  END`;
}

export async function getCyclingStats(db: Db, q: ParkingQuery, classFilter: CyclingClassFilter = "combinada", radii: readonly number[] = [25, 50, 100, 200]): Promise<CyclingStats> {
  const origins = originsSql(q, "a");
  const network = cyclingNetworkCte(q, classFilter);

  const byClass = await db.execute<{ classe: string; km: number }>(sql`
    ${network},
    clip AS MATERIALIZED (
      SELECT rede.classe, ST_Intersection(rede.geom_m, m.geom_m) AS geom_m, rede.protecao
      FROM rede CROSS JOIN parking_municipality m
      WHERE m.id = ${q.municipalityId} AND rede.geom_m && m.geom_m
    )
    SELECT classe, sum(ST_Length(geom_m)) / 1000 AS km FROM clip GROUP BY classe`);
  const kmByClass = byClass.rows.map((r) => ({ classe: r.classe, km: r.km }));
  const totalKm = kmByClass.reduce((sum, c) => sum + c.km, 0);

  const protectedRows = await db.execute<{ km: number }>(sql`
    ${network},
    clip AS MATERIALIZED (
      SELECT ST_Intersection(rede.geom_m, m.geom_m) AS geom_m, rede.protecao
      FROM rede CROSS JOIN parking_municipality m
      WHERE m.id = ${q.municipalityId} AND rede.geom_m && m.geom_m
    )
    SELECT coalesce(sum(ST_Length(geom_m)) FILTER (WHERE protecao), 0) / 1000 AS km FROM clip`);

  const withinColumns = radii.map((r) => sql`count(dist.id) FILTER (WHERE dist.dist_m <= ${r})::int AS ${radiusColumn(r, "n")}, sum(a.capacity) FILTER (WHERE dist.dist_m <= ${r})::int AS ${radiusColumn(r, "v")}`);
  const [proximity] = (
    await db.execute<{
      locations: number;
      average_m: number | null;
      median_m: number | null;
      censored: number;
      spaces: number | null;
      [key: string]: unknown;
    }>(sql`
      ${network},
      origens AS MATERIALIZED (SELECT id, capacity, geom_m, distance_to_edge_m FROM bicycle_parking a WHERE ${origins}),
      dist AS (
        SELECT a.id, min(ST_Distance(a.geom_m, rede.geom_m)) AS dist_m
        FROM origens a JOIN rede ON ST_DWithin(a.geom_m, rede.geom_m, 2000)
        GROUP BY a.id
      )
      SELECT count(a.id)::int AS locations,
        avg(dist.dist_m)::float8 AS average_m,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY dist.dist_m) AS median_m,
        count(*) FILTER (WHERE dist.dist_m IS NULL OR dist.dist_m > a.distance_to_edge_m)::int AS censored,
        sum(a.capacity)::int AS spaces,
        ${sql.join(withinColumns, sql`, `)}
      FROM origens a LEFT JOIN dist ON dist.id = a.id`)
  ).rows;

  const [inBuffers] = (
    await db.execute<{ km: number }>(sql`
      ${network},
      pecas AS MATERIALIZED ${coverageBufferPiecesSql(q, DEFAULT_RADIUS.cycling)}
      SELECT coalesce(sum(ST_Length(ST_Intersection(rede.geom_m, pecas.geom))), 0) / 1000 AS km
      FROM rede JOIN pecas ON rede.geom_m && pecas.geom AND ST_Intersects(rede.geom_m, pecas.geom)`)
  ).rows;

  const locations = proximity?.locations ?? 0;
  const spaces = (proximity?.spaces ?? null) as number | null;
  return {
    kmByClass,
    totalKm,
    protectedKm: protectedRows.rows[0]?.km ?? 0,
    parking: {
      locations,
      averageM: proximity?.average_m ?? null,
      medianM: proximity?.median_m ?? null,
      censored: proximity?.censored ?? 0,
      spaces,
      withinR: radii.map((r) => {
        const n = (proximity?.[(`n${r}`) as keyof typeof proximity] as number) ?? 0;
        const v = (proximity?.[(`v${r}`) as keyof typeof proximity] as number) ?? null;
        return {
          radiusM: r,
          locations: n,
          locationsPct: locations > 0 ? (n / locations) * 100 : null,
          spaces: v,
          spacesPct: spaces !== null && spaces > 0 && v !== null ? (v / spaces) * 100 : null,
        };
      }),
    },
    networkInBuffersKm: inBuffers?.km ?? null,
  };
}

// ---------------------------------------------------------------------------
// Inventário paginado (PRD §2.8) e completude (diagnóstico de dados)
// ---------------------------------------------------------------------------

export type InventoryRow = {
  id: number;
  osmType: string;
  osmId: number;
  name: string | null;
  neighborhood: string | null;
  parkingType: string | null;
  capacity: number | null;
  capacityRaw: string | null;
  accessClass: string;
  covered: string | null;
  fee: string | null;
  lit: string | null;
  operator: string | null;
  geomKind: string;
  osmTimestamp: string | null;
};

export async function getInventoryPage(
  db: Db,
  q: ParkingQuery,
  options: { search?: string; page?: number; pageSize?: number; sort?: "bairro" | "capacidade" | "nome" } = {},
): Promise<{ rows: InventoryRow[]; total: number }> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(500, Math.max(10, options.pageSize ?? 50));
  // O inventário mostra tudo o que está no território (não aplica o cenário).
  const attrs = attributeSql(q, "p");
  const territory =
    q.neighborhoodId != null
      ? sql`p.in_municipality AND p.neighborhood_id = ${q.neighborhoodId}`
      : sql`p.in_municipality`;
  const search = options.search?.trim()
    ? sql`AND (p.name ILIKE ${"%" + options.search.trim() + "%"} OR p.operator ILIKE ${"%" + options.search.trim() + "%"} OR n.name ILIKE ${"%" + options.search.trim() + "%"})`
    : sql``;
  const orderBy =
    options.sort === "capacidade"
      ? sql`p.capacity DESC NULLS LAST, p.name NULLS LAST`
      : options.sort === "nome"
        ? sql`p.name NULLS LAST, n.name NULLS LAST`
        : sql`n.name NULLS LAST, p.name NULLS LAST`;

  const [count] = (
    await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n
      FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
      WHERE ${territory} AND ${attrs} ${search}`)
  ).rows;

  const rows = await db.execute<InventoryRow & { osm_timestamp: string | null }>(sql`
    SELECT p.id, p.osm_type AS "osmType", p.osm_id AS "osmId", p.name, n.name AS neighborhood,
      p.parking_type AS "parkingType", p.capacity, p.capacity_raw AS "capacityRaw",
      p.access_class AS "accessClass", p.covered, p.fee, p.lit, p.operator,
      p.geom_kind AS "geomKind",
      to_char(p.osm_timestamp, 'YYYY-MM-DD') AS osm_timestamp
    FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
    WHERE ${territory} AND ${attrs} ${search}
    ORDER BY ${orderBy}
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);

  return {
    total: count?.n ?? 0,
    rows: rows.rows.map((r) => ({ ...r, osmTimestamp: r.osm_timestamp })),
  };
}

export type CompletenessRow = { attribute: string; label: string; filled: number; invalid: number; missing: number; total: number };

/** Completude por atributo: diagnóstico do inventário OSM, não avaliação de qualidade. */
export async function getCompleteness(db: Db, q: ParkingQuery): Promise<CompletenessRow[]> {
  const where = sql`p.in_municipality AND ${attributeSql(q, "p")}`;
  const [row] = (
    await db.execute<{
      total: number;
      name: number;
      parking_type: number;
      capacity: number;
      capacity_invalid: number;
      access: number;
      covered: number;
      fee: number;
      lit: number;
      surveillance: number;
      operator: number;
      opening_hours: number;
      cargo: number;
      check_date: number;
    }>(sql`
      SELECT count(*)::int AS total,
        count(p.name)::int AS name,
        count(p.parking_type)::int AS parking_type,
        count(p.capacity)::int AS capacity,
        count(*) FILTER (WHERE p.capacity IS NULL AND p.capacity_raw IS NOT NULL)::int AS capacity_invalid,
        count(p.access)::int AS access,
        count(p.covered)::int AS covered,
        count(p.fee)::int AS fee,
        count(p.lit)::int AS lit,
        count(p.surveillance)::int AS surveillance,
        count(p.operator)::int AS operator,
        count(p.opening_hours)::int AS opening_hours,
        count(p.cargo_bike)::int AS cargo,
        count(*) FILTER (WHERE p.tags ? 'check_date' OR p.tags ? 'survey:date')::int AS check_date
      FROM bicycle_parking p WHERE ${where}`)
  ).rows;
  if (!row) return [];
  const total = row.total;
  const make = (attribute: string, label: string, filled: number, invalid = 0): CompletenessRow => ({
    attribute,
    label,
    filled,
    invalid,
    missing: total - filled - invalid,
    total,
  });
  return [
    make("parking_type", "Tipo de estrutura", row.parking_type),
    make("capacity", "Capacidade (vagas)", row.capacity, row.capacity_invalid),
    make("access", "Acesso", row.access),
    make("covered", "Cobertura", row.covered),
    make("fee", "Gratuidade", row.fee),
    make("lit", "Iluminação", row.lit),
    make("surveillance", "Vigilância", row.surveillance),
    make("operator", "Operador", row.operator),
    make("opening_hours", "Horário", row.opening_hours),
    make("cargo_bike", "Bicicletas de carga", row.cargo),
    make("check_date", "Data de verificação", row.check_date),
  ];
}

// ---------------------------------------------------------------------------
// Detalhe de um local (PRD §2.4)
// ---------------------------------------------------------------------------

export type ParkingDetail = {
  osmType: string;
  osmId: number;
  name: string | null;
  neighborhood: string | null;
  neighborhoodConflict: boolean;
  inMunicipality: boolean;
  parkingType: string | null;
  capacity: number | null;
  capacityRaw: string | null;
  access: string | null;
  accessClass: string;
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
  geomKind: string;
  osmVersion: number | null;
  osmTimestamp: string | null;
  tags: Record<string, string>;
  nearest: { osmType: string; osmId: number; distanceM: number; name: string | null } | null;
  alternatives: { radiusM: number; locations: number; spaces: number | null }[];
};

export async function getParkingDetail(
  db: Db,
  q: ParkingQuery,
  osmType: string,
  osmId: number,
  radii: readonly number[] = [100, 200, 500],
): Promise<ParkingDetail | null> {
  const row = (
    await db.execute<Record<string, unknown>>(sql`
      SELECT p.osm_type, p.osm_id, p.name, n.name AS neighborhood, p.neighborhood_conflict, p.in_municipality,
        p.parking_type, p.capacity, p.capacity_raw, p.access, p.access_class, p.covered, p.indoor, p.fee,
        p.lit, p.surveillance, p.operator, p.operator_type, p.ownership, p.opening_hours, p.maxstay,
        p.cargo_bike, p.cargo_capacity, p.geom_kind, p.osm_version,
        to_char(p.osm_timestamp, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS osm_timestamp, p.tags
      FROM bicycle_parking p LEFT JOIN parking_neighborhood n ON n.id = p.neighborhood_id
      WHERE p.osm_type = ${osmType} AND p.osm_id = ${osmId}`)
  ).rows[0] as
    | (ParkingDetail & { parking_type: string | null; capacity_raw: string | null; access_class: string; neighborhood_conflict: boolean; in_municipality: boolean; geom_kind: string; osm_version: number | null })
    | undefined;
  if (!row) return null;

  const candidates = candidatesSql(q, "c");
  const [nearest] = (
    await db.execute<{ osm_type: string; osm_id: number; distance_m: number; name: string | null }>(sql`
      SELECT c.osm_type, c.osm_id, ST_Distance(p.point_m, c.point_m) AS distance_m, c.name
      FROM bicycle_parking p, bicycle_parking c
      WHERE p.osm_type = ${osmType} AND p.osm_id = ${osmId}
        AND ${candidates} AND c.id <> p.id
      ORDER BY c.point_m <-> p.point_m, c.id LIMIT 1`)
  ).rows;

  const alternatives = await db.execute<{ raio: number; locations: number; spaces: number | null }>(sql`
    SELECT r.raio,
      count(c.id)::int AS locations,
      sum(c.capacity)::int AS spaces
    FROM (SELECT unnest(${intList(radii)}) AS raio) r
    LEFT JOIN LATERAL (
      SELECT c.id, c.capacity
      FROM bicycle_parking p JOIN bicycle_parking c
        ON ${candidates} AND c.id <> p.id AND ST_DWithin(p.point_m, c.point_m, r.raio)
      WHERE p.osm_type = ${osmType} AND p.osm_id = ${osmId}
    ) c ON TRUE
    GROUP BY r.raio`);

  return {
    ...row,
    parkingType: row.parking_type,
    capacityRaw: row.capacity_raw,
    accessClass: row.access_class,
    neighborhoodConflict: row.neighborhood_conflict,
    inMunicipality: row.in_municipality,
    geomKind: row.geom_kind,
    osmVersion: row.osm_version,
    alternatives: alternatives.rows.map((a) => ({ radiusM: a.raio, locations: a.locations, spaces: a.spaces })),
    nearest: nearest ? { osmType: nearest.osm_type, osmId: nearest.osm_id, distanceM: nearest.distance_m, name: nearest.name } : null,
  };
}
