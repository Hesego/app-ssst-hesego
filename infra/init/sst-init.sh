#!/bin/sh
# sst-init · runs on every deployment and exits (Swarm shows it as "Complete").
#  1. (optional) creates the SST roles and database in the shared PostgreSQL, as superuser
#  2. applies pending Prisma migrations, as the owner role
#  3. grants the application role its (restricted) permissions
#  4. loads the checklist catalog and the first administrator (idempotent)
#
# Passwords are used inside connection URLs: generate them URL-safe (openssl rand -hex 32).
set -eu

: "${PGHOST:?PGHOST is required}"
: "${SST_OWNER_PASSWORD:?SST_OWNER_PASSWORD is required}"
: "${SST_APP_PASSWORD:?SST_APP_PASSWORD is required}"

PGPORT="${PGPORT:-5432}"
DB="${SST_DB_NAME:-sst_hesego}"
OWNER="${SST_OWNER_USER:-sst_owner}"
APP="${SST_APP_USER:-sst_app}"
SQL_DIR="/opt/sst-init"

log() { echo "[sst-init] $*"; }

log "waiting for PostgreSQL at ${PGHOST}:${PGPORT}..."
i=0
until pg_isready -h "$PGHOST" -p "$PGPORT" -q; do
  i=$((i + 1))
  if [ "$i" -ge 60 ]; then
    log "PostgreSQL is not reachable after 120 s"
    exit 1
  fi
  sleep 2
done

if [ -n "${POSTGRES_SUPERUSER_PASSWORD:-}" ]; then
  log "provisioning roles and database (${OWNER}, ${APP}, ${DB})"
  PGPASSWORD="$POSTGRES_SUPERUSER_PASSWORD" psql -q -h "$PGHOST" -p "$PGPORT" \
    -U "${POSTGRES_SUPERUSER:-postgres}" -d postgres \
    -v owner="$OWNER" -v owner_pw="$SST_OWNER_PASSWORD" \
    -v app="$APP" -v app_pw="$SST_APP_PASSWORD" -v db="$DB" \
    -f "$SQL_DIR/provision.sql"
else
  log "POSTGRES_SUPERUSER_PASSWORD not set: assuming roles and database already exist"
fi

OWNER_URL="postgresql://${OWNER}:${SST_OWNER_PASSWORD}@${PGHOST}:${PGPORT}/${DB}?schema=public"

log "applying migrations"
DATABASE_URL="$OWNER_URL" node_modules/.bin/prisma migrate deploy

log "granting permissions to ${APP}"
PGPASSWORD="$SST_OWNER_PASSWORD" psql -q -h "$PGHOST" -p "$PGPORT" -U "$OWNER" -d "$DB" \
  -v app="$APP" -f "$SQL_DIR/grants.sql"

log "loading catalog and first administrator"
DATABASE_URL="$OWNER_URL" node dist-seed/prisma/seed/index.js

log "done"
