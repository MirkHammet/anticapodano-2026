# 31/12: tasti rapidi per l'asta

Nota per il Claude di Mirko: questa modifica è stata chiesta da Mirko su Discord e fatta da easy-ade, non dalla sua chat.
Ramo `ade/vorrei-fare-altre-modifiche-all-anticapo-326043`, partito da `claude/project-thread-edjtd6` al commit `f53ba20`
(dentro c'è già il rilancio minimo di 500 lire, `2026-12-31-rilancio-minimo.md`).

## La richiesta

> Per l'asta, è scomodo scrivere a mano la cifra, nel poco tempo non si fa a tempo e magari non si riesce a rilanciare.
> Mettiamo più tasti rapidi con vari tagli, mentre per l'offerta libera mettiamo come base l'offerta corrente + 500 lire
> e poi tasti +1000 +2000 +5000 per calibrare l'offerta personalizzata.

## Sul telefono

Dall'alto in basso, sotto il timer:

1. **Offerte pronte**, sei tasti blu su due file. Un tocco spedisce subito. Il numero sul tasto è il totale offerto.
   - Con un'offerta in testa: quella più 500, 1.000, 2.000, 5.000, 10.000, 50.000.
   - Senza offerte: 10.000, 11.000, 12.000, 15.000, 20.000, 60.000.
2. **Cifra libera e "Offri"**. Il campo è già compilato col rilancio minimo (offerta + 500, o 10.000 se nessuno ha offerto).
3. **+1.000, +2.000, +5.000 e ↺**. Alzano la cifra del campo senza spedirla. ↺ la riporta al minimo.

## Scelte fatte da easy-ade (da rivedere se non piacciono)

- **Tagli delle offerte pronte**: tenuti i tre di prima (5.000, 10.000, 50.000), aggiunti 500, 1.000, 2.000.
- **Tasto ↺**: non era chiesto. Senza, chi alza troppo dovrebbe cancellare a mano.
- **Se ti superano mentre stai calibrando**: la cifra alzata coi tasti resta finché è valida; se non basta più,
  diventa il nuovo minimo (e i tasti vanno ripremuti).
- **La cifra si scrive ancora a mano**: toccando il campo si svuota, così le cifre non si attaccano a quella proposta.
  Una cifra scritta a mano non si sposta mai da sola: se è sotto il minimo, "Offri" resta spento.
- **Tasti oltre le lire in tasca**: spenti. Se non bastano nemmeno per il minimo compare "Non hai abbastanza lire".
- **Schermi bassi** (fino a 640 px): vetrina, stato e tasti un po' più piccoli, per far stare tutto.

## Cosa è cambiato

| File | Modifica |
|---|---|
| `supabase/migrations/20261231170000_asta_tasti_rapidi.sql` | `asta_stato.preset` passa da tre a sei valori (riga e valore predefinito). |
| `src/moduli/asta/motore.ts` | `CALIBRA` (i tre tasti +); senza offerte le pronte partono da `base`. |
| `src/moduli/asta/Ospite.tsx` | Cifra libera precompilata, tasti + e ↺, campo che si svuota al tocco. |
| `src/moduli/asta/asta.css` | La fila dei tasti + e le misure per gli schermi bassi. |
| `prove/locale/asta.mjs` | Prova nuova, senza browser. Aggiunta a `mac.sh` e `avvia.sh`. |
| `prove/locale/giochi.sql`, `giochi.mjs` | Sei valori in `preset`; controllo dei tasti a 360x560. |
| `CLAUDE.md` | Dove stanno le offerte pronte e come si comporta la cifra libera. |

Non cambiano: la funzione `asta_offri()`, i tempi, la prima offerta, TV e regia.

## Da installare

1. La migrazione `20261231170000_asta_tasti_rapidi.sql` sul database vero. **Senza, i tasti pronti restano tre.**
   Serve anche `20261231160000_rilancio_500.sql`, se non è già installata: senza, il minimo resta offerta + 1.000.
2. Le pagine: build, pubblicazione e ricarica dei telefoni.

Meglio non farlo con un lotto aperto. Per tornare ai tre tasti di prima:

```sql
update public.asta_stato set preset = '{5000,10000,50000}' where id = 1;
```

## Cosa è provato

- `npm run check`, `npm run build`, tutti i motori SQL e le regole del medico: passano.
- `prove/locale/mac.sh asta` (tre telefoni in jsdom, database finto): passa, due volte di fila.
- `prove/locale/mac.sh audio mezzora`, le altre prove senza browser che aprono un lotto: passano.

**Non provato: l'aspetto.** Sulla macchina di easy-ade nessun browser si avvia: niente schermate, e `mac.sh giochi`
(con il nuovo controllo a 360x560) non è mai girata. Che i tasti stiano in 360x560 è solo calcolato dalle misure del CSS.
Database vero e telefoni veri non toccati.

## Provarlo a mano

In modalità test, con due telefoni: aprire un lotto. Sul secondo alzare la cifra con +5.000 (15.000), offrire 10.000
dal primo: il secondo resta a 15.000. Toccare ↺ (10.500), poi +2.000 (12.500) e "Offri". Controllare sul telefono più
piccolo che tutti i tasti si vedano senza scorrere.
