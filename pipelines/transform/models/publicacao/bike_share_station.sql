-- Estações da Bike PE (OSM) no formato exato de public.bike_share_station (tabela do Drizzle, camada do mapa de
-- /dados/ciclodados). Ficam de fora só id e created_at. O fluxo osm-lugares copia daqui para lá, trocando a tabela.
select
  osm_id::text as osm_id,
  {{ json_texto("tags -> 'name'") }}::text as name,
  {{ json_texto("tags -> 'ref'") }}::text as ref,
  {{ texto_contagem("tags ->> 'capacity'") }}::integer as capacity,
  {{ json_texto("tags -> 'network'") }}::text as network,
  {{ json_texto("tags -> 'operator'") }}::text as operator,
  st_setsrid(st_makepoint(lon, lat), 4326)::geometry(Point, 4326) as geom,
  tags::jsonb as tags
from {{ ref('stg_osm__lugares') }}
where camada = 'estacoes' and motivo_descarte is null
