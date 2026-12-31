// Dalla foto all'avatar in stile fine anni '90, tutto nel browser: nessuna foto esce verso altri servizi.
// Il motore 3D e i modelli si scaricano solo alla prima chiamata.

/** Volto indicato a mano, in frazioni della foto: centro, larghezza, altezza e rotazione in gradi. */
export type Ovale = { x: number; y: number; w: number; h: number; r?: number }

export type Opzioni = {
  /** Dove guardare: serve se il volto non si riconosce o se nella foto ce n'è più di uno. */
  ovale?: Ovale
  /** Forza la testa a teschio. Senza, si decide dai colori quando il volto non si riconosce. */
  teschio?: boolean
  /** Colore della montatura, oppure `null` per togliere gli occhiali. Senza, si decide dalla foto. */
  occhiali?: [number, number, number] | null
  /** Avatar da donna: viso, capelli, corpo e abiti. Lo dice `profili.donna`, mai la foto. */
  donna?: boolean
  /** Colore dello sfondo del ritratto. */
  sfondo?: string
  /** Sceglie i dettagli fantasy di abiti e accessori: stesso seme, stessi dettagli. */
  seme?: number
}

/** La foto non ha un volto riconoscibile: va richiesto l'ovale. */
export class VoltoNonTrovato extends Error {
  constructor() {
    super('Nella foto non trovo un volto')
    this.name = 'VoltoNonTrovato'
  }
}

const MASSIMO = 200_000 // caratteri del data URI

// una foto alla volta: i modelli lavorano su una tela sola
let coda: Promise<unknown> = Promise.resolve()
function inFila<T>(lavoro: () => Promise<T>): Promise<T> {
  const esito = coda.then(lavoro, lavoro)
  coda = esito.catch(() => undefined)
  return esito
}

type Aspetto = Omit<Opzioni, 'sfondo' | 'seme'>

async function prepara(foto: HTMLImageElement, aspetto: Aspetto) {
  const persona = await import('./persona.js')
  persona.daCartella(new URL(`${import.meta.env.BASE_URL}avatar/`, location.href).href)
  const scheda = await persona.scheda(foto, aspetto)
  if (!scheda) throw new VoltoNonTrovato()
  return { persona, scheda }
}

function salva(tela: HTMLCanvasElement, massimo: number) {
  let url = ''
  for (let q = 0.92; q > 0.3; q -= 0.08) {
    url = tela.toDataURL('image/webp', q)
    // i browser senza WebP restituiscono un PNG, dove la qualità non conta
    if (url.length < massimo || url.startsWith('data:image/png')) break
  }
  return url
}

/** Mezzo busto 256x256 come data URI sotto i 200.000 caratteri, e il personaggio 3D da muovere con `Figura`. */
export function generaAvatar(foto: HTMLImageElement, { sfondo = '#7a5ad0', seme = 0, ...aspetto }: Opzioni = {}): Promise<{ avatar: string; modello: string }> {
  return inFila(async () => {
    const { persona, scheda } = await prepara(foto, aspetto)
    return { avatar: salva(persona.ritratto(scheda, sfondo, '#1c1430', seme), MASSIMO), modello: persona.modello(scheda, seme) }
  })
}

/**
 * Figura intera in guardia per "Prossimo incontro": striscia trasparente di 16 fotogrammi 256x256 su 4 colonne, in ciclo.
 * Guarda verso destra; per l'altro lato si specchia. `maglia` è il colore del lato, da 0 a 255 per canale.
 */
export function generaGuardia(
  foto: HTMLImageElement,
  maglia: [number, number, number],
  ovale?: Ovale,
  altro: Omit<Aspetto, 'ovale'> = {},
): Promise<string> {
  return inFila(async () => {
    const { persona, scheda } = await prepara(foto, { ...altro, ovale })
    return salva(persona.guardia(scheda, maglia), 600_000)
  })
}
