import type { ReactNode } from 'react'

const FONDI = ['#6fa6dd', '#ffdf9c', '#bdeedd', '#ffd3b0']

/** Figurina dell'album. Chi manca si vede solo in ombra, col suo numero. */
export function Figurina({ numero, immagine, nome, quanti, foil, scelta, antinatale, tocca, disabled }: {
  numero: number; immagine?: string; nome: string; quanti: number; foil?: boolean; scelta?: boolean; antinatale?: boolean; tocca?: () => void; disabled?: boolean
}) {
  const dentro: ReactNode = (
    <>
      {immagine && <img src={immagine} alt="" />}
      {quanti ? <b className="ga-num">{numero}</b> : <b className="ga-manca">{numero}</b>}
      {quanti > 1 && <b className="ga-quanti">x{quanti}</b>}
      {foil ? <b className="ga-segno foil">FOIL</b> : antinatale && <b className="ga-segno">Antinatale</b>}
    </>
  )
  const classe = `ga-figurina ${quanti ? '' : 'vuota'} ${foil ? 'foil' : ''} ${scelta ? 'scelta' : ''}`
  const detto = `${quanti ? nome : `Gacha ${numero}, manca`}${foil ? ', foil' : ''}${quanti > 1 ? `, ${quanti} pezzi` : ''}`
  const stile = { backgroundColor: quanti ? FONDI[numero % FONDI.length] : undefined }
  return tocca ? <button type="button" className={classe} style={stile} aria-label={detto} aria-pressed={scelta} disabled={disabled} onClick={tocca}>{dentro}</button>
    : <div className={classe} style={stile} role="img" aria-label={detto}>{dentro}</div>
}
