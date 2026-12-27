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
- `musica` in `src/moduli/elenco.ts`: `sottofondo` o `muta`. Chi comanda Spotify segue questo campo e `serata.anno`.
- Spotify: lo comanda solo la pagina TV (`src/tv/musica.ts`), collegata a un solo account; la regia scrive in `musica_stato` e
  legge `musica_tv`. Agisce solo ai cambi, così chi usa l'app di Spotify ha la precedenza. Mai Spotify dentro un gioco.
- I profili veri sono in `public.profili`: Fotten e gli altri usano `profili.id`, senza anagrafi parallele.
- `public.punti`: unico registro dei punti, col nome del modulo in `gioco`. Usa `riferimento` per non assegnare due volte.
- `public.tv_stato`: la TV conferma cosa mostra, la regia lo vede.
- L'ora è sempre quella del server: `adesso()` e `useAdesso()`, mai `Date.now()`.
- L'ultimo minuto (`Finale`) prende da solo tutti gli schermi.
- Lo schema `bozze`, non esposto, contiene il materiale dello Squizz prima dell'uso.

## Squizz (`src/moduli/squizz/`)

- `motore.ts` è tutta la logica dei client; `Ospite`, `Tv`, `Regia` e `squizz.css` sono solo aspetto, provvisorio.
- Il server fa i conti: `squizz_avanza()` guarda l'ora e apre o chiude le domande. La chiama la TV; se tace, i telefoni.
- Una domanda = una riga di `squizz_round`, soluzione ed esiti compresi, scritti solo alla chiusura. Niente ricariche.
- `usata`: riga del materiale in `bozze`. Se manca il brano (o la TV non ha la cartella) si usa una riserva, posizioni 26-30.
- Punti: 6 a chi indovina, bonus 4/3/2/1 ai più veloci, o ai più vicini nei prezzi. 1989 senza punti.
- Annullo: `squizz_regia('annulla' | 'ripristina', {anno, posizione})` vale per ogni domanda già uscita; toglie o rifà i punti.
- Prezzi: chi ha `posizione` in `houston_prezzi` ha la precedenza; la domanda coperta diventa riserva.
- Brani di scorta alle posizioni 31-40: `squizz_regia('altri_brani', {anno, quanti})`; `squizz_stato.brani_extra` conta quelli rimasti.
- Gli estratti restano sul Mac: si sceglie la cartella prima di "Accendi la TV".
- Prova completa in locale con materiale finto: `prove/locale/avvia.sh`.

## Aggiungere un modulo

1. Una riga in `src/moduli/elenco.ts` e gli schermi in `src/moduli/<id>/`.
2. Una riga in ciascun registro che serve: `src/ospiti/registro.ts`, `src/tv/registro.ts`, `src/regia/registro.ts`.
3. Lo stato del modulo sta nelle SUE tabelle (`<id>_*`), non in `serata`: così si interrompe e si riprende dov'era.
4. Ogni modulo funziona anche se gli altri non partono mai.

I telefoni sono su rete mobile: ogni schermo deve riprendersi da solo dopo un buco di rete. Realtime serve per la
velocità, una lettura periodica per la sicurezza.

## Prove

- `npm run check` e `npm run build` prima di ogni push.
- `prove/squizz-telefoni.mjs`, come sotto, gioca tre domande vere senza mostrarle e poi azzera l'anno: mai su un anno già giocato.
- `prove/permessi.mjs` e `prove/telefoni-finti.mjs` (TV, regia e 10 telefoni) girano contro il database vero, `prove/musica.mjs` anche con
  uno Spotify finto. I codici
  stanno in `public.impostazioni`. A fine prova cancellare i profili creati:
  `delete from auth.users u using public.profili p where p.id = u.id and p.slug like 'prova-%';`
