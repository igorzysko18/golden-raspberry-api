# Registro de decisões

Decisões tomadas antes e durante a implementação.

## D1 — Banco de dados
- SQLite em memória (`:memory:`), sem instalação externa.

## D2 — Linhas inválidas no CSV
- Linha inválida é pulada e registrada na tabela `import_issue` (código, mensagem, linha original).
- O relatório fica em um recurso próprio: `GET /imports/latest`. Não entra na resposta de `/producers/award-intervals`, para não alterar o formato exigido.
- Códigos: `INVALID_CSV_FORMAT`, `INVALID_COLUMN_COUNT`, `INVALID_YEAR`, `MISSING_TITLE`, `MISSING_PRODUCERS`, `INVALID_WINNER`, `DUPLICATE_ROW`.
- Cabeçalho inválido (ou arquivo vazio) interrompe a inicialização da aplicação.
- Linhas em branco são desconsideradas e não contam como erro.

## D3 — Nomes com sobrenome compartilhado ("Sid and Marty Krofft")
- Nome de uma palavra só, seguido de " and " + nome com duas ou mais palavras, recebe o último sobrenome do nome seguinte (`Sid` -> `Sid Krofft`).
- Cada inferência gera o warning `PRODUCER_NAME_INFERRED` no relatório.
- Texto original preservado em `movie.producers_raw`.
- Sufixos separados por vírgula são juntados ao nome anterior (`Frank Mancuso, Jr.` -> `Frank Mancuso Jr.`).
- Risco conhecido: nomes artísticos de uma palavra (ex.: "Cher") seriam ajustados indevidamente.

## D4 — Modelo de dados
- Relação N:N entre filme e produtor (`movie`, `producer`, `movie_producer`); o mesmo para estúdios.
- `producer.name_key` (nome normalizado) é UNIQUE: o mesmo produtor sempre tem o mesmo id.
- `movie` tem UNIQUE (`year`, `title`), sem diferenciar maiúsculas no título: linha repetida vira `DUPLICATE_ROW`.
- Estúdios são separados só por vírgula, porque "and" pode fazer parte do nome de uma empresa.

## D5 — Intervalo 0 não é considerado (2026-12-16)
- Duas vitórias do mesmo produtor no mesmo ano **não** geram intervalo 0.
- Os intervalos são calculados entre **anos distintos** de vitória do produtor.
- Ex.: vitórias em 2000, 2000 e 2005 -> um intervalo de 5 (2000 -> 2005).
- Produtor cujas vitórias caem todas no mesmo ano não tem intervalo e fica fora do resultado.
- Base: no exemplo de formato do enunciado, o menor intervalo é 1. Prêmios "consecutivos" foram entendidos como anos diferentes.

## D6 — Contrato da resposta: formato da página 2 do enunciado (2026-12-16)
- O formato da página 2 é a referência oficial da API de intervalos.
- Objeto raiz com exatamente duas chaves: `min` e `max`, sempre presentes e sempre listas (vazias quando não houver intervalo).
- Cada item tem exatamente: `producer` (texto), `interval`, `previousWin` e `followingWin` (inteiros, não texto).
- Nenhum campo extra na resposta (metadados, relatório de importação etc. ficam em outros recursos).
- Empates: todos os produtores com o mesmo menor/maior intervalo aparecem na lista.
- Ordem fixa dentro de cada lista: por `producer` e depois por `previousWin`.
- O teste de integração do CSV oficial compara o JSON inteiro com este contrato.

## D7 — Stack e organização (2026-12-16)
- Node.js 22 + TypeScript, Express 5, `better-sqlite3`, `csv-parse`, Vitest + Supertest.
- Organização por módulo (`imports`, `producers`), cada um com rotas, controller, service e repository.
- `createApp` monta o Express sem abrir porta; os testes sobem a aplicação real com CSVs de cenário.
- A importação inteira roda em uma transação e é registrada em `import_run` (totais) e `import_issue` (problemas).
- O cálculo dos intervalos é feito no service, em uma passada sobre os anos distintos de vitória vindos do banco (`GROUP BY produtor, ano`).

