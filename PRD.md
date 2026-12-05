# PRD — Observatório de Paraciclos e Bicicletários

**Produto:** Plataforma de Dados da Ameciclo  
**Versão:** 1.0 — MVP funcional  
**Município piloto:** Recife/PE  
**Idioma:** português brasileiro  
**Fontes analíticas:** exclusivamente OpenStreetMap (OSM)  
**Processamento espacial:** PostgreSQL + PostGIS  
**Status:** especificação para implementação

## 0. Instruções à IA desenvolvedora

Implemente o observatório descrito neste documento como um módulo integrado à Plataforma de Dados da Ameciclo. Antes de alterar arquivos, examine a estrutura do repositório, o banco, as rotas, os componentes de mapas e gráficos, os padrões de API e a identidade visual existentes. Reutilize-os sempre que possível. Não crie uma aplicação paralela nem substitua a arquitetura existente sem necessidade. Se ainda não houver infraestrutura para uma função, implemente a menor solução compatível com a stack atual.

O objetivo é entregar um produto funcional, conectado a dados reais do OSM, com cálculos reproduzíveis em PostGIS, não somente um protótipo visual. Desenvolva migrações, importador, normalização, consultas, API, interface, exportações, testes e documentação. Fixtures sintéticas são permitidas apenas em testes ou em demonstrações explicitamente identificadas; nunca apresente dados inventados como resultados reais de Recife.

O escopo deste documento prevalece sobre ideias de versões anteriores. Não invente notas, pesos, estimativas de vagas, critérios de qualidade, demanda ou prioridades de implantação. Caso uma decisão técnica não esteja determinada, registre a escolha e sua justificativa no README do módulo. Se uma etapa depender de informação ausente no OSM, implemente o estado de indisponibilidade em vez de buscar outra base.

## 1. Visão do produto

O Observatório de Paraciclos e Bicicletários é uma ferramenta pública de consulta e análise territorial da infraestrutura de estacionamento de bicicletas mapeada no OpenStreetMap. Ele transforma um inventário geográfico colaborativo em indicadores que permitem entender onde estão os estacionamentos, quantas vagas foram registradas, quais são suas características, como se distribuem na cidade e como se relacionam com os destinos urbanos e a malha cicloviária.

A página deve responder, de forma objetiva:

- Quantos locais de estacionamento de bicicletas estão mapeados? Quantas vagas têm capacidade informada?
- Quais são os tipos de estrutura e suas condições de acesso, cobertura e demais características registradas?
- Quais bairros concentram mais locais e vagas? Qual a densidade territorial e por extensão de ruas?
- Qual a distância típica entre estacionamentos? Existem alternativas próximas?
- Qual parcela da malha de ruas está próxima de algum estacionamento mapeado?
- Quais escolas, creches, universidades, unidades de saúde, equipamentos de transporte e demais destinos têm estacionamentos próximos?
- Como a oferta se relaciona com ciclovias e ciclofaixas mapeadas?
- Quais informações ainda faltam no próprio inventário do OSM?

O produto não verifica se a infraestrutura existe de fato, se está utilizável ou se atende à demanda. Descreve o que está mapeado e suas relações espaciais. A unidade principal é o **local de estacionamento mapeado**, não o número físico de suportes metálicos.

### 1.1. Público e casos de uso

Pessoas que utilizam bicicletas podem localizar estacionamentos e consultar atributos de acesso; cicloativistas podem analisar lacunas no mapeamento e proximidade de equipamentos; pesquisadores e gestores podem comparar territórios e baixar os dados. O produto deve funcionar sem autenticação para a consulta pública.

### 1.2. Escopo

Incluído na V1: inventário, características, capacidade, acesso, distribuição territorial, análise KNN até oito vizinhos, cobertura espacial e viária por raios, cobertura de destinos, relação com a rede cicloviária, completude, mapa interativo, tabelas, links para OSM, atualização de dados e exportações.

Explicitamente fora do escopo: IBGE ou qualquer base analítica externa; indicadores per capita, renda e desigualdade socioeconômica; pesquisa de campo; cadastro manual paralelo de estacionamentos; avaliação de conservação, segurança, adequação ou qualidade; notas e índices sintéticos; ocupação, demanda reprimida ou estimativas de necessidade; ranking de qualidade; série histórica de implantação ou de edição no OSM; roteamento e distância real pela rede; previsões e recomendações automáticas de implantação.

Uma nova importação atualiza o retrato corrente. Metadados de importação servem apenas à rastreabilidade e recuperação operacional, não a gráficos históricos de infraestrutura.

## 2. Arquitetura da informação e interface

### 2.1. Organização da página

Criar uma página principal do observatório com abas ou navegação interna compartilhando os mesmos filtros. O nome de rota abaixo é sugestivo; seguir a convenção da Plataforma de Dados existente.

`/dados/estacionamento-de-bicicletas`

1. **Panorama** — visão geral e síntese dos resultados.
2. **Mapa** — exploração geográfica e camadas temáticas.
3. **Distribuição territorial** — bairros, densidade, concentração, vizinhos e cobertura.
4. **Destinos urbanos** — proximidade de estacionamentos a equipamentos e estabelecimentos.
5. **Infraestrutura cicloviária** — relações entre estacionamentos e ciclovias/ciclofaixas.
6. **Inventário e metodologia** — tabela de locais, completude, exportações e explicação dos cálculos.

Seções podem ser rotas filhas ou abas, conforme o padrão do projeto. A navegação deve permitir acesso direto por URL e manter o contexto de filtros ao mudar de seção.

### 2.2. Cabeçalho e filtros globais

Exibir título, descrição breve, município selecionado, data de referência do conjunto de dados e atribuição OSM. Texto sugerido: “Conheça a infraestrutura de estacionamento de bicicletas mapeada na cidade e sua distribuição em relação às ruas, aos destinos urbanos e à rede cicloviária.”

Filtros compartilhados: município (entre municípios já importados), bairro quando houver polígonos disponíveis, tipo de estacionamento, acesso, capacidade (faixas + não informada), cobertura, gratuidade. Oferecer filtros adicionais para iluminação e operador no inventário. Raio de análise e categoria de destino são filtros contextuais, não alteram indevidamente os totais do inventário. Seleções devem ser serializadas na URL; permitir limpar filtros. Exibir quantidade de locais resultantes e distinguir filtros de oferta dos filtros de território/destino.

**Semântica obrigatória:** filtros de atributos definem a oferta elegível. Município/bairro define as origens e denominadores analisados. Nas análises de proximidade, considerar também oferta elegível fora do bairro ou município quando estiver disponível na área de extração auxiliar. Não recortar candidatos artificialmente na fronteira. Informar essa regra na interface. Os totais do inventário contam somente locais atribuídos ao território selecionado. Não vincular o viewport do mapa aos indicadores globais, salvo ação explícita de filtrar pela área visível.

### 2.3. Panorama: hierarquia visual

Wireframe conceitual (não determina estilo de componentes):

