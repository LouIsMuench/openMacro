# Multi-stage: build the PWA, then serve it with nginx (which also proxies /api to the sync server).
# Build context is the repository root (see docker-compose.yml).

FROM node:22-bookworm-slim AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# The sync e2e test imports the API typings; `tsc -b` type-checks tests as part of the build.
COPY api/server.js api/server.d.ts /app/api/
# Defence in depth: .dockerignore already excludes it, and the Vite build strips it too.
RUN rm -f public/local_seed.json && npm run build && test ! -e dist/local_seed.json

FROM nginx:stable-alpine
ENV API_UPSTREAM=http://api:8787
# Extra connect-src addresses for the Content-Security-Policy (see web/security-headers.inc.template).
ENV CSP_CONNECT_EXTRA=""
COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY web/security-headers.inc.template /etc/nginx/templates/security-headers.inc.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
