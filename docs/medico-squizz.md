# Il medico dello Squizz

Per il Claude di Mirko: cosa è cambiato nella PR del 31/12, perché, come si installa stasera, come si usa, come si toglie.
Qui non c'è niente delle domande: il medico vede solo tempi e numeri.

## In breve

- **Il ritardo aveva una causa nel codice, ed è corretta.** Vale sempre, anche col medico spento.
- **Il medico** misura ogni domanda su ogni schermo, dice perché è in ritardo, accende da solo i rimedi sicuri e, quando non basta, prepara il messaggio per easy-ade.
- Il registro si accende e si spegne dalla regia (tablet o telefono) in qualsiasi momento, anche a domanda aperta. Un invitato può accenderlo solo per il suo telefono.
- Il modello sul Mac è un aiuto: spiega e propone. Senza modello il medico funziona lo stesso, con le regole.

## Installare, in quest'ordine

Serve l'ok di Mirko per pubblicare. Mai a Squizz in corso.

1. **Migrazione** `supabase/migrations/20261231120000_medico_squizz.sql`. Non cancella niente. Si ferma da sola se `private.squizz_crea()` o `private.squizz_avanza()` non sono più quelle che si aspetta: in quel caso non forzare, guarda cosa è cambiato.
2. **Pagine online**, come sempre.
3. **Sul Mac della TV**: aggiorna il repository, `npm ci`, `npm run build`, poi chiudi e riapri `npm run preview` e ricarica la pagina TV. Il ponte col modello sta in `vite.config.ts`, quindi senza riavvio non c'è.
4. **Telefoni e tablet**: ricaricare la pagina.

Se una parte arriva prima dell'altra non si rompe niente: le pagine nuove senza le tabelle non mostrano il medico, quelle vecchie ignorano le tabelle.

### Il modello sul Mac

Il ponte cerca da solo un servizio che parli la lingua di OpenAI (`/v1/chat/completions`), in quest'ordine:

- 11434: Ollama
- 1234: LM Studio (scheda Developer, Start server)
- 8080: llama.cpp o MLX
- 1337: Jan
- 8000: altri

Controllo, dal repository sul Mac: `node strumenti/medico/llm.mjs`. Dice quale modello ha trovato e in quanto risponde.
Per sceglierlo a mano: `LLM_URL=http://127.0.0.1:1234 LLM_MODELLO=nome npm run preview`.

- Va bene un modello piccolo: riceve una tabella e scrive tre frasi. Uno grande ruba memoria e scheda grafica alla TV.
- La pagina TV va aperta da `localhost`: dall'indirizzo di casa del Mac il ponte risponde 403, apposta, perché l'anteprima la vedono tutti i telefoni.
- Il modello parla solo quando non c'è un gioco in corso, oppure quando la regia tocca "Visita adesso". Se parte una domanda la richiesta si interrompe e si riprova alla pausa dopo.
- Riceve solo sigle (T1, T2...) e tempi: mai nomi, domande o risposte.

## Usarlo stasera

1. Regia, tasto della salute accanto all'ora, **Medico dello Squizz**, **Acceso**. Dal telefono di chi ha la regia: stesso nome, versione breve.
2. Si gioca. Dopo ogni domanda la TV fa la visita da sola; il referto si legge lì.
3. Con "Accende da solo i rimedi sicuri" (acceso in partenza) non c'è altro da fare. I rimedi accesi restano premuti: toccarli li toglie.
4. Se compare **Copia il messaggio per easy-ade**, si incolla su Discord così com'è.
5. **Spento** quando non serve più. I rimedi restano finché non si tolgono.

Un invitato con le domande in ritardo: Start, **Domande in ritardo?**.

Quanto pesa acceso: una scrittura per telefono e per domanda, tra 0,7 e 2,2 secondi dopo la fine della domanda. Le righe non passano dalla diretta. Spento: nessuna scrittura.

## Cosa non andava

Vale per tutti i giochi con tanti telefoni, ma si vedeva nello Squizz.

- **I telefoni aspettavano solo la diretta.** La TV apre la domanda e se la legge da sé; i telefoni la ricevevano da Realtime e, se tardava, andavano a leggerla solo dopo 2,5-4,5 secondi. Si può rispondere dopo 2,5: chi era in ritardo perdeva sempre tempo.
- **Una lettura buona veniva buttata** se nel frattempo arrivava un altro messaggio. In tre capita ogni tanto; in dieci, con le risposte degli altri che arrivano di continuo, quasi sempre.
- **Un messaggio vecchio poteva riportare indietro la domanda**, arrivando dopo una lettura più fresca.

Ora in `src/moduli/squizz/motore.ts`:

- il **paracadute**: se la domanda doveva aprirsi o chiudersi e la diretta tace, il telefono va a leggere dopo 1-1,5 secondi, al massimo due volte per scadenza;
- `avanti()` tiene la domanda più avanti tra quella che c'è e quella che arriva: niente si butta e niente torna indietro.

Misure in locale, TV e 10 telefoni finti (jsdom, database PGlite), con ogni messaggio della diretta in ritardo di 6 secondi. È il tempo tra quando la domanda si vede in TV e quando la vede il telefono più lento:

