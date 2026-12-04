# Coleta bruta de orçamento

O coletor descobre recursos no CKAN e grava o CSV em fluxo, endereçado por SHA-256, mais um manifesto por consulta com URL, metadados, horário de coleta e limitações. Um arquivo igual não é duplicado; cada consulta mantém sua própria proveniência. Recife e LOA de PE passam por validação básica de colunas e exercício; Recife também valida os meses. A execução de PE é validada por colunas, número de empenho e valores, mas seu exercício é inferido do recurso, não de uma coluna na linha. Valores são tratados como strings decimais, não `number`.

Fontes suportadas:

- `recife` — Despesa Funcional Programática (2024 em diante): movimentação mensal por crédito. A dotação inicial aparece no mês de criação; "Dotação Atualizada" carrega a base no primeiro mês e as alterações seguintes; empenho, liquidação e pagamento são movimentos do mês. 2024 inclui linhas "Mês 0" zeradas, registradas como mês ausente. A soma por ação confere com a LOA em amostras conferidas (ex.: ação 2143 de 2026 soma exatamente R$ 80.000,00), mas a conciliação com o RREO ainda falhou e a hipótese segue não verificada.
- `recife-detalhada` — Despesas orçamentárias anuais (2011-2023): execução detalhada por empenho, sem dotação. Valores de 2023 usam vírgula decimal; o parser normaliza. Credores ficam só no arquivo bruto restrito.
- `pe` — Despesas detalhadas (2008-2026): empenho, liquidação e pagamento por linha; arquivos históricos podem ter linhas sem número de empenho, registradas como ausentes.
- `pe-loa` — LOA estadual (2025-2026): valor aprovado por órgão/UO/ação.

```sh
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget recife 2026
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget recife-detalhada 2015
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget pe 2026
BUDGET_RAW_DIR=/caminho/persistente pnpm --filter @ameciclo/collector collect:budget pe-loa 2026
```

O portal do CKAN limita requisições em rajada: anos seguidos podem falhar com HTTP 503 e devem ser repetidos com intervalo.

O Dagu oferece `orcamento-bruto` para execução **manual** após configurar `BUDGET_RAW_DIR` num volume persistente com backup, retenção e acesso restrito. Os arquivos do Estado podem incluir identificadores de credores e observações: não usar volume público. O diretório criado tem modo 0700 e os arquivos, 0600. Configure permissões também para diretórios preexistentes e backups.

## Staging no Postgres

Após aplicar as migrations no banco desejado, importe **manualmente** um manifesto validado de Recife, `pe-loa` ou execução de `pe`:

```sh
DATABASE_URL=postgres://… pnpm --filter @ameciclo/collector stage:budget /caminho/para/manifesto.json
```

O arquivo é conferido pelo tamanho e SHA-256; a versão inteira e suas linhas são gravadas numa única transação, sem substituir fotografias anteriores. Uma repetição com o mesmo recurso, hash e versão do parser não duplica linhas. Para PE, os campos `credor` e `obs` não são copiados para o banco; o arquivo bruto restrito continua sendo a fonte integral. O ano extraído do prefixo do empenho é apenas um indício, não identifica por si só restos a pagar. `approved` da LOA estadual não é automaticamente equiparado a `initial` da execução municipal. O caminho bruto gravado é local ao coletor e requer volume persistente compartilhado para ser recuperável.

Em desenvolvimento, a página inclui uma exploração isolada das linhas de staging, sem agregação nem classificação de mobilidade. Ela é desabilitada no build de produção e não substitui publicação conciliada. Para apontar o site local ao banco correto, inicie o Vite com `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` definido para a conexão local. A seleção e a busca da exploração são independentes dos filtros de classificação.

**Ainda não é publicação.** Faltam conciliação de totais, referência oficial, tratamento de restos a pagar e transferências, seleção documentada do universo de mobilidade e classificação. O recurso detalhado de PE contém notas de empenho de exercícios anteriores; não se pode tratá-las automaticamente como gasto do exercício. A fonte do Recife contém meses e fontes de recursos, mas não órgão; não somar meses nem juntar outras bases sem validar granularidade. Sem essas salvaguardas, não agendar coleta automática nem apresentar agregados como oficiais.

O catálogo pode ter vários recursos para o mesmo ano: nesse caso o processo falha e exige revisão, em vez de escolher silenciosamente um deles. A data do metadado CKAN não prova a data dos dados. A verificação de mudanças por ETag/Last-Modified, alertas de defasagem e retenção automática ainda não foram implementados; cada execução baixa novamente o arquivo.

## Diagnóstico Recife 2026

