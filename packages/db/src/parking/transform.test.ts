import { describe, expect, it } from "vitest";

import type { RawNode, RawRelation, RawWay } from "./osm";
import { parseOsmGeo } from "./osm";
import { accessClass, destinationCategories, toAreaDraft, toDestinationDraft, toParkingDraft, toStreetDraft, wayGeometry } from "./transform";

// Respostas mínimas no formato `out geom meta`, como as que o Overpass devolve.
const node = (id: number, tags: Record<string, string>, lat = -8.05, lon = -34.9): RawNode => ({ type: "node", id, lat, lon, version: 1, timestamp: "2026-01-01T00:00:00Z", tags });
const way = (id: number, tags: Record<string, string>, coordinates: [number, number][]): RawWay => ({ type: "way", id, version: 1, timestamp: "2026-01-01T00:00:00Z", tags, geometry: coordinates.map(([lon, lat]) => ({ lat, lon })) });

describe("parseOsmGeo", () => {
  it("lê nós, vias e relações com geometria; recusa resposta com remark (incompleta)", () => {
    const data = parseOsmGeo({
      osm3s: { timestamp_osm_base: "2026-12-01T00:00:00Z" },
      elements: [
        { type: "node", id: 1, lat: -8.05, lon: -34.9, tags: { amenity: "bicycle_parking" } },
        { type: "way", id: 2, tags: {}, geometry: [{ lat: -8.05, lon: -34.9 }, { lat: -8.06, lon: -34.91 }] },
        { type: "relation", id: 3, tags: {}, members: [{ type: "way", ref: 2, role: "outer", geometry: [{ lat: -8.05, lon: -34.9 }] }] },
      ],
    });
    expect(data.timestamp).toBe("2026-12-01T00:00:00Z");
    expect(data.nodes).toHaveLength(1);
    expect(data.ways).toHaveLength(1);
    expect(data.relations).toHaveLength(1);
    expect(() => parseOsmGeo({ remark: "runtime error: query timed out", elements: [] })).toThrow("Overpass");
  });
});

describe("capacidade (AC-02, AC-20)", () => {
  it("4, 0, ausente, 6 e inválido: três capacidades válidas, 10 vagas, média 10/3, zero e nulo distintos", () => {
    const capacities = ["4", "0", undefined, "6", "muitas"];
    const drafts = capacities.map((capacity) => toParkingDraft(node(1, { amenity: "bicycle_parking", ...(capacity !== undefined ? { capacity } : {}) })));
    const valid = drafts.filter((d) => d.capacity !== null);
    expect(valid.map((d) => d.capacity)).toEqual([4, 0, 6]);
    const vagas = valid.reduce((sum, d) => sum + (d.capacity ?? 0), 0);
    expect(vagas).toBe(10);
    expect(vagas / valid.length).toBeCloseTo(10 / 3, 10);
    expect((valid.length / drafts.length) * 100).toBe(60);
    // O texto inválido continua preservado; o zero é explícito, não ausente.
    expect(drafts[4]!.capacity).toBeNull();
    expect(drafts[4]!.capacityRaw).toBe("muitas");
    expect(drafts[1]!.capacity).toBe(0);
    expect(drafts[2]!.capacity).toBeNull();
  });

  it("capacidade de carga não soma na capacidade total (AC-03)", () => {
    const draft = toParkingDraft(node(1, { amenity: "bicycle_parking", capacity: "10", "capacity:cargo_bike": "2", cargo_bike: "yes" }));
    expect(draft.capacity).toBe(10);
    expect(draft.cargoCapacity).toBe(2);
  });
});

describe("classificação de acesso (AC-04)", () => {
  it("cinco classes, valor ausente nunca vira livre", () => {
    expect(accessClass({ access: "yes" })).toBe("livre");
    expect(accessClass({ access: "permissive" })).toBe("livre");
    expect(accessClass({})).toBe("nao_informado");
    expect(accessClass({ access: "customers" })).toBe("condicionado");
    expect(accessClass({ access: "private" })).toBe("restrito");
    expect(accessClass({ access: "no" })).toBe("restrito");
    expect(accessClass({ access: "military" })).toBe("outro");
  });

  it("restrição condicional relevante não deixa rotular livre incondicional", () => {
    expect(accessClass({ access: "yes", "access:conditional": "Sa 08:00-12:00" })).toBe("condicionado");
    expect(accessClass({ access: "permissive", "bicycle:conditional": "yes @ students" })).toBe("condicionado");
    expect(accessClass({ "access:conditional": "yes @ (Mo-Fr)" })).toBe("outro");
  });
});

