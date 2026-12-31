# Anticapodano 2026: regole per chi lavora su questo repository

App per una festa privata del 31 dicembre 2026, tema anni '90. Testi in italiano, tono scanzonato.
Priorità: **modularità e flessibilità**. Nessuno sa dove andrà la serata.

## Regole fisse

- Il repository è PUBBLICO: niente MP3, foto, dati degli invitati, codici d'invito, password, domande o risposte.
- Mirko gioca e tiene la regia: la regia non mostra mai domande in arrivo, risposte, prezzi o titoli. Niente contenuti
  dello Squizz nemmeno in commit, messaggi o nomi di file.
- Supabase: progetto `zusyxuhszfxjoxpdjpdp`. Quello dell'Antinatale non si tocca.
- Ogni tabella ha RLS e `grant` espliciti ad `authenticated`, mai ad `anon`. Funzioni privilegiate nello schema
  `private`, con `search_path = ''`. Helper: `private.e_membro()`, `private.e_staff()`.
- Pubblicare online richiede l'ok di Mirko.

## Com'è fatta

Tre pagine: `index.html` (telefoni), `regia.html` (tablet), `tv.html` (Mac collegato alla TV).

- `public.serata`, riga unica: `modulo` in onda, mezzanotte, promemoria, annuncio. Si legge con `useSerata()`.
- `serata.anno`: anno che si sta ripercorrendo. Lo sceglie la regia; lo leggono blocco degli anni, Squizz e musica.
- `musica` in `src/moduli/elenco.ts`: `sottofondo` o `muta`. Chi comanda Spotify segue questo campo e `serata.anno`; la soundtrack no, suona anche nello Squizz tra una domanda musicale e l'altra.
- Spotify: lo comanda solo la pagina TV (`src/tv/musica.ts`), collegata a un solo account; la regia scrive in `musica_stato` e
  legge `musica_tv`. Agisce solo ai cambi, così chi usa l'app di Spotify ha la precedenza. Mai Spotify dentro un gioco.
- Suoni della TV (`src/tv/audio.ts`): soundtrack di ogni modulo ed effetti, musiche originali. `musica_stato.modo` = `auto` (Spotify), `ferma`, `soundtrack`; `volume` è del sottofondo, `generale` di tutto ciò che esce dalla TV (Spotify, suoni, estratti, Fotten), `effetti` accende gli effetti.
  Nel repository ci sono i MIDI (`src/tv/suoni/midi/`) e un banco ridotto di FluidR3_GM (`strumenti.sf3`, licenze in `public/licenze-suoni.txt`): li suona `operaio.ts` con FluidSynth, la stessa ricetta degli estratti dello Squizz. Mai file audio già fatti.
  Musiche in `strumenti/suoni/brani.mjs` (nome = id del modulo), effetti in `effetti.mjs`; dopo una modifica si rilancia `strumenti/suoni/componi.mjs`, che rifà MIDI, banco e `catalogo.json` coi volumi. I MIDI non si cambiano a mano.
  Un gioco chiede un suono con `effetto()` o `useEffetto()` di `src/comune/suono.ts`: sui telefoni e in regia non fanno niente. Chi ha un audio suo chiama `silenzio('tutto')` finché dura: con un estratto dello Squizz o un incontro di Fotten non suona altro.
- I profili veri sono in `public.profili`: Fotten e gli altri usano `profili.id`, senza anagrafi parallele.
- `public.punti`: unico registro dei punti, col nome del modulo in `gioco`. Usa `riferimento` per non assegnare due volte.
- `public.lire`: le lire NON seguono i punti (Mirko, 30/12), ogni gioco scrive le sue con `riferimento` e `motivo` leggibile. Vanno rifatte con la stessa funzione dei punti, così annulli e
  correzioni le riportano a posto. `private.conti_rifai()` rifà da capo punti e lire di tutto ciò che è registrato. `src/comune/lire.ts` dice da dove vengono (telefono "Le mie lire", regia Punti).
- Niente aiuti a chi è ultimo.
- Classifica in TV (`src/moduli/classifica/`): pagine a rotazione. `statistiche.ts` ricava tutto dai dati dei giochi; un gioco nuovo aggiunge una voce a `PAGINE`.
- Letture: un solo canale Realtime per pagina (`src/comune/collegamento.ts`). I dati si dichiarano con `creaFonte()` fuori dai componenti e si usano con `useFonte()`:
  una lettura per pagina, ogni 60 s con la diretta viva, fitta solo se cade. Mai `setInterval` o canali propri: il 28/12 e il 31/12 troppe letture bloccavano il database a tutti. `richieste.ts` chiude davvero quelle lente e ne lascia aperte poche per pagina.
  Nella pubblicazione `supabase_realtime` solo ciò che serve subito: ogni tabella in più pesa di continuo, e mai le tabelle coi battiti (`tv_stato`, `musica_tv`).
- Catena dell'anno: tabella `scaletta`, `src/comune/scaletta.ts`, `src/regia/Scaletta.tsx`. `private.scaletta_finito()` dice quando un'attività è finita, la TV spinge
  `scaletta_avanza()`. Se la regia manda in onda altro si ferma e si riprende. Un gioco che finisce da solo va aggiunto lì.
