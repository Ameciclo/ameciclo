-- Um trecho de logradouro por feature do GeoJSON da Prefeitura, com tipos e o motivo de cada descarte (as mesmas
-- regras do importador em Python que veio antes do dbt).
with origem as (
  select _carga, _linha, propriedades as p, geometria as g
  from {{ source('prefeitura', 'prefeitura_ruas') }}
),

tipado as (
  select
    _carga,
    _linha,
    {{ json_inteiro("p -> 'OBJECTID'") }} as source_id,
    {{ json_inteiro("p -> 'CLOGRACODI'") }} as street_code,
    {{ json_texto("p -> 'NLOGRACONC'") }} as nome,
    {{ json_texto("p -> 'NLGPAVOFIC'") }} as official_name,
    {{ json_texto("p -> 'INDPAV'") }} as paved,
    case when jsonb_typeof(p -> 'DB2GSE.Sde') = 'number' then (p ->> 'DB2GSE.Sde')::double precision end as length_m,
    case
      when jsonb_typeof(g) = 'object' and g ->> 'type' = 'MultiLineString' and jsonb_typeof(g -> 'coordinates') = 'array'
        and jsonb_array_length(g -> 'coordinates') > 0
        then g -> 'coordinates'
    end as coordenadas
  from origem
),

com_motivo as (
  select
    *,
    case
      when source_id is null or street_code is null or nome is null then 'sem OBJECTID, código ou nome do logradouro'
      when length_m is null or length_m < 0 then 'sem comprimento'
      when coordenadas is null then 'geometria que não é MultiLineString'
    end as motivo
  from tipado
)

select
  _carga,
  _linha,
  source_id,
  street_code,
  nome,
  {{ chave_nome('nome') }} as name_key,
  official_name,
  paved,
  length_m,
  coordenadas,
  -- Entre os trechos válidos, um OBJECTID repetido fica só na primeira vez em que aparece no arquivo.
  coalesce(
    motivo,
    case when row_number() over (partition by source_id, motivo is null order by _linha) > 1 then 'OBJECTID repetido' end
  ) as motivo_descarte
from com_motivo
