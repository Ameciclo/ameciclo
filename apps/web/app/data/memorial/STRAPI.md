# Memorial de Ciclistas Vítimas de Trânsito — modelo de campos no Strapi

Modelo para migrar os dados temporários de
`apps/web/app/data/memorial/memorial.json` para o Strapi. O schema Zod em
`packages/db/src/memorial/model.ts` (reexportado por
`@ameciclo/db/memorial-model`) é a definição autoritativa do formato: ao migrar,
troque `carregarMemorialPublicado` em `apps/web/app/queries/dados.memorial.ts`
por uma leitura do `strapiClient` e mantenha o schema para a página continuar
funcionando sem mudanças. O painel do admin edita o mesmo documento JSON
guardado em `memorial_documento`; a migração para o Strapi deve preservar esse
formato (ou adaptar o editor junto).

## 1. Collection Type: `memorial-vitima` (Vítima do Memorial)

| Campo Strapi | Tipo | Correspondência no JSON | Observações |
|---|---|---|---|
| `nome` | Texto (curto) | `nome` | Obrigatório |
| `apelido` | Texto (curto) | `apelido` | |
| `referencia` | Texto (curto) | `referencia` | Contexto de vítimas não identificadas |
| `identificado` | Booleano | `identificado` | Obrigatório |
| `nomeIncompleto` | Booleano | `nomeIncompleto` | Sobrenome não identificado |
| `nomeAlternativo` | Texto (curto) | `nomeAlternativo` | Nome divergente nas fontes |
| `idade` | Inteiro | `idade` | Vazio quando desconhecida |
| `idadeTexto` | Texto (curto) | `idadeTexto` | Ex.: "28 (informação anterior)" |
| `dataTexto` | Texto (curto) | `dataTexto` | Original da pesquisa, com qualificador |
| `dataSort` | Texto (curto) | `dataSort` | `aaaa[-mm[-dd]]`, para ordenar/filtrar |
| `dataPrecisao` | Enumeração | `dataPrecisao` | `dia`, `mes`, `ano`, `periodo`, `desconhecida` |
| `dataQualificador` | Texto (curto) | `dataQualificador` | Ex.: "provável", "informação anterior" |
| `dataFim` | Texto (curto) | `dataFim` | Fim de período |
| `modo` | Texto (curto) | `modo` | Ex.: bicicleta, pedestre empurrando bicicleta |
| `local` | Texto (longo) | `local` | Descrição textual do local |
| `municipio` | Texto (curto) | `municipio` | |
| `coordenadas` | Decimal (lat) + Decimal (lon) | `coordenadas.lat/lon` | Ou campo de geolocalização do Strapi |
| `bio` | Rich text (Blocks) | `bio` | Circunstâncias/história |
| `nota` | Texto (longo) | `nota` | Ressalva documental |
| `confianca` | Enumeração | `confianca` | `alta`, `média`, `baixa` |
| `fontes` | JSON | `fontes` | Lista de referências `P00000/hash` |
| `foto` | Mídia (imagem) | `foto` | **Retrato da pessoa** — única foto do card; `alternativeText` = "Retrato de {nome}" |
| `fotos` | Repetível (Mídia — imagem) | `fotos` | Fotos de contexto (ato, bicicleta branca, homenagem) — só no detalhe |
| `bicicletaBranca` | Relação 1-1 → `memorial-bicicleta-branca` | `bicicletaBranca` | |
| `publicado` | Booleano | — | Draft até verificação da família |

## 2. Collection Type: `memorial-bicicleta-branca` (Bicicleta Branca)

| Campo Strapi | Tipo | Correspondência no JSON |
|---|---|---|
| `vitima` | Relação 1-1 → `memorial-vitima` | (inversa de `bicicletaBranca`) |
| `situacaoTipo` | Enumeração | `situacaoTipo` — `instalada`, `instalada-retirada`, `instalada-questionada`, `relatada`, `possivel`, `proposta`, `outra` |
| `situacao` | Texto (longo) | `situacao` (texto original) |
| `local` | Texto (longo) | `local` (local da instalação) |
| `quando` | Texto (curto) | `quando` |
| `responsaveis` | Texto (curto) | `responsaveis` |
| `midia` | Texto (curto) | `midia` (descrição de mídias do acervo) |
| `coordenadas` | Decimal (lat) + Decimal (lon) | `coordenadas` |
| `foto` | Mídia (imagem) | — (futuro) |

## 3. Single Type: `memorial` (configuração da página)

| Campo Strapi | Tipo | Correspondência |
|---|---|---|
| `titulo` | Texto (curto) | `metadados.titulo` |
| `descricao` | Rich text (Blocks) | `metadados.descricao` |
| `capa` | Mídia (imagem) | capa do banner (hoje reutiliza `pages_covers/sinistros-fatais.png`) |
| `avisoLocalizacao` | Texto (longo) | `metadados.avisoLocalizacao` |
| `avisoDados` | Texto (longo) | `metadados.avisoDados` |

## Roteiro da migração

1. Criar os content types acima no Strapi.
2. Popular com os 50 registros de vítimas e 21 bicicletas brancas (uma única
   vez — depois a manutenção passa a ser no admin do Strapi).
3. Em `app/queries/dados.memorial.ts`, substituir o `import` do JSON por
   `strapiClient.collection("memorial-vitimas").find(...)` (e o single type para
   metadados/capa), mapeando a resposta para o mesmo formato do schema Zod.
4. Remover `app/data/memorial/` e este arquivo ou marcá-lo como concluído.
