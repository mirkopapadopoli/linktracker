#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# ─── Colori ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { echo -e "${CYAN}${BOLD}[dev]${RESET} $*"; }
ok()   { echo -e "${GREEN}✓${RESET} $*"; }
warn() { echo -e "${YELLOW}⚠ ${RESET} $*"; }
err()  { echo -e "${RED}✗${RESET} $*"; exit 1; }

# ─── 1. Conda environment ─────────────────────────────────────────────────────
log "Verifica conda environment 'linktracker'..."
if [[ "$CONDA_DEFAULT_ENV" != "linktracker" ]]; then
  warn "Conda environment non attivo. Attivalo con:  conda activate linktracker"
  warn "Poi riesegui:  ./dev.sh"
  exit 1
fi
ok "Conda environment: $CONDA_DEFAULT_ENV"

# ─── 2. Docker Desktop ────────────────────────────────────────────────────────
log "Verifica Docker..."
DOCKER_BIN=""
for candidate in \
  "$(command -v docker 2>/dev/null)" \
  "/usr/local/bin/docker" \
  "$HOME/.docker/bin/docker" \
  "/Applications/Docker.app/Contents/Resources/bin/docker" \
  "/opt/homebrew/bin/docker"; do
  if [[ -x "$candidate" ]]; then
    DOCKER_BIN="$candidate"
    break
  fi
done

if [[ -z "$DOCKER_BIN" ]]; then
  err "Docker non trovato. Assicurati che Docker Desktop sia avviato e riprova."
fi

ok "Docker trovato: $DOCKER_BIN"

# ─── 3. Container Postgres e Redis ────────────────────────────────────────────
log "Verifica container Docker (postgres + redis)..."

PG_RUNNING=$("$DOCKER_BIN" inspect --format='{{.State.Running}}' linktracker-postgres 2>/dev/null || echo "false")
REDIS_RUNNING=$("$DOCKER_BIN" inspect --format='{{.State.Running}}' linktracker-redis 2>/dev/null || echo "false")

if [[ "$PG_RUNNING" == "true" && "$REDIS_RUNNING" == "true" ]]; then
  ok "Container già in esecuzione (postgres + redis)"
else
  warn "Uno o più container non sono attivi. Avvio con docker compose..."
  cd "$ROOT" && "$DOCKER_BIN" compose up -d
  log "Attendo che i container siano healthy..."
  for i in $(seq 1 20); do
    PG_HEALTH=$("$DOCKER_BIN" inspect --format='{{.State.Health.Status}}' linktracker-postgres 2>/dev/null || echo "none")
    REDIS_HEALTH=$("$DOCKER_BIN" inspect --format='{{.State.Health.Status}}' linktracker-redis 2>/dev/null || echo "none")
    if [[ "$PG_HEALTH" == "healthy" && "$REDIS_HEALTH" == "healthy" ]]; then
      ok "Container healthy"
      break
    fi
    echo -n "."
    sleep 2
    [[ $i -eq 20 ]] && err "Timeout: container non healthy dopo 40s"
  done
fi

# ─── 4. Prisma migrate ────────────────────────────────────────────────────────
log "Eseguo prisma migrate deploy..."
cd "$ROOT/server"
npx prisma migrate deploy 2>&1 | grep -E "Applied|No pending|Error" || true
ok "Prisma migrations OK"

# ─── 5. Avvio server e client in parallelo ────────────────────────────────────
log "Avvio server (porta 3001) e client (porta 5173)..."
echo ""
echo -e "${BOLD}  Server: ${GREEN}http://localhost:3001${RESET}"
echo -e "${BOLD}  Client: ${GREEN}http://localhost:5173${RESET}"
echo ""
echo -e "${YELLOW}  DASHBOARD_SECRET (per il login):${RESET}"
grep DASHBOARD_SECRET "$ROOT/server/.env" | sed 's/DASHBOARD_SECRET=/  /' | tr -d '"'
echo ""
echo -e "${CYAN}  Premi Ctrl+C per fermare tutto.${RESET}"
echo ""

# Cleanup handler
cleanup() {
  echo ""
  log "Interruzione ricevuta — fermo server e client..."
  kill "$SERVER_PID" "$CLIENT_PID" 2>/dev/null || true
  wait "$SERVER_PID" "$CLIENT_PID" 2>/dev/null || true
  log "Terminato."
  exit 0
}
trap cleanup INT TERM

cd "$ROOT/server" && npx tsx src/index.ts &
SERVER_PID=$!

cd "$ROOT/client" && npx vite &
CLIENT_PID=$!

wait "$SERVER_PID" "$CLIENT_PID"
