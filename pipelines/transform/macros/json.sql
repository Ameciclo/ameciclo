{# Leitura de valores de um jsonb com as mesmas regras dos importadores em Python: só aceita o tipo certo. #}

{# Texto sem espaços nas pontas; vazio ou de outro tipo vira nulo. #}
{% macro json_texto(expr) -%}
  case when jsonb_typeof({{ expr }}) = 'string' then nullif(regexp_replace({{ expr }} #>> '{}', '^\s+|\s+$', '', 'g'), '') end
{%- endmacro %}

{# Número inteiro (a parte decimal é cortada, como o math.trunc); de outro tipo vira nulo. #}
{% macro json_inteiro(expr) -%}
  case when jsonb_typeof({{ expr }}) = 'number' then trunc(({{ expr }} #>> '{}')::numeric)::integer end
{%- endmacro %}

{# Contagem escrita como texto ("20"): só quando é só número; "10;5" ou "muitas" ficam nulos. #}
{% macro texto_contagem(expr) -%}
  case when btrim({{ expr }}) ~ '^\d{1,5}$' then btrim({{ expr }})::integer end
{%- endmacro %}

{# A chave de nome de logradouro, a mesma do SAMU: sem acento, maiúsculas, espaços colapsados. #}
{% macro chave_nome(expr) -%}
  upper(btrim(regexp_replace(regexp_replace(normalize({{ expr }}, NFD), '[̀-ͯ]', '', 'g'), '\s+', ' ', 'g')))
{%- endmacro %}
