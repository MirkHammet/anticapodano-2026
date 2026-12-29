import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { inApp, sistema } from './Installa'
import { Finestra } from './win98/Win98'

type Stato = 'avvio' | 'pronta' | 'negata' | 'assente'

/** Fotocamera dentro l'app: con il solo campo file alcuni Android non la aprono. Se non va, resta quella del telefono. */
export function Fotocamera({ chiudi, usa }: { chiudi: () => void; usa: (foto: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [fronte, setFronte] = useState(true)
  const [giro, setGiro] = useState(0)
  const [stato, setStato] = useState<Stato>('avvio')
  const [scatto, setScatto] = useState<{ foto: Blob; url: string } | null>(null)
  useEffect(() => {
    let vivo = true
    let flusso: MediaStream | null = null
    const accendi = async () => {
      setStato('avvio')
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: fronte ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
        if (!vivo) return s.getTracks().forEach((t) => t.stop())
        flusso = s
        video.current!.srcObject = s
        await video.current!.play().catch(() => undefined)
        if (vivo) setStato('pronta')
      } catch (e) {
        if (vivo) setStato(e instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(e.name) ? 'negata' : 'assente')
      }
    }
    accendi()
    return () => { vivo = false; flusso?.getTracks().forEach((t) => t.stop()) }
  }, [fronte, giro])
  useEffect(() => () => { if (scatto) URL.revokeObjectURL(scatto.url) }, [scatto])

  const scatta = () => {
    const v = video.current!
    if (!v.videoWidth) return
    const tela = document.createElement('canvas')
    tela.width = v.videoWidth
    tela.height = v.videoHeight
    const x = tela.getContext('2d')!
    // Quella davanti si salva come la vedi, allo specchio.
    if (fronte) { x.translate(tela.width, 0); x.scale(-1, 1) }
    x.drawImage(v, 0, 0)
    tela.toBlob((foto) => foto && setScatto({ foto, url: URL.createObjectURL(foto) }), 'image/jpeg', 0.9)
  }
  const guasta = stato === 'negata' || stato === 'assente'
  return createPortal(
    <div className="w98 sopra-tutto" role="dialog" aria-modal="true" aria-label="Fotocamera">
      <Finestra titolo="Fotocamera" icona="persona" avviso chiudi={chiudi} className="fotocamera">
        {guasta ? (
          <>
            <p><b>{stato === 'negata' ? 'Il telefono non dà la fotocamera all\'app.' : 'Da qui la fotocamera non parte.'}</b></p>
            {stato === 'assente' ? <p>Se hai aperto il link dentro un'altra app, per esempio WhatsApp, aprilo nel browser. Oppure usa la galleria.</p>
              : sistema() === 'ios' ? <p>Apri Impostazioni, poi Safari, poi Fotocamera, e scegli Consenti.</p>
                : inApp() ? <p>Tieni premuta l'icona dell'app, tocca Informazioni, poi Autorizzazioni, e consenti la fotocamera.</p>
                  : <p>Tocca l'icona accanto all'indirizzo, poi Autorizzazioni, e consenti la fotocamera.</p>}
            <button className="w98-principale" onClick={() => setGiro(giro + 1)}>Riprova</button>
            <label className="tasto-foto">Usa quella del telefono
              <input type="file" accept="image/*" capture="user" onChange={(e) => { const f = e.target.files?.[0]; if (f) usa(f) }} />
            </label>
          </>
        ) : (
          <div className="fotocamera-vista">
            <video ref={video} className={fronte ? 'specchio' : ''} playsInline muted autoPlay />
            {scatto && <img src={scatto.url} alt="La foto appena scattata" />}
            {stato === 'avvio' && <p>Accendo la fotocamera...</p>}
          </div>
        )}
        <div className="fotocamera-tasti">
          {scatto ? <><button onClick={() => setScatto(null)}>Rifalla</button><button className="w98-principale" onClick={() => usa(scatto.foto)}>Usa questa</button></>
            : <><button onClick={chiudi}>Annulla</button>{stato === 'pronta' && <><button onClick={() => setFronte(!fronte)}>Gira</button><button className="w98-principale" onClick={scatta}>Scatta</button></>}</>}
        </div>
      </Finestra>
    </div>,
    document.body,
  )
}
