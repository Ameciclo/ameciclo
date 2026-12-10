-- Bicicletários e estações de bicicleta compartilhada do OSM: um ponto por elemento, com o motivo de cada descarte.
-- Nó tem lat/lon; via e relação (pedidas com `out center`) trazem `center`. Mesmas regras do importador em Python.
with origem as (
  select _carga, camada, _linha, elemento as e
  from {{ source('osm', 'osm_lugares') }}
),

tipado as (
  select
    _carga,
    camada,
    _linha,
    case when jsonb_typeof(e -> 'type') = 'string' and jsonb_typeof(e -> 'id') = 'number'
      then (e ->> 'type') || '/' || (e ->> 'id') end as osm_id,
    case when jsonb_typeof(e -> 'center') = 'object' then e -> 'center' else e end as posicao,
    -- Só as etiquetas com valor de texto (no Overpass, todas).
    coalesce(
      (select jsonb_object_agg(chave, valor) from jsonb_each(e -> 'tags') as t (chave, valor) where jsonb_typeof(valor) = 'string'),
      '{}'::jsonb
    ) as tags
  from origem
)

select
  _carga,
  camada,
  _linha,
  osm_id,
  case when jsonb_typeof(posicao -> 'lat') = 'number' then (posicao ->> 'lat')::double precision end as lat,
  case when jsonb_typeof(posicao -> 'lon') = 'number' then (posicao ->> 'lon')::double precision end as lon,
  tags,
  case
    when osm_id is null then 'sem tipo ou id'
    when jsonb_typeof(posicao -> 'lat') is distinct from 'number' or jsonb_typeof(posicao -> 'lon') is distinct from 'number'
      then 'sem posição'
  end as motivo_descarte
from tipado
