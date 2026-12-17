#!/usr/bin/env bash
# Verifica se o piloto subiu: banco, tela, login e uma leitura autenticada.
# Uso: BASE_URL=... LOGIN_EMAIL=... LOGIN_PASSWORD=... bash smoke-test.sh
set -euo pipefail

cookies=$(mktemp)
trap 'rm -f "$cookies"' EXIT

echo "Aguardando $BASE_URL/api/ready"
curl -fsS --retry 30 --retry-delay 2 --retry-all-errors "$BASE_URL/api/ready"
echo

curl -fsS "$BASE_URL/login" | grep -q '<div id="root">'
echo "Tela: ok"

curl -fsS -o /dev/null -c "$cookies" \
  --data-urlencode "username=$LOGIN_EMAIL" \
  --data-urlencode "password=$LOGIN_PASSWORD" \
  "$BASE_URL/api/auth/login"
echo "Login: ok"

curl -fsS -o /dev/null -b "$cookies" "$BASE_URL/api/students"
echo "Lista de alunos: ok"

status=$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/students")
if [ "$status" != "401" ]; then
  echo "Esperado 401 sem login, recebido $status"
  exit 1
fi
echo "Acesso sem login recusado: ok"
