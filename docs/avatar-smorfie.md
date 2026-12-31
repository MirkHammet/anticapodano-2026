# Avatar: smorfie caricate

Per il Claude di Mirko. Richiesta di Mirko del 31/12: gli invitati si fotografano con facce assurde, l'avatar deve esagerarle come una caricatura.

## In breve

- La foto dà già 52 misure del viso (MediaPipe). Prima il disegno ne usava poche, e un limite di ±0,2 tagliava proprio le facce più esagerate.
- Ora `src/comune/avatar/espressioni.js` legge le misure (`smorfie()`), sposta i punti del viso (`deforma()`) e lo sguardo (`sguardo()`). Vale per tutti, donne comprese.
- Viso neutro e sorriso da foto: forza 0, avatar identico a prima.

## Cosa riconosce

Bocca spalancata, lingua fuori, occhi sgranati, occhi chiusi e occhiolino, sopracciglia alzate (anche una sola), rabbia, broncio, bacio, ghigno da una parte, bocca storta, naso arricciato, occhi storti.

- La lingua non è tra le 52 misure: si riconosce dal colore, dentro la bocca o sul mento.
- Le guance gonfie la libreria non le misura: restano normali.
- Con l'ovale a mano non ci sono misure: niente smorfia. Meglio una foto dove il volto si riconosce.

## Installare

Nessuna migrazione. Pubblicare le pagine (serve l'ok di Mirko), poi ricaricare TV e regia.

Gli avatar già fatti non cambiano da soli. Per una persona: regia, "Facce, test", "Rifai". Per tutti insieme, dopo aver ricaricato la TV, dall'editor SQL:

```sql
delete from public.avatar_modelli;
update public.profili set faccia_il = faccia_il + interval '1 millisecond' where faccia_il is not null;
```

La TV li rifà uno alla volta, tra un gioco e l'altro, dalle foto già salvate. Intanto resta l'immagine di prima.

## Regolare

- Quando scatta: le coppie di numeri in `smorfie()`, inizio e massimo.
- Quanto esagera: i moltiplicatori in `deforma()`, per esempio 0,23 per la mandibola.
- Il contorno della fronte non si muove mai: da lì partono cranio e capelli, e la pelle li bucherebbe.
- Un sorriso normale abbassa le sopracciglia più della rabbia: rabbia, bacio e broncio si spengono quando si sorride. Va lasciato così.