```text
┌──────────────────────────────────────────────────────────────┐
│ OBSERVATÓRIO DE PARACICLOS E BICICLETÁRIOS                      │
│ Descrição | Município | Dados OSM de DD/MM/AAAA                │
│ Filtros de território, tipo, acesso, capacidade, cobertura      │
├──────────────────────────────────────────────────────────────┤
│ Panorama | Mapa | Territórios | Destinos | Rede | Inventário   │
├──────────────────────────────────────────────────────────────┤
│ Locais    │ Vagas       │ Livre acesso │ Densidade │ Vizinho   │
│ mapeados  │ conhecidas  │ explícito    │ por km²   │ mais prox.│
├──────────────────────────────────┬───────────────────────────┤
│                                  │ Acesso por categoria      │
│ MAPA DA OFERTA                   │ Tipos de estacionamento   │
│ Pontos / capacidade / filtros    │ Cobertura e gratuidade    │
│                                  │ Capacidade informada      │
├──────────────────────────────────┴───────────────────────────┤
│ DISTRIBUIÇÃO TERRITORIAL                                       │
│ Ranking de bairros             │ Curva dos oito vizinhos     │
├──────────────────────────────────────────────────────────────┤
│ DESTINOS URBANOS                                               │
│ Escolas | Saúde | Transporte | Comércio — cobertura a 50 m    │
├──────────────────────────────────────────────────────────────┤
│ RELAÇÃO COM A MALHA CICLOVIÁRIA                                │
│ Proximidade de ciclovias e ciclofaixas | Ver detalhes           │
├──────────────────────────────────────────────────────────────┤
│ Fonte, limitações e metodologia | Baixar dados                 │
└──────────────────────────────────────────────────────────────┘
```

Cartões de indicadores principais: locais mapeados; vagas conhecidas; locais de livre acesso explícito; locais/km²; mediana ou média ao vizinho mais próximo (rotular qual). Mostrar vagas de livre acesso conhecidas, média de capacidade e completude de capacidade em um segundo nível. Abaixo, mapa de localização, gráficos de barras de tipologia/acesso, cobertura e gratuidade; ranking territorial resumido; curva KNN; resumo de cobertura de escolas e demais categorias de destino; resumo de proximidade cicloviária.

O mapa é o principal elemento de exploração, mas não deve ser necessário interagir com ele para compreender os números. Cada resumo terá link para sua seção detalhada. Evitar excesso de cartões, gráficos decorativos, indicadores repetidos e textos longos na primeira dobra.

### 2.4. Mapa

Usar o componente cartográfico já existente (preferencialmente MapLibre, caso seja o padrão do projeto). Ajustar enquadramento ao município selecionado, com zoom e legenda dinâmica. Camadas selecionáveis:

| Camada | Representação |
|---|---|
| Locais de estacionamento | Pontos representativos; cluster em zoom baixo; geometria original em zoom alto |
| Capacidade conhecida | Círculos proporcionais à capacidade; símbolo distinto para desconhecida |
| Tipologia | Cores/símbolos por categoria, com outros e não informado |
| Acesso | Livre explícito, condicionado, restrito, não informado e outros |
| Densidade de locais/vagas | Hexágonos por resolução configurável; heatmap complementar |
| Bairros | Coroplético por quantidade, capacidade ou densidade selecionada |
| Cobertura espacial | União de buffers conforme raio |
| Cobertura viária | Trechos dentro e fora do buffer de oferta |
| Destinos urbanos | Pontos/geometrias da categoria selecionada, próximos ou sem registro próximo |
| Rede cicloviária | Ciclovias, ciclofaixas e infraestrutura com classificação indeterminada, visualmente distintas |

Não habilitar todas simultaneamente. Oferecer controles claros para legenda, visibilidade e métrica. Clique num local abre painel com nome (fallback “Estacionamento de bicicletas”), tipo, capacidade, acesso, cobertura, taxa, iluminação, operador, horário, vagas de carga, demais atributos disponíveis e link para o objeto original no OSM. Exibir dados desconhecidos explicitamente. Mostrar também distância ao vizinho mais próximo e quantidade de alternativas no raio atual, se calculáveis. Link “Ver/editar no OpenStreetMap” deve apontar ao elemento correto; não criar fluxo próprio de edição.

Clique no bairro aplica filtro ou abre resumo do bairro; clique no destino apresenta categoria, nome, distância mínima, locais elegíveis e capacidade conhecida no raio, além do link OSM. Oferecer opção de visualizar a ligação em linha reta até o estacionamento mais próximo, sem sugerir que seja rota transitável.

### 2.5. Distribuição territorial

Exibir tabela ordenável de bairros (inclusive os com zero locais mapeados), mapa coroplético sincronizado, grade hexagonal e gráficos de vizinhança. Colunas: bairro, área km², extensão da malha de ruas, locais, vagas conhecidas, locais com capacidade informada, locais/km², vagas conhecidas/km², locais/km de rua, vagas conhecidas/km de rua, participação percentual dos locais e vagas no total municipal e cobertura de ruas no raio selecionado.

Exibir curva com média e mediana da distância ao 1º, 2º, ..., 8º vizinho, tamanho da amostra por ordem, resumo da média ao primeiro vizinho e média aos oito vizinhos, e distribuição de alternativas próximas. Oferecer histograma ou percentis P25, P50, P75, P90 das distâncias ao primeiro vizinho. Não interpretar valores pequenos como melhor qualidade: podem indicar concentração.

### 2.6. Destinos urbanos

Esta seção é prioritária. Iniciar com escolas em destaque e raio padrão de 50 m, ambos configuráveis. Mostrar uma matriz comparativa por categoria e raios de 25, 50, 100, 200 e 500 m, distância média e mediana ao local mais próximo, e contagens de destinos com/sem estacionamento no raio. Cada célula deve informar numerador e denominador no tooltip ou detalhe. Permitir selecionar categoria e raio e listar os destinos mais distantes, sem convertê-los em ranking de prioridade de investimento.

Distinguir “qualquer estacionamento mapeado” de “livre acesso explícito”, com opção de incluir acessos condicionados ou não informados. Não inferir que estacionamentos privados são utilizáveis por alunos, pacientes ou visitantes. Mostrar capacidade conhecida por destino como soma das vagas dos locais elegíveis no raio, sem somar essas capacidades entre destinos como se fossem vagas distintas.

### 2.7. Infraestrutura cicloviária

Mapa da rede e estacionamentos; cartões de extensão por tipo, distância média e mediana à rede, percentual de locais e vagas conhecidas nos raios, locais/vagas por km de rede e extensão da rede próxima a estacionamentos. Permitir alternar ciclovias, ciclofaixas, rede combinada e segregação física explicitamente mapeada/identificada pelas regras da seção 6.7. Mostrar curvas de proximidade e cobertura nos raios de 25, 50, 100 e 200 m (mais raios disponíveis no seletor).

### 2.8. Inventário, completude e metodologia

Tabela pesquisável, ordenável e paginada no servidor, com nome, bairro, coordenadas, tipo, capacidade, acesso, cobertura, gratuidade, operador, link OSM e detalhes expandíveis. Filtros permitem localizar registros sem capacidade, acesso ou tipo informado. Mostrar completude por atributo: preenchido válido, ausente e inválido/indeterminado quando aplicável. Isso é diagnóstico de dados, não avaliação do estacionamento.

Exibir fonte, data do snapshot, regras de normalização, seleção da malha de ruas, critérios das distâncias, definição dos denominadores, limitações de fronteira e link para as referências. Exportações em CSV e GeoJSON respeitam filtros e identificam dataset, metodologia e unidades.

