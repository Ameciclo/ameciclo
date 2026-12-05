import { sql } from "drizzle-orm";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

import { at, atPoint, openSpatialDb, spatialDbAvailable, type SpatialDb } from "./test-db";
import { syncParking } from "./sync";
import type { ParkingSnapshot } from "./snapshot";
import type { AreaDraft, DestinationDraft, DraftGeometry, ParkingDraft, PolygonParts, StreetDraft } from "./transform";
import { toDestinationDraft, toParkingDraft, toStreetDraft } from "./transform";
import type { RawNode, RawWay } from "./osm";
import { getAlternatives, getCoverage, getCyclingStats, getDestinationMatrix, getInventoryPage, getKnnCurve, getNeighborhoodStats, getParkingDetail, getParkingSummary } from "./analysis";

// Testes espaciais do observatório, contra um PostGIS de verdade (docker-compose).
// Sem banco disponível (o CI), o arquivo inteiro é pulado. As fixtures são
// sintéticas e calculáveis à mão: distâncias nominais em metros convertidas para
// graus pelas séries de comprimento de grau, com erro de centímetros sobre a
// projeção UTM (AC-30).

const dbAvailable = await spatialDbAvailable();

describe.skipIf(!dbAvailable)("observatório de paraciclos (espacial)", () => {
  let spatial: SpatialDb;

  beforeAll(async () => {
    spatial = await openSpatialDb();
  });

  afterAll(async () => {
    await spatial?.close();
  });

  // -----------------------------------------------------------------------
  // Construtores de fixture
  // -----------------------------------------------------------------------

  const node = (id: number, tags: Record<string, string>, eastM: number, northM: number): RawNode => ({ type: "node", id, ...atPoint(eastM, northM), tags });
  const wayLine = (id: number, tags: Record<string, string>, from: [number, number], to: [number, number]): RawWay => ({
    type: "way",
    id,
    tags,
    geometry: [atPoint(from[0], from[1]), atPoint(to[0], to[1])],
  });

  const rectRing = (e0: number, n0: number, e1: number, n1: number): [number, number][] => [at(e0, n0), at(e1, n0), at(e1, n1), at(e0, n1), at(e0, n0)];
  const rectPolygon = (e0: number, n0: number, e1: number, n1: number): PolygonParts => ({
    kind: "polygon",
    outer: { type: "MultiPolygon", coordinates: [[rectRing(e0, n0, e1, n1)]] },
    inner: null,
  });

  const municipalityRect = (e0: number, n0: number, e1: number, n1: number) => ({ relationId: 303585, name: "Recife", uf: "PE", geometry: rectPolygon(e0, n0, e1, n1), tags: {} });

  const bairro = (osmId: number, name: string, e0: number, n0: number, e1: number, n1: number): AreaDraft => ({
    osmType: "relation",
    osmId,
    name,
    adminLevel: 10,
    geometry: rectPolygon(e0, n0, e1, n1),
    tags: { name },
  });

  const parkingNode = (id: number, eastM: number, northM: number, tags: Record<string, string> = {}): ParkingDraft =>
    toParkingDraft(node(id, { amenity: "bicycle_parking", ...tags }, eastM, northM));

  const destinationNode = (id: number, eastM: number, northM: number, tags: Record<string, string>): DestinationDraft | null =>
    toDestinationDraft(node(id, tags, eastM, northM));

  const street = (id: number, from: [number, number], to: [number, number], tags: Record<string, string> = {}): StreetDraft | null =>
    toStreetDraft(wayLine(id, { highway: "residential", ...tags }, from, to));

  type FixtureOptions = {
    municipality?: { relationId: number; name: string; uf: string; geometry: PolygonParts; tags: Record<string, string> };
    neighborhoods?: AreaDraft[];
    parking?: ParkingDraft[];
    destinations?: DestinationDraft[];
    entrances?: { osmId: number; eastM: number; northM: number; access?: string }[];
    streets?: StreetDraft[];
  };

  const snapshot = (options: FixtureOptions = {}): ParkingSnapshot => ({
    timestamp: "2026-12-05T02:30:35Z",
    endpoint: "test",
    municipality: options.municipality ?? municipalityRect(-1000, -1000, 1000, 1000),
    municipalityRejections: [],
    neighborhoods: options.neighborhoods ?? [],
    neighborhoodRejections: [],
    parking: options.parking ?? [],
    parkingRejections: [],
    parkingRelationMemberWayIds: new Set(),
    destinations: options.destinations ?? [],
    destinationRejections: [],
    entrances: (options.entrances ?? []).map((e) => ({ osmId: e.osmId, access: e.access ?? null, ...atPoint(e.eastM, e.northM) })),
    streets: options.streets ?? [],
  });

  let municipalityId = 1;
  const load = async (options: FixtureOptions = {}) => {
    const summary = await syncParking(spatial.db, snapshot(options), {
      triggeredBy: "spatial.test",
      minCounts: { parking: 0, streets: 0, neighborhoods: 0, destinations: 0 },
    });
    municipalityId = summary.municipalityId;
    return summary;
  };

  const query = () => ({ municipalityId });

  // -----------------------------------------------------------------------
  // AC-05, AC-30: três estacionamentos em linha a 0, 30 e 100 m
  // -----------------------------------------------------------------------

  it("AC-05: vizinho mais próximo em linha — média 43,33 m, mediana 30 m, D8 indisponível", async () => {
    await load({ parking: [parkingNode(1, 0, 0), parkingNode(2, 30, 0), parkingNode(3, 100, 0)] });
    const knn = await getKnnCurve(spatial.db, query());
    const first = knn.curve.find((c) => c.j === 1);
    const second = knn.curve.find((c) => c.j === 2);
    // AC-30: distâncias medidas em metros na projeção métrica, não em graus.
    expect(first?.n).toBe(3);
    expect(first?.averageM).toBeCloseTo(130 / 3, 1);
    expect(first?.medianM).toBeCloseTo(30, 1);
    // Três pontos: cada um tem dois vizinhos. No segundo vizinho, as distâncias
    // são 100, 70 e 100 (as pontas enxergam o ponto distante).
    expect(second?.n).toBe(3);
    expect(second?.medianM).toBeCloseTo(100, 1);
    expect(knn.curve.length).toBe(2);
    // Só a origem do meio tem dois vizinhos; nenhuma tem oito: D8 indisponível, não zero.
    expect(knn.d8).toBeNull();
    expect(knnsCensored(knn, 8)).toBeGreaterThan(0);
  });

  const knnsCensored = (knn: Awaited<ReturnType<typeof getKnnCurve>>, j: number) =>
    knn.censoredByJ.find((c) => c.j === j)?.n ?? 0;

  // -----------------------------------------------------------------------
  // AC-06/AC-08: uma origem e oito candidatos fora do município, dentro da faixa
  // -----------------------------------------------------------------------

  it("AC-06/AC-08: oito candidatos a 1010, 1020, ..., 1080 m — oitavo vizinho 1080 m, D8 1045 m; fora do município conta na proximidade e não no inventário", async () => {
    const candidates = Array.from({ length: 8 }, (_, i) => parkingNode(10 + i, 1010 + i * 10, 0));
    await load({ parking: [parkingNode(1, 0, 0), ...candidates] });
    const summary = await getParkingSummary(spatial.db, query());
    // O candidato fora do município não entra nos totais do inventário municipal.
    expect(summary.total).toBe(1);

    const knn = await getKnnCurve(spatial.db, query());
    expect(knn.origins).toBe(1);
    const eighth = knn.curve.find((c) => c.j === 8);
    expect(eighth?.medianM).toBeCloseTo(1080, 0);
    expect(knn.d8?.averageM).toBeCloseTo((1010 + 1080) / 2, 0);
  });

  // -----------------------------------------------------------------------
  // AC-07: o vizinho mais próximo está fora do bairro
  // -----------------------------------------------------------------------

  it("AC-07: vizinho de outro bairro entra na distância e não no total do bairro", async () => {
    const a = bairro(100, "Bairro A", -1000, -1000, 0, 1000);
    const b = bairro(101, "Bairro B", 0, -1000, 1000, 1000);
    await load({ neighborhoods: [a, b], parking: [parkingNode(1, -50, 0), parkingNode(2, 10, 0), parkingNode(3, 900, 900)] });
    const bairroA = (await spatial.db.execute<{ id: number }>(sql`SELECT id::int AS id FROM parking_neighborhood WHERE name = 'Bairro A'`)).rows[0]!.id;
    const knn = await getKnnCurve(spatial.db, { ...query(), neighborhoodId: bairroA });
    expect(knn.origins).toBe(1);
    expect(knn.curve[0]?.medianM).toBeCloseTo(60, 0);
    const stats = await getNeighborhoodStats(spatial.db, query());
    expect(stats.find((s) => s.name === "Bairro A")?.locations).toBe(1);
    expect(stats.find((s) => s.name === "Bairro B")?.locations).toBe(2);
  });

  // -----------------------------------------------------------------------
  // AC-09: candidato mais distante que o limite observável — censurado
  // -----------------------------------------------------------------------

  it("AC-09: distância ao candidato supera a área de extração garantida — censurado, não fictício", async () => {
    // Origens a 50 m da divisa oeste e a 300 m da leste: a área garantida vai
    // até ~1050 m e ~1300 m delas. O único candidato está a 1650 m de ambas:
    // dentro do recorte extraído, mas não comprovável para nenhuma.
    await load({ parking: [parkingNode(1, -950, 0), parkingNode(2, 700, 0)] });
    const knn = await getKnnCurve(spatial.db, query());
    expect(knn.curve).toHaveLength(0);
    expect(knnsCensored(knn, 1)).toBe(2);
  });

  // -----------------------------------------------------------------------
  // AC-10: estacionamento sem bairro identificado; cobertura de bairros < 100%
  // -----------------------------------------------------------------------

  it("AC-10: sem polígono de bairro cobrindo o ponto — fica sem bairro, sem fabricar limite", async () => {
    const a = bairro(100, "Bairro A", -1000, -1000, 0, 1000);
    const b = bairro(101, "Bairro B", 0, 0, 1000, 1000);
    const summary = await load({ neighborhoods: [a, b], parking: [parkingNode(1, 500, -500)] });
    // O ponto está no quadrante sudeste, sem bairro: o retrato continua válido.
    expect(summary.report.parking.total).toBe(1);
    expect(summary.report.neighborhoods.coveragePercent).toBeLessThan(100);
    const detail = await getParkingDetail(spatial.db, query(), "node", 1);
    expect(detail?.neighborhood).toBeNull();
    const stats = await getNeighborhoodStats(spatial.db, query());
    expect(stats.reduce((sum, s) => sum + s.locations, 0)).toBe(0);
  });

  // -----------------------------------------------------------------------
  // AC-11: bairros sobrepostos — atribuição única com conflito documentado
  // -----------------------------------------------------------------------

  it("AC-11: polígonos de bairro sobrepostos — o local é atribuído uma única vez", async () => {
    const small = bairro(100, "Menor", -200, -200, 0, 0);
    const big = bairro(101, "Maior", -1000, -1000, 1000, 1000);
    await load({ neighborhoods: [small, big], parking: [parkingNode(1, -100, -100)] });
    const detail = await getParkingDetail(spatial.db, query(), "node", 1);
    expect(detail?.neighborhood).toBe("Menor");
    expect(detail?.neighborhoodConflict).toBe(true);
    const stats = await getNeighborhoodStats(spatial.db, query());
    expect(stats.find((s) => s.name === "Menor")?.locations).toBe(1);
    expect(stats.find((s) => s.name === "Maior")?.locations).toBe(0);
  });

  // -----------------------------------------------------------------------
  // AC-12: dois buffers sobre o mesmo trecho — união, não soma
  // -----------------------------------------------------------------------

  it("AC-12: dois estacionamentos cobrem o mesmo trecho — cobertura única da malha, não dobrada", async () => {
    const street1 = street(1, [-50, 0], [50, 0]);
    expect(street1).not.toBeNull();
    await load({ parking: [parkingNode(1, 0, 15), parkingNode(2, 0, 15)], streets: [street1!] });
    const coverage = await getCoverage(spatial.db, query(), 25);
    // ~40 m de um trecho de 100 m, pela união dos buffers — não 80%.
    expect(coverage.streets.totalM).toBeCloseTo(100, 0);
    expect(coverage.streets.coveragePct ?? 0).toBeGreaterThan(35);
    expect(coverage.streets.coveragePct ?? 0).toBeLessThan(45);
  });

  // -----------------------------------------------------------------------
  // AC-13: quatro escolas, duas com estacionamento a até 50 m — cobertura 50%
  // -----------------------------------------------------------------------

  it("AC-13: cobertura de escolas no raio de 50 m — metade das mapeadas", async () => {
    const schools = [
      destinationNode(21, 0, 49.9, { amenity: "school", name: "Escola 1" }),
      destinationNode(22, 0, -30, { amenity: "school", name: "Escola 2" }),
      destinationNode(23, 0, 50.3, { amenity: "school", name: "Escola 3" }),
      destinationNode(24, 0, 300, { amenity: "school", name: "Escola 4" }),
    ].filter((s): s is DestinationDraft => s !== null);
    await load({ parking: [parkingNode(1, 0, 0)], destinations: schools });
    const matrix = await getDestinationMatrix(spatial.db, query(), [25, 50]);
    const escolas = matrix.find((m) => m.category === "escolas");
    expect(escolas?.destinations).toBe(4);
    expect(escolas?.byMethod.point).toBe(4);
    const r50 = escolas?.coverage.find((c) => c.radiusM === 50);
    expect(r50?.within).toBe(2);
    expect(r50?.coveragePct).toBeCloseTo(50, 3);
    const r25 = escolas?.coverage.find((c) => c.radiusM === 25);
    // A escola a 30 m e a de 49,9 m estão fora dos 25 m: nenhuma no raio menor.
    expect(r25?.within).toBe(0);
  });

  // -----------------------------------------------------------------------
  // AC-14/AC-15: entradas e métodos de distância
  // -----------------------------------------------------------------------

  it("AC-14: destino com duas entradas perto dos mesmos estacionamentos — cada um conta uma vez", async () => {
    // Escola desenhada como polígono, com duas entradas identificadas.
    const schoolWay: RawWay = {
      type: "way",
      id: 30,
      tags: { amenity: "school", name: "Escola Poligonal" },
      geometry: rectRing(190, -10, 210, 10).map(([lon, lat]) => ({ lat, lon })),
    };
    const school = toDestinationDraft(schoolWay);
    expect(school?.geometry.kind).toBe("polygon");
    await load({
      parking: [parkingNode(1, 180, 0, { capacity: "6" }), parkingNode(2, 185, 3, { capacity: "4" })],
      destinations: [school!],
      entrances: [
        { osmId: 90, eastM: 192, northM: 0 },
        { osmId: 91, eastM: 195, northM: 5 },
      ],
    });
    const matrix = await getDestinationMatrix(spatial.db, query(), [50]);
    const escolas = matrix.find((m) => m.category === "escolas");
    // Duas entradas não dobram a contagem: um destino coberto, vagas 6+4 uma vez cada.
    expect(escolas?.byMethod.entrance).toBe(1);
    const r50 = escolas?.coverage.find((c) => c.radiusM === 50);
    expect(r50?.within).toBe(1);
    expect(r50?.spaces).toBe(10);
    // Vizinho mais próximo: o estacionamento de 4 vagas está a ~7,6 m da entrada.
    expect(escolas?.medianNearestM).toBeCloseTo(7.6, 0);
  });

  it("AC-15: escola sem entradas usa a geometria e informa o método", async () => {
    const school = destinationNode(31, 40, 0, { amenity: "school", name: "Escola Ponto" });
    await load({ parking: [parkingNode(1, 0, 0)], destinations: [school!] });
    const matrix = await getDestinationMatrix(spatial.db, query(), [50]);
    const escolas = matrix.find((m) => m.category === "escolas");
    expect(escolas?.byMethod.point).toBe(1);
    expect(escolas?.medianNearestM).toBeCloseTo(40, 0);
  });

  // -----------------------------------------------------------------------
  // AC-16: estacionamento privado perto de escola — qualquer oferta sim, livre não
  // -----------------------------------------------------------------------

  it("AC-16: `private` conta no cenário qualquer e fica fora do cenário livre", async () => {
    const school = destinationNode(41, 60, 0, { amenity: "school", name: "Escola X" });
    await load({
      parking: [parkingNode(1, 0, 0, { access: "yes" }), parkingNode(2, 55, 0, { access: "private" })],
      destinations: [school!],
    });
    const qualquer = await getDestinationMatrix(spatial.db, { ...query(), scenario: "qualquer" }, [50]);
    const livre = await getDestinationMatrix(spatial.db, { ...query(), scenario: "livre" }, [50]);
    expect(qualquer.find((m) => m.category === "escolas")?.coverage[0]?.within).toBe(1);
    expect(livre.find((m) => m.category === "escolas")?.coverage[0]?.within).toBe(0);
  });

  // -----------------------------------------------------------------------
  // AC-19: filtro de livre acesso recalcula KNN com os candidatos elegíveis
  // -----------------------------------------------------------------------

  it("AC-19: cenário livre exclui o vizinho privado e recalcula a distância", async () => {
    await load({
      parking: [
        parkingNode(1, 0, 0, { access: "yes" }),
        parkingNode(2, 0, 10, { access: "private" }),
        parkingNode(3, 0, 100, { access: "yes" }),
      ],
    });
    const qualquer = await getKnnCurve(spatial.db, { ...query(), scenario: "qualquer" });
    const livre = await getKnnCurve(spatial.db, { ...query(), scenario: "livre" });
    // Qualquer: origens em 0, 10 e 100 — vizinhos 10, 10 e 90 → mediana 10.
    // Livre: o privado sai; as origens 0 e 100 se olham a 100 m → mediana 100.
    expect(qualquer.curve[0]?.medianM).toBeCloseTo(10, 0);
    expect(qualquer.origins).toBe(3);
    expect(livre.curve[0]?.medianM).toBeCloseTo(100, 0);
    expect(livre.origins).toBe(2);
  });

  // -----------------------------------------------------------------------
  // AC-20: nenhuma capacidade conhecida — vagas indisponíveis, não zero
  // -----------------------------------------------------------------------

  it("AC-20: conjunto sem capacidade válida — vagas nulas, não zero", async () => {
    await load({
      parking: [parkingNode(1, 0, 0), parkingNode(2, 10, 0, { capacity: "muitas" })],
    });
    const summary = await getParkingSummary(spatial.db, query());
    expect(summary.total).toBe(2);
    expect(summary.knownSpaces).toBeNull();
    expect(summary.withCapacity).toBe(0);
    expect(summary.capacityAverage).toBeNull();
    const completeness = await getInventoryPage(spatial.db, query());
    expect(completeness.rows[0]?.capacity).toBeNull();
    expect(completeness.rows[1]?.capacityRaw).toBe("muitas");
  });

  // -----------------------------------------------------------------------
  // AC-02 (nível banco): capacidades 4, 0, ausente, 6 e inválida
  // -----------------------------------------------------------------------

  it("AC-02: 4, 0, ausente, 6 e inválida — 10 vagas, 3 válidas, 60% de completude", async () => {
    await load({
      parking: [
        parkingNode(1, 0, 0, { capacity: "4" }),
        parkingNode(2, 10, 0, { capacity: "0" }),
        parkingNode(3, 20, 0, {}),
        parkingNode(4, 30, 0, { capacity: "6" }),
        parkingNode(5, 40, 0, { capacity: "abc" }),
      ],
    });
    const summary = await getParkingSummary(spatial.db, query());
    expect(summary.total).toBe(5);
    expect(summary.knownSpaces).toBe(10);
    expect(summary.withCapacity).toBe(3);
    expect(summary.capacityCompleteness ?? 0).toBeCloseTo(60, 3);
    expect(summary.capacityAverage ?? 0).toBeCloseTo(10 / 3, 3);
  });

  // -----------------------------------------------------------------------
  // AC-22: sem estacionamentos elegíveis — cobertura 0%, distâncias indisponíveis
  // -----------------------------------------------------------------------

  it("AC-22: só access=no — cobertura de destino 0% com denominador, distância nula", async () => {
    const school = destinationNode(51, 20, 0, { amenity: "school", name: "Escola Y" });
    await load({ parking: [parkingNode(1, 0, 0, { access: "no" })], destinations: [school!] });
    const matrix = await getDestinationMatrix(spatial.db, query(), [50]);
    const escolas = matrix.find((m) => m.category === "escolas");
    expect(escolas?.destinations).toBe(1);
    expect(escolas?.withDistance).toBe(0);
    expect(escolas?.medianNearestM).toBeNull();
    expect(escolas?.coverage[0]?.within).toBe(0);
    // Denominador positivo: 0% é zero mesmo, não "indisponível".
    expect(escolas?.coverage[0]?.coveragePct).toBe(0);
  });

  // -----------------------------------------------------------------------
  // AC-17/AC-18: classificação da rede cicloviária pelas tags
  // -----------------------------------------------------------------------

  it("AC-17/AC-18: `separate` não cria ciclovia no eixo; `segregated` não prova proteção", async () => {
    await load({ parking: [parkingNode(1, 0, 0)] });
    const insert = async (id: number, tags: Record<string, unknown>, hasCycleway: boolean, from: [number, number], to: [number, number]) => {
      await spatial.db.execute(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (await import("drizzle-orm")).sql`
        INSERT INTO cycling_way (osm_id, highway, geom, has_cycleway, built_typology_key, tags)
        VALUES (${id}, ${String(tags.highway ?? "")}, ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify({
          type: "LineString",
          coordinates: [at(from[0], from[1]), at(to[0], to[1])],
        })}), 4326), ${hasCycleway}, ${null}, ${JSON.stringify(tags)}::jsonb)
        ON CONFLICT (osm_id) DO NOTHING`,
      );
    };
    // Ciclovia desenhada separadamente (highway=cycleway).
    await insert(1, { highway: "cycleway" }, true, [-100, 10], [100, 10]);
    // Eixo de rua com cycleway:right=separate: a ciclovia está desenhada ao lado —
    // não se cria uma segunda no eixo (AC-17).
    await insert(2, { highway: "residential", "cycleway:right": "separate" }, false, [-100, 20], [100, 20]);
    // Ciclofaixa com segregated=yes, sem evidência de separação de tráfego motorizado:
    // é ciclofaixa, mas proteção física não confirmada (AC-18).
    await insert(3, { highway: "residential", cycleway: "lane", segregated: "yes" }, true, [-100, 30], [100, 30]);
    // Ciclofaixa com separação explícita: proteção confirmada.
    await insert(4, { highway: "residential", cycleway: "lane", "cycleway:separation": "bollard" }, true, [-100, 40], [100, 40]);

    const stats = await getCyclingStats(spatial.db, query());
    const ciclovia = stats.kmByClass.find((c) => c.classe === "ciclovia");
    const ciclofaixa = stats.kmByClass.find((c) => c.classe === "ciclofaixa");
    expect(ciclovia?.km ?? 0).toBeGreaterThan(0);
    // Só a via desenhada é ciclovia: o eixo com separate não virou uma segunda.
    expect(ciclovia?.km ?? 0).toBeLessThan(0.35);
    expect(ciclofaixa?.km ?? 0).toBeGreaterThan(0.35);
    // segregated=yes sozinho não conta como proteção: só a via com separation explícita.
    expect(stats.protectedKm).toBeGreaterThan(0);
    expect(stats.protectedKm).toBeLessThan(ciclofaixa?.km ?? 1);
    expect(stats.parking.locations).toBe(1);
    expect(stats.parking.withinR.find((r) => r.radiusM === 200)?.locations).toBe(1);
  });

  // -----------------------------------------------------------------------
  // AC-29: reexecução sobre o mesmo snapshot — mesmas contagens
  // -----------------------------------------------------------------------

  it("AC-29: mesma extração, mesma configuração — mesmos números", async () => {
    const options: FixtureOptions = {
      neighborhoods: [bairro(100, "A", -1000, -1000, 0, 1000), bairro(101, "B", 0, -1000, 1000, 1000)],
      parking: [parkingNode(1, -50, 0, { capacity: "8" }), parkingNode(2, 10, 0), parkingNode(3, 900, 900, { access: "yes" })],
      streets: [street(1, [-100, 0], [100, 0])!],
      destinations: [destinationNode(21, 0, 40, { amenity: "school", name: "E" })!],
      entrances: [{ osmId: 90, eastM: -60, northM: 10 }],
    };
    const first = await load(options);
    const firstSummary = await getParkingSummary(spatial.db, query());
    const second = await load(options);
    const secondSummary = await getParkingSummary(spatial.db, query());
    expect(second.report.parking).toEqual(first.report.parking);
    expect(second.report.neighborhoods.insideMunicipality).toBe(first.report.neighborhoods.insideMunicipality);
    expect(secondSummary).toEqual(firstSummary);
    expect(second.runId).toBeGreaterThan(first.runId);
  });

  // -----------------------------------------------------------------------
  // Alternativas no entorno (PRD §6.4)
  // -----------------------------------------------------------------------

  it("alternativas: percentual de origens sem vizinho no raio e média de locais", async () => {
    await load({
      parking: [parkingNode(1, 0, 0), parkingNode(2, 30, 0), parkingNode(3, 31, 0), parkingNode(4, 400, 0)],
    });
    const rows = await getAlternatives(spatial.db, query(), [25, 100, 500]);
    const r25 = rows.find((r) => r.radiusM === 25);
    const r100 = rows.find((r) => r.radiusM === 100);
    const r500 = rows.find((r) => r.radiusM === 500);
    // Origens em 0, 30, 31 e 400: em 25 m, só o par 30/31 tem alternativa.
    expect(r25?.withoutAlternativePct).toBeCloseTo(50, 1);
    // Em 100 m, a origem em 0 alcança o par 30/31: só a origem em 400 fica sozinha.
    expect(r100?.withoutAlternativePct).toBeCloseTo(25, 1);
    expect(r500?.withoutAlternativePct).toBeCloseTo(0, 1);
    expect(r100?.averageLocations ?? 0).toBeGreaterThan(0);
  });

  // -----------------------------------------------------------------------
  // Malha por bairro e detalhe do local (PRD §2.4, §6.2)
  // -----------------------------------------------------------------------

  it("malha de ruas recortada por bairro e detalhe com vizinho e alternativas", async () => {
    await load({
      neighborhoods: [bairro(100, "A", -1000, -1000, 0, 1000), bairro(101, "B", 0, -1000, 1000, 1000)],
      parking: [
        parkingNode(1, -10, 0, { name: "Paraciclo da Praça", capacity: "12", access: "yes" }),
        parkingNode(2, 30, 0),
      ],
      streets: [street(1, [-100, 0], [100, 0])!, street(2, [200, 0], [300, 0])!],
    });
    const stats = await getNeighborhoodStats(spatial.db, query());
    const a = stats.find((s) => s.name === "A");
    const b = stats.find((s) => s.name === "B");
    // Rua de 200 m corta a divisa: 100 m para cada lado; a segunda fica toda em B.
    expect(a?.streetKm ?? 0).toBeCloseTo(0.1, 2);
    expect(b?.streetKm ?? 0).toBeCloseTo(0.2, 2);

    const detail = await getParkingDetail(spatial.db, query(), "node", 1, [25, 100]);
    expect(detail?.name).toBe("Paraciclo da Praça");
    expect(detail?.capacity).toBe(12);
    expect(detail?.accessClass).toBe("livre");
    expect(detail?.nearest?.distanceM).toBeCloseTo(40, 0);
    expect(detail?.alternatives.find((a2) => a2.radiusM === 100)?.locations).toBe(1);
    expect(detail?.alternatives.find((a2) => a2.radiusM === 25)?.locations).toBe(0);
  });
});
