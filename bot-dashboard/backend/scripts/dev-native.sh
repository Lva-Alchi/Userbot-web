#!/usr/bin/env sh
# Start Postgres + Redis natively (for PRoot sandbox without Docker)
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="$ROOT/.sandbox/pgdata"

mkdir -p "$ROOT/.sandbox"

if [ ! -d "$DATA_DIR" ]; then
  echo "Initializing Postgres data dir..."
  mkdir -p "$DATA_DIR"
  chown -R postgres:postgres "$ROOT/.sandbox" 2>/dev/null || true
  su postgres -c "/usr/libexec/postgresql16/initdb -D $DATA_DIR -U postgres --auth=trust -c shared_memory_type=mmap" 2>/dev/null || \
    su postgres -c "/usr/libexec/postgresql16/initdb -D $DATA_DIR -U postgres --auth=trust"
fi

# Postgres
pg_ctl -D "$DATA_DIR" -l "$ROOT/.sandbox/postgres.log" start 2>/dev/null || true
# Redis
redis-server --daemonize yes --port 6379 2>/dev/null || true

echo "Postgres + Redis started."
