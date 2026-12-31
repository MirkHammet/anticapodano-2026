# 31/12: medico dello Squizz e domande in ritardo

Nota per il Claude di Mirko: questa modifica è stata chiesta da Mirko su Discord e fatta da easy-ade, non dalla sua chat.
Ramo `ade/vorrei-fare-altre-modifiche-all-anticapo-462248`.

## La richiesta

Un troubleshooter per lo Squizz che usa l'LLM locale sul Mac, con un registro più fine da accendere e spegnere anche
a partita in corso, per i ritardi delle domande. Poi, sempre il 31/12:

> Rimuovi la possibilità di attivare il medico dai client. Solo dalla regia devo poter controllare questa cosa.

## Cosa è cambiato

Tutto è spiegato in `docs/medico-squizz.md`: cosa non andava, installazione, uso, file e come si toglie.

- Il medico si accende e si spegne **solo dalla regia** (Salute sul tablet, o mini regia sul telefono di chi ha la regia).
  Gli invitati non hanno nessun tasto, e il database non ha nessuna funzione che permetta loro di accenderlo.
- I telefoni, col registro acceso, mandano solo tempi e numeri. La correzione del ritardo vale sempre.

## Da installare

La migrazione `20261231120000_medico_squizz.sql` sul database vero, poi le pagine. Ordine completo nella guida.

## Cosa è provato e cosa no

In locale, con materiale finto: `npm run check`, `npm run build`, motori SQL, `prove/locale/mac.sh medico medico-regia orologio mezzora donna audio`.

**Non provato:** l'aspetto delle schermate (il browser di prova qui non parte), il database vero, Realtime vero,
l'LLM vero, i telefoni veri.
