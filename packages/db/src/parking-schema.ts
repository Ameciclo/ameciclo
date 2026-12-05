import {
  bigint,
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Observatório de Paraciclos e Bicicletários
//
// Um retrato do OpenStreetMap por município (piloto: Recife), gravado a cada
// importação numa transação só: se algo falhar, o retrato anterior continua de pé.
// Cada execução deixa uma linha em parking_sync_run com a data do OSM, contagens e
// o relatório da extração (geometrias rejeitadas, cobertura dos polígonos de
// bairros, duplicidades possíveis).
//
// Geometria: original em EPSG:4326 para exibição e exportação; métrica em
// SIRGAS 2000 / UTM 25S (EPSG:31985, configurável por município em srid_metric)
// para toda análise — nunca graus nem Web Mercator. O ponto representativo
// (point_rep/point_m) conduz contagens, densidades, atribuição territorial e KNN;
// a geometria completa conduz buffers de cobertura e distâncias a destinos e à
// rede (PRD §4.2).
// ---------------------------------------------------------------------------

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

// Geometria PostGIS com SRID explícito. Escrita: sql`ST_SetSRID(ST_GeomFromGeoJSON(...), srid)`.
// Leitura: ST_AsGeoJSON(col), como em cycling-schema.
const geometry = (name: string, kind: "Geometry" | "Point" | "LineString" | "MultiPolygon", srid: 4326 | 31985) =>
  customType<{ data: string }>({ dataType: () => `geometry(${kind}, ${srid})` })(name);

export const parkingSyncStatusEnum = pgEnum("parking_sync_status", ["running", "success", "failed"]);

/** Execuções da importação (osm_imports do PRD §4.1): rastreabilidade do retrato corrente. */
export const parkingSyncRun = pgTable("parking_sync_run", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  municipality: text("municipality").notNull(),
  status: parkingSyncStatusEnum("status").notNull().default("running"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  // De onde vieram os dados e a que data o OSM deles estava.
  source: text("source"),
  sourceAsOf: timestamp("source_as_of", { withTimezone: true }),
  methodologyVersion: text("methodology_version").notNull(),
  // Largura da faixa externa extraída em torno do município (metros).
  bufferM: integer("buffer_m").notNull(),
  // Contagens por camada, cobertura de bairros, rejeições, duplicidades possíveis.
  report: jsonb("report").$type<Record<string, unknown>>(),
  error: text("error"),
  triggeredBy: text("triggered_by"),
});

/** Município importado: o limite vem de uma relação OSM configurada por ID. */
export const parkingMunicipality = pgTable(
  "parking_municipality",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    osmRelationId: bigint("osm_relation_id", { mode: "number" }).notNull().unique(),
    name: text("name").notNull(),
    uf: text("uf").notNull(),
    // Projeção métrica das análises deste município (Recife: SIRGAS 2000 / UTM 25S).
    sridMetric: integer("srid_metric").notNull(),
    geom: geometry("geom", "MultiPolygon", 4326).notNull(),
    geomM: geometry("geom_m", "MultiPolygon", 31985).notNull(),
    areaKm2: doublePrecision("area_km2"),
    ...timestamps,
  },
  (t) => [index("parking_municipality_geom_idx").using("gist", t.geom)],
);

/** Bairros: polígonos OSM de limite administrativo validados para o município. */
export const parkingNeighborhood = pgTable(
  "parking_neighborhood",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    municipalityId: integer("municipality_id")
      .notNull()
      .references(() => parkingMunicipality.id, { onDelete: "cascade" }),
    osmType: text("osm_type").notNull(),
    osmId: bigint("osm_id", { mode: "number" }).notNull(),
    name: text("name").notNull(),
    adminLevel: integer("admin_level"),
    geom: geometry("geom", "MultiPolygon", 4326).notNull(),
    geomM: geometry("geom_m", "MultiPolygon", 31985).notNull(),
    areaKm2: doublePrecision("area_km2").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    unique("parking_neighborhood_osm_unique").on(t.municipalityId, t.osmType, t.osmId),
    index("parking_neighborhood_geom_idx").using("gist", t.geom),
    index("parking_neighborhood_geom_m_idx").using("gist", t.geomM),
  ],
);

