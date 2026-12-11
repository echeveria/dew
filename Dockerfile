# Rosa: the API and the built app in one Node process.

# ---- build the app ----
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY core/package.json core/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY core core
COPY server server
COPY web web
RUN npm run build

# ---- run it ----
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3002 \
    ROSA_DB=/data/rosa.sqlite \
    ROSA_TRUST_PROXY=1
COPY package.json package-lock.json ./
COPY core/package.json core/
COPY server/package.json server/
COPY web/package.json web/
# only what the server needs at run time
RUN npm ci --omit=dev --workspace server --no-audit --no-fund && npm cache clean --force
COPY core/src core/src
COPY server/src server/src
COPY --from=build /app/web/dist web/dist
# the database lives in a volume, owned by the unprivileged user
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3002
# Traefik sends no traffic until the container is healthy, so check often while it starts
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3002/api/me').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server/src/main.ts"]