### 2.9. Design e acessibilidade

Respeitar identidade visual da Ameciclo e componentes/tokens atuais da plataforma. Interface responsiva: desktop com mapa e indicadores lado a lado; celular com ordem título, filtros, indicadores, mapa e seções. Tabelas largas com rolagem horizontal e primeira coluna identificável. Não usar cor como único sinal; incluir rótulos, símbolos, textos alternativos e legendas. Contraste adequado, navegação por teclado, estados de foco, tooltips acessíveis. Formatar números em pt-BR e distâncias em m/km. Mostrar skeleton de carregamento, erro com opção de nova tentativa, ausência de dados e ausência de resultados após filtros como estados diferentes.

## 3. Fontes e extração OSM

### 3.1. Conjuntos de dados

Extrair do mesmo recorte temporal do OSM, quando tecnicamente possível:

| Conjunto | Seleção |
|---|---|
| Estacionamentos | `amenity=bicycle_parking` em nodes, ways e relations |
| Município | Polígono de limite OSM explicitamente configurado por relação e ID |
| Bairros | Polígonos OSM de limites administrativos ou de lugar validados para o município; configuração por tipo/nível/IDs |
| Destinos | Categorias e tags definidas na seção 5.1 |
| Entradas | Nodes `entrance=*` associados geometricamente aos destinos, quando identificáveis |
| Ruas | Ways `highway=*` selecionadas pela lista explícita da seção 6.5 |
| Rede cicloviária | Ways e atributos cicloviários conforme seção 6.7 |

Não consultar IBGE, prefeitura, Google Places, dados populacionais ou qualquer outro inventário para completar os indicadores. Um serviço de tiles baseado em OSM pode ser utilizado para visualização, respeitando as suas condições de uso; não constitui fonte analítica adicional. Utilizar Overpass API em extrações controladas ou arquivos OSM PBF com importação local (osm2pgsql flex ou equivalente existente). Não consultar Overpass a cada acesso do usuário.

Consulta ilustrativa para inspeção manual no Overpass Turbo (macro do Turbo, não enviar diretamente à API):

```overpass
[out:json][timeout:120];
{{geocodeArea:Recife, Pernambuco, Brasil}}->.cidade;
nwr["amenity"="bicycle_parking"](area.cidade);
out meta geom;
```

O importador de produção deve resolver a relação configurada de município, reconstruir corretamente geometrias de ways e relações multipolígono, preservar tags e metadados, e obter elementos no entorno auxiliar. Preferir PBF quando consultas forem grandes ou incompletas; não usar centróides retornados pela API como única geometria de polígonos.

### 3.2. Recorte espacial, fronteira e completude

Município piloto: Recife. Validar o limite e as relações de bairros realmente existentes no OSM na primeira execução. Não assumir um `admin_level` universal para bairros. Não criar bairros artificiais usando pontos `place=neighbourhood`, nem atribuir o bairro mais próximo quando não existir um polígono. Mostrar “Sem bairro identificado no OSM” para casos sem associação. Informar cobertura dos polígonos de bairros (área da união / área municipal), sobreposições e lacunas; não apresentar a lista como inventário oficial de bairros se incompleta.

Extrair uma faixa externa de 1.000 m no mínimo para raios de até 1.000 m, com geometria completa e validação de completude da extração. Configurar a largura da faixa conforme os raios disponíveis. Para KNN sem limite e distância ao vizinho/destino/rede, ampliar a extração quando necessário ou marcar resultados como censurados/limitados à área extraída (se a distância ao candidato for maior que a distância ao limite da extração, não é possível garantir que ele seja realmente o mais próximo). Não tratar a falta de candidato como distância zero ou infinita exibida. Candidatos externos não entram nos totais municipais.

## 4. Modelo de dados e normalização

### 4.1. Estruturas sugeridas

Adaptar nomes ao esquema existente. Campos de geometria devem ter índices GiST. Preservar o snapshot original como referência de auditoria.

| Entidade | Campos principais |
|---|---|
| `osm_imports` | id, município, início/fim, data de referência OSM, fonte, versão de metodologia, status, área extraída, contagens, erros |
| `municipalities` | id, osm_relation_id, nome, UF, geom_4326, srid_metrico, geom_metrica |
| `neighborhoods` | id, município, osm_type, osm_id, nome, tags, geom_4326, geom_metrica, área |
| `bicycle_parking` | id, import_id, osm_type, osm_id, osm_version, osm_timestamp, tags JSONB, geom_4326, geom_metrica, ponto representativo, território, atributos normalizados, flags de dados |
| `urban_destinations` | id, import_id, osm_type, osm_id, categoria(s), tags, geometria, pontos de entrada, método de representação, território |
| `street_segments` | id, import_id, osm_id, tags, classe, geometria métrica, comprimento |
| `cycling_segments` | id, import_id, source_osm_ids, tags de origem, classe, forma de representação, geometria métrica, comprimento, flags de duplicidade/ambiguidade |
| `analysis_cache` ou views | dataset, versão de metodologia, território, assinatura dos filtros, parâmetros, resultados e data de cálculo |

Identidade OSM: par `osm_type + osm_id`, único dentro do snapshot e camada; um node e um way com mesmo ID numérico são objetos distintos. Usar ID estável ou chave composta. `osm_timestamp` é data da edição do elemento, nunca da instalação.

### 4.2. Geometria

Manter geometria original em EPSG:4326 para exibição/exportação. Armazenar geometria projetada em metros para análise. Recife: SIRGAS 2000 / UTM 25S (EPSG:31985). Configurar SRID por município; para outros lugares selecionar projeção métrica adequada, não usar 31985 universalmente. Não calcular áreas/distâncias com graus ou Web Mercator. Validar SRID com `ST_SRID`; aplicar `ST_MakeValid` quando necessário, registrar correções e rejeitar geometrias vazias ou irrecuperáveis.

Para estacionamentos pontuais, o ponto representativo é a própria geometria; para polígonos, `ST_PointOnSurface`; para linhas, ponto no meio do comprimento (ou equivalente documentado para multilinhas). Usar pontos representativos em contagens, mapas de densidade, atribuição territorial e KNN. Usar a geometria completa para buffers de cobertura e distância a destinos/rede; o método precisa ser explicitado. Uma instalação poligonal que cruza dois bairros é atribuída uma única vez pelo ponto representativo. Em caso de ponto exatamente na fronteira ou sobreposição de polígonos de bairros, usar `ST_Covers` e desempate determinístico (menor área e ID, depois de validar nível territorial), registrar conflito.

Remover duplicidades de mesma identidade e múltiplas representações comprovadas do mesmo objeto (por exemplo, relação e way membro representando a mesma instalação). Sinalizar possíveis duplicidades espaciais/semânticas; não fundir automaticamente suportes diferentes simplesmente porque estão próximos. Preservar IDs de origem e justificar qualquer exclusão. O resultado deve contar locais mapeados, não prometer contagem exata de instalações físicas.

### 4.3. Dicionário de atributos de estacionamento

