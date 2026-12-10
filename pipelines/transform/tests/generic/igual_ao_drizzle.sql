{#
  A view de publicação e a tabela do Drizzle têm as mesmas colunas, com os mesmos tipos (menos as que o banco preenche,
  id e created_at), e as geometrias têm o mesmo tipo e SRID. Se alguém mudar o schema do Drizzle sem mudar o dbt (ou o
  contrário), o build falha aqui, antes de publicar, e cada linha devolvida diz o que diverge.
#}
{% test igual_ao_drizzle(model, tabela) %}
with drizzle as (
  select column_name, data_type, udt_name
  from information_schema.columns
  where table_schema = 'public' and table_name = '{{ tabela }}' and column_name not in ('id', 'created_at')
),
dbt as (
  select column_name, data_type, udt_name
  from information_schema.columns
  where table_schema = '{{ model.schema }}' and table_name = '{{ model.identifier }}'
),
geometria_drizzle as (
  select f_geometry_column as column_name, type, srid
  from geometry_columns where f_table_schema = 'public' and f_table_name = '{{ tabela }}'
),
geometria_dbt as (
  select f_geometry_column as column_name, type, srid
  from geometry_columns where f_table_schema = '{{ model.schema }}' and f_table_name = '{{ model.identifier }}'
)
select coalesce(drizzle.column_name, dbt.column_name) as coluna, drizzle.udt_name as no_drizzle, dbt.udt_name as no_dbt
from drizzle
full join dbt using (column_name)
where (drizzle.data_type, drizzle.udt_name) is distinct from (dbt.data_type, dbt.udt_name)
union all
select coalesce(d.column_name, b.column_name), d.type || ' ' || d.srid, b.type || ' ' || b.srid
from geometria_drizzle d
full join geometria_dbt b using (column_name)
where (d.type, d.srid) is distinct from (b.type, b.srid)
{% endtest %}