- `public.tv_stato`: la TV conferma cosa mostra, la regia lo vede.
- L'ora è sempre quella della festa: `adesso()` e `useAdesso()` negli schermi, `private.adesso()` nel database (funzioni e valori predefiniti delle colonne), mai `Date.now()` o `clock_timestamp()`: in modalità test può essere simulata.
- Promemoria della mezzanotte (`src/tv/promemoria.ts`): mai sopra una domanda. Con lo Squizz in onda la TV chiede il posto a `squizz_promemoria()`, che fa slittare la domanda dopo.
- L'ultimo minuto (`inFinale()`) prende da solo tutti gli schermi, fino a tre minuti dopo la mezzanotte. Intanto `private.in_finale()` (stessi tempi) tiene ferma la catena e non apre domande, nemmeno quelle che non farebbero in tempo a finire prima.
- Comandi della catena: `avanti` porta con sé il passo e l'anno che si stavano guardando, `via` e `riprendi` non fanno niente se quell'anno sta già andando. Un comando nuovo che manda avanti qualcosa fa lo stesso, o un doppio tocco salta un pezzo.
- Lo schema `bozze`, non esposto, contiene il materiale segreto dei giochi prima dell'uso.

## Modifiche fatte fuori dalla chat di Claude

Quando il lavoro non parte dal Claude di Mirko, chi lo fa lascia una nota in `docs/modifiche/` (richiesta, cosa è cambiato, cosa è provato e cosa no). Vanno lette prima di toccare le stesse parti.

## Grafica

- L'app ha i suoi colori anche col telefono in tema scuro: ogni pagina HTML ha `<meta name="color-scheme" content="only light">`. Niente `prefers-color-scheme` né colori di sistema. Limiti (Samsung Internet): `docs/tema-scuro.md`.
- `src/comune/win98/`: kit Windows 98 (`Finestra`, `Icona`, `Blocchi`, `Led`, `Avviso`, classi `w98-*`) dentro un contenitore `w98`. Misure in pixel dell'epoca, 1 = 2px; caratteri a multipli di 11.
  La X di `Finestra`: sul telefono riporta al Desktop (contesto `Uscita`), nei riquadri a comparsa li chiude (`chiudi={funzione}`), con `chiudi={false}` non si vede. In regia e in TV è solo disegno.
  Icone e skin sono disegnate da noi. Mai loghi o personaggi veri, mai immagini dei gacha o facce nel repository.
- `src/comune/televideo/Teletext.tsx`: pagine a griglia (`T` testo, `Fondo`, `Quadretti`, `Cifre`), 40x25 in TV con `PaginaTv`. I nomi si tagliano con `entro()`.
- `src/comune/radio/Radio.tsx`: radio militare delle missioni (`Radio`, `Contatto`, `Ritratto`, `Frequenza`). Il ritratto è l'avatar tinto di verde. Sul telefono ce n'è uno solo, quello di chi legge: il Comando non ha faccia.
- `src/comune/ps1/`: videogiochi PS1 (`Cromo`, `Riquadro`, `Tacche`, `SchermoPs1` per la TV, `ps1-telefono`). `scene/` = scene rese da noi, senza scritte né persone vere.
- Annunci (`src/tv/Annuncio.tsx`): a tutto schermo, solo una riga in basso durante i giochi.
- Mezzanotte: `src/tv/Finale.tsx` e `src/ospiti/Finale.tsx`. I bicchieri pieni passano solo dalla diretta (`bicchieri.ts`), senza tabelle.
- TV: ogni schermo si disegna su `<Palco>` (1280x720, ingrandito da solo). `Schermo98` = scrivania con barra. Ogni modulo disegna da sé tutto lo schermo.
- Telefono: finestra, poi barra con Start, gioco in onda, punti e lire. Le voci di Start e casa stanno in `useVoci()`.
- `useSchermoSveglio()` (`src/comune/schermoSveglio.ts`) tiene acceso lo schermo di telefoni, regia, mini regia e TV.
- Le schermate devono stare in 360x560 senza nascondere risposte o tasti: prima spariscono gli abbellimenti. Nello Squizz ci pensa `Adatta` (`Ospite.tsx`): misura e stringe a gradi (`data-stretto`).

## Un anno ogni mezz'ora

- `serata.anni_da` = quando è ora del 1989, poi un anno ogni 30 minuti; `serata.anni_a_tempo` lo spegne. Le due formule, `private.anno_scatta()` e `scattoAnno()` (`src/comune/anniATempo.ts`), vanno tenute uguali.
- L'anno non cambia mai da solo. Coda = anni scattati e non in `anni_confermati`; `anno_regia('conferma')` accetta solo il primo e fa partire la sua catena, `'fatto'` toglie o rimette. Un anno messo in onda per altra via si segna da solo (trigger `anno_in_onda`), ma solo da mezz'ora prima della partenza: i preparativi non contano.
- Avviso in TV: `useAvvisoAnno()`, una volta per scatto. Un gioco nuovo che non va coperto lo dice con `useDiceInGioco()` (`src/tv/occupata.ts`), non con un controllo dentro l'avviso.
- Ogni schermata della TV mostra l'anno in corso, nel suo stile, con la classe `tv-anno`: gli schermi comuni (`PaginaTv`, `Schermo98`, `SchermoPs1`) lo fanno già, uno fatto a mano lo aggiunge e finisce in `mezzora.mjs`.

