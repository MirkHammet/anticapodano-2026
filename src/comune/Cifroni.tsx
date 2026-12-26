// Cifre a quadrettoni come i titoli del Televideo, disegnate a mano: restano nitide a qualsiasi grandezza.
const FORME: Record<string, string[]> = {
  '0': ['1111', '1001', '1001', '1001', '1111'],
  '1': ['0110', '0010', '0010', '0010', '0111'],
  '2': ['1111', '0001', '1111', '1000', '1111'],
  '3': ['1111', '0001', '0111', '0001', '1111'],
  '4': ['1001', '1001', '1111', '0001', '0001'],
  '5': ['1111', '1000', '1111', '0001', '1111'],
  '6': ['1111', '1000', '1111', '1001', '1111'],
  '7': ['1111', '0001', '0010', '0010', '0010'],
  '8': ['1111', '1001', '1111', '1001', '1111'],
  '9': ['1111', '1001', '1111', '0001', '1111'],
  ':': ['0', '1', '0', '1', '0'],
}

export function Cifroni({ testo, className }: { testo: string; className?: string }) {
  let x = 0
  const quadretti: string[] = []
  for (const c of testo) {
    const forma = FORME[c]
    if (!forma) continue
    forma.forEach((riga, y) => [...riga].forEach((v, dx) => v === '1' && quadretti.push(`M${x + dx} ${y}h1v1h-1z`)))
    x += forma[0].length + 1
  }
  return (
    <svg className={`cifroni ${className ?? ''}`} viewBox={`0 0 ${Math.max(1, x - 1)} 5`} role="img" aria-label={testo} shapeRendering="crispEdges">
      <path d={quadretti.join('')} fill="currentColor" />
    </svg>
  )
}
