import type { Fase } from './motore'

export function Tempo({ fase, secondi, resta }: { fase: Fase; secondi: number; resta: number }) {
  if (fase === 'esito') return null
  return (
    <div className="sq-tempo" role="timer">
      <div style={{ width: `${fase === 'pronti' ? 100 : resta * 100}%` }} className={fase === 'rispondi' && secondi <= 5 ? 'poco' : ''} />
      <span>{fase === 'pronti' ? 'Pronti...' : secondi}</span>
    </div>
  )
}
