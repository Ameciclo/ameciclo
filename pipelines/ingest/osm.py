"""OpenStreetMap: a leitura do extrato da Geofabrik, os dados como o lago os guarda e as regras do que conta como ciclovia.

Porte de packages/db/src/cycling/osm.ts. Nada aqui grava no banco. Antes as vias vinham do Overpass, em dezenas de
consultas que o servidor público recusava metade das vezes; agora vêm de um arquivo só, o extrato diário do Nordeste
que a Geofabrik publica, filtrado aqui. (Os bicicletários e estações continuam no Overpass, pelo fluxo osm-lugares.)
"""

import re
import time
from datetime import datetime
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

# Extrato diário do Nordeste (~450 MB). O cabeçalho diz até quando o OSM está nele (osmosis_replication_timestamp).
GEOFABRIK_URL = "https://download.geofabrik.de/south-america/brazil/nordeste/nordeste-latest.osm.pbf"
DAY_S = 86_400

# Retângulo da RMR (sul, oeste, norte, leste). O que cai fora dos 14 municípios sai quando a cidade é atribuída.
Bbox = tuple[float, float, float, float]
RMR_BBOX: Bbox = (-8.55, -35.25, -7.65, -34.8)
SIDES = ("cycleway", "cycleway:left", "cycleway:right", "cycleway:both")
INFRA_VALUES = ("track", "lane", "opposite_lane", "shared_lane", "share_busway")
FOOTWAYS = ("footway", "pedestrian")
BICYCLE_ALLOWED = ("yes", "designated")

# ---------------------------------------------------------------------------
# Dados (o formato dos retratos no lago, o mesmo que o coletor em TypeScript gravava)
# ---------------------------------------------------------------------------


class _Modelo(BaseModel):
    # Lê o lago em camelCase (osmId, wayIds) e deixa o código usar snake_case.
    model_config = ConfigDict(populate_by_name=True)


class Way(_Modelo):
    osm_id: int = Field(alias="osmId")
    tags: dict[str, str]
    coordinates: list[tuple[float, float]]  # (lon, lat), a ordem do GeoJSON


class Relation(_Modelo):
    osm_id: int = Field(alias="osmId")
    tags: dict[str, str]
    way_ids: list[int] = Field(alias="wayIds")


class OsmData(_Modelo):
    timestamp: str | None  # até quando o OSM está nos dados
    relations: list[Relation] = []
    ways: list[Way] = []

    def to_json(self) -> dict:
        return self.model_dump(mode="json", by_alias=True)

    @staticmethod
    def from_json(data) -> "OsmData":
        """Um retrato do lago; um arquivo fora do formato é erro (ValidationError), não dado pela metade."""
        return OsmData.model_validate(data)


# ---------------------------------------------------------------------------
# Leitura do extrato
# ---------------------------------------------------------------------------


def is_pdc_relation(tags: dict[str, str]) -> bool:
    return tags.get("source") == "PDC/RMR" and tags.get("route") == "bicycle"


def is_infrastructure(tags: dict[str, str]) -> bool:
    """Via com infraestrutura cicloviária, do PDC ou não (o que a consulta do Overpass pedia)."""
    if tags.get("highway") == "cycleway" or any(tags.get(side) in INFRA_VALUES for side in SIDES):
        return True
    return tags.get("highway") in FOOTWAYS and tags.get("bicycle") in BICYCLE_ALLOWED


# O mesmo critério, como filtro do osmium: em C++, antes de cada via virar objeto Python. É mais largo (a calçada
# passa por bicycle=*, com qualquer highway); is_infrastructure decide no fim.
_INFRA_FILTER = (
    ("highway", "cycleway"),
    *((side, value) for side in SIDES for value in INFRA_VALUES),
    *(("bicycle", value) for value in BICYCLE_ALLOWED),
)


def _tags(obj) -> dict[str, str]:  # um objeto do osmium
    return {tag.k: tag.v for tag in obj.tags}