`pnpm --filter @ameciclo/collector reconcile:recife /caminho/do/arquivo.csv` compara, em centavos, a hipótese de somar linhas de janeiro a abril com o controle RREO transcrito no relatório experimental e conferido por extração textual da página 2 do PDF oficial. No arquivo coletado em 19/11/2026, houve diferenças de R$ -17.080.000,00 na dotação inicial e atualizada, R$ -250.009.721,15 no empenho e R$ -79.178.179,95 na liquidação. Isso não prova qual fonte está incorreta: a semântica mensal e a equivalência de cobertura precisam ser conferidas. O comando não publica resultados nem marca importações como conciliadas.

## Auditoria da interface e dos dados

- Contagens, Sinistros Fatais, Vias Inseguras e Perfil usam Banner/Breadcrumb, consultas React Query, filtros na URL, tratamento de indisponibilidade e visualizações adequadas às suas métricas. Sinistros e Vias compartilham `PageHeader`, `StatCard`, `Block` e componentes de tabelas/gráficos; o orçamento reutiliza os dois primeiros e segue seus padrões de seções e filtros.
- O CSV de execução do Recife e os CSVs de LOA e execução de Pernambuco são fontes oficiais baixadas; o staging privado guarda linhas e proveniência, sem significar publicação ou conciliação. O estado de importação mostrado na página vem do banco conectado a cada ambiente. Data de coleta, data do metadado e competência efetiva são coisas diferentes.
- O catálogo inicial tem 24 registros de Recife, gerados por IA e não verificados; as previsões citadas nele são extrações de pesquisa, não dados financeiros conciliados. Não há classificação inicial de Pernambuco. O catálogo compartilhado é versionado separadamente e seus rótulos de revisão são declaratórios; não provam revisão independente.
- Cada proposta carrega validação humana explícita (`status_validacao_humana`: pendente, aprovada ou rejeitada) com responsável, data e nota declarados no admin. Aprovação registra responsabilidade informada; não substitui auditoria nem verificação de identidade. A ausência do campo conta como pendente.
- A página soma por ano e por modo apenas dentro da amostra com valor documentado, sempre rotulada como hipótese; séries anuais mostram a soma das linhas de cada arquivo e não devem ser comparadas entre formatos (detalhado 2011-2023 não tem dotação) sem ressalva. O corte por programa 1304 é hipótese de universo, não definição final de mobilidade.
- Fichas de ações do Recife mostram, em desenvolvimento, a soma das linhas do arquivo para a ação (dotação inicial e atualizada, empenhado, liquidado, pago) ao lado da dotação documentada na LOA. A soma por ação conferiu com a LOA em amostras testadas (2143 e 1012 exatas; 1563 com R$ 5 mi de diferença a investigar), mas segue hipótese até a conciliação. Arquivos de PE 2012, 2013 e 2018 usam vírgula como delimitador; o parser detecta pelo cabeçalho.
- Indicadores, percentuais, séries, cortes e totais de mobilidade não possuem dados conciliados para publicação nesta versão; a exploração das linhas e as séries ficam restritas ao desenvolvimento. A exportação atual contém propostas de classificação filtradas, não valores oficiais conciliados, e inclui as colunas de validação humana.
- As fichas ainda não vinculam contratos, entregas ou histórico financeiro a ações; essas ligações não podem ser inferidas por semelhança de nomes. Em desenvolvimento, fichas do Recife consultam possíveis correspondências por programa e ação e mostram linhas individuais sem somá-las como total da ação.

## Configuração compartilhada experimental

Depois de aplicar as migrations, o admin `/orcamento/configuracao` pode carregar e publicar o catálogo versionado que o site lê. Escrita requer um segredo `BUDGET_EDITOR_KEY` no Worker do **admin**, com pelo menos 32 caracteres aleatórios; sem ele a gravação falha. Exemplo: `pnpm --filter @ameciclo/admin exec wrangler secret put BUDGET_EDITOR_KEY` (ou `--env staging` para staging). Em desenvolvimento, configure a mesma variável em `apps/admin/.dev.vars`, não versionado. Nunca registre a chave no repositório.

Para inicializar **um banco sem catálogo** a partir da raiz do repositório: `DATABASE_URL=postgres://… pnpm --filter @ameciclo/collector seed:budget ../../packages/db/src/budget-catalog-seed.json "Catálogo IA"`. O comando recusa substituir qualquer versão já existente. Admin e site devem usar o mesmo banco do ambiente correspondente.

As versões são imutáveis e atualizações concorrentes com versão antiga são recusadas. O nome informado é declaratório, não comprova identidade. A chave compartilhada não substitui autenticação individual, limitação de tentativas nem proteção de todo o admin: configure Cloudflare Access ou equivalente e rate limiting antes de expor o recurso em produção. Publicar a configuração disponibiliza as propostas no site; não publica valores financeiros nem muda o estado de conciliação.
