import { useClassifica } from '../../comune/serata'
import { useSessione } from '../../comune/sessione'
import { Fondo, FoglioElastico, T, entro } from '../../comune/televideo/Teletext'

export default function Classifica() {
  const righe = useClassifica()
  const { profilo } = useSessione()
  const io = righe?.findIndex((r) => r.profilo_id === profilo?.id) ?? -1
  const davanti = righe && io > 0 ? righe[io - 1] : null, dietro = righe && io >= 0 ? righe[io + 1] : null
  return (
    <section className="classifica">
      <FoglioElastico colonne={24} righe={26}>
        <Fondo r={0} righe={2} tinta="blu" />
        <T r={0} c={1} tinta="giallo" doppia come="h2">CLASSIFICA</T><T r={0} fine={23} doppia>PUNTI</T>
        {!righe && <T r={8} centro tinta="ciano">Attendere, prego...</T>}
        {righe?.slice(0, 10).map((r, i) => (
          <span key={r.profilo_id}>
            {i === io ? <Fondo r={2.6 + i * 2.1} righe={2} tinta="giallo" /> : i % 2 === 0 && <Fondo r={2.6 + i * 2.1} righe={2} tinta="notte" />}
            <T r={2.6 + i * 2.1} fine={2} tinta={i === io ? 'nero' : 'verde'} doppia>{r.posto}</T>
            <T r={2.6 + i * 2.1} c={3} tinta={i === io ? 'nero' : 'bianco'} doppia>{entro(r.nome, 15)}</T>
            <T r={2.6 + i * 2.1} fine={23} tinta={i === io ? 'nero' : 'giallo'} doppia>{r.totale}</T>
          </span>
        ))}
        {righe && io >= 0 && (
          <T r={24.6} c={1} tinta="ciano">{davanti && davanti.totale > righe[io].totale ? `A ${davanti.totale - righe[io].totale} da ${entro(davanti.nome, 14)}`
            : dietro ? `In testa, a ${righe[io].totale - dietro.totale} dal 2°` : 'Da solo in testa'}</T>
        )}
      </FoglioElastico>
    </section>
  )
}