| Campo | Tag de origem | Regra |
|---|---|---|
| nome | `name` | Texto original |
| tipo | `bicycle_parking` | Valor original + tradução em dicionário versionado; outros valores permanecem visíveis |
| capacidade | `capacity` | Inteiro não negativo válido; ausência/inválido = NULL, preservar texto |
| acesso | `access` | Classificação abaixo, manter original |
| operador | `operator` | Texto |
| tipo de operador | `operator:type` | Somente se informado; não equivale a propriedade |
| propriedade | `ownership` | Somente quando explicitamente mapeada e interpretável; nunca inferir do acesso |
| cobertura | `covered` | yes/no e demais valores explícitos; sem tag = desconhecido |
| interior | `indoor` | yes/no/outros/ausente |
| cobrança | `fee` | yes/no/condicional/outros/ausente; preservar `fee:conditional` se houver |
| iluminação | `lit` | Valores explícitos |
| vigilância | `surveillance` | Valores explícitos do objeto; não inferir câmeras próximas |
| horário | `opening_hours` | Texto original; não interpretar aberto agora na V1 |
| permanência máxima | `maxstay` | Texto original |
| integração | `bike_ride` | Valores explícitos |
| bicicletas de carga | `cargo_bike`, `capacity:cargo_bike` | Atributo e capacidade específica; não somar novamente à capacidade total |
| verificação | `check_date`, `survey:date` | Se informado, não equivale à edição |
| imagem/referência | `image`, `wikimedia_commons`, `website`, `ref`, `description` | Preservar e exibir links seguros se disponíveis |

`capacity` representa vagas de bicicletas, não suportes. Não multiplicar pelo número de lados do paraciclo. Não inferir vagas de áreas, tipos ou médias. Zero explícito é zero; NULL é desconhecido. Registros com capacidade zero permanecem no inventário e devem ser sinalizados; não contam como oferta positiva nas análises de cobertura/proximidade (aquelas com capacidade desconhecida podem contar como locais mapeados, não como vagas). A soma de vagas é apenas capacidade conhecida. Quando nenhum valor válido existe, mostrar “não informada”, não 0. Quando não há registros, total de locais e vagas conhecidas = 0, taxas e médias sem denominador = NULL.

Classificação de acesso para gráficos e filtros:

- Livre explícito: `access=yes`, `permissive` (distinguir valores originais; permissive é acesso permitido, não direito permanente).
- Condicionado: `customers`, `members`, `permit`, `destination`, `delivery` ou restrições condicionais informadas; manter subtipo.
- Restrito: `private`, `no` (se `no`, não contar como oferta nas análises de cobertura por padrão; `private` pode aparecer na análise de qualquer local com ressalva).
- Não informado: ausência de tag; a convenção OSM pode implicar acesso público em muitos casos de rua, mas o produto não deve classificá-lo como público confirmado.
- Outros/indeterminado: valores não reconhecidos, conflitos ou regras condicionais não interpretadas. Preservar valores e não inferir acesso.

Atributos como `access:conditional` e `bicycle:conditional` devem ser preservados; havendo restrição condicional relevante, não rotular livre incondicional. Se houver regra específica `bicycle=*` no objeto, expor como atributo e sinalizar contradições sem inventar interpretação. Propriedade, gestão e acesso são dimensões diferentes. Não mostrar “público/privado” como propriedade com base em `access`.

Tipos de estrutura: carregar dicionário a partir da documentação OSM e manter códigos como `stands`, `wide_stands`, `wall_loops`, `rack`, `wave`, `bollard`, `shed`, `building`, `lockers`, `two-tier`, etc. Não atribuir nota nem fundir códigos de tipo arbitrariamente. Traduções desconhecidas usam o valor bruto. `covered=yes` não transforma automaticamente um paraciclo em bicicletário. O título usa ambos os termos, mas a unidade de análise é a mesma.

## 5. Destinos urbanos

### 5.1. Dicionário de seleção inicial

| Categoria | Tags OSM |
|---|---|
| Escolas | `amenity=school` |
| Creches e pré-escolas | `amenity=kindergarten`, `amenity=childcare` (subtipos distintos) |
| Ensino superior | `amenity=university`, `amenity=college` |
| Hospitais | `amenity=hospital` ou `healthcare=hospital` |
| Clínicas e unidades de saúde | `amenity=clinic`, `amenity=doctors` ou equivalentes `healthcare=*` específicos |
| Farmácias | `amenity=pharmacy` |
| Mercados/feiras | `amenity=marketplace` (não inferir gestão pública) |
| Supermercados | `shop=supermarket` |
| Comércio em geral | `shop=*`, excluindo `no`, `vacant` e valores desativados; pode incluir supermercados |
| Bancos | `amenity=bank` |
| Órgãos de governo | `office=government` |
| Praças | `place=square` |
| Parques | `leisure=park` |
| Transporte ferroviário/metrô | `railway=station`, `railway=halt`; subtipos conforme tags de transporte |
| Terminais de ônibus | `amenity=bus_station` |
| Outros terminais/estações | `public_transport=station` quando não identificados em categorias anteriores |
| Bibliotecas | `amenity=library` |
| Museus | `tourism=museum` |
| Equipamentos esportivos | `leisure=sports_centre` |

Dicionário configurável e versionado. Não assumir que todos os equipamentos estão mapeados ou que escolas são públicas/privadas sem tag explícita. O denominador é a quantidade de destinos mapeados e normalizados na categoria. Categorias podem se sobrepor (ex.: supermercados e comércio em geral); não somar subtotais sobrepostos para produzir um total geral. Um destino conta uma vez dentro de cada categoria.

Deduplicar nós/polígonos/relações que comprovadamente representam a mesma instituição, usando identidade, associação estrutural e atributos como nome/ref/operador quando pertinentes. Não fundir escolas, clínicas ou lojas vizinhas apenas pela distância. Registrar ambiguidades. Estações representadas por stop areas, plataformas e edifícios devem ser tratadas como uma estação quando a associação é demonstrável; não usar cada plataforma como uma estação independente.

### 5.2. Referência espacial de um destino

Quando o destino tiver entradas identificadas e associadas ao próprio objeto (não qualquer entrada vizinha), usar a menor distância entre as entradas elegíveis e a geometria do estacionamento. Excluir entradas explicitamente inacessíveis (`access=no/private`) do cálculo principal; sem entradas identificáveis, usar a distância mínima até a geometria do destino. Para destino pontual, usar o ponto. Guardar `distance_method` (`entrance`, `geometry`, `point`) e informar a proporção de cada método por categoria. Distância zero pode ocorrer em geometrias sobrepostas; isso indica proximidade geométrica, não acesso confirmado.

## 6. Metodologia de indicadores

Definições: T = território de origem selecionado; P = locais de estacionamento normalizados em T que passam pelos filtros; C = candidatos elegíveis no recorte completo (incluindo faixa externa); `N` = contagem de locais distintos; `V` = soma de capacidades válidas. Nas métricas de oferta por proximidade, padrão: excluir capacidade explicitamente zero e `access=no`; manter capacidade e acesso desconhecidos, identificando o cenário como “qualquer local mapeado elegível”. Para o cenário de livre acesso, restringir às tags explícitas de livre acesso, sem restrição condicional relevante. Para inventário, manter todos os registros. Informar em cada métrica qual universo está sendo usado.

### 6.1. Oferta e características

