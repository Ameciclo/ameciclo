# Memorial de Ciclistas Vítimas de Trânsito — dados temporários

Este diretório guarda a fonte **temporária** de dados da página `/dados/memorial`.
A meta é migrar para o **Strapi** — os campos a criar estão descritos em
`STRAPI.md`, neste diretório. Enquanto isso, os dados vivem aqui em `memorial.json`.

> **Estado atual (v2):** o `memorial.json` virou semente e *fallback*. A fonte
> do site é o documento publicado no banco (`memorial_documento`), editado pelo
> painel do admin em `/memorial` (app `apps/admin`). Contribuições do público
> ficam em `memorial_contribuicao` e são moderadas em `/memorial/contribuicoes`.
> O modelo canônico agora é o Zod em `packages/db/src/memorial/model.ts`,
> reexportado por `@ameciclo/db/memorial-model`.
>
> ```bash
> # aplica a migração e carrega o JSON histórico como primeira versão publicada
> pnpm --filter @ameciclo/db db:migrate
> pnpm --filter @ameciclo/db db:import-memorial
> ```
>
> Depois da primeira carga, edite pelo painel. O site usa o documento publicado
> e só cai no `memorial.json` se o banco estiver indisponível ou ainda sem
> versão publicada.

## De onde vêm estes dados

Extraídos em 13/11/2026 da pesquisa histórica da Ameciclo sobre o acervo de
Ghost Bikes (bicicletas brancas):

- Fonte original: `docs/temp/levantamento_ghostbikes_712_publicacoes.xlsx`
  (abas **Casos** — 50 vítimas — e **Ghost Bikes** — 21 instalações)
- Relatório metodológico: `docs/temp/relatorio_historico.md`

Regerar o JSON a partir da planilha (caso ela seja atualizada): o script de
construção está em `docs/temp`/histórico da sessão; caso contrário, edite
`memorial.json` diretamente — ele é validado pelo schema Zod em
`packages/db/src/memorial/model.ts` ao carregar a página (um campo inválido
quebra a página de propósito, para evitar dados inconsistentes no ar).

## Como atualizar manualmente

Cada item de `vitimas` segue este formato (a definição autoritativa é o schema
Zod em `packages/db/src/memorial/model.ts`):

```jsonc
{
  "id": "C001",                    // identificador estável da pesquisa
  "nome": "Severino S. Rocha",
  "apelido": "Seu Biu",            // opcional
  "referencia": null,              // rótulo de contexto quando não identificada
  "nomeIncompleto": false,         // sobrenome não identificado
  "nomeAlternativo": null,         // nome divergente nas fontes
  "identificado": true,
  "idade": 28,                     // número ou null
  "idadeTexto": "28 (informação anterior)",
  "dataTexto": "2011-09-07 (provável)", // texto original da pesquisa
  "dataSort": "2011-09-07",        // chave de ordenação (aaaa, aaaa-mm, aaaa-mm-dd)
  "dataPrecisao": "dia",           // dia | mes | ano | periodo | desconhecida
  "dataQualificador": "provável",  // qualificador original entre parênteses
  "dataFim": null,                 // fim do período, quando dataPrecisao=periodo
  "modo": "bicicleta",
  "local": "Avenida Recife, proximidades da ponte do Caçote",
  "municipio": "Recife",
  "coordenadas": { "lat": -8.05, "lon": -34.89 },  // null quando indeterminado
  "bio": "…",                      // circunstâncias/história
  "nota": "…",                     // ressalva documental
  "confianca": "alta",             // alta | média | baixa
  "fontes": ["P00211/44db…"],
  "foto": null,                    // "/images/memorial/arquivo.jpg" quando houver
  "bicicletaBranca": {             // null quando não há
    "id": "GB001",
    "situacaoTipo": "instalada",   // instalada | instalada-retirada | instalada-questionada | relatada | possivel | proposta | outra
    "situacao": "instalada; manutenção 25/09/2011", // texto original
    "local": "Av. Recife, ponte do Caçote",
    "quando": "2011-09-16 (anunciada e corroborada pelo álbum)",
    "responsaveis": "Bicicletada Recife",
    "midia": "fotografias de álbum",
    "coordenadas": { "lat": -8.05, "lon": -34.89 }
  }
}
```

## Contribuições do público e painel de edição

- **Site:** o botão "Contribua" (na abertura, na seção de homenagens e no
  detalhe de cada vítima) abre um formulário para histórias, biografias, fotos,
  correções e informações sobre bicicletas brancas. Aceita links de qualquer
  fonte e até 3 arquivos de 3 MB (guardados como anexos para moderação).
- **Admin:** em `apps/admin`, o grupo **Memorial** tem a lista de vítimas e
  bicicletas, o editor de cada vítima (inclusive a bicicleta branca) e a fila de
  contribuições. Salvar cria um rascunho; "Publicar rascunho" leva a versão para
  o site. Duas pessoas editando ao mesmo tempo recebem um aviso de conflito de
  versão em vez de sobrescrever o trabalho uma da outra.
- **Anexos:** como ainda não há storage (R2/Strapi), os arquivos enviados ficam
  como data URL no banco. Ao aprovar uma foto, copie o arquivo para
  `apps/web/public/images/memorial/` e referencie o caminho no editor.

## Fotos

Política de fotos do memorial (a ser respeitada também no Strapi):

- **`foto` = retrato da pessoa** — é a única imagem que aparece no card. Vítima
  sem retrato fica com o ícone de bicicleta (placeholder), sem substituir a
  pessoa por outra imagem. **Exceção**: vítimas não identificadas usam a imagem
  genérica compartilhada `/images/memorial/retratos/desconhecido.webp`
  (do cartaz A3 "Ciclista desconhecido").
- **`fotos` = imagens de contexto** (ato, bicicleta branca instalada,
  homenagem) — aparecem apenas no detalhe/modal, como galeria horizontal.
- **Excluir**: fotos do sinistro em si, logomarcas de luto e notas de
  pesar/repúdio — não representam a pessoa homenageada.

Retratos podem vir de fontes fora do acervo (famílias, imprensa, redes).
Coloque os arquivos em `apps/web/public/images/memorial/` (subpastas
`retratos/` e `homenagens/` ajudam a organizar) e referencie em `foto`/`fotos`.
**Antes de publicar, confirmar autorização das famílias e crédito de fonte**
(pendência P16 da pesquisa — no Strapi, usar os campos `foto` com
`alternativeText` e adicionar crédito na legenda).

## Sobre as coordenadas

As coordenadas atuais foram geocodificadas por logradouro/bairro via
OpenStreetMap (Nominatim) e são **aproximadas**. A pendência P13 da pesquisa
recomenda validação em campo; vítimas com local indeterminado ficam sem
coordenadas (aparecem só na tabela). O local do óbito e o da bicicleta branca
são registrados separadamente.
