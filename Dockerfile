# Kravbibliotek as a static site in a small container (docs/docker.md).
# Stage 1 builds the app exactly like CI; stage 2 serves dist/ with Caddy as a non-root user on port 8080.

FROM docker.io/library/node:lts-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --loglevel=error
COPY . .
RUN npm run build

FROM docker.io/library/caddy:2-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.title="Kravbibliotek" \
      org.opencontainers.image.description="Requirements library for building automation. Static app; all data stays in the browser." \
      org.opencontainers.image.source="https://github.com/morten-arntun/requirements-library" \
      org.opencontainers.image.licenses="NOASSERTION" \
      org.opencontainers.image.version="${VERSION}"
# Caddy keeps its state under XDG dirs; point them to a writable place for the unprivileged user.
ENV XDG_CONFIG_HOME=/tmp/caddy/config XDG_DATA_HOME=/tmp/caddy/data
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
