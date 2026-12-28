import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// I gacha in 3D per la TV. Un solo disegnatore WebGL per tutta la serata: i browser ne tengono pochi aperti.

const GIRO_S = 7
/** Si parte da tre quarti, come nelle immagini. */
const PARTENZA = 0.5
const FOV = 24
const ALZATA = 0.36

/**
 * Formato: 4 numeri a 32 bit (vertici e triangoli della figura, poi della basetta), vertici a 16 bit
 * (400 = 1 mm), triangoli a 16 bit. Asse z in alto, centro della basetta nell'origine.
 */
export function leggi(base64) {
  const b = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer
  const [va, ta, vb, tb] = new Uint32Array(b, 0, 4)
  const punti = Float32Array.from(new Int16Array(b, 16, (va + vb) * 3), (x) => x / 400)
  const facce = new Uint16Array(b, 16 + (va + vb) * 6, (ta + tb) * 3)
  const parte = (v0, v, t0, t) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(punti.slice(v0 * 3, (v0 + v) * 3), 3))
    g.setIndex(new THREE.BufferAttribute(facce.slice(t0 * 3, (t0 + t) * 3), 1))
    const liscia = toCreasedNormals(g, 0.7)
    liscia.rotateX(-Math.PI / 2)
    return liscia
  }
  let alto = 0, raggio = 0
  for (let i = 0; i < punti.length; i += 3) {
    alto = Math.max(alto, punti[i + 2])
    raggio = Math.max(raggio, Math.hypot(punti[i], punti[i + 1]))
  }
  return { figura: parte(0, va, 0, ta), basetta: parte(va, vb, ta, tb), alto, raggio }
}

let banco = null
function apriBanco() {
  if (banco) return banco
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  r.toneMapping = THREE.ACESFilmicToneMapping
  r.shadowMap.enabled = true
  r.domElement.className = 'ga-3d'
  const scena = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(r)
  scena.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  pmrem.dispose()
  const sole = new THREE.DirectionalLight('#fff4e0', 2.1)
  sole.position.set(-90, 130, 90)
  sole.castShadow = true
  sole.shadow.mapSize.set(2048, 2048)
  sole.shadow.normalBias = 0.35
  sole.shadow.radius = 3
  Object.assign(sole.shadow.camera, { left: -50, right: 50, top: 75, bottom: -40, near: 20, far: 320 })
  const lato = new THREE.DirectionalLight('#b8c8ff', 0.6)
  lato.position.set(4, 1, -2)
  const figura = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
  const basetta = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: '#1c1a20' }))
  for (const m of [figura, basetta]) m.castShadow = m.receiveShadow = true
  const piatto = new THREE.Group().add(figura, basetta)
  scena.add(sole, lato, piatto)
  banco = { r, scena, figura, basetta, piatto, camera: new THREE.PerspectiveCamera(FOV, 1, 1, 1000) }
  return banco
}

function vesti({ figura, scena }, colore, oro) {
  figura.material.color.set(oro ? '#ffb81f' : colore)
  figura.material.metalness = oro ? 1 : 0
  figura.material.roughness = oro ? 0.24 : 0.5
  scena.environmentIntensity = oro ? 1.25 : 0.3
}

/** La distanza a cui il pezzo, comunque girato, resta tutto nel riquadro. */
function inquadra(camera, m, aspetto) {
  const mezzo = m.alto / 2, v = (FOV / 2) * (Math.PI / 180), o = Math.atan(Math.tan(v) * aspetto)
  const [s, c] = [Math.sin(ALZATA), Math.cos(ALZATA)]
  let d = 0
  for (const y of [-mezzo, mezzo]) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 2 * Math.PI, x = Math.cos(a) * m.raggio, z = Math.sin(a) * m.raggio
    // In cima il pezzo è di solito più stretto della basetta: il cilindro pieno lascerebbe troppo vuoto.
    const k = y > 0 ? 0.6 : 1
    const su = y * c - z * k * s, avanti = y * s + z * k * c
    d = Math.max(d, avanti + Math.abs(su) / Math.tan(v), avanti + Math.abs(x * k) / Math.tan(o))
  }
  d *= 1.01
  camera.aspect = aspetto
  camera.position.set(0, mezzo + d * s, d * c)
  camera.lookAt(0, mezzo, 0)
  camera.updateProjectionMatrix()
}

/** Chi si mostra adesso è in cima. La macchina può coprire l'asta: quando finisce, il pezzo sotto riprende a girare. */
const pila = []

function accendi() {
  const b = apriBanco()
  const cima = pila.at(-1)
  if (!cima) {
    b.r.setAnimationLoop(null)
    b.r.domElement.remove()
    return
  }
  const { dove, modello, inizio } = cima
  b.figura.geometry = modello.figura
  b.basetta.geometry = modello.basetta
  vesti(b, cima.colore, cima.oro)
  dove.append(b.r.domElement)
  misura(cima)
  b.r.setAnimationLoop(() => {
    b.piatto.rotation.y = PARTENZA + ((performance.now() - inizio) / 1000 / GIRO_S) * 2 * Math.PI
    b.r.render(b.scena, b.camera)
  })
}

function misura({ dove, modello }) {
  const [l, a] = [dove.clientWidth || 1, dove.clientHeight || 1]
  // Il palco è disegnato a 1280x720 e poi ingrandito: qui servono i punti veri dello schermo.
  const scala = Math.min(2.5, Math.max(1, innerWidth / 1280) * devicePixelRatio)
  banco.r.setPixelRatio(1)
  banco.r.setSize(Math.round(l * scala), Math.round(a * scala), false)
  inquadra(banco.camera, modello, l / a)
}

export function mostra(dove, modello, colore, oro) {
  const mio = { dove, modello, colore, oro, inizio: performance.now() }
  apriBanco()
  pila.push(mio)
  accendi()
  const occhio = new ResizeObserver(() => { if (pila.at(-1) === mio) misura(mio) })
  occhio.observe(dove)
  return {
    oro: (si) => { mio.oro = si; if (pila.at(-1) === mio) vesti(banco, colore, si) },
    via: () => {
      occhio.disconnect()
      const cima = pila.at(-1) === mio
      pila.splice(pila.indexOf(mio), 1)
      if (cima) accendi()
    },
  }
}
