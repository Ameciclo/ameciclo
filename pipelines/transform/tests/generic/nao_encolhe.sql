{#
  A publicação não pode encolher de repente: com menos de `limite` (0,8 = 80%) das linhas que estão hoje na tabela do
  Drizzle, provavelmente a fonte veio cortada (consulta que falhou em silêncio, arquivo pela metade) e o build para
  antes de publicar. Se a redução for real, publique uma vez à mão depois de conferir (ver README).
#}
{% test nao_encolhe(model, tabela, limite=0.8) %}
with agora as (select count(*) as linhas from public.{{ tabela }}),
nova as (select count(*) as linhas from {{ model }})
select agora.linhas as na_tabela, nova.linhas as na_publicacao
from agora, nova
where agora.linhas > 0 and nova.linhas < agora.linhas * {{ limite }}
{% endtest %}
