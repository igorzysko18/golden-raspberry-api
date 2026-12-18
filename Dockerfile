
ARG NODE_VERSION=22

# ---------- Build: instala dependências, compila o TypeScript e remove as de desenvolvimento ----------
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---------- Runtime: só o necessário para executar ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    CSV_FILE_PATH=/data/movielist.csv
WORKDIR /app

COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

# CSV padrão, usado quando nenhuma pasta é montada em /data.
# Com o docker-compose, a pasta do host é montada por cima e substitui este arquivo.
COPY --chown=node:node data/movielist.csv /data/movielist.csv

USER node
EXPOSE 3000

# Saudável só depois que a importação terminou e a API respondeu.
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/imports/latest').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# node direto (e não npm start) para receber o SIGTERM e encerrar de forma limpa.
CMD ["node", "dist/server.js"]
