// Le pose dei personaggi: quanto gira ogni snodo a un dato secondo. Nessun disegno qui.
// Snodi: 0 tutto, 1 busto, 2 testa, 3 braccio sinistro di chi guarda, 4 il suo avambraccio, 5 e 6 l'altro, 7 gamba, 8 il suo stinco, 9 e 10 l'altra, 11 mantello.
// Per ogni snodo: giro su x, y, z e spostamento in alto. Braccia: x negativo avanti, z verso fuori (il segno del lato lo mette `braccio`).

export type Posa = 'riposo' | 'saluto' | 'esulta' | 'guardia' | 'forza' | 'balla' | 'sfida' | 'inchino'
export const POSE: { id: Posa; nome: string }[] = [
  { id: 'riposo', nome: 'A riposo' }, { id: 'saluto', nome: 'Saluta' }, { id: 'esulta', nome: 'Esulta' }, { id: 'guardia', nome: 'In guardia' },
  { id: 'forza', nome: 'Fa il grosso' }, { id: 'balla', nome: 'Balla' }, { id: 'sfida', nome: 'Ti sfida' }, { id: 'inchino', nome: 'Si inchina' },
]
export const SNODI = 12

const onda = (t: number, s: number) => Math.sin((t / s) * 2 * Math.PI)

export function posa(quale: Posa, t: number): Float32Array {
  const g = new Float32Array(SNODI * 4)
  const metti = (snodo: number, x = 0, y = 0, z = 0, su = 0) => g.set([x, y, z, su], snodo * 4)
  /** lato -1 o 1; fuori e gomito fuori sono uguali per i due lati. */
  const braccio = (lato: number, x: number, fuori: number, gx: number, gFuori = 0, y = 0) => {
    const i = lato < 0 ? 3 : 5
    metti(i, x, y * lato, fuori * lato)
    metti(i + 1, gx, 0, gFuori * lato)
  }
  const gamba = (lato: number, x: number, fuori: number, ginocchio: number) => {
    const i = lato < 0 ? 7 : 9
    metti(i, x, 0, fuori * lato)
    metti(i + 1, ginocchio)
  }
  const r = onda(t, 3.2) // il respiro
  // In piedi, da cui partono tutte le altre.
  metti(0, 0, 0, 0, r * 0.006)
  metti(1, 0.02 + r * 0.015, 0, 0)
  metti(2, -r * 0.02, onda(t, 7) * 0.12, 0)
  braccio(-1, -0.05, 0.2 + r * 0.02, -0.3)
  braccio(1, -0.05, 0.2 + r * 0.02, -0.3)
  gamba(-1, 0, 0.07, 0.03)
  gamba(1, 0, 0.07, 0.03)
  metti(11, 0.05 + onda(t, 2.6) * 0.04, 0, onda(t, 4.1) * 0.015)

  if (quale === 'saluto') {
    braccio(1, 0, 1.95, 0, 0.75 + onda(t, 0.8) * 0.38)
    metti(1, 0.02, 0, 0.05)
    metti(2, 0, -0.1, -0.1 + onda(t, 1.6) * 0.04)
  }
  if (quale === 'esulta') {
    const k = (t % 0.9) / 0.9, salto = Math.max(0, Math.sin(k * 2 * Math.PI)) // metà tempo in aria, metà a caricare
    const giu = Math.max(0, -Math.sin(k * 2 * Math.PI))
    metti(0, 0, onda(t, 3.6) * 0.25, 0, salto * 0.24 - giu * 0.06)
    metti(1, -0.08 + giu * 0.12)
    metti(2, -0.15 + giu * 0.1)
    for (const l of [-1, 1]) {
      braccio(l, 0, 2.45 + salto * 0.25, 0, 0.1 - giu * 0.5)
      gamba(l, -giu * 0.42 - (l > 0 ? salto * 0.35 : 0), 0.12, giu * 0.8 + (l > 0 ? salto * 0.9 : salto * 0.25))
    }
    metti(11, 0.12 + salto * 0.4)
  }
  if (quale === 'guardia') {
    const b = onda(t, 1.1)
    metti(0, 0, -0.35, 0, -0.07 + b * 0.022)
    metti(1, 0.1 + b * 0.02, 0.1)
    metti(2, -0.06 - b * 0.02, 0.25)
    braccio(-1, -1.0, 0.28, -1.35 + b * 0.07, -0.25)
    braccio(1, -0.55, 0.35, -2.0 + b * 0.06, -0.25)
    gamba(-1, -0.5, 0.12, 0.55 - b * 0.03)
    gamba(1, 0.28, 0.12, 0.42 + b * 0.03)
  }
  if (quale === 'forza') {
    const b = Math.max(0, onda(t, 1.5))
    metti(1, -0.06 - b * 0.03, onda(t, 6) * 0.2)
    metti(2, 0.02, onda(t, 3) * 0.3)
    for (const l of [-1, 1]) braccio(l, 0, 1.5 + b * 0.1, 0, 1.75 + b * 0.25)
    gamba(-1, 0, 0.2, 0.05)
    gamba(1, 0, 0.2, 0.05)
    metti(0, 0, 0, 0, -0.02)
  }
  if (quale === 'balla') {
    const a = onda(t, 1), b = Math.abs(onda(t, 1))
    metti(0, 0, a * 0.35, a * 0.05, -0.08 + b * 0.06)
    metti(1, 0.05, -a * 0.25, a * 0.14)
    metti(2, b * 0.1, a * 0.2, -a * 0.16)
    braccio(-1, -0.9 - a * 0.5, 0.35, -1.5 + a * 0.3)
    braccio(1, -0.9 + a * 0.5, 0.35, -1.5 - a * 0.3)
    gamba(-1, -0.25 - Math.max(0, a) * 0.4, 0.1, 0.5 + Math.max(0, a) * 0.6)
    gamba(1, -0.25 - Math.max(0, -a) * 0.4, 0.1, 0.5 + Math.max(0, -a) * 0.6)
  }
  if (quale === 'sfida') {
    // un braccio punta avanti, l'altro sul fianco
    metti(0, 0, 0.22, 0, -0.01)
    metti(1, 0.06, -0.12, 0)
    metti(2, 0.05 + r * 0.02, -0.08, 0.06)
    braccio(1, -1.45 + r * 0.03, 0.06, -0.08)
    braccio(-1, 0.25, 0.85, 0, -1.6)
    gamba(-1, 0.12, 0.16, 0.05)
    gamba(1, -0.16, 0.12, 0.1)
  }
  if (quale === 'inchino') {
    const k = Math.max(0, Math.min(1, 1.4 * Math.sin((t % 4) / 4 * Math.PI) - 0.2)), s = k * k * (3 - 2 * k)
    metti(1, 0.02 + s * 0.75)
    metti(2, s * 0.25)
    braccio(-1, -0.05 - s * 0.7, 0.2 + s * 0.1, -0.3 - s * 1.5, -s * 0.5)
    braccio(1, 0.1 + s * 0.5, 0.2 + s * 0.9, -0.3 + s * 0.1)
    gamba(-1, -s * 0.12, 0.07, 0.03 + s * 0.12)
    gamba(1, s * 0.2, 0.07, 0.03)
    metti(11, 0.05 + s * 0.12)
  }
  return g
}
