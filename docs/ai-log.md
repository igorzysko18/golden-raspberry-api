# Registro de uso de IA

- **Ferramenta**: Claude (Anthropic), modelo Claude Opus 5.5, no app Claude com acesso à pasta local do projeto.
- **Skill utilizada**: `feature-dev` (fluxo guiado: entendimento, dúvidas, arquitetura, implementação, revisão).
- **Forma de trabalho**: análise primeiro, sem código; as decisões foram tomadas por mim e registradas em
  [DECISOES.md](DECISOES.md); só depois a implementação, validada por testes de integração.

## Interações

### 1. Análise da demanda (sem código)
**Prompt (resumo)**: analisar o enunciado em PDF e o CSV; listar requisitos funcionais e não funcionais, pontos
ambíguos, casos de borda dos dados, regra do intervalo em passos, endpoints no nível 2 de Richardson, estrutura de
pastas, estratégia de testes de integração e riscos na revisão de código.

**Resposta da IA**:
- Leu o PDF e analisou o CSV com um script: separador `;`, UTF-8 sem BOM, 206 linhas, todas com 5 colunas.
- Encontrou: anos com mais de um vencedor (1986, 1990, 2015), 2007 sem vencedor, três formatos de lista de
  produtores (`A and B`, `A, B and C`, `A, B, and C`) e o caso `Sid and Marty Krofft`.
- Calculou o resultado esperado: `min` Joel Silver (1990–1991) e `max` Matthew Vaughn (2002–2015).

### 2. Decisões sobre importação e nomes
**Prompt**: "Concordo com a proposta, vamos usar sqlite. Ela é pulada, mas acho válido ter no retorno, X linha não
foi importado pq está invalida por X motivo. [...] `Sid and Marty Krofft` [...] Acredito que vale resolver,
precisamos do dado integro. proponha."

**Resposta da IA**:
- Propôs o relatório em recurso próprio (`GET /imports/latest`), sem alterar o formato da API de intervalos.
- Propôs códigos de erro fixos e a regra de sobrenome compartilhado com aviso no relatório, apontando os riscos
  (nomes artísticos de uma palavra e divergência com outros conjuntos de dados).

### 3. Modelo de dados
**Prompt**: "Analisando o Csv, observei que um filme pode ter mais de um produtor e um produtor pode ter mais de um
filme. [...] Mostre o schema planejado para o nosso db, considerando esse ponto."

**Resposta da IA**:
- Schema N:N (`movie`, `producer`, `movie_producer`) com `name_key` único e UNIQUE (ano, título).
- Mostrou que agrupar pelo texto bruto da coluna perderia o resultado de Joel Silver.

### 4. Intervalo 0
**Prompt**: "No exemplo de formato, o min diz interval: 1 e no max: 99, vamos considerar isso, não iremos considerar
o 0 como intervalo rapido, anote essa decisão."

**Resposta da IA**: registrou a decisão D5 (anos distintos, sem intervalo 0) e ajustou a regra e os testes.

### 5. Contrato da API
**Prompt**: "Isto, o formato da especificação da página 2, será o nosso guia."

**Resposta da IA**: registrou a decisão D6 (contrato exato, sem campos extras, empates, ordem fixa).

### 6. Implementação
**Prompt**: "Isso, podemos realizar o desenvolvimento. Comprove a entrega através de testes. /feature-dev:feature-dev"

**Resposta da IA**:
- Implementou o projeto seguindo D1 a D7.
- Escreveu 26 testes de integração com CSVs de cenário.
- Verificou os testes introduzindo bugs de propósito (contar intervalo 0, ignorar empates, não inferir sobrenome,
  aceitar `winner` inválido, contar indicações como vitórias); cada bug foi detectado por ao menos um teste.
- Rodou lint e checagem de tipos.

### 7. Escalabilidade da importação
**Prompt**: "Um ponto que devemos nos atentar é a escalabilidade, por algum motivo pode chegar um csv de 50gb...
isso travaria a importação atualmente pois podemos ter um setup de baixa configuração, e o csv não está sendo lido
por stream, proponha essa solução."

