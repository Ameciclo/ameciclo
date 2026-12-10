{# Menos que isso não pode ser a fonte inteira (ex. o Overpass devolveu só um pedaço da região). #}
{% test minimo_de_linhas(model, minimo) %}
select count(*) as linhas from {{ model }} having count(*) < {{ minimo }}
{% endtest %}
