export type Modello = { readonly alto: number }
export function leggi(base64: string): Modello
/** Mette il modello nel contenitore e lo fa girare finché non si chiama `via`. Lancia un errore se la TV non ha WebGL. */
export function mostra(dove: HTMLElement, modello: Modello, colore: string, oro: boolean): { oro(si: boolean): void; via(): void }
