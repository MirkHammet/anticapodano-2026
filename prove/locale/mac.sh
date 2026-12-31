#!/bin/bash
# Le prove di avvia.sh su un Mac, senza PostgreSQL, PostgREST o Docker: serve solo Node 22 (https://nodejs.org).
# Uso, dalla cartella del repository: prove/locale/mac.sh [tombola schermi giochi prova catena fotten accesso regia orologio audio mezzora medico medico-regia donna asta]
# Senza argomenti tutte, due per volta. La prima volta scarica anche il browser di prova.
# DIRETTA=si davanti al comando imita anche Realtime, come in avvia.sh. Non tocca il database vero. Alla fine: esito-prove.txt e le schermate in foto-prove/.
PLAYWRIGHT=1.66.1 PGLITE=0.6.4 JSDOM=27.4.0
cd "$(dirname "$0")/../.." || exit 1
command -v node >/dev/null || { echo 'Manca Node: si scarica da https://nodejs.org (versione 22 o dopo).'; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || { echo "Node è troppo vecchio ($(node -v)): serve la versione 22 o dopo."; exit 1; }
if curl -s -o /dev/null http://localhost:4173; then echo 'La porta 4173 è occupata: chiudi l'\''altra anteprima (npm run preview) e rilancia.'; exit 1; fi
ESITO="$PWD/esito-prove.txt"; export FOTO="$PWD/foto-prove" SEGRETO=solo-in-locale
mkdir -p "$FOTO"; : > "$ESITO"
di() { echo "$@" | tee -a "$ESITO"; }
passo() { local nome="$1"; shift; local fuori; if fuori=$("$@" 2>&1); then di "ok   $nome"; else di "FAIL $nome"; echo "$fuori" | tail -30 | tee -a "$ESITO"; return 1; fi; }
di "Prove del $(date '+%d/%m %H:%M'), versione $(git rev-parse --short HEAD), Node $(node -v)"
passo 'pacchetti' npm ci || exit 1
passo 'attrezzi di prova' npm install --no-save --no-package-lock "playwright@$PLAYWRIGHT" "@electric-sql/pglite@$PGLITE" "jsdom@$JSDOM" || exit 1
passo 'browser di prova' node_modules/.bin/playwright install chromium || exit 1
passo 'npm run check' npm run check || exit 1
passo 'npm run build' npm run build || exit 1
TMP="$(mktemp -d)"
trap 'kill $(cat "$TMP"/*.pid 2>/dev/null) 2>/dev/null; rm -rf "$TMP"' EXIT

for m in tombola prova catena fotten squizz giochi secondo orologio suoni mezzora medico donna; do node prove/locale/pglite.mjs motore $m > "$TMP/motore-$m" 2>&1 & done
# E lo Squizz di prima, col medico tolto dal database (strumenti/medico/togli.sql).
TOLTO=si node prove/locale/pglite.mjs motore squizz 2>&1 | sed 's/squizz/squizz, medico tolto/' > "$TMP/motore-tolto" & wait
cat "$TMP"/motore-* | tee -a "$ESITO"
passo 'regole del medico' node prove/locale/medico-regole.mjs

# Il modello delle prove è finto: mai quello vero che gira sul Mac.
LLM_URL=http://127.0.0.1:3199 node_modules/.bin/vite preview --port 4173 --strictPort >/dev/null 2>&1 & echo $! > "$TMP/pagine.pid"
# Una prova di schermi, sulla sua copia del database.
schermi() {
  local prova=$1 porta=$2 i DIRETTA=${DIRETTA:-} DIECI=
  case $prova in medico) DIRETTA=si DIECI=si;; medico-regia) DIRETTA=si;; esac
  export DIRETTA DIECI
  node prove/locale/pglite.mjs api $porta > "$TMP/api-$prova" 2>&1 & echo $! > "$TMP/api-$prova.pid"
  for i in $(seq 120); do grep -q '^pronta' "$TMP/api-$prova" && break; sleep 0.5; done
  if grep -q '^pronta' "$TMP/api-$prova"; then
    PORTA_API=$porta node "prove/locale/$prova.mjs" 2>&1 | sed "s/^/$prova: /" | tee -a "$ESITO"
    [ "${PIPESTATUS[0]}" = 0 ] || echo "$prova" >> "$TMP/cadute"
  else di "FAIL $prova: il database di prova non parte"; echo "$prova" >> "$TMP/cadute"; fi
  # Errori del database che gli schermi hanno ingoiato.
  sed '/^pronta/d' "$TMP/api-$prova" | sort | uniq -c | head -8 | sed "s/^/$prova, database: /" | tee -a "$ESITO"
  i=$(cat "$TMP/api-$prova.pid"); rm -f "$TMP/api-$prova.pid"; { kill "$i"; wait "$i"; } 2>/dev/null
}
fila() { local porta=$1 prova; shift; for prova in "$@"; do schermi "$prova" "$porta"; done; }
uno=() due=() n=0
for prova in ${@:-tombola schermi giochi prova catena fotten accesso regia orologio audio mezzora medico medico-regia donna asta}; do if [ $((n % 2)) = 0 ]; then uno+=("$prova"); else due+=("$prova"); fi; n=$((n + 1)); done
fila 3111 "${uno[@]}" & A=$!
if [ ${#due[@]} -gt 0 ]; then fila 3112 "${due[@]}" & B=$!; wait $B; fi
wait $A

if grep -q '^FAIL\|: FAIL' "$ESITO" || [ -s "$TMP/cadute" ]; then di "QUALCOSA È CADUTO: $(sort -u "$TMP/cadute" 2>/dev/null | paste -sd' ' -)"; male=1; else di 'TUTTO BENE'; male=0; fi
echo "Il resoconto è in $ESITO, le schermate in $FOTO"
exit $male
