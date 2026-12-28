# syntax=docker/dockerfile:1
# Immagine unica di PjPlan: il backend serve anche il frontend (SERVE_FRONTEND=true).
# Multi-arch (linux/amd64, linux/arm64). Build: docker build -t pjplan:local --build-arg APP_VERSION=0.1.0 .

ARG NODE_IMAGE=node:22-bookworm-slim

# --- Frontend: build statico (nessuna variabile di build, l'API resta su /api/v1) ---
FROM ${NODE_IMAGE} AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- Base backend: openssl serve al motore di Prisma ---
FROM ${NODE_IMAGE} AS backend-base
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /build/backend

# --- Backend: compilazione TypeScript (con devDependencies) ---
FROM backend-base AS backend-build
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/prisma ./prisma
RUN npx prisma generate
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build

# --- Backend: solo dipendenze di runtime (prisma e tsx servono a db push e al seed) ---
FROM backend-base AS backend-deps
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend/prisma ./prisma
RUN npx prisma generate

# --- Immagine finale ---
FROM ${NODE_IMAGE} AS runtime

# pg_dump/pg_restore devono avere la stessa versione principale del server (un dump di un client più recente
# può non essere ripristinabile su un server più vecchio): si installano 16 e 17 dal repository PGDG (amd64 e arm64)
# e gli script scelgono quella del server
ARG PG_CLIENT_MAJORS="16 17"
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl openssl tini tzdata \
    && install -d /usr/share/postgresql-common/pgdg \
    && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
    && . /etc/os-release \
    && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update \
    && packages="" \
    && for major in ${PG_CLIENT_MAJORS}; do packages="${packages} postgresql-client-${major}"; done \
    && apt-get install -y --no-install-recommends ${packages} \
    && apt-get purge -y --auto-remove curl \
    && rm -rf /var/lib/apt/lists/*

# Utente non-root con uid/gid fissi: scrive solo nei volumi (/data/attachments, /updater, /backups)
RUN groupadd --gid 10001 pjplan \
    && useradd --uid 10001 --gid 10001 --create-home --home-dir /home/pjplan --shell /usr/sbin/nologin pjplan \
    && mkdir -p /data/attachments /updater /backups \
    && chown -R 10001:10001 /data /updater /backups

WORKDIR /app/backend
COPY --from=backend-deps /build/backend/node_modules ./node_modules
COPY --from=backend-build /build/backend/dist ./dist
COPY backend/package.json backend/tsconfig.json ./
COPY backend/prisma ./prisma
# Il seed (tsx) importa codice da src/
COPY backend/src ./src
COPY --from=frontend-build /build/frontend/dist /app/frontend/dist
COPY CHANGELOG.md /app/CHANGELOG.md
COPY deploy/docker /app/deploy/docker
COPY deploy/backup /app/deploy/backup
# Difesa contro checkout con fine riga CRLF
RUN find /app/deploy -name '*.sh' -exec sed -i 's/\r$//' {} + \
    && find /app/deploy -name '*.sh' -exec chmod 755 {} +

ARG APP_VERSION=dev
ARG APP_COMMIT=
ENV NODE_ENV=production \
    PORT=3000 \
    SERVE_FRONTEND=true \
    FRONTEND_DIST=/app/frontend/dist \
    ATTACHMENTS_DIR=/data/attachments \
    CHANGELOG_PATH=/app/CHANGELOG.md \
    UPDATER_DIR=/updater \
    APP_VERSION=${APP_VERSION} \
    APP_COMMIT=${APP_COMMIT} \
    HOME=/home/pjplan \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    CHECKPOINT_DISABLE=1

LABEL org.opencontainers.image.title="PjPlan" \
      org.opencontainers.image.source="https://github.com/tozzigraziano/PjPlan" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_COMMIT}"

USER 10001:10001
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "/app/deploy/docker/entrypoint.sh"]
CMD ["node", "dist/server.js"]
