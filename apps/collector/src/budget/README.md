# Coleta bruta de orçamento

O coletor descobre recursos no CKAN e grava o CSV em fluxo, endereçado por SHA-256, mais um manifesto por consulta com URL, metadados, horário de coleta e limitações. Um arquivo igual não é duplicado; cada consulta mantém sua própria proveniência. Recife e LOA de PE passam por validação básica de colunas e exercício; Recife também valida os meses. A execução de PE é validada por colunas, número de empenho e valores, mas seu exercício é inferido do recurso, não de uma coluna na linha. Valores são tratados como strings decimais, não `number`.

```sh
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget recife 2025
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget recife 2026
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget pe 2026
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget pe-loa 2026
```

O Dagu oferece `orcamento-bruto` para execução **manual** após configurar `BUDGET_RAW_DIR` num volume persistente com backup, retenção e acesso restrito. Os arquivos do Estado podem incluir identificadores de credores e observações: não usar volume público. O diretório criado tem modo 0700 e os arquivos, 0600. Configure permissões também para diretórios preexistentes e backups.

## Staging no Postgres

Após aplicar as migrations no banco desejado, importe **manualmente** um manifesto validado de Recife, `pe-loa` ou execução de `pe`:

```sh
DATABASE_URL=postgres://… pnpm --filter @ameciclo/collector stage:budget /caminho/para/manifesto.json
```

O arquivo é conferido pelo tamanho e SHA-256; a versão inteira e suas linhas são gravadas numa única transação, sem substituir fotografias anteriores. Uma repetição com o mesmo recurso, hash e versão do parser não duplica linhas. Para PE, os campos `credor` e `obs` não são copiados para o banco; o arquivo bruto restrito continua sendo a fonte integral. O ano extraído do prefixo do empenho é apenas um indício, não identifica por si só restos a pagar. `approved` da LOA estadual não é automaticamente equiparado a `initial` da execução municipal. O caminho bruto gravado é local ao coletor e requer volume persistente compartilhado para ser recuperável. Os dados de staging não alimentam a página.

**Ainda não é publicação.** Faltam conciliação de totais, referência oficial, tratamento de restos a pagar e transferências, seleção documentada do universo de mobilidade e classificação. O recurso detalhado de PE contém notas de empenho de exercícios anteriores; não se pode tratá-las automaticamente como gasto do exercício. A fonte do Recife contém meses e fontes de recursos, mas não órgão; não somar meses nem juntar outras bases sem validar granularidade. Sem essas salvaguardas, não agendar coleta automática nem apresentar agregados como oficiais.

O catálogo pode ter vários recursos para o mesmo ano: nesse caso o processo falha e exige revisão, em vez de escolher silenciosamente um deles. A data do metadado CKAN não prova a data dos dados. A verificação de mudanças por ETag/Last-Modified, alertas de defasagem e retenção automática ainda não foram implementados; cada execução baixa novamente o arquivo.

## Diagnóstico Recife 2026

`pnpm --filter @ameciclo/collector reconcile:recife /caminho/do/arquivo.csv` compara, em centavos, a hipótese de somar linhas de janeiro a abril com o controle RREO transcrito no relatório experimental e conferido por extração textual da página 2 do PDF oficial. No arquivo coletado em 19/11/2026, houve diferenças de R$ -17.080.000,00 na dotação inicial e atualizada, R$ -250.009.721,15 no empenho e R$ -79.178.179,95 na liquidação. Isso não prova qual fonte está incorreta: a semântica mensal e a equivalência de cobertura precisam ser conferidas. O comando não publica resultados nem marca importações como conciliadas.

## Configuração compartilhada experimental

Depois de aplicar as migrations, o admin `/orcamento/configuracao` pode carregar e publicar o catálogo versionado que o site lê. Escrita requer um segredo `BUDGET_EDITOR_KEY` no Worker do **admin**, com pelo menos 32 caracteres aleatórios; sem ele a gravação falha. Exemplo: `pnpm --filter @ameciclo/admin exec wrangler secret put BUDGET_EDITOR_KEY` (ou `--env staging` para staging). Em desenvolvimento, configure a mesma variável em `apps/admin/.dev.vars`, não versionado. Nunca registre a chave no repositório.

Para inicializar **um banco sem catálogo** a partir da raiz do repositório: `DATABASE_URL=postgres://… pnpm --filter @ameciclo/collector seed:budget ../../packages/db/src/budget-catalog-seed.json "Catálogo IA"`. O comando recusa substituir qualquer versão já existente. Admin e site devem usar o mesmo banco do ambiente correspondente.

As versões são imutáveis e atualizações concorrentes com versão antiga são recusadas. O nome informado é declaratório, não comprova identidade. A chave compartilhada não substitui autenticação individual, limitação de tentativas nem proteção de todo o admin: configure Cloudflare Access ou equivalente e rate limiting antes de expor o recurso em produção. Publicar a configuração disponibiliza as propostas no site; não publica valores financeiros nem muda o estado de conciliação.
