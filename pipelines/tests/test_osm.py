"""Portados de packages/db/src/cycling/{osm,manifest}.test.ts, mais a leitura do extrato da Geofabrik."""

import pytest

from pydantic import ValidationError

from ingest.osm import (
    INFRA_VALUES,
    RMR_BBOX,
    SIDES,
    OsmData,
    Relation,
    Way,
    assert_fresh,
    built_typology,
    is_infrastructure,
    merge_osm,
    parse_time,
    read_pbf,
    relation_ref,
    way_geometry,
    way_tags,
)
from ingest.osm_ciclovias import Manifest, manifest_problems

DAY = 86_400


class TestBuiltTypology:
    def test_reads_the_cycleway_tags_of_the_street(self):
        assert built_typology({"highway": "primary", "cycleway:right": "track"}, False) == "ciclovia"
        assert built_typology({"highway": "secondary", "cycleway:left": "lane"}, False) == "ciclofaixa"
        assert built_typology({"highway": "tertiary", "cycleway": "opposite_lane"}, False) == "ciclofaixa"
        assert built_typology({"highway": "residential", "cycleway": "shared_lane"}, False) == "ciclorrota"
        assert built_typology({"highway": "residential", "cycleway": "share_busway"}, False) == "ciclorrota"

    def test_takes_the_first_side_that_says_something(self):
        assert built_typology({"highway": "residential", "cycleway:left": "shared_lane", "cycleway:right": "lane"}, False) == "ciclorrota"
        assert built_typology({"highway": "secondary", "cycleway:left": "lane", "cycleway:right": "shared_lane"}, False) == "ciclofaixa"

    def test_separate_path_is_a_ciclovia(self):
        assert built_typology({"highway": "cycleway"}, False) == "ciclovia"
        assert built_typology({"highway": "cycleway", "cycleway": "crossing"}, False) == "ciclovia"
        assert built_typology({"highway": "cycleway", "cycleway": "lane"}, False) == "ciclofaixa"

    def test_footway_is_calcada_compartilhada_when_bikes_allowed_or_pdc(self):
        assert built_typology({"highway": "footway", "bicycle": "designated"}, False) == "calcada_compartilhada"
        assert built_typology({"highway": "pedestrian", "bicycle": "yes"}, False) == "calcada_compartilhada"
        assert built_typology({"highway": "footway"}, False) is None
        assert built_typology({"highway": "footway"}, True) == "calcada_compartilhada"

    def test_nothing_on_an_ordinary_street(self):
        assert built_typology({"highway": "primary"}, True) is None
        assert built_typology({"highway": "trunk", "bicycle": "yes"}, False) is None


def way(i, tags=None, coordinates=((0, 0), (1, 1))):
    return Way(osm_id=i, tags=tags or {}, coordinates=list(coordinates))


class TestSnapshotFormat:
    def test_round_trips_in_the_old_camel_case_format(self):
        data = OsmData(timestamp="2026-11-16T23:45:06Z", relations=[Relation(osm_id=7, tags={"ref": "CM01"}, way_ids=[10])], ways=[way(10)])
        dumped = data.to_json()
        assert dumped["relations"][0] == {"osmId": 7, "tags": {"ref": "CM01"}, "wayIds": [10]}
        assert dumped["ways"][0]["coordinates"] == [[0, 0], [1, 1]]
        assert OsmData.from_json(dumped) == data

    def test_refuses_a_malformed_snapshot(self):
        with pytest.raises(ValidationError):
            OsmData.from_json({"timestamp": None, "relations": [], "ways": [{"osmId": 1, "tags": {"x": 1}, "coordinates": []}]})
        with pytest.raises(ValidationError):
            OsmData.from_json({"timestamp": None, "relations": [], "ways": [{"osmId": 1, "tags": {}, "coordinates": [[1]]}]})


def test_every_built_typology_is_infrastructure():
    # O que built_typology chama de construído tem que passar no filtro do extrato, senão nunca chega.
    for side in SIDES:
        for value in INFRA_VALUES:
            assert built_typology({side: value}, False) is not None
            assert is_infrastructure({"highway": "residential", side: value})
    assert is_infrastructure({"highway": "cycleway"})
    assert is_infrastructure({"highway": "footway", "bicycle": "designated"})
    assert not is_infrastructure({"highway": "footway"})
    assert not is_infrastructure({"highway": "primary", "bicycle": "yes"})


class TestReadPbf:
    """Um extrato de mentira, escrito com o próprio osmium."""

    @pytest.fixture
    def pbf(self, tmp_path):
        import osmium

        header = osmium.io.Header()
        header.set("osmosis_replication_timestamp", "2026-11-19T21:22:20Z")
        path = tmp_path / "teste.osm.pbf"
        dentro, fora = (-8.05, -34.9), (-5.0, -36.0)  # (lat, lon): Recife e longe da RMR
        nodes = {1: dentro, 2: (-8.06, -34.91), 3: fora, 4: (-5.01, -36.01), 5: (-8.07, -34.92)}
        with osmium.SimpleWriter(str(path), header=header) as writer:
            for i, (lat, lon) in nodes.items():
                writer.add_node(osmium.osm.mutable.Node(id=i, location=(lon, lat)))
            ways = [
                (10, [1, 2], {"highway": "cycleway"}),  # infraestrutura na RMR
                (11, [3, 4], {"highway": "cycleway"}),  # infraestrutura fora: fica de fora
                (12, [3, 4], {"highway": "primary"}),  # do PDC, fora do retângulo: entra pelo PDC
                (13, [2, 5], {"highway": "footway"}),  # calçada sem bicycle: só como membro do PDC
                (14, [2, 5], {"highway": "footway", "bicycle": "yes"}),  # calçada compartilhada
                (15, [2, 9], {"highway": "cycleway"}),  # ponto 9 não está no extrato: via cortada
            ]
            for i, refs, tags in ways:
                writer.add_way(osmium.osm.mutable.Way(id=i, nodes=refs, tags=tags))
            members = [("w", 12, ""), ("w", 13, ""), ("n", 1, "")]
            writer.add_relation(osmium.osm.mutable.Relation(id=7, members=members, tags={"source": "PDC/RMR", "route": "bicycle", "ref": "CM01"}))
            writer.add_relation(osmium.osm.mutable.Relation(id=8, members=[("w", 10, "")], tags={"source": "PDC/RMR", "route": "hiking"}))
        return path

    def test_reads_pdc_relations_their_ways_and_the_infrastructure_inside_the_box(self, pbf):
        pdc, infra = read_pbf(pbf)
        assert pdc.timestamp == infra.timestamp == "2026-11-19T21:22:20Z"
        assert [(r.osm_id, r.way_ids) for r in pdc.relations] == [(7, [12, 13])]
        assert sorted(w.osm_id for w in pdc.ways) == [12, 13]
        assert sorted(w.osm_id for w in infra.ways) == [10, 14]

    def test_coordinates_in_geojson_order(self, pbf):
        _, infra = read_pbf(pbf)
        assert next(w for w in infra.ways if w.osm_id == 10).coordinates == [(-34.9, -8.05), (-34.91, -8.06)]


