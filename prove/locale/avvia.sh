#!/bin/bash
# Prova di tutti i giochi in locale, con materiale finto: motori SQL, poi TV, regia e telefoni veri nel browser.
# Uso: PG=postgresql://postgres@localhost:5432 POSTGREST=/percorso/postgrest prove/locale/avvia.sh [schermi|giochi]   (dopo npm run build)
# schermi = Squizz (circa 100 s), giochi = Sacra Rota, asta, missioni e regia (circa 60 s). Senza argomento, tutti e due.
# Non tocca il database vero. PostgREST: https://github.com/PostgREST/postgrest/releases
set -euo pipefail
cd "$(dirname "$0")/../.."
q() { psql "$1" -v ON_ERROR_STOP=1 -q "${@:2}"; }
q "$PG/postgres" -c 'drop database if exists prova_squizz' -c 'create database prova_squizz'
q "$PG/postgres" -c 'drop role if exists anon' -c 'drop role if exists authenticated' -c 'drop role if exists service_role'
DB="$PG/prova_squizz"
q "$DB" -f prove/locale/finto-supabase.sql 2>/dev/null
for f in supabase/migrations/*.sql; do q "$DB" -f "$f"; done
q "$DB" -f prove/locale/squizz.sql >/dev/null
echo 'ok   motore dello Squizz'
q "$DB" -f prove/locale/giochi.sql >/dev/null
echo 'ok   motori di Sacra Rota, asta e missioni'
export SEGRETO="$(head -c 32 /dev/urandom | base64)"
PGRST_DB_URI="$DB" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SEGRETO" PGRST_SERVER_PORT=3111 "$POSTGREST" >/dev/null 2>&1 &
API=$!
node_modules/.bin/vite preview --port 4173 --strictPort >/dev/null 2>&1 &
SITO=$!
trap 'kill $API $SITO 2>/dev/null || true' EXIT
sleep 2
for prova in ${1:-schermi giochi}; do node "prove/locale/$prova.mjs"; done