## Modalità test (`serata.prova`)

- `prova_regia('accendi' | 'azzera' | 'spegni')`, dalla scheda Serata. All'accensione i risultati della festa vanno in `private.festa_salvata`, allo spegnimento tornano.
- Il materiale finto sta in `bozze_test`, stesse tabelle di `bozze`. Le funzioni leggono SEMPRE le viste di `materiale`, mai `bozze` direttamente. Eccezione voluta: `bozze.anni_schede`, vere anche in test.
- Un gioco nuovo aggiunge le sue tabelle di risultati a `private.tabelle_serata()` (padri prima dei figli) e riporta a zero il suo stato quando cambia `prova`.
- Orologio di prova: `orologio_regia('imposta' | 'salta' | 'vera')`, scheda che si apre toccando l'ora in regia (`src/regia/Orologio.tsx`), solo in modalità test. Tiene solo lo scarto dall'ora vera, `serata.ora_scarto_ms`; fuori dal test un vincolo lo vuole a zero.
  Un salto sposta della stessa misura tutti gli orari già scritti (`private.orologio_sposta()`, ogni colonna `timestamptz` di `public` e `private`), così i giochi in corso non se ne accorgono e cambia solo la distanza dalla mezzanotte. Restano all'ora vera le tabelle di `private.tabelle_ora_vera()`: una tabella nuova che non c'entra con la serata va aggiunta lì.
  Ciò che parte a una certa distanza dalla mezzanotte sta in `eventiATempo()` (`src/comune/finale.ts`): da lì nascono le scorciatoie.
- Tempi e regole impostati in regia restano; mezzanotte e anno tornano com'erano. Al cambio ogni schermo riparte da zero (`ProviderSerata`).

## Anno in TV (`src/moduli/anni/`)

- Anni: dal 1989 (anno zero) al 2000, pagine in `bozze.anni_schede` (`ordine` 0 = apertura, poi quante se ne vuole), `anni_stato` dice quale. La TV va avanti da sola. `stileAnno()` alterna Televideo, enciclopedia Windows 98 e videogioco: solo stili già usati altrove.
  Il 1989 fa eccezione: avventura grafica anni '90 (`avventura/`, omaggio senza personaggi né loghi veri), scene 320x124 senza perdita ingrandite 4 volte, le prime 34 righe libere per il testo.
- Lo scontro tra icone è stato tolto (Mirko, 29/12): le sue tabelle restano nel database, ma nessuno le usa più.

## Squizz (`src/moduli/squizz/`)

- `motore.ts` è tutta la logica dei client; `Ospite`, `Tv`, `Regia` e `squizz.css` sono solo aspetto.
- La domanda si chiude da sola quando ha risposto chiunque abbia il telefono collegato (`presenze`, ultimi 90 s).
- A domanda chiusa `Ordine.tsx` mette tutti in fila (giusti dal più veloce, sbagliati, senza risposta; nei prezzi per distanza), in TV e sui telefoni; in TV le facce arrivano sulle risposte scelte. Dieci persone devono starci senza scorrere.
- Il server fa i conti: `squizz_avanza()` guarda l'ora e apre o chiude le domande. La chiama la TV; se tace, i telefoni.
- Un telefono non aspetta mai solo la diretta: se la domanda doveva aprirsi e il messaggio tace, va a leggerla dopo 1-1,5 secondi (il paracadute in `useSquizz()`, al massimo due volte per scadenza). Letture e messaggi passano tutti da `avanti()`: vale la domanda più avanti, niente si butta e niente torna indietro.
- Tra l'apertura e il via alle risposte passano `squizz_stato.lettura_s` secondi: 2,5, fino a 4,5 se li allunga il medico. Mai scrivere 2,5 a mano.
- Una domanda = una riga di `squizz_round`, soluzione ed esiti compresi, scritti solo alla chiusura. Niente ricariche.
- `usata`: riga del materiale in `bozze`. Se manca il brano (o la TV non ha la cartella) si usa una riserva, posizioni 26-30.
- Punti dentro l'anno: 6 a chi indovina, bonus 4/3/2/1 ai più veloci, o ai più vicini nei prezzi. In `punti` entra solo il piazzamento
  dell'anno (10, 8, 6, 5, 4, 3, 2, poi 1), 2 al migliore di ogni categoria (`ogay`, `musica`, `cultura`) e 1 a ogni prezzo esatto, rifatti da `private.squizz_punti_anno()` a ogni chiusura o annullo. 1989 senza punti: dà solo le lire al più veloce e al prezzo esatto.
  Lire: 1.000 al più veloce tra i giusti, 15.000 al prezzo esatto, 20.000 a chi vince l'anno (`private.squizz_lire_anno()`).