| Indicador | Cálculo |
|---|---|
| Locais mapeados | N |
| Vagas conhecidas | SUM(capacidade válida) |
| Locais com capacidade informada | COUNT(capacidade válida) |
| Completude de capacidade | 100 × locais com capacidade válida / N |
| Capacidade média | V / locais com capacidade válida |
| Distribuição de capacidade | 0, 1–2, 3–5, 6–10, 11–20, 21–50, >50, não informada |
| Distribuição por atributo | Contagem por valor / N, incluindo desconhecidos |
| Capacidade por atributo | Soma de vagas válidas por grupo; exibir cobertura do dado |
| Concentração de capacidade | Participação das vagas conhecidas nos 10% de locais com maior capacidade conhecida (ceil de 10% dos registros válidos; denominador V); complementar, sem interpretação normativa |

### 6.2. Indicadores territoriais

Área A = área do polígono de T em km², incluindo água e demais superfícies internas; não chamar de área urbanizada. Comprimento L = km da malha de ruas recortada a T segundo seção 6.5.

- Densidade de locais = N/A.
- Densidade de vagas conhecidas = V/A.
- Locais e vagas conhecidas por km de rua = N/L e V/L.
- Participação de cada bairro = total do bairro / total municipal sob os mesmos filtros de atributos, sem aplicar o filtro de bairro ao denominador municipal.
- Bairros sem locais mapeados = número de polígonos de bairros válidos sem locais atribuídos; apresentar apenas no universo de bairros disponíveis.

Não calcular indicadores por habitantes. Para área/length igual a zero ou indisponível, retornar NULL e explicar. Uma densidade baixa pode decorrer de área não ocupada ou de dados OSM incompletos.

### 6.3. Vizinhos mais próximos (KNN)

Para cada local de origem elegível em T, ordenar os demais candidatos elegíveis pela distância euclidiana entre pontos representativos. Excluir a própria identidade; empates por ID estável. Calcular d(i,j) para j=1,...,8. São duas métricas diferentes e devem ser rotuladas corretamente:

1. Distância ao j-ésimo vizinho: média/mediana das d(i,j), com amostra de origens que possuem j vizinhos comprovadamente disponíveis. Plotar curva de j=1 a 8.
2. Distância média aos oito vizinhos: para cada origem com oito vizinhos válidos, calcular D8(i) = SUM(d(i,j))/8; agregar a média e mediana desses D8(i). Não misturar origens com menos de oito candidatos nesse indicador.

Exibir média, mediana e P25/P75/P90 do primeiro vizinho; tamanho da amostra e contagem de origens excluídas/censuradas. Em recortes sem vizinhos suficientes, exibir indisponibilidade e não preencher distâncias fictícias. Para comparação entre bairros, as origens pertencem ao bairro, mas candidatos podem estar fora dele. Não usar Clark–Evans ou K de Ripley como métrica obrigatória da V1, pois exigiriam decisões adicionais sobre domínio de observação, correção de borda e hipótese de distribuição aleatória sobre território urbano.

Exemplo de consulta base (adapte tabelas; `origens` e `candidatos` são views filtradas e validadas, `point_m` é geometria Point em SRID métrico comum; aplicar censura de borda antes de agregar):

```sql
WITH knn AS (
  SELECT a.id, b.id AS vizinho_id, b.dist_m,
         row_number() OVER (PARTITION BY a.id ORDER BY b.dist_m, b.id) AS j
  FROM origens a
  CROSS JOIN LATERAL (
    SELECT p.id, ST_Distance(a.point_m, p.point_m) AS dist_m
    FROM candidatos p
    WHERE p.id <> a.id
    ORDER BY p.point_m <-> a.point_m, p.id
    LIMIT 8
  ) b
)
SELECT j, count(*) AS n,
       avg(dist_m) AS media_m,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY dist_m) AS mediana_m
FROM knn
GROUP BY j ORDER BY j;
```

Verificar uso efetivo de índice GiST com `EXPLAIN ANALYZE`; ajustar desempate/consulta se o plano não utilizar KNN de forma eficiente. Testar cálculos com conjunto sintético conhecido.

### 6.4. Alternativas no entorno

Para cada origem, contar outros locais e somar vagas conhecidas dentro dos raios de 25, 50, 100, 150, 200, 300, 500 e 1.000 m via `ST_DWithin` dos pontos representativos; excluir a origem. Mostrar média e mediana da quantidade de alternativas e percentual de origens sem outra alternativa no raio. Permitir filtrar acesso. Em raios fixos, a faixa externa deve ser pelo menos tão larga quanto o raio; caso não haja cobertura garantida, indicar análise parcial.

### 6.5. Cobertura da malha de ruas

Definir “malha de ruas” operacional da V1 como eixos OSM `highway` em `primary`, `secondary`, `tertiary`, `unclassified`, `residential`, `living_street`, `pedestrian` (linear) e respectivos links de vias incluídas; incluir `service` com exclusão de `service=parking_aisle`, `driveway` e acessos explicitamente privados/proibidos. Excluir `motorway`, `trunk`, seus links, `construction`, `proposed`, áreas e caminhos de natureza distinta (`footway`, `path`, `steps`, `cycleway`), salvo configuração metodológica futura. Esta lista é um recorte analítico, não uma declaração de ciclabilidade legal. Preservar tags e documentar eventuais escolhas locais. Comprimento = soma de eixos únicos recortados ao território, não km de faixas; pistas paralelas mapeadas separadamente podem ter eixos distintos. Não somar a mesma geometria importada duas vezes.

Para cada raio r, construir B(r) = união dos buffers das geometrias dos candidatos elegíveis, usando `ST_Buffer` e `ST_UnaryUnion`/`ST_Union`. Calcular cobertura viária = 100 × comprimento da interseção entre malha de T e B(r) / comprimento total da malha de T. Contar apenas trechos lineares, evitar duplicidades por sobreposição de buffers e manter denominador fixo quando só mudam filtros de oferta. Exibir comprimento coberto, descoberto e percentual. Distância em linha reta; não é distância de percurso pelas ruas.

### 6.6. Cobertura territorial e densidade espacial

Cobertura da área = 100 × área de interseção entre T e B(r) / área de T. Mostrar como métrica secundária, com ressalva sobre rios e áreas não urbanizadas. A cobertura da malha viária e dos destinos tem maior destaque. Os oito raios são parâmetros analíticos, não padrões normativos de distância aceitável.

Para a grade hexagonal, usar `ST_HexagonGrid` em projeção métrica com tamanhos de lado sugeridos de 100, 250 e 500 m (não chamar o lado de diâmetro). Manter origem fixa da grade por SRID. Recortar células ao território; atribuir ponto representativo a uma única célula, inclusive em bordas. Agregar N, V e número de capacidades válidas. Se apresentar densidade por km² da célula, usar área efetivamente recortada e sinalizar células de borda pequenas; mostrar contagem por célula como padrão. Heatmap de pontos é visualização qualitativa de concentração, não medida de cobertura nem resultado inferencial; legenda deve informar se ponderado por locais ou vagas conhecidas.

### 6.7. Relação com a infraestrutura cicloviária

Extrair e classificar exclusivamente a partir das tags OSM. A classificação é descritiva, não avaliação de segurança.

