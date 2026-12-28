import type { ReactNode } from 'react'
import { Testata } from '../comune/Testata'
import { useSerata } from '../comune/serata'

/** Una pagina di Televideo a tutto schermo. */
export function Televideo({ pagina, children }: { pagina: number; children: ReactNode }) {
  const { serata } = useSerata()
  return <><Testata pagina={pagina} anno={serata?.anno} secondi /><main>{children}</main></>
}