- Fuori serie: `squizz_regia('scelte', {anno, quanti, categorie})`, categorie tra `cultura`, `prezzi`, `hit`, `cartoni`, `videogiochi`, `colonne`, `citazioni`. Con un anno
  pesca da quello, prima le riserve, posizioni dalla 61, e vale per la sua classifica; anno 0 pesca da tutti (`anno_vero`) senza toccare gli anni da giocare.
  Cartoni: `bozze.squizz_cartoni`, tipo di domanda `cartone` (musica più quattro titoli). Per anno in ordine di fama, 1989 compreso; lo stesso `file` non esce due volte.
  Film: `bozze.squizz_colonne` (tipo `colonna`, un estratto) e `bozze.squizz_citazioni` (tipo `citazione`, una battuta fino a 180 caratteri, senza virgolette e senza bisogno degli estratti), più quattro titoli. Come i cartoni; lo stesso `file` o la stessa battuta non escono due volte. Dopo ogni caricamento `squizz_doppioni()` dice quali righe ripetono una risposta già usata altrove, senza mostrarla: si riscrivono o si tolgono con `squizz_risposte`.
  Cosa resta lo dice `private.squizz_magazzino`; `squizz_scorte()` ne dà solo i numeri. I videogiochi non danno mai punti.
- Regola di Mirko sulle domande musicali vere (brani, sigle, videogiochi): ogni risposta, giusta o sbagliata, compare una volta sola in tutto il materiale, se no si indovina per esclusione. Si riscrivono con `squizz_risposte`.
- I videogiochi valgono per il loro anno, come le altre categorie, e non danno punti.
- Immagini dei prezzi: `bozze.houston_prezzi.immagine` (PNG in base64, meno di 6000 caratteri) finisce in `squizz_immagini`, letta una volta sola.
- Esito dei prezzi in TV: `Contanti` paga la cifra esatta con banconote e monete (`lire/`, pixel disegnati da noi, 1 = 2px). Le 500.000 solo dal 1997.
- Annullo: `squizz_regia('annulla' | 'ripristina', {anno, posizione})` vale per ogni domanda già uscita; toglie o rifà punti e lire.
- Risposte: il telefono manda l'ora del tocco e ritenta finché la domanda è aperta e un poco oltre; il server la accetta con una tolleranza limitata. Sul telefono si legge sempre se è registrata, in viaggio o arrivata tardi.
- La TV carica in anticipo il brano della domanda dopo. Prezzo esatto: `Esatto.tsx` festeggia in TV e sul telefono.
  In TV il festeggiamento sta solo sulla colonna dell'oggetto (`.sq-prezzato`): la classifica della domanda non va mai coperta, ognuno ci controlla com'è andata (Mirko, 31/12).
- Prezzi: chi ha `posizione` in `houston_prezzi` ha la precedenza; la domanda coperta diventa riserva.
- Brani di scorta alle posizioni 31-60: `squizz_regia('altri_brani', {anno, quanti})`; colonne sonore senza punti: `squizz_regia('videogiochi', {quanti})`, anno 1; `squizz_stato.extra` conta le domande fuori serie rimaste.
- Gli estratti restano sul Mac: con `npm run preview` la TV li trova da sola in `../squizz-mp3/estratti` (`vite.config.ts`), online si sceglie la cartella.

## Medico dello Squizz

Perché una domanda arriva in ritardo, e cosa fare. Guida completa, con installazione e come si toglie: `docs/medico-squizz.md`.
- Registro fine (`diagnosi_stato.acceso`): spento non scrive niente. Si accende e si spegne solo da Salute o mini regia, anche a domanda aperta: agli invitati non si dà nessun comando. Lo scrive `src/moduli/squizz/sonda.ts`, solo tempi e numeri: mai testo, opzioni o risposte.
- Decidono le regole di `src/moduli/squizz/medico.ts` (`analizza()`, soglie in `SOGLIE`). Il modello sul Mac (`strumenti/medico/llm.mjs`, ponte in `vite.config.ts`) spiega e propone; un suo rimedio si accende solo se passa da `ammesso()`. Senza modello funziona tutto lo stesso.
- Il modello gira sul Mac della TV: parla solo quando non c'è un gioco in corso, o se lo chiede la regia.
- Un rimedio nuovo non cambia punti né regole, si può togliere, e sta in `diagnosi_stato.rimedi`: lo leggono gli schermi con `rimedioDi()`.
- Ciò che esce di casa (modello, messaggio per easy-ade) porta sigle, T1 e T2, mai nomi.

## Ruota del Bucio de culo, asta, missioni (`src/moduli/rota|asta|missioni/`)

