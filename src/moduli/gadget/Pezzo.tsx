/** Il pezzo presentato in TV. Riempie il contenitore, che ne decide la misura. Quando il foil si rivela cambia solo `oro`. */
export function Pezzo({ immagine }: { gadget: number; oro: boolean; immagine?: string }) {
  return <div className="ga-pezzo">{immagine && <img src={immagine} alt="" />}</div>
}
