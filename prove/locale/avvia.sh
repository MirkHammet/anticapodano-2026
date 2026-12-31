#!/bin/bash
# Prova di tutti i giochi in locale, con materiale finto: motori SQL, poi TV, regia e telefoni veri nel browser.
# Uso: PG=postgresql://postgres@localhost:5432 POSTGREST=/percorso/postgrest prove/locale/avvia.sh [schermi|giochi|prova|catena|fotten|tombola|accesso|regia|orologio|audio|mezzora|medico|medico-regia|donna|asta]   (dopo npm run build)
# schermi = Squizz (circa 100 s), giochi = Ruota, asta, missioni e regia (circa 180 s). prova = modalità test, anni in TV, tutorial e film (circa 90 s).
# catena = un anno intero che va avanti da solo (circa 100 s).
# fotten = torneo con un gioco finto (circa 70 s).
# tombola = tombola segreta (circa 150 s).
# accesso = entrare senza password, link personali (circa 30 s). regia = ogni scheda della regia alle due misure del tablet (circa 90 s).
# orologio = orologio di prova, catena e mezzanotte sulle pagine vere ma senza browser (circa 100 s).
# mezzora = un anno ogni mezz'ora: avvisi, coda e anno in ogni schermata della TV, anche questa senza browser.
# medico = dieci telefoni con la diretta in ritardo (circa 90 s), medico-regia = la sua pagina in regia e il modello finto (circa 70 s): senza browser, vogliono DIRETTA=si.
# audio = soundtrack, effetti, volumi e silenzi della TV, sulle pagine vere ma senza browser (circa 150 s).
# donna = il tasto dell'avatar da donna in regia, senza browser (circa 20 s).
# asta = offerte pronte e cifra libera su tre telefoni, senza browser (circa 30 s).
# avatar = dalla foto all'avatar fatto dalla TV: serve anche VOLTO=/percorso/foto.jpg.
# DIRETTA=si imita anche Realtime: con e senza devono passare entrambe. In fondo a ogni prova ci sono le richieste al minuto.
# Senza argomento, tutti insieme tranne avatar.
# Non tocca il database vero. PostgREST: https://github.com/PostgREST/postgrest/releases
set -euo pipefail
cd "$(dirname "$0")/../.."
q() { psql "$1" -v ON_ERROR_STOP=1 -q "${@:2}"; }
# Le copie di un giro interrotto tengono occupati i ruoli.
for d in squizz schermi giochi prova catena fotten tombola accesso regia orologio audio mezzora avatar motore_prova motore_catena motore_fotten motore_tombola motore_secondo motore_orologio motore_suoni motore_mezzora medico medico-regia motore_medico donna motore_donna asta adatta; do q "$PG/postgres" -c "drop database if exists prova_$d" 2>/dev/null; done
q "$PG/postgres" -c 'create database prova_squizz'
q "$PG/postgres" -c 'drop role if exists anon' -c 'drop role if exists authenticated' -c 'drop role if exists service_role'
DB="$PG/prova_squizz"
q "$DB" -f prove/locale/finto-supabase.sql 2>/dev/null
for f in supabase/migrations/*.sql; do q "$DB" -f "$f"; done
for m in prova catena fotten tombola secondo orologio suoni mezzora medico donna; do
  q "$PG/postgres" -c "drop database if exists prova_motore_$m" -c "create database prova_motore_$m template prova_squizz"
  q "$PG/prova_motore_$m" -f "prove/locale/$m.sql" >/dev/null
done
echo 'ok   modalità test, anni, catena, tutorial, torneo di Fotten, tombola, regole del secondo giro, orologio di prova, comandi dei suoni, anni a tempo, medico, avatar da donna'
node prove/locale/medico-regole.mjs
q "$DB" -f prove/locale/squizz.sql >/dev/null
echo 'ok   motore dello Squizz'
q "$DB" -f prove/locale/giochi.sql >/dev/null
echo 'ok   motori di Ruota, asta e missioni'
q "$DB" -f prove/locale/finto-materiale.sql
if [ -n "${DIRETTA:-}" ]; then q "$DB" -f prove/locale/finta-diretta.sql; fi
export SEGRETO="$(head -c 32 /dev/urandom | base64)"
LLM_URL=http://127.0.0.1:3199 node_modules/.bin/vite preview --port 4173 --strictPort >/dev/null 2>&1 &
FERMA="$!"
trap 'kill $FERMA 2>/dev/null || true' EXIT
for _ in $(seq 60); do curl -s -o /dev/null localhost:4173 && break; sleep 0.5; done
# Le due prove vanno insieme, ognuna sulla sua copia del database.
porta=3111
declare -A prove
case "${1:-orologio}" in orologio|audio|mezzora|medico|medico-regia|donna|asta) [ -d node_modules/jsdom ] || npm install --no-save --no-package-lock jsdom@27.4.0 >/dev/null;; esac
# Quelle del medico rompono la diretta apposta: senza finta diretta non partono.
for prova in ${1:-schermi giochi prova catena fotten tombola accesso regia orologio audio mezzora donna asta ${DIRETTA:+medico medico-regia}}; do
  q "$PG/postgres" -c "drop database if exists prova_$prova" -c "create database prova_$prova template prova_squizz"
  if [ "$prova" = medico ]; then q "$PG/prova_medico" -f prove/locale/dieci.sql; fi
  PGRST_DB_URI="$PG/prova_$prova" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SEGRETO" PGRST_SERVER_PORT=$porta "$POSTGREST" >/dev/null 2>&1 &
  FERMA="$FERMA $!"
  (sleep 2; PORTA_API=$porta node "prove/locale/$prova.mjs" 2>&1 | sed "s/^/$prova: /") &
  prove[$prova]=$!
  porta=$((porta + 1))
done
male=0
for prova in "${!prove[@]}"; do wait "${prove[$prova]}" || male=1; done
exit $male
