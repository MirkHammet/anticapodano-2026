import { cifre, mancano, useAdesso } from '../../comune/orologio'
import { Cifre, Fondo, T, entro } from '../../comune/televideo/Teletext'
import { useClassifica, useSerata } from '../../comune/serata'
import { PaginaTv } from '../../tv/PaginaTv'

/** Finché nessuno ha punti: cosa c'è stasera, con i numeri di pagina veri. */
const STASERA: [string, number][] = [['Gli anni dal 1990 al 2000', 110], ['Squizz', 300], ['Scontro tra icone', 350], ['Ruota del Bucio de culo', 400], ['Asta in lire', 500], ['Missioni segrete', 600]]
const RAPIDI = [['Squizz', 'rosso', 'bianco'], ['Icone', 'verde', 'nero'], ['Asta', 'giallo', 'nero'], ['Missioni', 'ciano', 'nero']] as const

export default function AttesaTv() {
  const { serata } = useSerata()
  const righe = useClassifica()
  const ora = useAdesso()
  if (!serata) return null
  const m = mancano(serata.mezzanotte, ora)
  const primi = (righe ?? []).filter((r) => r.totale > 0).slice(0, 5)
  return (
    <PaginaTv pagina={100}>
      <T r={2} centro tinta="ciano">
        {m.totale_s === 0 ? 'È GIÀ IL FUTURO' : m.giorni ? `ALLA MEZZANOTTE ${m.giorni === 1 ? 'MANCA UN GIORNO' : `MANCANO ${m.giorni} GIORNI`} E` : 'MANCANO ALLA MEZZANOTTE'}
      </T>
      <Cifre r={4} testo={m.totale_s === 0 ? '2000' : cifre(m)} />
      <Fondo r={10.5} tinta="blu" />
      {primi.length ? (
        <>
          <T r={10.5} c={1}>CLASSIFICA</T><T r={10.5} fine={39}>PUNTI</T>
          {primi.map((r, i) => (
            <span key={r.profilo_id}>
              <T r={12 + i * 2.2} fine={2} tinta="verde" doppia>{r.posto}</T><T r={12 + i * 2.2} c={4} doppia>{entro(r.nome, 28)}</T><T r={12 + i * 2.2} fine={39} tinta="giallo" doppia>{r.totale}</T>
            </span>
          ))}
        </>
      ) : (
        <>
          <T r={10.5} c={1}>STASERA</T><T r={10.5} fine={39}>PAGINA</T>
          {STASERA.map(([nome, pagina], i) => <span key={nome}><T r={12 + i * 2} c={1}>{nome.padEnd(34, '.')}</T><T r={12 + i * 2} fine={39} tinta="giallo">{pagina}</T></span>)}
        </>
      )}
      {RAPIDI.map(([nome, fondo, tinta], i) => <span key={nome}><Fondo r={24} c={i * 10} colonne={10} tinta={fondo} /><T r={24} c={i * 10 + Math.floor((10 - nome.length) / 2)} tinta={tinta}>{nome}</T></span>)}
    </PaginaTv>
  )
}