def test_relation_ref():
    assert relation_ref({"ref": "CM38"}) == "CM38"
    assert relation_ref({"description": "CÓD (PDC/RMR): CCV05 | Tipologia prevista: Ciclovia"}) == "CCV05"
    assert relation_ref({}) is None


def test_way_geometry_line_unless_closed_area():
    ring = [[0, 0], [1, 0], [1, 1], [0, 0]]
    assert way_geometry(way(1, {}, ring))["type"] == "LineString"
    assert way_geometry(way(1, {"area": "yes"}, ring))["type"] == "Polygon"


def test_way_tags():
    assert way_tags({"maxspeed": "60", "oneway": "-1", "lit": "no", "surface": "asphalt"}) == {
        "surface": "asphalt", "oneway": True, "maxspeed_kmh": 60, "lit": False,
    }
    assert way_tags({"maxspeed": "60 mph", "oneway": "reversible"})["maxspeed_kmh"] is None


def test_merge_keeps_each_way_once_and_the_oldest_timestamp():
    merged = merge_osm([
        OsmData(timestamp="2026-11-16T10:00:00Z", ways=[way(1), way(2)]),
        OsmData(timestamp="2026-11-15T10:00:00Z", relations=[Relation(osm_id=9, tags={}, way_ids=[1])], ways=[way(2), way(3)]),
    ])
    assert sorted(w.osm_id for w in merged.ways) == [1, 2, 3]
    assert len(merged.relations) == 1
    assert merged.timestamp == "2026-11-15T10:00:00Z"


class TestAssertFresh:
    data = OsmData(timestamp="2026-07-28T02:16:18Z")

    def test_refuses_data_months_old(self):
        with pytest.raises(ValueError, match="velho demais"):
            assert_fresh(self.data, 3 * DAY, parse_time("2026-11-17T00:00:00Z"))

    def test_accepts_recent_data(self):
        assert_fresh(self.data, 3 * DAY, parse_time("2026-07-29T00:00:00Z"))

    def test_refuses_an_answer_without_a_date(self):
        with pytest.raises(ValueError):
            assert_fresh(OsmData(timestamp=None), 1)


NOW = parse_time("2026-11-17T12:00:00Z")


def part(key, ways, timestamp="2026-11-17T10:00:00Z"):
    return {"key": key, "timestamp": timestamp, "endpoint": "https://overpass-api.de/api/interpreter", "relations": 0, "ways": ways}


GOOD = {
    "version": 1,
    "prefix": "staging/2026-11-17/x",
    "collectedAt": "2026-11-17T11:00:00Z",
    "pdcWayIds": 1000,
    "relations": {**part("rel", 0), "relations": 236},
    "pdcWays": [part("a", 500), part("b", 480)],
    "infrastructure": [part("t1", 100), part("t2", 0)],
}


def problems(manifest: dict) -> str:
    return ",".join(manifest_problems(Manifest.model_validate(manifest), NOW))


class TestManifestProblems:
    def test_reads_old_overpass_and_new_geofabrik_manifests(self):
        assert Manifest.model_validate(GOOD).extrato is None
        novo = {**GOOD, "version": 2, "extrato": {"url": "https://download.geofabrik.de/x.osm.pbf", "sha256": "ab", "bytes": 1}}
        assert Manifest.model_validate(novo).to_json() == novo

    def test_refuses_a_malformed_manifest(self):
        with pytest.raises(ValidationError):
            Manifest.model_validate({**GOOD, "pdcWayIds": "muitos"})

    def test_accepts_a_complete_recent_snapshot(self):
        assert problems(GOOD) == ""

    def test_refuses_when_too_few_pdc_ways(self):
        assert "trechos do PDC" in problems({**GOOD, "pdcWays": [part("a", 100)]})

    def test_refuses_no_relations_or_no_infrastructure(self):
        assert "relação" in problems({**GOOD, "relations": part("rel", 0)})
        assert "infraestrutura" in problems({**GOOD, "infrastructure": [part("t", 0)]})

    def test_refuses_pieces_months_old(self):
        stale = {**GOOD, "infrastructure": [part("t1", 100, "2026-07-28T02:16:18Z")]}
        assert "velho demais" in problems(stale)

# Bicicletários, estações (TestPlaces) e trechos de logradouros (TestSegment) viraram testes unitários do dbt:
# transform/models/staging/{osm,prefeitura}/_*__models.yml.
