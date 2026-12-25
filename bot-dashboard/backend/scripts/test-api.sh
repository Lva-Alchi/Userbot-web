#!/usr/bin/env sh
# Start Postgres + Redis, run the API test suite, then stop them again.
# Needed because sandboxes without Docker (PRoot) have no /dev/shm and kill
# background processes as soon as the spawning shell exits, so the services
# must live inside the same shell as the test run.
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="$ROOT/.sandbox/pgdata"
SHIM="$ROOT/scripts/shm_shim.so"
LOG="$ROOT/.sandbox/postgres.log"

mkdir -p "$ROOT/.sandbox"

# Postgres refuses to run as root, so when we are root everything is delegated
# to the "postgres" system user.
if [ "$(id -u)" = "0" ]; then
  PG_USER="postgres"
  as_pg() { su "$PG_USER" -s /bin/sh -c "$1"; }
else
  PG_USER="$(id -un)"
  as_pg() { sh -c "$1"; }
fi

if [ ! -d "$DATA_DIR" ]; then
  echo "Initializing Postgres data dir..."
  mkdir -p "$DATA_DIR"
  if [ "$(id -u)" = "0" ]; then
    chown -R "$PG_USER" "$ROOT/.sandbox"
  fi
  as_pg "initdb -D '$DATA_DIR' -U postgres --auth=trust" >/dev/null
fi

cleanup() {
  as_pg "pg_ctl -D '$DATA_DIR' stop -m fast" >/dev/null 2>&1 || true
  [ -n "${REDIS_PID:-}" ] && kill "$REDIS_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# The LD_PRELOAD shim supplies the SysV shared memory Postgres expects when
# /dev/shm is missing.
if [ -f "$SHIM" ]; then
  as_pg "LD_PRELOAD='$SHIM' pg_ctl -D '$DATA_DIR' -l '$LOG' -w start" >/dev/null
else
  as_pg "pg_ctl -D '$DATA_DIR' -l '$LOG' -w start" >/dev/null
fi

redis-server --port 6379 --save '' --daemonize no >"$ROOT/.sandbox/redis.log" 2>&1 &
REDIS_PID=$!

# Wait for both ports before handing over to the tests.
i=0
while [ $i -lt 30 ]; do
  if nc -z 127.0.0.1 5432 2>/dev/null && nc -z 127.0.0.1 6379 2>/dev/null; then
    break
  fi
  i=$((i + 1))
  sleep 1
done

cd "$ROOT/apps/api"
pnpm exec vitest run "$@"
