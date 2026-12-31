# 31/12: rilancio minimo all'asta di 500 lire

Nota per il Claude di Mirko: questa modifica è stata chiesta da Mirko su Discord e fatta da easy-ade, non dalla sua chat.
Ramo `ade/vorrei-fare-altre-modifiche-all-anticapo-697111`, partito da `claude/project-thread-edjtd6` al commit `f752c9a`.

## La richiesta

> All'asta deve esserci un rilancio minimo di 500 lire sennò rischiamo logoranti sfide a rilanci di una lira.

## Com'era prima

Un minimo c'era già: `asta_stato.passo`, 1.000 lire, controllato da `asta_offri()` nel database e dal tasto "Offri" sul telefono.
Con questo codice i rilanci di una lira erano impossibili. **La modifica quindi abbassa il minimo da 1.000 a 500**, come chiesto.
Non è stato controllato il valore nel database vero.

Per tornare a 1.000 non serve toccare il codice:

```sql
update public.asta_stato set passo = 1000 where id = 1;
```

## Cosa è cambiato

| File | Modifica |
|---|---|
| `supabase/migrations/20261231160000_rilancio_500.sql` | `asta_stato.passo` a 500, anche come valore predefinito. |
| `src/moduli/asta/motore.ts` | Il messaggio "Serve almeno ..." scriveva la cifra come migliaia intere: con 10.500 sarebbe uscito "10.5.000 lire". |
| `prove/locale/giochi.sql` | 499 lire in più rifiutate, 500 accettate. |
| `CLAUDE.md` | Dove stanno il rilancio minimo e la prima offerta. |

Non cambiano: prima offerta (10.000), le tre offerte pronte (+5.000, +10.000, +50.000), la cifra libera, i tempi.

## Da installare

La migrazione `20261231160000_rilancio_500.sql` sul database vero: basta lei ad abbassare il minimo, i telefoni lo leggono da lì.
Poi le pagine (build e ricarica dei telefoni), per la cifra scritta giusta nel messaggio "Serve almeno".

## Cosa è provato

- `npm run check`, `npm run build`, i motori SQL (con 499 rifiutate e 500 accettate) e le regole del medico: passano.
- `prove/locale/mac.sh audio`: passa, asta compresa (lotto, offerta, martello, aggiudicato).
- Due telefoni veri in jsdom col database finto (prova usa e getta): "Da 10.500", tasto spento a 10.001 e 10.499,
  acceso a 10.500, offerta registrata.

**Non provato: l'aspetto.** Sulla macchina di easy-ade il browser di prova non parte, quindi `mac.sh giochi` cade
all'avvio del browser. Il database vero non è stato toccato.

## Provarlo a mano

In modalità test: aprire un lotto, offrire 10.000 da un telefono. Sul secondo telefono il campo dice "Da 10.500":
con 10.499 il tasto "Offri" resta spento, con 10.500 si accende e l'offerta passa.
