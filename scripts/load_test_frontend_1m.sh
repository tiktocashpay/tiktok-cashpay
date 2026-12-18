#!/usr/bin/env bash
# Mede a entrega estática do build com 1.000.000 de pedidos ao index.
# O objetivo é detetar regressões no servidor de ficheiros e no tamanho do
# arranque; em produção o CDN da Vercel/GitHub Pages absorve esta camada.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${OUT:-$ROOT/entrega}
REPORT=$OUT/perf_frontend_1m.txt
PORT=${PORT:-4173}
mkdir -p "$OUT"

cd "$ROOT"
npm run build >/tmp/load_frontend_build.log 2>&1

setsid npm run preview -- --port "$PORT" --strictPort >/tmp/load_frontend_preview.log 2>&1 &
PREVIEW_PID=$!
cleanup() {
  kill -- -"$PREVIEW_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

{
  echo "TikTok CashPay — entrega estática"
  echo "Data: $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  echo "Build: $(du -sh dist | cut -f1) em dist/"
  echo "Pedidos: 1.000.000 ao index, 100 ligações concorrentes"
  echo
  npx --yes autocannon -c 100 -a 1000000 --renderStatusCodes "http://127.0.0.1:$PORT/"
} | tee "$REPORT"

echo
echo "Relatório: $REPORT"
