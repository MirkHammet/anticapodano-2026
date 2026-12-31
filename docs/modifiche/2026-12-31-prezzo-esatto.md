# 31/12: il prezzo esatto non copre più la classifica in TV

Nota per il Claude di Mirko: questa modifica è stata chiesta da Mirko su Discord e fatta da easy-ade, non dalla sua chat.
Ramo `ade/vorrei-fare-altre-modifiche-all-anticapo-288908`, partito da `claude/project-thread-edjtd6` al commit `84b40fd` e riallineato a `b291a03` (avatar da donna, senza conflitti).

## La richiesta

> In Ogay, quando c'è il prezzo esatto, va bene che ci sia quel festeggiamento, però copre tutto il resto. Deve rimanere
> comunque possibile vedere i risultati degli altri così ognuno può controllare come è andata (oltre a farlo dal suo
> telefono ovviamente).

## Perché succedeva

In TV `Esatto` era figlio dello schermo intero: raggi, fondo blu e riquadro coprivano tutto per 5 secondi. I risultati
restano solo per la "Pausa" scelta in regia (5, 7, 10 o 15 s), quindi con 5 o 7 secondi quasi non si vedevano.

## Cosa è cambiato

| File | Modifica |
|---|---|
| `src/moduli/squizz/Tv.tsx` | `<Esatto>` è ora dentro `.sq-prezzato`, la colonna sinistra (oggetto, prezzo, banconote). |
| `src/moduli/squizz/squizz.css` | `.sq-prezzato` ha `position: relative`; `.sq-esatto.grande` è ridotto per stare in 430 px (titolo su due righe, nomi a capo). |
| `src/moduli/squizz/Esatto.tsx` | Icona in TV da 128 a 96; commento aggiornato. |
| `prove/locale/schermi.mjs` | Nuovo passo: prezzo esatto, il festeggiamento non deve toccare la classifica. |
| `CLAUDE.md` | La regola nuova, e dove stanno queste note. |

In TV la classifica a destra si legge da subito. La colonna sinistra resta coperta per i 5 secondi del festeggiamento,
poi tornano oggetto, "Costava" e banconote.

## Cosa non è cambiato

- Telefoni: chi indovina vede il festeggiamento come prima, per 5 secondi sopra la sua finestra.
- Durata, testi, suono, nomi, punti, lire, tempi della domanda e della pausa.
- Database: nessuna migrazione. Niente da installare oltre alle pagine (build e ricarica della TV).

## Cosa è provato

- `npm run check` e `npm run build`: passano.
- `prove/locale/mac.sh orologio mezzora audio`: passano, insieme ai motori SQL e alle regole del medico.
- Prezzo esatto sulle pagine vere di TV e due telefoni in jsdom, col database finto (prova usa e getta): il
  festeggiamento parte nella sola colonna sinistra, la classifica è fuori, punti assegnati, nessun errore in pagina.

**Non provato: l'aspetto.** Sulla macchina di easy-ade nessun browser si avvia, quindi non ci sono schermate e il passo
nuovo di `schermi.mjs` non è mai stato eseguito. Prima di fidarsi: `prove/locale/mac.sh schermi` e guardare
`foto-prove/tv-prezzo-esatto.png`.

## Provarlo a mano

In **modalità test** (mai fuori: "Rigioca" cancella domande e punti dell'anno): avviare un anno dal 1990, arrivare a un
prezzo, leggere la soluzione, "Rigioca" l'anno e al secondo giro scrivere quel prezzo da un telefono.