- Ciclovia/track: `highway=cycleway` como geometria separada; `cycleway=track`, `cycleway:left/right/both=track`, `opposite_track` como representação por atributo. Um `highway=cycleway` indica caminho cicloviário dedicado no mapeamento, não prova proteção física contra veículos em cada trecho. Se compartilhado com pedestres (ex.: `foot=designated` e `segregated=no`), separar subtipo compartilhado e não classificá-lo como proteção física confirmada.
- Ciclofaixa/lane: `cycleway=lane`, `cycleway:left/right/both=lane`, `opposite_lane`; manter subtipo e tags de proteção.
- Proteção/segregação física: registrar como confirmada por tags somente quando houver evidência explícita de separação física pertinente ao tráfego motorizado (`cycleway:*:separation=*`, `separation=*` conforme contexto e valores documentados); `segregated=yes` sozinho pode significar separação entre bicicletas e pedestres e não prova proteção contra carros. `track` é categoria de infraestrutura geralmente separada da rua, mas distinguir da evidência explícita de material/proteção. Valores ambíguos ficam não informados. Não considerar sharrows, `shared_lane`, `share_busway`, `shoulder`, rotas cicláveis ou `bicycle=yes` como ciclovias/ciclofaixas segregadas.
- `cycleway=separate` ou variantes laterais indicam representação separada: não criar uma segunda ciclovia a partir do eixo da rua. Não incluir vias propostas ou em construção. Não inferir ciclovia apenas de `bicycle=designated` em caminhos compartilhados; se incluir em categoria auxiliar, mantê-la separada da métrica principal.

Prioridade de atributos: lado específico > ambos > genérico, quando aplicável. Preservar tags originais e conflitos. Onde uma infraestrutura tem somente atributo na rua, usar o eixo viário como aproximação, não inventar deslocamento lateral. Em vias com estrutura em ambos os lados, representar extensão de corredor por tipo uma única vez; não chamar de km de faixas. Para rede combinada, eliminar duplicidade de eixos e sobreposições exatas; não somar métricas por tipo se houver sobreposição. Identificar e evitar duplicidades entre ciclovia desenhada separadamente e atributo na via quando houver relação explícita ou correspondência espacial suficientemente demonstrada (documentar regra e tolerâncias; não apagar paralelas reais só por estarem próximas). Sinalizar casos ambíguos e informar limitações da extensão. Reutilizar, se existir, a classificação do Observatório Cicloviário da plataforma, desde que derive exclusivamente do OSM e respeite as distinções deste PRD.

Para cada estacionamento elegível em T, medir distância mínima da sua geometria até a rede elegível (candidatos também fora da divisa). Indicadores: média, mediana, distribuição por raio, número e percentual de locais próximos, soma e percentual de vagas conhecidas próximas. Quando capacidade desconhecida, não imputar. Calcular comprimento da rede em T, razão de locais/vagas totais de T por km de rede (rotular como razão municipal, não proximidade), e extensão da rede dentro dos buffers de estacionamento / extensão total da rede. Oferecer também locais/vagas próximos por km de rede como métrica distinta, se exibida. Rede inexistente ou indisponível gera distância/razão NULL, não zero.

### 6.8. Cobertura de destinos

Para uma categoria K, origem = destinos distintos atribuídos a T; candidatos = estacionamentos elegíveis C. Para cada destino calcular distância mínima segundo seção 5.2 e contagem de locais e vagas conhecidas em r. Usar `ST_DWithin` para filtrar e `ST_Distance` para distância exata. Quando houver múltiplas entradas, contar cada estacionamento uma vez por destino.

Cobertura(K,r) = 100 × número de destinos da categoria com pelo menos um candidato a distância ≤ r / número total de destinos mapeados da categoria em T. O raio inclui exatamente a fronteira. Mostrar ausência de estacionamento **mapeado** dentro do raio; sem categoria disponível, mostrar indisponibilidade, não 0%. Distâncias média/mediana devem informar quantos destinos têm distância comprovada e quantos estão censurados. Para cobertura por raio, quando a extração não garante completude espacial, não classificar destinos incertos como descobertos; informar a amostra analisável e quantos foram excluídos. O mesmo se aplica a demais indicadores de proximidade por raio.

### 6.9. Regras transversais

Raios padrão: 25, 50, 100, 150, 200, 300, 500, 1.000 m. Raio inicial de destinos = 50 m; cobertura viária/territorial = 100 m; proximidade cicloviária = 50 m; alternativas = 100 m. Estes são defaults de interface, ajustáveis, não limites técnicos ou legais.

Calcular sem arredondamento intermediário; arredondar somente para exibição. Percentuais com uma casa decimal, distâncias em metros inteiros, densidades e km com até duas casas. Todos os resultados têm unidade, numerador/denominador quando aplicável, universo, data de referência e versão metodológica. Diferenciar zero real, valor desconhecido, ausência de observações e erro de importação. Não dividir por zero. Para porcentagem de vagas, o denominador é a soma de vagas conhecidas, nunca uma estimativa da oferta total. A interface deve deixar explícito quando a cobertura tem base incompleta.

## 7. Pipeline de importação, atualização e publicação

1. Resolver município e SRID conforme configuração local; validar polígono e faixa de extração.
2. Baixar OSM e registrar data de referência, origem, checksum quando aplicável e abrangência; guardar artefato bruto de importação conforme política do projeto.
3. Reconstruir geometrias, normalizar tags e validar atributos; importar todas as camadas para staging com chave de identidade OSM.
4. Resolver duplicidades comprovadas, associações territoriais, destinos e classificação viária; produzir relatório com contagens, ambiguidades, geometrias rejeitadas e cobertura de bairros.
5. Criar índices, calcular estatísticas básicas, KNN, proximidades e agregações padrão. Pré-calcular pares/arestas ou candidatos por raio máximo quando isso beneficiar filtros; não fixar o primeiro vizinho sem considerar os filtros ativos.
6. Validar integridade e comparar contagens com a extração. Publicar o snapshot completo de forma atômica; conservar o último snapshot válido se falhar uma importação. Não misturar camadas de snapshots diferentes durante uma requisição.
7. Invalidar caches dependentes do dataset e permitir reprocessar a partir da mesma fonte para reproduzir resultados.

Fornecer comando ou job para importar um município configurado e recalcular métricas. Usar agendamento existente do projeto; frequência semanal sugerida, configurável (ou atualização manual operacional, se o projeto não tiver agendador). O usuário público não dispara novas extrações OSM. Respeitar limites de uso da API, timeouts, retry com backoff e logs. Não publicar recorte incompleto silenciosamente; manter o último válido ou marcar claramente o conjunto afetado como parcial. Não criar interface de histórico.

## 8. Contrato de API e integração

Adequar caminhos ao padrão do projeto. As operações mínimas abaixo podem ser implementadas como rotas REST, loaders ou procedimentos tipados equivalentes. Não é obrigatório criar novas camadas de rede se o projeto usa acesso server-side direto ao banco.