- In ogni cartella `motore.ts` è la logica, gli altri file sono aspetto. `useDiretta()` tiene aggiornati i dati.
- Ruota: decide tutto `private.rota_lancia()`, spicchi in `rota_spicchi`, tutti con la stessa probabilità. Gli schermi svelano l'esito solo dopo `fermo_il`.
  Un giro dura 10 secondi (scelto da Mirko), gli ultimi 5,7 in frenata lenta (`CODA_MS` in `Ruota.tsx`; se cambia, cambia anche il valore predefinito di `rota_giri.fermo_il`). Ogni giro parte solo tirando la leva.
  Si gira finché esce un gadget o si lascia (`rota_lascia()`). Il turno si può dare a chiunque: oltre `rota_stato.max_premi` gacha a testa (2) lo spicchio del gacha vale `niente`, e lo si dice; `senza_limite` toglie il massimo. Ruota libera: stessi premi e stesso massimo, nessuna attesa tra un giro e l'altro. Quando una serie di gadget finisce,
  `private.rota_aggiorna()` toglie il suo spicchio e un `gruppo` degli altri, così la distribuzione resta uguale. Un gadget dà una pallina della sua `serie`.
- Penitenze in archivio (`rota_penitenze`): per rimetterle basta aggiungere spicchi di tipo `penitenza`.
- Nomi dei gadget, delle serie e penitenze stanno solo nel database.
- Asta: ogni offerta fa ripartire `scade_il`; chiude `asta_avanza()`, chiamata dalla TV o dai telefoni. Lire: vista `portafogli`.
  Rilancio minimo in `asta_stato.passo` (500 lire), prima offerta in `asta_stato.base`: il telefono legge entrambi, non riscriverli nel codice.
  Offerte pronte (un tocco le spedisce) in `asta_stato.preset`: +500, 1.000, 2.000, 5.000, 10.000, 50.000; senza offerte la prima è `base`. La cifra libera parte dal rilancio minimo, i tasti di `CALIBRA` (`motore.ts`) la alzano senza spedirla:
  alzata coi tasti riparte dal nuovo minimo solo se la superano, scritta a mano resta com'è. Prova: `prove/locale/mac.sh asta`.
- Missioni: RLS dà a ognuno la sua, quella di cui è testimone e quelle svelate. La regia usa `missioni_elenco()`, senza testi.
  I punti si rifanno da capo con `private.missioni_punti()`; ogni decisione è in `missioni_decisioni` e si annulla.
- Missioni, regole votate da Mirko: due sgamate a testa in tutto, giuste comprese; nessun orario di chiusura; un cambio gratis, poi cambi e missioni extra
  si pagano in `lire` (`missioni_paga()`, riferimenti `cambio:` e `missione:`) e raddoppiano ogni volta.
- Le missioni con `vista_da_mirko` toccano solo a chi ha lo slug in `impostazioni.lettore_missioni` (se manca, `mirko`).

## Fotten (`src/moduli/fotten/`)

