# Golden Raspberry Awards API

API RESTful para leitura da lista de indicados e vencedores da categoria **Pior Filme** do Golden Raspberry Awards.
Ao iniciar, a aplicação lê o arquivo CSV, grava os dados em um banco **SQLite em memória** e expõe o produtor com
o **maior** e o **menor** intervalo entre dois prêmios consecutivos.

## Stack

- Node.js 26 LTS + TypeScript
- Express 5
- SQLite em memória (`better-sqlite3`), sem instalação externa
- `csv-parse` para leitura do CSV
- Vitest + Supertest (somente testes de integração)
- Docker e Docker Compose (opcional)

## Pré-requisitos

- Node.js **26 LTS** (recomendado; é a versão do `.nvmrc` e da imagem Docker) e npm
- Também funciona a partir do Node.js 22.12 (a suíte de testes passa no 22 e no 26)

> `better-sqlite3` usa binário nativo pré-compilado para Windows, macOS e Linux. Rode `npm install` na própria
> máquina; não copie a pasta `node_modules` de outro sistema operacional.

## Como rodar

```bash
npm install
npm run build
npm start
```

A API sobe em `http://localhost:3000`.

Para desenvolver, o padrão é rodar com Docker: `npm run dev` (veja [Docker](#docker)). Sem Docker, com recarga
automática ao alterar o código: `npm run dev:local`.

Variáveis de ambiente opcionais:

| Variável                     | Padrão               | Descrição                                                        |
| ---------------------------- | -------------------- | ---------------------------------------------------------------- |
| `PORT`                       | `3000`               | Porta HTTP                                                       |
| `CSV_FILE_PATH`              | `data/movielist.csv` | Caminho do CSV carregado ao iniciar                              |
| `DATABASE_FILE`              | (vazio)              | Grava o SQLite em disco em vez de memória (arquivos muito grandes) |
| `IMPORT_BATCH_SIZE`          | `10000`              | Linhas gravadas por transação                                    |
| `IMPORT_MAX_REPORTED_ISSUES` | `1000`               | Ocorrências guardadas com detalhe no relatório de importação     |

Exemplo com outro arquivo:

```bash
# Linux/macOS
CSV_FILE_PATH=/caminho/outro.csv npm start
```

```powershell
# Windows (PowerShell)
$env:CSV_FILE_PATH="C:\caminho\outro.csv"; npm start
```

O CSV deve usar `;` como separador e ter as colunas `year`, `title`, `studios`, `producers` e `winner`
(em qualquer ordem). Sem essas colunas a aplicação não inicia.

## Docker

Pré-requisito: Docker com Compose v2 (no Windows e no macOS, o Docker Desktop já inclui).

```bash
npm run dev           # gera a imagem e sobe a API em container, com os logs no terminal (Ctrl+C para parar)
npm run docker:down   # remove o container
```

A API fica em `http://localhost:3000` (a imagem expõe a porta `3000`).

**Cada `npm run dev` recria o container e lê o CSV de novo.** Em outro terminal, `docker compose restart api`
reinicia a aplicação e também relê o arquivo.

### CSV como volume

O `docker-compose.yml` monta a pasta `./data` do projeto em `/data` no container, somente leitura. Para usar um
CSV novo ou editado:

1. Edite o `data/movielist.csv` ou substitua o arquivo.
2. Reinicie a aplicação: Ctrl+C e `npm run dev` de novo (ou `docker compose restart api`).

A importação acontece ao iniciar a aplicação (requisito do enunciado): enquanto ela não é reiniciada, a API
continua respondendo com os dados já carregados.

A montagem é da **pasta**, e não do arquivo: muitos editores salvam gravando um arquivo novo no lugar do antigo,
e a montagem de um arquivo isolado continuaria apontando para a versão anterior.

Variáveis opcionais, lidas do terminal ou de um arquivo `.env` ao lado do `docker-compose.yml`:

| Variável   | Padrão          | Descrição                                     |
| ---------- | --------------- | --------------------------------------------- |
| `API_PORT` | `3000`          | Porta do computador ligada à API              |
| `CSV_DIR`  | `./data`        | Pasta do computador montada em `/data`        |
| `CSV_FILE` | `movielist.csv` | Nome do CSV dentro dessa pasta                |

Exemplo usando outra pasta e outro arquivo:

```bash
# Linux/macOS
CSV_DIR=/caminho/csvs CSV_FILE=outro.csv npm run dev
```

```powershell
# Windows (PowerShell)
$env:CSV_DIR="C:\caminho\csvs"; $env:CSV_FILE="outro.csv"; npm run dev
```

Sem o Compose, a imagem também funciona sozinha. Sem volume, ela usa o CSV embutido:

```bash
docker build -t golden-raspberry-api .
docker run --rm -p 3000:3000 -v "$(pwd)/data:/data:ro" golden-raspberry-api
```

## Como rodar os testes

```bash
npm test
```

Os testes sobem a aplicação completa (importação do CSV + banco em memória + HTTP) e verificam as respostas da API.
O teste principal compara a resposta inteira com o resultado esperado para o CSV da proposta.
Os demais usam CSVs de cenário em `tests/fixtures`.

Outros comandos: `npm run lint` e `npm run typecheck`.

### Teste de carga

```bash
npm run test:stress
```

Gera um CSV de 150 MB (ajustável com `STRESS_FILE_MB`) e sobe o servidor compilado num processo com o heap do Node
limitado a 64 MB. O teste confirma que a aplicação sobe, importa todas as linhas e calcula os intervalos certos.
Fica fora do `npm test` porque leva cerca de 1 a 2 minutos.

## Endpoints

Os exemplos usam a porta padrão (`3000`). No Windows PowerShell, use `curl.exe` em vez de `curl`, porque `curl` ali é
um apelido de outro comando.

### `GET /producers/award-intervals`

Produtores com o menor e o maior intervalo entre duas vitórias consecutivas. Formato da página 2 do enunciado.

```bash
curl -i http://localhost:3000/producers/award-intervals
```

```json
{
  "min": [{ "producer": "Joel Silver", "interval": 1, "previousWin": 1990, "followingWin": 1991 }],
  "max": [{ "producer": "Matthew Vaughn", "interval": 13, "previousWin": 2002, "followingWin": 2015 }]
}
```

- `200`: sempre que a consulta é feita. Sem produtores com duas vitórias, as listas vêm vazias.
- `405`: qualquer outro método (com cabeçalho `Allow: GET`).

### `GET /imports/latest`

Relatório da importação feita ao iniciar: totais, linhas ignoradas (`errors`) e linhas importadas com ajuste (`warnings`).

```bash
curl -i http://localhost:3000/imports/latest
```

```json
{
  "sourceFile": "movielist.csv",
  "importedAt": "2026-12-16T17:45:50.932Z",
  "summary": { "totalRows": 206, "importedRows": 206, "skippedRows": 0, "warnings": 1 },
  "issueCounts": { "PRODUCER_NAME_INFERRED": 1 },
  "truncated": false,
  "errors": [],
  "warnings": [
    {
      "line": 155,
      "code": "PRODUCER_NAME_INFERRED",
      "message": "Nome \"Sid\" completado com o sobrenome compartilhado: \"Sid Krofft\".",
      "rawLine": "2009;Land of the Lost;Universal Studios;Sid and Marty Krofft and Jimmy Miller;"
    }
  ]
}
```

- `issueCounts` traz o total de ocorrências por código. `errors` e `warnings` trazem o detalhe das primeiras
  ocorrências, até `IMPORT_MAX_REPORTED_ISSUES`; quando o limite é atingido, `truncated` vem `true`.
- `200`: relatório da importação.
- `405`: qualquer outro método.

Códigos de linha ignorada: `INVALID_CSV_FORMAT`, `INVALID_COLUMN_COUNT`, `INVALID_YEAR`, `MISSING_TITLE`,
`MISSING_PRODUCERS`, `INVALID_WINNER`, `DUPLICATE_ROW`.

### Erros

Rotas inexistentes respondem `404`; erros inesperados, `500`. Corpo padrão:

```bash
# 404: rota inexistente
curl -i http://localhost:3000/nao-existe

# 405: método não permitido (resposta traz o cabeçalho Allow: GET)
curl -i -X POST http://localhost:3000/producers/award-intervals
```

```json
{ "status": 404, "error": "NOT_FOUND", "message": "Recurso GET /nao-existe não encontrado." }
```

## Regras de negócio

- O intervalo é calculado entre vitórias **consecutivas** do mesmo produtor (2000, 2005, 2010 → 5 e 5, nunca 10).
- Todos os produtores empatados no menor ou no maior intervalo são retornados.
- Duas vitórias no mesmo ano contam como um ano só: **não existe intervalo 0**.
- Produtor com uma única vitória não entra no resultado.
- Filme e produtor são N:N: cada produtor do filme recebe o prêmio.
- A coluna `producers` aceita `A and B`, `A, B and C` e `A, B, and C`. Nomes iguais com espaços ou maiúsculas
  diferentes são o mesmo produtor.
- `winner` aceita `yes` (sem diferenciar maiúsculas) ou vazio.
- Linhas inválidas ou duplicadas (mesmo ano e título) são ignoradas e aparecem em `GET /imports/latest`.

## Arquivos grandes

- O CSV é lido **por stream**, linha a linha: a memória do Node não depende do tamanho do arquivo.
- As linhas são gravadas **em lotes**, uma transação por lote (`IMPORT_BATCH_SIZE`).
- O relatório guarda o detalhe só das primeiras ocorrências (`IMPORT_MAX_REPORTED_ISSUES`) e conta todas.
- O cálculo dos intervalos percorre o resultado da consulta sem carregá-lo inteiro.
- O log mostra o progresso da importação a cada 10% do arquivo.
- **Limite do modo em memória**: o banco em memória ocupa RAM proporcional aos dados importados. Para arquivos
  maiores que a memória da máquina, use `DATABASE_FILE` (o SQLite grava em disco e continua sem instalação).
  Ao iniciar, a aplicação avisa no log quando o CSV é maior que a memória livre.

As decisões e seus motivos estão em [docs/DECISOES.md](docs/DECISOES.md).

## Estrutura

```
src/
  config/            Variáveis de ambiente
  database/          Conexão SQLite em memória e schema
  modules/
    imports/         Leitura do CSV, validação das linhas, gravação e relatório (GET /imports/latest)
    producers/       Cálculo dos intervalos (GET /producers/award-intervals)
  shared/            Erros HTTP e normalização de texto
  app.ts             Montagem do Express (sem abrir porta)
  bootstrap.ts       Banco + importação + app
  server.ts          Inicialização do servidor
tests/
  integration/       Testes de integração
  stress/            Teste de carga (npm run test:stress)
  fixtures/          CSVs de cenário
  support/           Utilitário para subir a aplicação nos testes
data/movielist.csv   CSV da proposta (pasta montada como volume no Docker)
Dockerfile           Imagem em duas etapas (build e execução), sobre node:26-trixie-slim
.nvmrc               Versão do Node.js do projeto (26)
docker-compose.yml   Serviço da API com a porta e o volume do CSV
```

### Modelo de dados

- `movie`: ano, título, vencedor e o texto original das colunas de produtores e estúdios. Único por (ano, título).
- `producer` e `studio`: um registro por nome normalizado (`name_key`).
- `movie_producer` e `movie_studio`: relações N:N.
- `import_run`, `import_issue` e `import_issue_count`: totais, detalhe e contagem por código dos problemas da importação.
- Com `DATABASE_FILE`, as tabelas da aplicação são recriadas a cada inicialização a partir do CSV.

## Limitações conhecidas

- Campos entre aspas com quebra de linha dentro não são suportados: cada linha do arquivo é um registro.
- A regra de sobrenome compartilhado (`Sid and Marty Krofft` → `Sid Krofft`, `Marty Krofft`) também seria aplicada
  a um nome artístico de uma palavra seguido de " and " (ex.: `Cher and John Smith` → `Cher Smith`). Cada
  ajuste aparece como aviso em `GET /imports/latest`.

## Uso de IA

O registro das interações com o agente está em [docs/ai-log.md](docs/ai-log.md).