**Resposta da IA**:
- Apontou que o código quebrava bem antes de 50 GB (limite de cerca de 512 MB para strings no Node).
- Propôs stream, gravação em lotes, limite de ocorrências no relatório e cálculo sem acumular os dados.
- Discordou de que só o stream bastaria: com banco em memória, os dados importados precisam caber na RAM.
  Propôs manter `:memory:` como padrão e oferecer `DATABASE_FILE` (SQLite em disco) para arquivos maiores.
- Recomendou manter o servidor subindo só após a importação, para não responder `503` ao avaliador.

### 8. Implementação da escalabilidade
**Prompt**: "Pode aplicar a alteração proposta. Os testes devem continuar passando."

**Resposta da IA**:
- Implementou a decisão D8.
- Os 26 testes existentes continuam passando; as únicas mudanças neles foram `await` e `.rejects`, porque a
  inicialização ficou assíncrona. Nenhum valor esperado mudou.
- Criou 6 testes de integração (lotes, duplicada entre lotes, relatório truncado, banco em disco) e o
  `npm run test:stress`.
- Rodou a versão anterior no mesmo cenário do teste de carga para confirmar que ela falhava por falta de memória.

### 9. Curl no README e publicação no GitHub
**Prompts**: "No readme, adicione o curl das requests." / "Crie o repositório no nosso github e suba o nosso projeto."

**Resposta da IA**:
- Adicionou ao README os `curl` de cada endpoint e dos erros `404`/`405`, conferidos com o servidor no ar.
- Perguntou a visibilidade e o nome do repositório (escolhidos: público, `golden-raspberry-api`).
- Como a criação pela API não era permitida na sessão, eu criei o repositório vazio e a IA enviou o código em
  5 commits agrupados por etapa, depois de rodar lint e testes numa cópia limpa.

### 10. Docker
**Prompt**: "Monte um dockerFile, considerando o csv como volume para podermos recarregar o mesmo quando o arquivo
for modificado/trocado. O docker deve ser executado via comando npm da nossa aplicação. Lembre de expor a porta da api"

**Resposta da IA**:
- Criou `Dockerfile` em duas etapas, `docker-compose.yml` com a pasta do CSV como volume, `.dockerignore` e os
  scripts `docker:up`, `docker:reload`, `docker:logs` e `docker:down` (decisão D9).
- Escolheu montar a pasta e não o arquivo, para que um CSV substituído por um editor seja visto pelo container.
- Testou com `npm run docker:up` e `docker:reload`: CSV padrão, pasta externa, arquivo editado e substituído,
  troca de arquivo por `CSV_FILE`, troca de porta por `API_PORT`, imagem sem volume e encerramento limpo.
- Como o Docker Hub estava bloqueado no ambiente da IA, o teste usou uma imagem base local equivalente
  (Node 22 sobre glibc). O `Dockerfile` entregue usa a imagem oficial `node:22-bookworm-slim`.

### 11. `npm run dev` com Docker
**Prompt**: "Padronize com npm run dev para rodar o container do docker, sempre que reiniciarmos a aplicação o
arquivo deve ser lido de novo, por isso a escolha do volume..."

**Resposta da IA**:
- `npm run dev` passou a subir o container com `--force-recreate`, para que toda execução leia o CSV de novo
  (decisão D10). O modo local foi para `npm run dev:local`.
- Testou o ciclo completo: subir, editar o CSV com a app rodando (dados antigos até reiniciar), Ctrl+C (container
  parado), `npm run dev` de novo (CSV relido) e arquivo substituído + `docker compose restart` (CSV relido).

### 12. Node.js LTS atual
**Prompt**: "Eu atualize o node na máquina para o LTS, então pode considerar a versão LTS atual também para projeto"

**Resposta da IA**:
- Confirmou na página oficial de releases que a LTS mais recente é a 26 "Lithium" (26.15.1).
- Validou o projeto no Node 26 antes de mudar qualquer coisa: o `better-sqlite3` baixou binário pronto (sem
  compilar), e tipos, lint, os 32 testes e o teste de carga de 150 MB passaram, sem avisos de recurso obsoleto.
- Definiu o Node 26 como versão do projeto (`.nvmrc` e imagem `node:26-trixie-slim`), mantendo compatibilidade
  a partir do 22.12 (decisão D11).

## O que foi conferido manualmente
- Resultado do CSV oficial comparado com o cálculo feito na fase de análise.
- Revisão das decisões de regra de negócio antes de qualquer código.