- prima: 4,4 secondi (il più veloce 2,6), cioè tutti dopo il via alle risposte;
- adesso: da 1,4 a 1,6 secondi, cioè tutti prima;
- con la diretta sana: circa 60 ms, come prima.

## Cause e rimedi

Le regole stanno in `src/moduli/squizz/medico.ts` (`analizza()`), le soglie in `SOGLIE`: sono conti, senza rete e senza schermo. Una domanda è in ritardo se si vede più di 1,5 secondi dopo l'apertura, o dopo il via. Una causa conta se capita in almeno due domande e in una su cinque, tra le ultime dieci.

- **server**: lento anche per la TV. Rimedio: più tempo per leggere. Messaggio per easy-ade.
- **tv**: apre le domande tardi. Consiglio: ricaricare la pagina TV. Messaggio se la pagina si blocca.
- **diretta**: la rete va, gli avvisi no. Rimedi: rilettura fitta e, a chi non riceve proprio niente, diretta riaperta. Messaggio se la rilettura fitta era già accesa e non basta.
- **rete**: letture lente o perse. Consiglio: passare dal Wi-Fi ai dati o il contrario. Se sono tanti, più tempo per leggere.
- **telefono**: la domanda arriva, lo schermo è fermo. Rimedio: schermi leggeri, solo a lui.
- **nascosto**: schermo spento o altra app. Non è un ritardo.
- **ignoto**: niente risulta lento. Messaggio per easy-ade.

I rimedi non cambiano punti né regole, e si tolgono tutti:

- `fitto`: il telefono rilegge ogni 1,5 secondi invece di 3-15, solo finché ha lo Squizz davanti;
- `ricollega`: chiude e riapre la diretta, una volta;
- `leggero`: niente animazioni, solo sui telefoni (classe `leggero`, `src/comune/tema.css`);
- `lettura`: da 2,5 fino a 4,5 secondi per leggere la domanda, uguali per tutti (`squizz_stato.lettura_s`).

Il modello può proporre un rimedio che le regole non hanno visto, ma si accende solo se i numeri lo giustificano (`ammesso()`).

## Dove sta

- `src/moduli/squizz/sonda.ts`: prende i tempi di ogni domanda.
- `src/comune/diagnosi.ts`: interruttore, rimedi attivi, invio del registro, errori di pagina (ripuliti dai testi citati).
- `src/moduli/squizz/medico.ts`: cause, rimedi, messaggio per easy-ade, domanda al modello.
- `src/moduli/squizz/visita.ts`: una visita dall'inizio alla fine.
- `src/tv/medico.ts`: visite dopo ogni domanda e modello. `strumenti/medico/llm.mjs`: il ponte.
- `src/regia/Medico.tsx`: pagina in Salute e versione breve. `src/ospiti/Ritardi.tsx`: voce del menu Start.
- Database: `diagnosi_stato` (interruttore e rimedi), `private.diagnosi_righe` (registro, ultime 20.000 righe), `diagnosi_referti` (ultimi 200, li legge solo la regia). Funzioni `diagnosi_scrivi`, `diagnosi_io`, `diagnosi_regia`, `diagnosi_vedi`, `diagnosi_referto`.
- Orari sempre veri (`public.ora()`), anche con l'orologio di prova. La modalità test non svuota il registro: `diagnosi_regia('pulisci')`.

## Provarlo

- `prove/locale/mac.sh medico medico-regia regia`: dieci telefoni con la diretta in ritardo, comandi in regia con un modello finto, impaginazione alle due misure del tablet.
- Regole da sole, pochi secondi: `node prove/locale/medico-regole.mjs`.
- Sul posto, in modalità test: accendi il registro, gioca due domande, tocca "Visita adesso". Deve dire "Tutto a posto" coi tempi.

**Da guardare dove un browser parte.** Sul computer di easy-ade nessun browser si avvia: la pagina del medico è stata provata nei comandi (jsdom) ma nessuno l'ha ancora vista. Prima di stasera lancia `prove/locale/mac.sh regia` e guarda le schermate `regia-medico-*` in `foto-prove/`. Non sono mai stati provati nemmeno il database vero, la diretta vera di Supabase, un modello vero e telefoni veri.

## Spegnerlo o toglierlo

- **Spegnere**: "Spento" in regia. Per togliere anche i rimedi si toccano uno a uno, o `select diagnosi_regia('togli', '{}')` dalla sessione della regia.
- **Togliere dal database**: `strumenti/medico/togli.sql`, non a domanda aperta. È il contrario esatto della migrazione, provato: funzioni, colonne, permessi e pubblicazione tornano identici a prima. Poi si toglie la riga `20261231120000` dall'elenco delle migrazioni applicate, se no non si potrà rimettere.
- Le pagine possono restare: senza tabelle il medico sparisce, e la correzione dei ritardi rimane.
- **Togliere tutto**: annullare il commit della PR. Tornano anche i ritardi di prima.

## Dopo la festa, se serve ancora

- La diretta ascolta ogni cambio di tutte le tabelle, e Supabase controlla i permessi di ogni cambio per ogni telefono. Con tante persone conviene mandare la domanda nuova con un messaggio broadcast, che salta quel controllo. Non fatto stasera: è un cambio grosso, da provare con calma.
