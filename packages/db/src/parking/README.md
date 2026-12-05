# Observatório de Paraciclos e Bicicletários

Página: **[/dados/estacionamento-de-bicicletas](https://ameciclo.org/dados/estacionamento-de-bicicletas)** · PRD: `PRD.md` (raiz do repositório)

Inventário público da infraestrutura de estacionamento de bicicletas mapeada no **OpenStreetMap** (piloto: Recife/PE), com análise territorial em **PostgreSQL + PostGIS**: onde estão os locais, quantas vagas informam, como se distribuem por bairro e pela malha de ruas, o quão perto estão de escolas e demais destinos, e sua relação com a rede cicloviária.

- Unidade de análise: o **local mapeado** (`amenity=bicycle_parking`), não o número de suportes.
- Fonte analítica **exclusivamente OSM**; tiles (OpenFreeMap) apenas para visualização.
- O observatório **descreve o mapeamento**; não avalia qualidade, segurança ou conservação, não estima demanda e não usa IBGE.

## Como funciona

### Importação (semanal, Dagu: `osm-paraciclos`)

```bash
# local (packages/db/.env com DATABASE_URL; Postgres+PostGIS no docker-compose)
pnpm --filter @ameciclo/db db:import-osm-paraciclos            # busca e grava
pnpm --filter @ameciclo/db db:import-osm-paraciclos -- --dry-run  # só busca e relata
```

Fluxo (`packages/db/src/parking/`): `osm.ts` consulta o Overpass com **geometria completa** (`out geom meta`) — município (relação configurada por ID), bairros, estacionamentos, destinos, entradas e malha de ruas (4 tiles); `snapshot.ts` orquestra; `transform.ts` normaliza; `sync.ts` grava tudo **numa transação** (retrato anterior sobrevive a falhas) e calcula em SQL os derivados (ponto representativo, projeção métrica, atribuição territorial, censura de borda, recortes de rua por território). A execução registra contagens, rejeições e a data do OSM em `parking_sync_run`.

Extração com **faixa externa de 1.000 m** ao redor do município: candidatos fora da divisa contam nas análises de proximidade (nunca nos totais do inventário) e vizinhos só são “prováveis” dentro da área garantida — o resto é censurado, não estimado (PRD §3.2).

### Página e API

| Peça | Onde |
|---|---|
| Rota e carregamento | `apps/web/app/routes/dados.estacionamento-de-bicicletas.index.tsx` |
| Server functions e filtros (zod, serializados na URL) | `apps/web/app/queries/dados.estacionamento-bicicletas.ts` |
| Seções (6 abas) | `apps/web/app/components/EstacionamentoBicicletas/` |
| Camadas pesadas do mapa (ruas, rede) | `apps/web/app/routes/api.estacionamento-bicicletas.mapa.ts` |
| Exportações CSV/GeoJSON | `apps/web/app/routes/api.estacionamento-bicicletas.exportar.ts` |
| Indicadores (PostGIS) | `packages/db/src/parking/analysis.ts` |
| Camadas GeoJSON | `packages/db/src/parking/read.ts` |
| Dicionários versionados | `packages/db/src/parking/dictionary.ts` (`METHODOLOGY_VERSION`) |

Filtros: **atributo** (tipo, acesso, capacidade, cobertura, gratuidade) define a oferta elegível; **município/bairro** define origens e denominadores; **raio, categoria de destino e cenário (qualquer/livre)** são contextuais e não alteram os totais do inventário (PRD §2.2). Nas métricas de proximidade, o cenário “qualquer” exclui `access=no` e capacidade zero explícita; o “livre” exige acesso livre explícito sem restrição condicional.

## Estrutura de dados (migRAção `*_parking_observatory`)

| Tabela | Conteúdo |
|---|---|
| `parking_sync_run` | Execuções da importação (status, fonte, data do OSM, contagens, rejeições, versão metodológica) |
| `parking_municipality` | Limite OSM por relação + geometria métrica (SIRGAS 2000 / UTM 25S no piloto) |
| `parking_neighborhood` | Polígonos de bairro validados (admin_level=10 no Recife, verificado — não assumido) |
| `bicycle_parking` | Locais: identidade OSM (tipo+id), versão/data de edição, tags brutas, geometria original (4326) + projetada, ponto representativo, atributos normalizados, bairro, distância à borda da extração |
| `parking_destination` | Destinos urbanos com categorias (um destino pode pertencer a mais de uma) e método de distância |
| `parking_destination_entrance` | Entradas elegíveis/acessíveis cobertas pela geometria do destino |
| `parking_street_segment` | Eixos OSM da malha analítica (PRD §6.5), com comprimento no município |
| `parking_street_clip` | Recortes por município (bairro nulo) e por bairro — denominadores L e base da cobertura viária |
| `cycling_way` (existente) | Rede cicloviária do sync semanal da plataforma, classificada aqui por tags (PRD §6.7) |

Geometria: original em EPSG:4326 para exibição/exportação; **métrica** para análise (UTM 25S configurável por município em `srid_metric`). Ponto representativo = ponto do nó / meio da linha / ponto da superfície; buffers e distâncias a destinos/rede usam a **geometria completa**.

## Adicionar outro município

1. Em `packages/db/src/parking/osm.ts`, estenda o registro do município (relação OSM por ID, como `RECIFE`) e a fonte do snapshot (`snapshot.ts` carrega o município configurado; parametrize a escolha se houver mais de um).
2. Escolha a projeção métrica adequada em `parkingMunicipality.sridMetric` (o importador grava por município; a coluna existe para isso).
3. Verifique o `admin_level` dos bairros no OSM **desse** município e ajuste `NEIGHBORHOOD_ADMIN_LEVEL` (o importador valida e reporta cobertura; bairros fora do município são descartados com registro no relatório, nunca fabricados).
4. Rode `db:import-osm-paraciclos` e siga o relatório de contagens.

## Testes

```bash
pnpm --filter @ameciclo/db test        # unitários (normalização: AC-01..04, AC-20) — roda sem banco
pnpm --filter @ameciclo/db vitest run src/parking/spatial.test.ts   # espaciais: precisa do Postgres local
```

Os espaciais criam um banco dedicado (`ameciclo_parking_test`), aplicam as migrações e rodam fixtures sintéticas **calculáveis à mão** contra o PostGIS real — distâncias nominais em metros convertidas pelas séries de comprimento de grau (erro de centímetros na projeção, AC-30). Sem Postgres disponível (CI), o arquivo pula sozinho.

### Critérios de aceite cobertos

AC-01..AC-30 do PRD, exceto os que exigem navegação assistida manual (AC-27 coberto estruturalmente: HTML semântico, navegação por teclado nas tabelas/abas, `aria-*`, nunca cor como único sinal). O AC-05 tem a amostra corrigida pela matemática dos vizinhos (com 3 pontos em linha, todos têm 2º vizinho; o PRD pede média 43,33/mediana 30 do **primeiro**, e D8 indisponível — tudo verificado). A validação manual sobre os dados reais (comparação de contagens, amostra no mapa, limites, filtros, exportações) foi feita durante o desenvolvimento e está resumida abaixo.

## Relatório de validação (piloto: Recife, OSM de 05/12/2026)

| Verificação | Resultado |
|---|---|
| Extração vs. normalização | 597 estacionamentos no recorte extraído → 597 gravados (587 no município; 10 na faixa externa); 2 relações de bairro descartadas por ficarem fora do município (Aldeia, Paratibe — reportadas, não fabricadas) |
| Bairros | 96 relações admin_level=10 → **94 válidas dentro do município, cobertura 100,0% da área, 0 sobreposições**; 13 bairros sem nenhum registro (aparecem na tabela) |
| Capacidade | 564 com número válido (6.813 vagas conhecidas no recorte; 6.656 no município); zero explícito preservado como zero; “10;5” e afins ficam sem número com o texto original guardado |
| Malha de ruas | 39.098 eixos extraídos → 20.942 no município, 2.727 km |
| Destinos | 8.509 no recorte → 5.886 no município; 605 escolas, 77 (12,7%) com estacionamento elegível a ≤50 m |
| KNN | mediana do 1º vizinho 120 m; média aos 8 vizinhos 442 m (567 origens com 8 vizinhos comprováveis); 20 origens censuradas na fronteira |
| Rede cicloviária | classificada por tags de `cycling_way` (4.679 trechos sincronizados no ambiente de teste); `separate` não duplica; `segregated=yes` não vira proteção |
| Determinismo (AC-29) | reimportação do mesmo snapshot reproduz contagens e métricas |

### Desempenho medido (Postgres 16 + PostGIS 3.5 local, docker-compose; PRD §10)

| Consulta | Tempo |
|---|---|
| Resumo do panorama (incl. KNN-1) | ~0,7 s |
| Curva KNN completa (j=1..8 + D8 + censura) | ~1,0 s |
| Cobertura viária/territorial (raio 100 m) | ~2,1 s |
| Coroplético por bairro + cobertura | ~1,7 s |
| Matriz de destinos (19 categorias × 5 raios) | ~1,6 s |
| Alternativas por raio | ~0,1 s |
| Camadas GeoJSON do mapa | ≤0,5 s |

A meta do PRD (resumo ≤1 s; consulta típica ≤3 s) é atendida com o retrato real do piloto. As consultas mais pesadas têm cache HTTP na borda (1 h) e do TanStack Query no cliente.

## Decisões técnicas e desvios justificados (PRD §0)

1. **Overpass em vez de PBF**: a plataforma já opera assim (coletor de ciclovias); o retrato de um município cabe em ~10 consultas com geometria completa. PBF continua válido para escala maior.
2. **`cycling_way` reutilizado para a rede cicloviária** (PRD §6.7 permite, desde que derivado do OSM): a classificação PRD é feita aqui por tags brutas (ciclovia/ciclofaixa/outras + proteção explícita), não pelo `built_typology_key`. **Limitação conhecida**: a extração do sync de ciclovias não inclui vias cuja única marcação é `cycleway=opposite_track`; esses trechos ficam fora (raros no OSM do Recife). Corrigir = estender a consulta `infrastructureQuery` do módulo de ciclovias.
3. **Sem tabela de cache de análise** (PRD §4.1 permitia “views”): com o volume do piloto (587 locais, 21k trechos) tudo é computado no PostGIS em tempo interativo (tabela acima) com índices GiST; a aritmética manteve-se em um lugar só. Se um município grande ou um filtro combinado passar da meta, o caminho é materializar `coverageBufferPiecesSql` por (filtro, raio) numa `analysis_cache`.
4. **Buffer subdividido** (`ST_Subdivide`) para interseções com a malha: a união dos buffers vira peças pequenas — mesma geometria, mesmo cálculo; sem isso, a cobertura de ruas custava ~40 s por raio no piloto.
5. **Cenário “qualquer” exclui `access=no` e capacidade zero** (PRD §6) mas mantém `private` com ressalva: a interface distingue “qualquer mapeado” de “livre acesso explícito”.
6. **IDs de bairro por sequência**: o retrato é substituído por inteiro; ids mudam entre importações. A URL usa o id corrente; um link antigo de bairro cai graciosamente de volta ao município (o filtro é validado no servidor).
7. **A capa da página** reutiliza a arte de Execução Cicloviária enquanto não houver arte dedicada.

## Limitações conhecidas

- Entradas: só nós `entrance=*` **cobertos pela geometria do próprio destino** (PRD §5.2) contam para o método “entrance”; edifícios sem entrada mapeada usam a geometria. Distância zero indica sobreposição geométrica, não acesso confirmado.
- Denominadores de destinos são **os mapeados no OSM** — não o total real de escolas/unidades da cidade; a interface repete isso em cada seção.
- A extensão da rede por bairro e o heatmap hexagonal são visuais de concentração, não medidas de cobertura (PRD §6.6).
- `osm_timestamp` é a data de **edição** do elemento no OSM, exibida como tal — nunca tratada como data de instalação.
- A lista de bairros é a validada no OSM (cobertura 100% no Recife hoje); se a comunidade deixar lacunas, o relatório da importação mostra a cobertura e a página avisa.

## Não implementado (fora do V1 do PRD)

Série histórica de infraestrutura (o PRD a exclui explicitamente), roteamento pela rede, IBGE/renda, notas de qualidade, ocupação/demanda — todos excluídos do escopo V1 e ausentes da interface por decisão, não por pendência técnica.