def _inside(point: tuple[float, float], bbox: Bbox) -> bool:
    south, west, north, east = bbox
    lon, lat = point
    return south <= lat <= north and west <= lon <= east


def pbf_timestamp(path: Path) -> str | None:
    import osmium

    return osmium.FileProcessor(str(path), osmium.osm.NOTHING).header.get("osmosis_replication_timestamp") or None


# O filtro por id do osmium reserva um mapa de bits para cada faixa de ids que toca: os ~140 mil pontos das vias, de
# uma vez, custam 1,8 GB. Em 8 leituras de ids vizinhos, 0,5 GB (cada leitura dos pontos leva ~1 s).
NODE_GROUPS = 8


def _locations(source: str, ids: set[int]) -> dict[int, tuple[float, float]]:
    import osmium

    ordered = sorted(ids)
    location: dict[int, tuple[float, float]] = {}
    for i in range(NODE_GROUPS):
        group = ordered[i * len(ordered) // NODE_GROUPS : (i + 1) * len(ordered) // NODE_GROUPS]
        if not group:
            continue
        for node in osmium.FileProcessor(source, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(group)):
            # 7 casas: a precisão do OSM, e o que o Overpass escrevia.
            location[node.id] = (round(node.location.lon, 7), round(node.location.lat, 7))
    return location


def read_pbf(path: Path, bbox: Bbox = RMR_BBOX) -> tuple[OsmData, OsmData]:
    """(as relações do PDC com as vias delas, toda via com infraestrutura no retângulo).

    O arquivo é lido algumas vezes, cada uma só de um tipo: relações, vias e, por fim, só os pontos das vias escolhidas
    (~15 s e 0,5 GB no total). Assim a memória fica no que interessa (alguns milhares de vias), não nos milhões de
    pontos do Nordeste.
    """
    import osmium  # só a coleta precisa dele (e da libexpat); a gravação, que lê o lago, não

    timestamp = pbf_timestamp(path)
    source = str(path)

    relations = []
    for rel in osmium.FileProcessor(source, osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(("source", "PDC/RMR"))):
        tags = _tags(rel)
        if is_pdc_relation(tags):
            relations.append(Relation(osm_id=rel.id, tags=tags, way_ids=[m.ref for m in rel.members if m.type == "w"]))
    pdc_ids = {way_id for r in relations for way_id in r.way_ids}

    nodes_of: dict[int, list[int]] = {}
    tags_of: dict[int, dict[str, str]] = {}
    infra_ids = set()
    for way in osmium.FileProcessor(source, osmium.osm.WAY).with_filter(osmium.filter.TagFilter(*_INFRA_FILTER)):
        tags = _tags(way)
        if is_infrastructure(tags):
            infra_ids.add(way.id)
            tags_of[way.id] = tags
            nodes_of[way.id] = [n.ref for n in way.nodes]
    missing_pdc = pdc_ids - infra_ids
    if missing_pdc:
        for way in osmium.FileProcessor(source, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(missing_pdc)):
            tags_of[way.id] = _tags(way)
            nodes_of[way.id] = [n.ref for n in way.nodes]

    location = _locations(source, {ref for refs in nodes_of.values() for ref in refs})

    pdc_ways, infra_ways = [], []
    for way_id, refs in nodes_of.items():
        if not all(ref in location for ref in refs):
            continue  # via cortada na borda do extrato; a RMR fica longe dela
        way = Way(osm_id=way_id, tags=tags_of[way_id], coordinates=[location[ref] for ref in refs])
        if way_id in pdc_ids:
            pdc_ways.append(way)
        # O Overpass pegava a via que tivesse um pedaço no retângulo; aqui, um ponto.
        if way_id in infra_ids and any(_inside(p, bbox) for p in way.coordinates):
            infra_ways.append(way)
    return OsmData(timestamp=timestamp, relations=relations, ways=pdc_ways), OsmData(timestamp=timestamp, ways=infra_ways)


def parse_time(ts: str) -> float:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp()


def assert_fresh(data: OsmData, max_age_s: float, now: float | None = None) -> None:
    """Recusa o dado do OSM mais velho que max_age_s."""
    if not data.timestamp:
        raise ValueError("o extrato não informa a data do OSM")
    age = (time.time() if now is None else now) - parse_time(data.timestamp)
    if not age <= max_age_s:
        raise ValueError(f"dado do OSM de {data.timestamp}, velho demais (limite {round(max_age_s / DAY_S)} dias)")


def merge_osm(parts: list[OsmData]) -> OsmData:
    """Pedaços do mesmo retrato como um só: cada via uma vez, a data mais antiga."""
    relations: dict[int, Relation] = {}
    ways: dict[int, Way] = {}
    for part in parts:
        for relation in part.relations:
            relations[relation.osm_id] = relation
        for way in part.ways:
            ways[way.osm_id] = way
    timestamps = sorted(p.timestamp for p in parts if p.timestamp is not None)
    return OsmData(timestamp=timestamps[0] if timestamps else None, relations=list(relations.values()), ways=list(ways.values()))


# ---------------------------------------------------------------------------
# Regras
# ---------------------------------------------------------------------------

BY_SIDE_VALUE = {
    "track": "ciclovia",
    "lane": "ciclofaixa",
    "opposite_lane": "ciclofaixa",
    "shared_lane": "ciclorrota",
    "share_busway": "ciclorrota",
}


def built_typology(tags: dict[str, str], in_pdc: bool) -> str | None:
    """A tipologia construída numa via, pelas tags do OSM; None quando não há nenhuma.

    Vale o primeiro de cycleway, cycleway:left, cycleway:right e cycleway:both que disser algo; depois
    highway=cycleway. Calçada (footway, pedestrian) é "calçada compartilhada" quando permite bicicleta ou quando uma
    relação do PDC a designa. Dá a mesma resposta que o export do Atlas para as 4343 vias dele.
    """
    for side in SIDES:
        typology = BY_SIDE_VALUE.get(tags.get(side, ""))
        if typology:
            return typology
    highway = tags.get("highway")
    if highway == "cycleway":
        return "ciclovia"
    if highway in FOOTWAYS and (in_pdc or tags.get("bicycle") in BICYCLE_ALLOWED):
        return "calcada_compartilhada"
    return None


def way_geometry(way: Way) -> dict:
    """GeoJSON da via: uma linha, ou um polígono quando ela fecha em si mesma e é uma área."""
    c = [list(p) for p in way.coordinates]
    closed = len(c) > 3 and c[0] == c[-1]
    if closed and way.tags.get("area") == "yes":
        return {"type": "Polygon", "coordinates": [c]}
    return {"type": "LineString", "coordinates": c}


def relation_ref(tags: dict[str, str]) -> str | None:
    """O código do projeto ("CM01") de uma relação do PDC."""
    ref = (tags.get("ref") or "").strip()
    if ref:
        return ref
    match = re.search(r"CÓD \(PDC/RMR\):\s*([A-Z0-9]+)", tags.get("description") or "")
    return match.group(1) if match else None


def _yes_no(value: str | None) -> bool | None:
    if value is None:
        return None
    if value in ("yes", "true", "1", "-1"):
        return True
    if value in ("no", "false", "0"):
        return False
    return None


def way_tags(tags: dict[str, str]) -> dict:
    """As tags que viram colunas em cycling_way."""
    maxspeed = tags.get("maxspeed")
    return {
        "surface": tags.get("surface"),
        "oneway": _yes_no(tags.get("oneway")),
        "maxspeed_kmh": int(maxspeed) if maxspeed and re.fullmatch(r"\d{1,3}", maxspeed) else None,
        "lit": _yes_no(tags.get("lit")),
    }