## D8 — Arquivos grandes: stream, lotes e banco em disco opcional (2026-12-17)
- Motivo: a leitura com `readFileSync` falha em arquivos acima de cerca de 512 MB (limite de tamanho de string do Node) e usava memória de duas a três vezes o tamanho do arquivo.
- O CSV é lido por stream (`readline`), uma linha por vez; o cabeçalho é validado antes de qualquer gravação.
- Gravação em lotes, uma transação por lote (`IMPORT_BATCH_SIZE`, padrão 10.000). Duplicadas continuam detectadas entre lotes pelo índice UNIQUE.
- O relatório guarda o detalhe das primeiras ocorrências (`IMPORT_MAX_REPORTED_ISSUES`, padrão 1.000) e conta todas por código (`import_issue_count`); `truncated` indica quando o limite foi atingido. Mudança só no `/imports/latest`; o contrato da API de intervalos (D6) não muda.
- O cálculo usa `iterate()` em vez de `all()`, sem carregar todos os pares (produtor, ano).
- `:memory:` continua o padrão (requisito do enunciado). `DATABASE_FILE` grava o SQLite em disco para arquivos maiores que a RAM; as tabelas da aplicação são recriadas a cada inicialização.
- O servidor continua subindo só depois da importação, para não responder `503` a quem chamar a API logo após a inicialização.
- Prova: `npm run test:stress` importa 150 MB com o heap do Node limitado a 64 MB. A versão anterior, no mesmo cenário, termina com "JavaScript heap out of memory".

## D9 — Docker com o CSV como volume (2026-12-18)
- `Dockerfile` em duas etapas sobre a imagem oficial do Node (versão em D11): a primeira instala as dependências e compila; a segunda leva só `dist`, as dependências de produção e o CSV padrão. Roda com o usuário `node`, sem root.
- A imagem expõe a porta `3000` e tem healthcheck em `GET /imports/latest`; o container só fica saudável depois da importação.
- O container é iniciado com `node dist/server.js` (e não `npm start`), para receber o SIGTERM e encerrar de forma limpa.
- `docker-compose.yml` monta a **pasta** do CSV em `/data`, somente leitura. Montar o arquivo isolado falharia quando um editor substitui o arquivo (o container continuaria vendo a versão antiga).
- Recarregar = reiniciar a aplicação, porque a importação acontece ao iniciar (requisito do enunciado); ver D10. Não foi implementada recarga automática ao detectar mudança no arquivo: no Docker Desktop do Windows, os eventos de alteração de arquivo nem sempre chegam ao container.
- Porta, pasta e nome do CSV são configuráveis por `API_PORT`, `CSV_DIR` e `CSV_FILE`.

## D10 — `npm run dev` roda a aplicação no Docker (2026-12-18)
- `npm run dev` = `docker compose up --build --force-recreate`: sobe a API em container, com os logs no terminal; Ctrl+C para o container.
- `--force-recreate` garante que **cada** `npm run dev` crie um container novo e, portanto, leia o CSV de novo, mesmo sem mudança na imagem ou na configuração. Sem ele, o Compose reaproveitaria o container e a importação não rodaria.
- `docker compose restart api` também relê o CSV, porque o processo reinicia.
- O modo sem Docker, com recarga ao alterar o código, ficou em `npm run dev:local`. Os scripts `docker:up`, `docker:reload` e `docker:logs` foram removidos para haver um único jeito de rodar; ficou `docker:down` para remover o container.

## D11 — Node.js 26 LTS como versão do projeto (2026-12-18)
- Versão de referência: Node.js 26 "Lithium", a LTS mais recente. Definida no `.nvmrc` e na imagem Docker (`node:26-trixie-slim`, sobre Debian 13).
- A versão mínima continua `>=22.12.0` em `engines`, porque 22 e 24 também são LTS e o avaliador pode estar em qualquer uma delas. A suíte inteira, inclusive o teste de carga, passa no 22 e no 26.
- `@types/node` continua na 22: os tipos refletem a menor versão suportada, para o código não usar por engano uma API que só existe no 26.
- `better-sqlite3` tem binário pronto para o Node 26 (ABI 147): o `npm install` não precisa compilar nada, nem no Windows.
