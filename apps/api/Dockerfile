# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml).

ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
RUN npm install -g pnpm@9.15.0
WORKDIR /repo

# ---- dependencies (cached while manifests do not change) ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@hesego/api..."

# ---- build ----
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @hesego/shared build \
 && pnpm --filter @hesego/api build
# Self-contained production bundle: dist + prod node_modules (workspace deps copied in).
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm --filter @hesego/api deploy --prod /out

# ---- runtime ----
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    API_PORT=4000 \
    STORAGE_LOCAL_DIR=/data/evidencias
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Directory for the named volume `evidencias`; ownership is inherited on first mount.
RUN mkdir -p /data/evidencias && chown node:node /data/evidencias
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Apply pending migrations (idempotent), then start the API.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
