#!/usr/bin/env bash
set -e

# -------------------------------------------------------
# LinkTracker — deploy su server Proxmox via rsync + SSH
# Uso: ./deploy.sh <user@host> [percorso-remoto]
#
# Esempio: ./deploy.sh root@192.168.1.100
# -------------------------------------------------------

REMOTE="${1:?Specifica user@host come primo argomento}"
REMOTE_DIR="${2:-/opt/linktracker}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "→ Deploy su $REMOTE:$REMOTE_DIR"

# 1. Build client locale (Mac — evita problemi di piattaforma in Docker)
echo "→ Build client..."
cd "$SCRIPT_DIR/client"
npm run build
cd "$SCRIPT_DIR"
echo "→ Client buildato"

# 2. Sync codice (include client/dist precompilato, escludi node_modules e .env)
rsync -avz --progress \
  --exclude 'node_modules' \
  --exclude 'server/dist' \
  --exclude '.env' \
  --exclude '.env.production' \
  --exclude 'server/logs' \
  --exclude '*.log' \
  --exclude '.git' \
  . "$REMOTE:$REMOTE_DIR"

echo "→ Codice trasferito"

# 3. Build + restart container sul server
ssh "$REMOTE" bash <<EOF
  set -e
  cd "$REMOTE_DIR"

  if [ ! -f .env.production ]; then
    echo "⚠ ATTENZIONE: .env.production non trovato in $REMOTE_DIR"
    echo "  Copia .env.production.example in .env.production e compila i valori."
    exit 1
  fi

  echo "→ Build e avvio container..."
  docker compose -f docker-compose.prod.yml up --build -d

  echo "→ Stato container:"
  docker compose -f docker-compose.prod.yml ps
EOF

echo "✓ Deploy completato"