/**
 * Local de estacionamento mapeado (amenity=bicycle_parking). Identidade OSM
 * (osm_type + osm_id); capacidade válida em vagas, zero explícito é zero e
 * ausente é desconhecido (capacity_raw preserva o texto original).
 */
export const bicycleParking = pgTable(
  "bicycle_parking",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    runId: integer("run_id")
      .notNull()
      .references(() => parkingSyncRun.id, { onDelete: "cascade" }),
    osmType: text("osm_type").notNull(),
    osmId: bigint("osm_id", { mode: "number" }).notNull(),
    osmVersion: integer("osm_version"),
    // Data de edição do elemento no OSM, nunca de instalação do estacionamento.
    osmTimestamp: timestamp("osm_timestamp", { withTimezone: true }),
    name: text("name"),
    parkingType: text("parking_type"),
    capacity: integer("capacity"),
    capacityRaw: text("capacity_raw"),
    access: text("access"),
    // livre | condicionado | restrito | nao_informado | outro
    accessClass: text("access_class").notNull(),
    covered: text("covered"),
    indoor: text("indoor"),
    fee: text("fee"),
    lit: text("lit"),
    surveillance: text("surveillance"),
    operator: text("operator"),
    operatorType: text("operator_type"),
    ownership: text("ownership"),
    openingHours: text("opening_hours"),
    maxstay: text("maxstay"),
    cargoBike: text("cargo_bike"),
    cargoCapacity: integer("cargo_capacity"),
    // point | line | polygon: como o estacionamento está desenhado no OSM.
    geomKind: text("geom_kind").notNull(),
    geom: geometry("geom", "Geometry", 4326).notNull(),
    // Geometria original projetada em metros: buffers de cobertura e distâncias.
    geomM: geometry("geom_m", "Geometry", 31985).notNull(),
    pointRep: geometry("point_rep", "Point", 4326).notNull(),
    pointM: geometry("point_m", "Point", 31985).notNull(),
    inMunicipality: boolean("in_municipality").notNull(),
    neighborhoodId: integer("neighborhood_id").references(() => parkingNeighborhood.id),
    // O ponto representativo caiu em mais de um polígono de bairro: conflito documentado.
    neighborhoodConflict: boolean("neighborhood_conflict").notNull().default(false),
    // Distância do ponto representativo ao limite da área de extração garantida
    // (município + faixa): usada para censurar KNN e proximidades (PRD §3.2, §6.3).
    distanceToEdgeM: doublePrecision("distance_to_edge_m").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    unique("bicycle_parking_osm_unique").on(t.osmType, t.osmId),
    index("bicycle_parking_geom_idx").using("gist", t.geom),
    index("bicycle_parking_point_m_idx").using("gist", t.pointM),
    index("bicycle_parking_municipality_idx").on(t.inMunicipality),
    index("bicycle_parking_neighborhood_idx").on(t.neighborhoodId),
  ],
);

/** Destino urbano (escolas, saúde, comércio, transporte...), com as categorias que atende. */
export const parkingDestination = pgTable(
  "parking_destination",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    osmType: text("osm_type").notNull(),
    osmId: bigint("osm_id", { mode: "number" }).notNull(),
    name: text("name"),
    // Categorias do dicionário (PRD §5.1): um destino pode pertencer a mais de uma.
    categories: text("categories").array().notNull(),
    geom: geometry("geom", "Geometry", 4326).notNull(),
    // Geometria original projetada em metros, para as distâncias aos destinos.
    geomM: geometry("geom_m", "Geometry", 31985).notNull(),
    pointRep: geometry("point_rep", "Point", 4326).notNull(),
    pointM: geometry("point_m", "Point", 31985).notNull(),
    geomKind: text("geom_kind").notNull(),
    // Como a distância a este destino é medida: entrance | geometry | point (PRD §5.2).
    distanceMethod: text("distance_method"),
    inMunicipality: boolean("in_municipality").notNull(),
    neighborhoodId: integer("neighborhood_id").references(() => parkingNeighborhood.id),
    distanceToEdgeM: doublePrecision("distance_to_edge_m").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    unique("parking_destination_osm_unique").on(t.osmType, t.osmId),
    index("parking_destination_geom_idx").using("gist", t.geom),
    index("parking_destination_point_m_idx").using("gist", t.pointM),
    index("parking_destination_municipality_idx").on(t.inMunicipality),
    index("parking_destination_neighborhood_idx").on(t.neighborhoodId),
  ],
);