| Operação | Retorno |
|---|---|
| `GET /municipalities` | Municípios importados, snapshot ativo, SRID, disponibilidade de camadas |
| `GET /summary` | Indicadores gerais, distribuições por atributo, capacidade e metadados |
| `GET /parking` | Inventário paginado e filtrado, busca e ordenação |
| `GET /parking/:osmType/:osmId` | Detalhes, geometria, atributos, alternativas e links |
| `GET /territories` | Bairros e indicadores territoriais |
| `GET /neighbors` | Curva KNN, média D8, percentis, amostras e distribuição |
| `GET /coverage` | Área e malha de ruas cobertas por raio |
| `GET /destinations/summary` | Matriz categoria × raio, distâncias e contagens |
| `GET /destinations` | Destinos paginados, cobertura e oferta próxima |
| `GET /cycling/summary` | Extensão, proximidade e cobertura da rede por tipo e raio |
| `GET /map/:layer` | GeoJSON ou tiles para a camada e recorte solicitados |
| `GET /completeness` | Completude por atributo |
| `GET /export` | CSV/GeoJSON filtrado e metadados |

Parâmetros comuns: `municipality`, `neighborhood`, `parkingType[]`, `access[]`, `capacityRange[]`, `covered[]`, `fee[]`, `radius`, `destinationCategory`, `cyclingType`, `page`, `pageSize`, `sort`. Validar enumerações, limites de paginação, raios e IDs; usar SQL parametrizado. Rejeitar parâmetros inválidos com erro claro. Não enviar todo o banco para o navegador para computar indicadores no cliente.

Estrutura conceitual de resposta (valores ilustrativos, não dados reais):

```json
{
  "meta": {
    "municipality": "Recife",
    "datasetId": "snapshot-exemplo",
    "source": "OpenStreetMap",
    "sourceAsOf": null,
    "methodologyVersion": "1.0",
    "distanceMethod": "euclidean_projected",
    "srid": 31985,
    "partial": false,
    "warnings": [],
    "filters": {"radius": 50}
  },
  "data": {
    "category": "school",
    "destinationsMapped": 20,
    "destinationsAnalyzable": 20,
    "destinationsWithinRadius": 5,
    "coveragePercent": 25,
    "radiusM": 50,
    "eligibleParkingScenario": "all_eligible_mapped"
  }
}
```

O contrato real deve sempre fornecer metadados consistentes e distinguir valores nulos, ausentes e parciais. Tipar payloads conforme stack. Cachear por dataset, município, território, filtros normalizados, parâmetros e versão de metodologia. Considerar cancelamento de requisições obsoletas e debounce dos filtros. As consultas devem ser executadas no PostGIS, inclusive para filtros combinados.

## 9. Exportações e transparência

