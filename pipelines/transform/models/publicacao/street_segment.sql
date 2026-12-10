-- Trechos de logradouros do Recife no formato exato de public.street_segment (tabela do Drizzle, lida pelo ranking
-- de vias inseguras). Ficam de fora só id e created_at, que o banco preenche. O fluxo prefeitura-ruas copia daqui
-- para lá, trocando a tabela inteira.
select
  source_id::integer as source_id,
  street_code::integer as street_code,
  name_key::text as name_key,
  official_name::text as official_name,
  paved::text as paved,
  length_m::double precision as length_m,
  st_setsrid(
    st_geomfromgeojson(jsonb_build_object('type', 'MultiLineString', 'coordinates', coordenadas)::text), 4326
  )::geometry(MultiLineString, 4326) as geom
from {{ ref('stg_prefeitura__trechos') }}
where motivo_descarte is null
