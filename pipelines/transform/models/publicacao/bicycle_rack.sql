-- Bicicletários da RMR (OSM) no formato exato de public.bicycle_rack (tabela do Drizzle, camada do mapa de
-- /dados/ciclodados). Ficam de fora só id e created_at. O fluxo osm-lugares copia daqui para lá, trocando a tabela.
select
  osm_id::text as osm_id,
  {{ json_texto("tags -> 'name'") }}::text as name,
  {{ texto_contagem("tags ->> 'capacity'") }}::integer as capacity,
  {{ json_texto("tags -> 'covered'") }}::text as covered,
  {{ json_texto("tags -> 'access'") }}::text as access,
  {{ json_texto("tags -> 'operator'") }}::text as operator,
  {{ json_texto("tags -> 'bicycle_parking'") }}::text as parking_type,
  st_setsrid(st_makepoint(lon, lat), 4326)::geometry(Point, 4326) as geom,
  tags::jsonb as tags
from {{ ref('stg_osm__lugares') }}
where camada = 'bicicletarios' and motivo_descarte is null