- Torneo col picchiaduro di Zan. Il gioco resta suo, in un altro repository privato: qui mai il suo codice, la sua grafica, il suo indirizzo o il documento coi messaggi.
- L'app tiene persone, calendario, classifica e punti (`fotten_incontri`, `fotten_stato`). `private.fotten_calendario()` completa gli incontri che mancano a ognuno: rifarlo tiene i risultati.
- `fotten_stato.fase`: `tabellone` (schermo dell'app, Spotify) o `gioco` (schermo e audio di Fotten). `useSuona()` lo dice a musica, avvisi e gacha. Si parte quando hanno risposto in due, o con "Via".
- `Gioco.tsx` è il riquadro col gioco: sempre acceso mentre il modulo è in onda, sotto il tabellone. Il mouse non ci entra (`pointer-events: none`), se no il cursore torna visibile. Parla solo a messaggi; `ponte.ts` tiene ciò che dice e mette i risultati in coda sul Mac prima di confermarli.
- Tra un incontro e l'altro la TV alterna tabellone e VS (`Versus.tsx`): 15 s di tabellone ogni 45, tempi in `GIRO_MS` e `TABELLONE_MS`; appena uno risponde resta la VS. Mentre si combatte non è montata.
- Senza indirizzo (`fotten_regia('indirizzo')`, scheda Fotten, Impostazioni) o se il gioco tace, il torneo va avanti coi risultati scritti dalla regia.
- Si gioca col controller vero: "Sono pronto" è il tasto grande. Il telefono come controller, con la pagina del gioco dentro l'app girata di lato, è una beta. `profili.sigla` è il nome corto sulle barre.
- Punti approvati da Mirko: 5 a vittoria 2-0, 4 a vittoria 2-1, 2 a pareggio, 0 a sconfitta, 10 a chi vince il torneo; ogni 2-0 vale anche 10.000 lire. Solo nel torneo. Li rifà da capo `private.fotten_punti()`. Il risultato scritto a mano chiede se è 2-0 o 2-1.
- Gacha: uno a testa alla prima vittoria nel torneo, da solo (se il risultato si annulla, quello ancora chiuso sparisce), più quello a chi vince il torneo, dalla regia.

## Tombola segreta (`src/moduli/tombola/`)

- Sul telefono si segnala toccando una casella scoperta della propria cartella, con conferma; una coperta apre "È successo qualcosa?", che elenca solo gli eventi coperti (`tombola_coperti()`, Mirko 31/12).
- Va avanti da sola tutta la sera, come le missioni: in onda servono solo consegna e recap. Cartella da 15 eventi, tre file da cinque.
- Il segreto lo tiene il server: di una casella coperta non ancora chiamata `tombola_vedi()` dice solo che c'è. Cartelle ed eventi stanno in `private`: nessuno legge quelle degli altri, nemmeno la regia.
- Eventi in `bozze.tombola_voci` (`posizione`, `testo` fino a 40 caratteri, meglio 36, `provocabile`), caricati con `bozze_carica`. Coperte le caselle `provocabile`: chi è alla festa potrebbe farle succedere apposta.
  Entrano in gioco 40 eventi a caso, con la stessa parte di coperte per tutti. L'elenco comune, `tombola_elenco()`, non dice chi ha cosa né quali sono coperti.
- Regole di Mirko: segnalano tutti, conferma solo la regia (anche dalla mini regia). Un premio va al primo che ci arriva, a pari chiamata a tutti.
  La tombola non dà punti, solo lire e gacha (Mirko, 30/12).
  Tombola solo a cartella piena, mai a tavolino; chi arriva dopo il primo a un premio qualsiasi prende la consolazione: metà delle lire impostate, una volta per livello. Un gacha a cartella, al suo primo terno, anche se il premio è già andato.
- In `tombola_premi` `primo` falso = arrivato dopo, con la consolazione (e al terno il gacha).
- `private.tombola_conti()` rifà da capo premi, lire e gacha non consegnati a ogni chiamata, annullo o cambio di regole. Mai scriverli a mano.
- Chi arriva tardi riceve la sua da `tombola_azione('avanza')`, con le chiamate già segnate, e vince solo da lì in poi.
- Non si chiude da sola: va avanti anche dopo la mezzanotte, finché la regia non la chiude.
- In TV `Sopra.tsx` mostra ogni evento 8 secondi, poi chi ha vinto. Aspetta `useOccupata()`, promemoria, annunci, missioni svelate e gacha, e dopo uno Squizz lascia libera la classifica dell'anno (`useAppenaFinito()`, 30 secondi).
  Un evento scade dopo 15 minuti d'attesa, un premio mai. Le consolazioni non si annunciano; il gacha al terno di chi arriva dopo è una riga nell'annuncio dell'evento.

## Gadget (`src/moduli/gadget/`)

- Ogni vincita entra in coda: `palline.consegnata_il` vuota finché la regia non fa `gacha_regia('consegna', {ids})`. La consegna automatica si accende gioco per gioco
  (regia, Gacha, Impostazioni; `subito`): all'inizio solo la Ruota. Lo avvisa solo la regia: in TV niente avvisi fissi. I regali a mano nascono consegnati. `useGadget()` separa `coda` e `palline`.
- Prima la TV, poi il telefono: `palline.vista_il` la scrive la TV (`pallina_vista()`) quando ha mostrato il pezzo, e solo allora il telefono lo svela. Se la TV tace il telefono aspetta al massimo `ASPETTA_TV_MS`.
- Cambio d'anno: un gacha a chi è primo in classifica in quel momento, una volta per anno, al massimo tre a testa, a pari punti si sorteggia (`CambioAnno.tsx` in TV). Il 2000 si dà alla cerimonia.
- Cerimonia finale (`cerimonia`): un tasto solo della regia, con conferma, dopo mezzanotte. Non parte mai da sola: la regia riceve un promemoria (`RicordaCerimonia`). Gli avanzi vanno all'asta, mai distribuiti da soli.
- Regalo: `scambio('regala')` dall'album, con conferma. Non torna indietro.
- Come un distributore a palline: `gadget` ha le copie per modello (`copie`, `copie_oro`), `palline` una riga per ogni vincita. Regola di Mirko:
  l'estrazione è solo caso, senza limiti a testa né controlli sui doppioni. L'urna si riempie nella migrazione del secondo giro.
- Il pezzo si pesca all'apertura (`pallina_apri()`) da `private.urna`, una riga per copia rimasta. Ogni pallina chiusa prenota un pezzo.
- Un gioco nuovo premia con `private.pallina_dai(chi, gioco, motivo, riferimento)`: lo stesso riferimento vale una volta sola.
- A schermo si dice sempre "gacha", mai pallina o gadget; la versione oro si chiama "foil", mai "foil oro". Nome, immagine e foil si vedono solo ad apertura finita, in TV e sul telefono. Il gacha chiuso ha sotto il colore della serie (`gadget_serie.colore`), foil compresi; un foil esce subito oro (scelto da Mirko). Le copie sono fisse, la regia non le cambia.
- Pezzi vinti all'Antinatale: `antinatale_gacha` (chi, cosa), che diventano righe di `palline` con gioco `antinatale` quando la persona si iscrive o la regia la collega.
  Stanno negli album e si scambiano, ma non contano nell'urna né nelle statistiche. Immagini dei modelli in `gadget_immagini`, mai nel repository.
- In TV l'apertura (`Uscita.tsx`) prende sempre tutto lo schermo: macchina, gacha chiuso, pezzo. Per l'asta parte alla consegna. Se `useOccupata()` (domanda, lotto, ruota che gira, pagine di un anno, tutorial) aspetta fino a 15 minuti.
- In TV il pezzo si mostra con `Pezzo.tsx`: modello 3D che gira (three, `scena3d.js`), immagine se manca. I modelli stanno in `gadget_modelli`, mai nel repository, e li carica la regia con `gacha_modello()`.
  `useModello(id)` chiamato prima lo scarica in anticipo. Mai importarli dall'app dei telefoni: three pesa.
- Già collegati: Ruota, asta (pezzo visibile), cambio d'anno, prima missione riuscita, prima vittoria e vittoria finale nel torneo di Fotten, primo terno di ogni cartella della tombola, cerimonia finale (podio, re dello Squizz, migliori delle tre categorie) e regali dalla regia.
  Il gacha annuale dello Squizz e quello dei prezzi non ci sono più (Mirko, 30/12).
- Da dove arriva: `motivo` di `palline`, e `avutoDa()` per gli scambi, nell'album e in regia. Il pezzo mai prima dell'apertura. In regia "Rimasti" mostra le copie rimaste per modello, normali e foil.
- Scambi: `scambio('proponi' | 'accetta' | 'rifiuta' | 'ritira')`, tabella `scambi`.

## Come funziona (`src/moduli/tutorial/`)

- Tutorial in TV: otto pagine Televideo che la regia manda avanti e indietro (`tutorial_regia()`, tabella `tutorial_stato`). I telefoni restano sul Desktop.
- I testi in `testi.ts` sono di Mirko: si usano come li ha scritti. Se cambia una regola (punti, lire, premi) vanno rivisti con lui. Una pagina lunga abbassa le righe, non taglia il testo.
- "Come si vince" (`src/ospiti/ComeSiVince.tsx`), da Start e Desktop: punti, lire e gacha per chi gioca. Cambia insieme alle regole; niente dettagli da regia.

## Installazione

- `public/manifest.webmanifest` (ospiti) e `regia.webmanifest`: schermo intero, `id` con il percorso completo perché il dominio è lo stesso dell'Antinatale. Icone in `public/icone/`: quella degli ospiti è il logo AC98 (bandiera in stile Windows 98 con le lettere, su cielo azzurro con le nuvole) voluto da Mirko, col nome AC98 sul telefono, quella della regia è provvisoria.
- `src/comune/Installa.tsx`: striscia nel Desktop e in regia (Serata), voce nel menu Start. Niente service worker: Chrome non lo chiede più.

## Accesso

- Niente password: col link d'invito si scrive solo il nome, poi il telefono resta riconosciuto (la chiave la crea lui e la tiene). Funzione `supabase/functions/accesso`, `src/comune/sessione.tsx`.
- Un nome già preso non si prende col link d'invito: serve il link personale, che vale una volta sola e per un'ora (`ingresso_crea()`, regia, Facce, "Ha cambiato telefono?"). Chi ha la regia rientra col suo codice.
- I profili di prima restano com'erano, con punti, gacha e missioni. Funzione e pagine si pubblicano insieme: quelle vecchie non si parlano con le nuove.

## Facce e avatar

- Tabella `facce` (foto e avatar in data URI), scritta solo da `faccia_salva()`: ognuno la sua, la regia quella di tutti. `useFacce()` le legge,
  `profili.faccia_il` avvisa dei cambi. Il telefono manda solo la foto, intera, da `Fotocamera.tsx` o dalla galleria.
- `src/comune/avatar/`: dalla foto all'avatar 3D, tutto nel browser (three e MediaPipe, modelli in `public/avatar/`, Apache 2.0, circa 33 MB). Si usa solo
  tramite `src/comune/avatarMancanti.ts`, da TV e regia: mai importarlo dall'app dei telefoni. La TV fa da sola quelli che mancano, durante attesa, classifica e missioni.
  Se il volto non si riconosce, in regia (Salute) si mette l'ovale a mano.
- Insieme all'immagine si salva il personaggio 3D (`avatar_modelli`, circa 250 KB, scritto solo da `avatar_salva()`): snodi e triangoli già pronti. Lo disegna `src/comune/figura/` con WebGL2 e basta,
  in TV e sui telefoni, con le pose di `pose.ts`: `<Figura chi posa immagine />`. Lì niente three e niente modelli da 33 MB. Senza modello o senza WebGL2 resta l'immagine.
- Il collo è del busto (`persona.js`), non della testa. Abiti e accessori fantasy (`fantasia.js`) vengono da un numero ricavato dalla persona: mai cambiare l'ordine delle estrazioni, se no cambiano a tutti.
- Avatar da donna: lo dice `profili.donna` (nome all'iscrizione, elenco in `impostazioni`, o tasto ♀ in regia), mai la foto. Se cambia, un trigger butta il modello e la TV lo rifà. Nel disegno passa da `donna`: `chioma.js`, `daDonna()` e i rami in `testa.js` e `persona.js`; senza `donna` l'avatar deve restare identico. Guida: `docs/avatar-donna.md`. I nomi mai nel repository.
- Smorfie: `espressioni.js` esagera ciò che la foto misura (bocca, lingua, occhi, sopracciglia). Viso neutro e sorriso normale devono dare forza 0. Soglie, quantità e come rifare gli avatar già fatti: `docs/avatar-smorfie.md`.

## Regia (`src/regia/`)

Stile Windows 98 (scelto da Mirko; quello da RPG PS1 si riproverà come alternativa). Riferimento Galaxy Tab S10 FE in orizzontale: lo schermo vero è circa 988x582 con la barra di stato, e deve stare anche in 1280x720.
Schede a sinistra (`SCHEDE` in `App.tsx`), una finestra per volta fatta di `Gruppo` (`Pezzi.tsx`), barra in basso con sottofondo (Musica, Silenzio, Soundtrack), menu "In onda", altoparlante (volume generale ed effetti) e ora.
- Ogni `Gruppo` ha `spiega`, la riga che dice a cosa serve: si accende e spegne col "?" nel titolo. Mirko le vuole ovunque.
- Tasto premuto = `aria-pressed`, principale = `w98-principale`, rosso = `pericolo`. Ciò che toglie o azzera passa da `Conferma`.
- `Coda.tsx`: striscia "Gacha da consegnare" in ogni scheda e nella mini regia.
- Tutto deve stare in 988x582 e in 1280x720 senza scorrere (sullo schermo piccolo le spiegazioni si nascondono finché c'è la striscia dei gacha), anche con striscia, spiegazioni e modalità test: comandi fermi, scorrono solo gli elenchi (`scorre` dentro `Gruppo` con `riempie`; `regia-colonna` impila più gruppi).
- `Salute` si apre dal tasto accanto all'ora. Da lì si apre anche il medico dello Squizz (`Medico.tsx`).
- Missioni: comandi e contestazioni da decidere a sinistra, a destra chi fa cosa. Un nome apre la scheda della persona, con testimone, missione nuova, rettifiche e rimborsi; storico e prezzi hanno la loro pagina.
- `Mini.tsx` è la regia sul telefono di chi ha il ruolo: solo gacha da consegnare, segnalazioni della tombola, musica, modulo, medico dello Squizz e annunci. `Salute` legge `presenze`, scritta dai telefoni ogni 20 secondi.

## Aggiungere un modulo

1. Una riga in `src/moduli/elenco.ts` e gli schermi in `src/moduli/<id>/`. La sua soundtrack è facoltativa: senza, con Soundtrack tace.
2. Una riga in ciascun registro che serve: `src/ospiti/registro.ts`, `src/tv/registro.ts`, `src/regia/registro.ts`.
3. Lo stato del modulo sta nelle SUE tabelle (`<id>_*`), non in `serata`: così si interrompe e si riprende dov'era.
4. Ogni modulo funziona anche se gli altri non partono mai.

I telefoni sono su rete mobile: ogni schermo deve riprendersi da solo dopo un buco di rete. Realtime serve per la
velocità, una lettura periodica per la sicurezza.

## Prove

- `npm run check` e `npm run build` prima di ogni push.
- Tutto in locale con materiale finto: `prove/locale/avvia.sh` (`schermi` = Squizz, `prova` = test, anni e tutorial, `catena` = un anno di fila, `giochi` = il resto, `fotten` = torneo con un gioco finto, `tombola` = tombola segreta, `accesso` = entrare senza password, `regia` = ogni scheda della regia alle due misure del tablet, `orologio` = orologio di prova, catena e mezzanotte sulle pagine vere, in jsdom e quindi anche dove un browser non parte, `audio` = cosa esce dalle casse della TV, allo stesso modo; `mezzora` = avvisi, coda e anno in ogni schermata, idem; `medico` = dieci telefoni con la diretta in ritardo, `medico-regia` = i suoi comandi con un modello finto, idem; `donna` = chi ha l'avatar da donna e il suo tasto in regia, idem; `adatta` = le quattro risposte dello Squizz sempre a schermo, su telefoni piccoli e coi caratteri grandi; con `DIRETTA=si` imita anche Realtime; `avatar` vuole anche `VOLTO=foto.jpg`, mai nel repository). Su un Mac `prove/locale/mac.sh`, con gli stessi nomi: serve solo Node 22, il database è PGlite (`pglite.mjs`) e il resoconto finisce in `esito-prove.txt`.
- I Mac non distinguono maiuscole e minuscole nei nomi: mai due file che differiscono solo per quelle (`Promemoria.tsx` e `promemoria.ts` facevano cadere check e build).
- `prove/squizz-telefoni.mjs`, come sotto, gioca tre domande vere senza mostrarle e poi azzera l'anno: mai su un anno già giocato.
- `prove/permessi.mjs` e `prove/telefoni-finti.mjs` (TV, regia e 10 telefoni, in modalità test) girano contro il database vero, `prove/musica.mjs` anche con
  uno Spotify finto. I codici
  stanno in `public.impostazioni`. A fine prova cancellare i profili creati:
  `delete from auth.users u using public.profili p where p.id = u.id and p.slug like 'prova-%';`
