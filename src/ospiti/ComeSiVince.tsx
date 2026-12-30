import type { ReactNode } from 'react'
import { Finestra, Icona } from '../comune/win98/Win98'

/** Le regole della serata, tutte in una pagina: punti, lire, gacha. Se cambiano sul server vanno cambiate anche qui. */
export function ComeSiVince() {
  return (
    <Finestra titolo="Come si vince" icona="info" className="regole">
      <p><b>Punti</b>, <b>lire</b> e <b>gacha</b> sono tre cose diverse. I punti fanno la classifica. Le lire si spendono. I gacha si portano a casa.</p>

      <h3><Icona nome="coppa" />I punti</h3>
      <Voce titolo="Squizz">
        <p>Più sei veloce a dare la risposta giusta, più sali nella classifica dell'anno. A Ogay conta chi va più vicino al prezzo. A fine anno la classifica diventa punti:</p>
        <Tabella righe={[['1°', '10'], ['2°', '8'], ['3°', '6'], ['4°', '5'], ['5°', '4'], ['6°', '3'], ['7°', '2'], ['Dall\'8° in giù', '1']]} />
        <Tabella righe={[['Migliore dell\'anno in Ogay, in musica o in cultura', '+2 ognuna'], ['Prezzo esatto a Ogay', '+1']]} />
        <p>Musica: canzoni, sigle, colonne sonore. Cultura: storia, cinema, TV, citazioni. Il 1989 è di prova e i videogiochi sono per la gloria: niente punti.</p>
      </Voce>
      <Voce titolo="Torneo di Fotten"><Tabella righe={[['Vinci 2-0', '5'], ['Vinci 2-1', '4'], ['Pareggi', '2'], ['Vinci il torneo', '+10']]} /></Voce>
      <Voce titolo="Missioni segrete"><Tabella righe={[['Missione riuscita', '5'], ['Sgami la missione di un altro', '2'], ['Accusi e sbagli', '-1'], ['Sbagli ancora', '-2']]} /></Voce>
      <Voce titolo="Ruota"><p>Da -3 a +3 punti, come viene viene.</p></Voce>

      <h3><Icona nome="monete" />Le lire</h3>
      <p>Tutti partono da 100.000. Le spendi all'asta, per cambiare missione o per averne una in più. Tocca le tue lire sul Desktop per vedere da dove arrivano.</p>
      <Tabella righe={[['Il più veloce a rispondere giusto, a ogni domanda dello Squizz', '1.000'], ['Primo dello Squizz dell\'anno, dal 1990', '20.000'], ['Prezzo esatto a Ogay', '15.000'], ['Vinci 2-0 un incontro di Fotten', '10.000'], ['Ruota', 'da -50.000 a +50.000']]} />
      <Voce titolo="Tombola segreta">
        <Tabella righe={[['Ambo', '5.000'], ['Terno', '10.000'], ['Quaterna', '20.000'], ['Cinquina', '40.000'], ['Tombola', '80.000']]} />
        <p>Chi arriva dopo il primo prende metà. La tombola non dà punti.</p>
      </Voce>

      <h3><Icona nome="pallina" />I gacha</h3>
      <p>Sono pezzi stampati in 3D, alcuni foil: dorati e rari. Cosa ti esce lo decide solo la fortuna. Dall'album puoi scambiarli o regalarli.</p>
      <Voce titolo="Durante la serata">
        <ul>
          <li>A ogni cambio anno, dal 1990: chi è primo in classifica. Al massimo 3 volte a testa, poi tocca al secondo.</li>
          <li>La tua prima missione riuscita.</li>
          <li>Il tuo primo terno a tombola.</li>
          <li>La tua prima vittoria a Fotten.</li>
          <li>Chi vince il torneo di Fotten.</li>
          <li>La Ruota: al massimo 2 a testa.</li>
          <li>L'asta: te li compri con le lire.</li>
        </ul>
      </Voce>
      <Voce titolo="Alla premiazione finale">
        <Tabella righe={[['1° in classifica', '3, di cui uno foil'], ['2° in classifica', '2, di cui uno foil'], ['3° in classifica', '1 foil'], ['Re dello Squizz di tutta la serata', '1'], ['Re di Ogay, della musica e della cultura', '1 a testa']]} />
      </Voce>
      <p>A pari punti si tira a sorte.</p>
    </Finestra>
  )
}

const Voce = ({ titolo, children }: { titolo: string; children: ReactNode }) => <section><h4>{titolo}</h4>{children}</section>
const Tabella = ({ righe }: { righe: [string, string][] }) => <dl className="w98-incavo">{righe.map(([cosa, quanto]) => <div key={cosa}><dt>{cosa}</dt><dd>{quanto}</dd></div>)}</dl>
