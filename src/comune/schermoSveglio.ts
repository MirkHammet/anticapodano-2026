import { useEffect } from 'react'

/** Lo schermo non si spegne finché la pagina è aperta: telefoni, regia e TV. Il blocco si riprende quando la pagina torna visibile. */
export function useSchermoSveglio() {
  useEffect(() => {
    let blocco: WakeLockSentinel | null = null
    const prendi = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator) || (blocco && !blocco.released)) return
      blocco = await navigator.wakeLock.request('screen').catch(() => null)
    }
    prendi()
    const t = window.setInterval(prendi, 60_000)
    document.addEventListener('visibilitychange', prendi)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', prendi)
      blocco?.release().catch(() => undefined)
    }
  }, [])
}