describe("geometria", () => {
  it("via fechada é área (convenção do OSM para amenity), area=no vira linha", () => {
    const square = way(1, { amenity: "bicycle_parking" }, [
      [-34.9, -8.05],
      [-34.9, -8.06],
      [-34.91, -8.06],
      [-34.91, -8.05],
      [-34.9, -8.05],
    ]);
    expect(wayGeometry(square).kind).toBe("polygon");
    const flat = way(2, { amenity: "bicycle_parking", area: "no" }, square.geometry.map((p) => [p.lon, p.lat]));
    expect(wayGeometry(flat).kind).toBe("line");
    const open = way(3, {}, [
      [-34.9, -8.05],
      [-34.91, -8.06],
    ]);
    expect(wayGeometry(open).kind).toBe("line");
  });

  it("anéis de relações: costura vias membros e separa internos (montagem de multipolígono)", () => {
    // Um losango cortado em duas vias membro + um furo interno.
    const outerHalf1 = [
      [-34.9, -8.05],
      [-34.9, -8.06],
      [-34.91, -8.06],
    ];
    const outerHalf2 = [
      [-34.91, -8.06],
      [-34.91, -8.05],
      [-34.9, -8.05],
    ];
    const inner = [
      [-34.905, -8.055],
      [-34.905, -8.058],
      [-34.908, -8.058],
      [-34.908, -8.055],
      [-34.905, -8.055],
    ];
    const relation: RawRelation = {
      type: "relation",
      id: 1,
      tags: { amenity: "bicycle_parking", name: "Abrigo" },
      members: [
        { type: "way", ref: 10, role: "outer", geometry: outerHalf1.map(([lon, lat]) => ({ lat, lon })) },
        { type: "way", ref: 11, role: "outer", geometry: outerHalf2.map(([lon, lat]) => ({ lat, lon })) },
        { type: "way", ref: 12, role: "inner", geometry: inner.map(([lon, lat]) => ({ lat, lon })) },
      ],
    };
    const draft = toParkingDraft(relation);
    expect(draft.geometry.kind).toBe("polygon");
    if (draft.geometry.kind === "polygon") {
      expect(draft.geometry.outer.coordinates[0]).toHaveLength(1);
      expect(draft.geometry.inner?.coordinates[0]).toHaveLength(1);
    }
    const area = toAreaDraft({ ...relation, tags: { name: "Bairro", admin_level: "10" } });
    expect(area.draft?.name).toBe("Bairro");
  });
});

describe("malha de ruas (recorte do PRD §6.5)", () => {
  const segment = (tags: Record<string, string>) =>
    toStreetDraft(way(1, tags, [
      [-34.9, -8.05],
      [-34.91, -8.06],
    ]));

  it("aceita as classes da lista; exclui parking_aisle, driveway, acesso privado e áreas", () => {
    expect(segment({ highway: "residential" })).not.toBeNull();
    expect(segment({ highway: "motorway" })).toBeNull();
    expect(segment({ highway: "cycleway" })).toBeNull();
    expect(segment({ highway: "footway" })).toBeNull();
    expect(segment({ highway: "service", service: "parking_aisle" })).toBeNull();
    expect(segment({ highway: "service", service: "driveway" })).toBeNull();
    expect(segment({ highway: "residential", access: "private" })).toBeNull();
    expect(segment({ highway: "pedestrian", area: "yes" })).toBeNull();
    expect(segment({ highway: "service", service: "alley" })).not.toBeNull();
  });
});

describe("destinos urbanos", () => {
  it("um destino pode ter mais de uma categoria; supermercado também é comércio", () => {
    expect(destinationCategories({ amenity: "school" })).toEqual(["escolas"]);
    expect(destinationCategories({ shop: "supermarket" })).toEqual(["comercio", "supermercados"]);
    expect(destinationCategories({ shop: "no" })).toEqual([]);
    expect(destinationCategories({ shop: "vacant" })).toEqual([]);
    expect(destinationCategories({ railway: "station", public_transport: "station" })).toEqual(["metro_trem"]);
    expect(destinationCategories({ public_transport: "station" })).toEqual(["estacoes"]);
    expect(destinationCategories({ amenity: "hospital", healthcare: "hospital" })).toEqual(["hospitais"]);
    expect(destinationCategories({})).toEqual([]);
  });

  it("nó sem categorias não vira destino; way fechada de escola vira polígono", () => {
    expect(toDestinationDraft(node(1, { shop: "no" }))).toBeNull();
    const school = toDestinationDraft(
      way(2, { amenity: "school", name: "Escola X" }, [
        [-34.9, -8.05],
        [-34.9, -8.06],
        [-34.91, -8.06],
        [-34.91, -8.05],
        [-34.9, -8.05],
      ]),
    );
    expect(school?.categories).toEqual(["escolas"]);
    expect(school?.geometry.kind).toBe("polygon");
  });
});

describe("identidade OSM (AC-01)", () => {
  it("node/1 e way/1 são objetos distintos", () => {
    const parkingNode = toParkingDraft(node(1, { amenity: "bicycle_parking" }));
    const parkingWay = toParkingDraft(way(1, { amenity: "bicycle_parking" }, [
      [-34.9, -8.05],
      [-34.91, -8.06],
    ]));
    expect(parkingNode.osmType).toBe("node");
    expect(parkingWay.osmType).toBe("way");
    expect(parkingNode.osmId).toBe(parkingWay.osmId);
  });
});