/** Entradas de destinos: nós entrance=* cobertos pela geometria do próprio destino. */
export const parkingDestinationEntrance = pgTable(
  "parking_destination_entrance",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    destinationId: integer("destination_id")
      .notNull()
      .references(() => parkingDestination.id, { onDelete: "cascade" }),
    // Identidade OSM do nó de entrada: uma mesma entrada pode servir a dois
    // destinos que se sobrepõem (um centro esportivo dentro de um parque).
    osmId: bigint("osm_id", { mode: "number" }).notNull(),
    access: text("access"),
    // false quando o próprio nó diz access=no/private: fora do cálculo principal.
    eligible: boolean("eligible").notNull(),
    geom: geometry("geom", "Point", 4326).notNull(),
    pointM: geometry("point_m", "Point", 31985).notNull(),
  },
  (t) => [index("parking_destination_entrance_geom_idx").using("gist", t.geom), index("parking_destination_entrance_point_m_idx").using("gist", t.pointM), index("parking_destination_entrance_destination_idx").on(t.destinationId), index("parking_destination_entrance_osm_idx").on(t.osmId)],
);

/**
 * Eixos da malha de ruas (PRD §6.5), como vieram do OSM, com comprimento total e
 * comprimento dentro do município. O recorte por território fica em
 * parking_street_clip.
 */
export const parkingStreetSegment = pgTable(
  "parking_street_segment",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    osmId: bigint("osm_id", { mode: "number" }).notNull().unique(),
    name: text("name"),
    highwayClass: text("highway_class").notNull(),
    serviceType: text("service_type"),
    geom: geometry("geom", "LineString", 4326).notNull(),
    geomM: geometry("geom_m", "LineString", 31985).notNull(),
    lengthM: doublePrecision("length_m").notNull(),
    lengthInMunicipalityM: doublePrecision("length_in_municipality_m").notNull(),
    inMunicipality: boolean("in_municipality").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    index("parking_street_segment_geom_idx").using("gist", t.geom),
    index("parking_street_segment_geom_m_idx").using("gist", t.geomM),
    index("parking_street_segment_class_idx").on(t.highwayClass),
    index("parking_street_segment_municipality_idx").on(t.inMunicipality),
  ],
);

/**
 * Trechos de rua recortados a um território (denominador L do PRD §6.2 e base da
 * cobertura viária): neighborhood_id nulo = recorte no município. Gravado na
 * importação, com geometria métrica, para que as métricas por bairro não recalculem
 * a interseção a cada consulta.
 */
export const parkingStreetClip = pgTable(
  "parking_street_clip",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    streetId: integer("street_id")
      .notNull()
      .references(() => parkingStreetSegment.id, { onDelete: "cascade" }),
    neighborhoodId: integer("neighborhood_id").references(() => parkingNeighborhood.id, { onDelete: "cascade" }),
    geomM: geometry("geom_m", "Geometry", 31985).notNull(),
    lengthM: doublePrecision("length_m").notNull(),
    ...timestamps,
  },
  (t) => [
    unique("parking_street_clip_unique").on(t.streetId, t.neighborhoodId),
    index("parking_street_clip_geom_m_idx").using("gist", t.geomM),
    index("parking_street_clip_neighborhood_idx").on(t.neighborhoodId),
  ],
);