- CSV em UTF-8, com cabeçalhos estáveis e unidades documentadas; GeoJSON em EPSG:4326 conforme RFC 7946. Disponibilizar geometria original e/ou pontos representativos claramente rotulados, de acordo com o tipo de exportação.
- Exportar estacionamentos, indicadores por bairro, destinos com distâncias e cobertura, curva KNN e matriz de cobertura por raio; exportações espaciais também podem incluir hexágonos e rede cicloviária.
- Incluir `osm_type`, `osm_id`, link OSM, versão do objeto quando disponível, tags relevantes, atributos normalizados, data de referência do snapshot e versão metodológica. Permitir acesso às tags brutas. Para CSV, proteger contra fórmulas injetadas por textos de origem.
- Aplicar os mesmos filtros e a mesma semântica das telas. Não exportar como vazio um campo que representa capacidade zero; usar convenção de nulos documentada.
- Incluir README ou metadados associados à exportação com licença, fonte, definição de cada coluna, regras de cálculo e limitações.
- Atribuir visivelmente “© OpenStreetMap contributors” (link para https://www.openstreetmap.org/copyright) no mapa e no contexto de reutilização dos dados. Respeitar ODbL, inclusive obrigações relativas a bases derivadas publicadas, e condições do provedor de tiles. Não presumir que os tiles públicos do OSM suportarão tráfego elevado.

Texto padrão de ressalva para a interface:

> Os dados deste observatório são provenientes do OpenStreetMap e representam a infraestrutura e os equipamentos urbanos mapeados na data indicada. A ausência de um registro não comprova a inexistência da infraestrutura. As capacidades correspondem apenas aos valores informados. As distâncias são calculadas em linha reta e não representam necessariamente percursos acessíveis. O observatório não avalia qualidade, segurança, conservação ou disponibilidade de vagas em tempo real.

## 10. Requisitos não funcionais

- Desempenho: usar índices GiST, consultas parametrizadas, paginação e agregações no servidor; pré-calcular indicadores padrão e cachear filtros recorrentes. Metas iniciais propostas: resumo cacheado em até 1 s e consulta típica de filtros em até 3 s no ambiente alvo, medidos com os dados reais do piloto; documentar ambiente e resultados, otimizar antes de ampliar a escala. Não tratar as metas como medições já realizadas.
- Mapas: limitar payload por viewport/zoom; usar simplificação de geometrias somente na exibição e não nos cálculos. Migrar para tiles vetoriais se necessário.
- Reprodutibilidade: mesma extração, configuração e versão de metodologia produzem o mesmo resultado; ordenar deterministicamente empates e registrar parâmetros. Não depender de estado da sessão do usuário para cálculos.
- Confiabilidade: publicar snapshots consistentes; erros de atualização não apagam resultados válidos. Logs identificam a etapa e os registros rejeitados.
- Segurança: escapar textos e tags do OSM, validar links e esquemas de URL, limitar exportações/consultas pesadas, manter credenciais apenas no servidor. Rotas operacionais de importação protegidas.
- Manutenção: módulos de normalização, extração e métricas separados; dicionários e listas de classificação em configuração versionada; documentação suficiente para adicionar outro município sem alterar a lógica central.

## 11. Testes e critérios de aceite

A IA deve criar testes automatizados para as regras centrais em PostGIS e testes de interface/API conforme infraestrutura existente. Usar fixtures pequenas, geométricas e calculáveis manualmente; não usar números de Recife inventados.

| ID | Cenário | Resultado esperado |
|---|---|---|
| AC-01 | Node e way com mesmo ID numérico | Identidades distintas; sem colisão |
| AC-02 | Capacidades 4, 0, NULL, 6 e texto inválido | 5 locais; 10 vagas conhecidas; 3 capacidades válidas; média 10/3; 60% de completude válida; zero e inválido distintos |
| AC-03 | `capacity=10`, `capacity:cargo_bike=2` | Total 10, não 12; exibir 2 específicas |
| AC-04 | `access=yes`, `private`, ausente, `customers` | Quatro categorias distintas; ausência não vira acesso livre; propriedade não inferida |
| AC-05 | Estacionamentos a 0, 30 e 100 m em linha | Distâncias ao primeiro vizinho: 30, 30, 70; média 43,333... m; mediana 30 m; D8 indisponível |
| AC-06 | Uma origem e oito candidatos a 10, 20, ..., 80 m | Para essa origem, distância ao 8º = 80 m e média aos oito = 45 m |
| AC-07 | Vizinho mais próximo fora do bairro | Considerado na distância; não entra no total do bairro |
| AC-08 | Vizinho mais próximo fora do município, dentro da extração | Considerado na proximidade; não entra no inventário municipal |
| AC-09 | Candidato mais distante que o limite observável | Resultado KNN censurado; não apresentado como distância comprovada |
| AC-10 | Bairro sem polígono / estacionamento sem associação | Não fabricar limite nem bairro; exibir categoria sem bairro identificado |
| AC-11 | Dois polígonos de bairros se sobrepõem | Local atribuído uma única vez, com conflito documentado |
| AC-12 | Dois buffers cobrem o mesmo segmento de 40 m de uma rua de 100 m | Cobertura 40%, não 80% |
| AC-13 | 4 escolas mapeadas, 2 com estacionamento a até 50 m | Cobertura 50%, amostra 4; exatamente 50 m incluídos |
| AC-14 | Um destino com duas entradas perto do mesmo estacionamento | Contar o estacionamento e sua capacidade uma única vez para esse destino |
| AC-15 | Escola sem entradas identificadas | Usar geometria do destino e informar método |
| AC-16 | Estacionamento `private` próximo a escola | Pode aparecer em cenário de qualquer oferta; excluído de livre acesso explícito |
| AC-17 | Via com `cycleway:right=separate` e ciclovia desenhada separadamente | Não criar ciclovia adicional no eixo da rua por esse atributo |
| AC-18 | `cycleway=lane`, `segregated=yes` sem contexto de separação de carros | Não afirmar proteção física confirmada apenas por `segregated=yes` |
| AC-19 | Filtro de livre acesso exclui o vizinho originalmente mais próximo | Recalcular KNN e cobertura usando candidatos elegíveis |
| AC-20 | Nenhuma capacidade conhecida em conjunto não vazio | Capacidade total/média indisponível, não zero |
| AC-21 | Sem destinos de determinada categoria | Cobertura percentual indisponível, não 0% |
| AC-22 | Sem estacionamentos elegíveis e extração completa | Cobertura de destinos/ruas = 0% se denominador positivo; distâncias indisponíveis |
| AC-23 | Filtro sem resultados, erro de API e carregamento | Estados visualmente e semanticamente distintos |
| AC-24 | Exportação com filtros ativos | Mesmos registros e métricas da tela, IDs, licença e metadados preservados |
| AC-25 | Importação falha antes da publicação | Snapshot válido anterior permanece disponível |
| AC-26 | Município sem polígonos de bairro mapeados | Panorama e outras análises funcionam; ranking territorial indisponível com explicação |
| AC-27 | Tela móvel e navegação por teclado | Consulta funcional, controles e legendas acessíveis |
| AC-28 | Todas as telas públicas | Nenhum indicador do IBGE, nota de qualidade, estimativa de capacidade ou histórico fictício |
| AC-29 | Reexecução sobre o mesmo snapshot e configuração | Mesmas contagens, métricas e desempates |
| AC-30 | Fixture com pontos em SRID geográfico e métrico | Transformação correta antes de medir; distâncias em metros, áreas em km² |

Validar manualmente no piloto: comparar contagem de objetos de estacionamento antes/depois da normalização, revisar amostra de resultados no mapa, conferir limites, verificar a completude da extração, comparar agregações com consultas SQL diretas e verificar filtros e exportações. Essa validação é sobre o processamento do OSM, não uma pesquisa de campo.

## 12. Ordem de implementação e entregáveis

### Etapa 1 — Fundação e inventário

Inspecionar o projeto; adicionar configuração municipal, importador, migrações, normalização, índices e relatório de importação. Carregar dados reais de Recife; implementar inventário, filtros, mapa básico, cartões de oferta e completude. Validar AC-01 a AC-04, AC-20, AC-25 e AC-30.

### Etapa 2 — Distribuição e cobertura

Implementar bairros, métricas por área e comprimento, KNN até oito vizinhos, alternativas por raio, grade hexagonal, cobertura territorial e da malha viária. Criar interface e testes espaciais.

### Etapa 3 — Destinos e malha cicloviária

Extrair e normalizar categorias de destinos e entradas; implementar matriz de cobertura e detalhes. Integrar classificação cicloviária, distância à rede e extensão coberta. Validar fronteiras, acessos e duplicidades.

### Etapa 4 — Integração final

Completar panorama e navegação, estados de interface, exportações, atribuição, documentação metodológica, testes de filtros, desempenho e responsividade. Remover mocks da execução de produção.

### Definição de pronto

- Módulo integrado ao repositório existente e funcional com snapshot real de Recife.
- Migrações e comando documentado para importação/reprocessamento.
- Todas as seis seções implementadas ou, para dados comprovadamente ausentes no OSM, estados de indisponibilidade explícitos.
- Consultas espaciais reproduzíveis, testes automatizados e resultados de validação registrados.
- Links de origem, exportações, metadados e atribuição corretos.
- Nenhuma dependência analítica externa ao OSM/PostGIS.
- README com instruções de execução, configuração para outro município, estrutura de dados, escolhas técnicas, parâmetros, limitações e itens não implementados, se houver.

## 13. Referências técnicas

As referências abaixo documentam as convenções OSM e as funções espaciais utilizadas. A seleção de indicadores, raios, denominadores, cenários de acesso e listas de classes descritos no PRD é uma metodologia operacional proposta para o observatório, não uma norma universal.

- OSM — estacionamento de bicicletas: https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dbicycle_parking
- OSM — tipologias: https://wiki.openstreetmap.org/wiki/Key:bicycle_parking
- OSM — acesso: https://wiki.openstreetmap.org/wiki/Key:access
- OSM — limites administrativos: https://wiki.openstreetmap.org/wiki/Pt:Key:admin_level
- OSM — infraestrutura cicloviária: https://wiki.openstreetmap.org/wiki/Bicycle
- OSM — separação de ciclofaixas: https://wiki.openstreetmap.org/wiki/Key:cycleway:separation
- OSM — documentação Overpass: https://wiki.openstreetmap.org/wiki/Overpass_API
- OSM — licença: https://www.openstreetmap.org/copyright
- OSM — política de tiles: https://operations.osmfoundation.org/policies/tiles/
- PostGIS — KNN: https://postgis.net/docs/geometry_distance_knn.html
- PostGIS — tutorial de vizinhos mais próximos: https://postgis.net/workshops/postgis-intro/knn.html
- PostGIS — `ST_Distance`: https://postgis.net/docs/ST_Distance.html
- PostGIS — `ST_DWithin`: https://postgis.net/docs/ST_DWithin.html
- PostGIS — `ST_HexagonGrid`: https://postgis.net/docs/ST_HexagonGrid.html
- PostGIS — `ST_Buffer`: https://postgis.net/docs/ST_Buffer.html
- PostGIS — `ST_Intersection`: https://postgis.net/docs/ST_Intersection.html
- PostGIS — `ST_Transform`: https://postgis.net/docs/ST_Transform.html

## 14. Comando de execução para a IA desenvolvedora

> Leia este PRD integralmente e examine o repositório da Plataforma de Dados da Ameciclo. Implemente o Observatório de Paraciclos e Bicicletários conforme o escopo, usando exclusivamente dados do OpenStreetMap e PostgreSQL/PostGIS para os cálculos espaciais. Reutilize a arquitetura e a identidade visual existentes. Comece pela importação real de Recife e pelos testes de normalização, depois implemente as análises e interfaces na ordem proposta. Não introduza notas de qualidade, dados do IBGE, pesquisas de campo, estimativas de vagas ou séries históricas. Não substitua dados faltantes por dados fictícios. Entregue código, migrações, comandos de importação, testes, documentação metodológica e relatório de validação. Registre decisões técnicas e limitações verificadas. Considere concluído apenas o que estiver funcional e testado; informe explicitamente eventuais bloqueios.
