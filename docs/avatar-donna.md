# Avatar da donna

Per il Claude di Mirko: cosa è cambiato nella PR del 31/12, perché, come si installa stasera, come si prova, come si toglie.
Richiesta di Mirko: le donne della festa uscivano con un avatar da maschio. I loro nomi non stanno qui (il repository è pubblico): la riga pronta è nel thread Discord del lavoro.

## In breve

- `profili.donna` dice chi ha l'avatar da donna. Vuoto o falso = avatar di prima, identico.
- Lo segna il nome all'iscrizione (elenco nel database, con le varianti), oppure la regia: scheda "Facce, test", tasto ♀ accanto al nome.
- Quando cambia, il database butta il personaggio 3D vecchio e la TV lo rifà da sola dalla foto già salvata. Nessuno deve rifare la foto. Finché non è pronto resta l'immagine di prima.

## Perché uscivano maschi

Il generatore aveva un solo modo di fare le persone. Tre cause: l'esagerazione dei tratti (`carica` 1,5) allargava naso e mascella; i capelli erano un guscio preso dalla sagoma, tagliato alle spalle e con la nuca scoperta; corpo e abiti erano uguali per tutti. In più le ombre sul mento potevano diventare barba.

## Installare, in quest'ordine

Serve l'ok di Mirko per pubblicare. L'ordine conta: se i nomi si danno prima di ricaricare la TV, la TV rifà gli avatar col disegno vecchio.

1. **Migrazione** `supabase/migrations/20261231150000_avatar_donna.sql`. Aggiunge una colonna, un trigger e quattro funzioni, non cancella niente.
2. **Pagine online**, come sempre, e sul Mac della TV aggiornare il repository e rifare `npm run build`.
3. **Ricaricare la TV e la regia.**
4. **I nomi**, una volta sola, dall'editor SQL: `select private.avatar_donne('nome1,soprannome1,inizio%');`. Risponde quante persone già iscritte ha segnato. Chi si iscrive dopo viene segnata da sola.
   Parole minuscole senza accenti, separate da virgola; `%` = qualunque finale. Ogni parola del nome conta, quindi vale sia il nome sia il soprannome.
5. La TV rifà gli avatar uno alla volta, durante attesa, classifica e missioni. Per averli subito: regia, "Facce, test", "Rifai".

Se le pagine arrivano prima della migrazione non si rompe niente: il tasto ♀ non si vede e gli avatar escono come prima.

## Cosa cambia nel disegno

Tutto parte da `donna` nelle opzioni di `generaAvatar()`; senza, il codice prende le strade di prima.

- `testa.js`: tratti non esagerati, mascella e naso più fini, niente barba, rughe o cappello; sopracciglia sottili, ciglia, ombretto leggero, rossetto. Capelli più luminosi, i biondi restano biondi. Con l'ovale a mano non diventa mai un teschio da sola.
- `chioma.js` (nuovo): capelli con riga in mezzo o frangia. La lunghezza viene dalla foto, da quanti se ne vedono sotto il mento: `lunghi`, `medi`, oppure `raccolti` in una coda, con orecchini.
- `persona.js`: vita stretta, spalle, braccia e gambe più sottili, gonna a pieghe.
- `fantasia.js`: `daDonna()` parte dal costume già estratto e cambia solo i pezzi che allargano (corazza, scudo, ascia, pipistrello, drappo). Non tira numeri in più, quindi gli abiti degli altri non cambiano.

## Provare

- `prove/locale/mac.sh donna` (o `avvia.sh donna`): elenco dei nomi, trigger, permessi e tasto in regia. Senza browser, con nomi inventati.
- Il disegno: `VOLTO=foto.jpg prove/locale/avvia.sh avatar` con una foto, dopo aver premuto ♀. Nella PR è stato controllato con un disegnatore a parte, perché sul Mac di easy-ade nessun browser parte: la prima prova su una TV vera va fatta dopo la pubblicazione.

## Tornare indietro

- Per una persona: ♀ in regia, oppure `update public.profili set donna = false where slug = '...'`.
- Per tutti: `update public.profili set donna = false where donna;` e `delete from public.impostazioni where chiave = 'avatar_donne';`. La TV rifà gli avatar di prima.

## Decisioni prese senza chiedere

- Il sesso non si indovina dalla foto: si sbaglia, ed è peggio. Lo dicono il nome o la regia.
- Ciò che decide la regia vince sull'elenco dei nomi.
- Un cappello nella foto di una donna si ignora: il cappello disegnato copriva i capelli.
