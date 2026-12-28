// Analisi di una foto: punti del volto, sagoma di testa e capelli, colori. Gira tutto nel browser.
import { FaceLandmarker, ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision'
let P
let base = '/avatar/'
/** Cartella da cui il browser scarica i modelli, con la barra finale. */
export const daCartella = (u) => {
  base = u
}
const carica = () =>
  (P ??= (async () => {
    const f = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }
    const lm = await FaceLandmarker.createFromOptions(f, {
      baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      minFaceDetectionConfidence: 0.2,
      minFacePresenceConfidence: 0.2,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: true,
    })
    const sg = await ImageSegmenter.createFromOptions(f, {
      baseOptions: { modelAssetPath: base + 'selfie.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputCategoryMask: true,
      outputConfidenceMasks: false,
    })
    return { lm, sg }
  })().catch((e) => {
    P = undefined
    throw e
  }))
/** Altezza diviso larghezza della foto. */
export const rapporto = (im) => (im.naturalHeight || im.height) / (im.naturalWidth || im.width)
/** Quadrato raddrizzato attorno all'ovale, con un po' di margine. */
export function ritaglio(im, o, S) {
  const w = im.naturalWidth || im.width,
    h = im.naturalHeight || im.height,
    c = document.createElement('canvas'),
    x = c.getContext('2d', { willReadFrequently: true }),
    k = S / (o.h * h * 2.1)
  c.width = c.height = S
  x.translate(S / 2, S * 0.55)
  x.rotate((-(o.r || 0) * Math.PI) / 180)
  x.scale(k, k)
  x.imageSmoothingQuality = 'high'
  x.drawImage(im, -o.x * w, -o.y * h)
  return c
}
export async function analizza(img, ovale, S = 512) {
  if (ovale) img = ritaglio(img, ovale, 640)
  const { lm, sg } = await carica()
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d', { willReadFrequently: true })
  x.fillStyle = '#888'
  x.fillRect(0, 0, S, S)
  const w = img.naturalWidth || img.width,
    h = img.naturalHeight || img.height
  // primo giro: trova il volto ovunque nella foto, secondo giro: ritaglio stretto
  const k0 = S / Math.max(w, h)
  x.drawImage(img, (S - w * k0) / 2, (S - h * k0) / 2, w * k0, h * k0)
  let r = lm.detect(c)
  if (!r.faceLandmarks.length) return null
  const p = r.faceLandmarks[0],
    xs = p.map((q) => q.x),
    ys = p.map((q) => q.y),
    cx = ((Math.min(...xs) + Math.max(...xs)) / 2) * S,
    cy = ((Math.min(...ys) + Math.max(...ys)) / 2) * S,
    fh = Math.max(Math.max(...ys) - Math.min(...ys), (Math.max(...xs) - Math.min(...xs)) * 1.2) * S
  const L = fh * 2.1,
    px = (cx - L / 2 - (S - w * k0) / 2) / k0,
    py = (cy - L * 0.55 - (S - h * k0) / 2) / k0,
    pl = L / k0
  x.fillStyle = '#888'
  x.fillRect(0, 0, S, S)
  x.imageSmoothingQuality = 'high'
  x.drawImage(img, px, py, pl, pl, 0, 0, S, S)
  r = lm.detect(c)
  if (!r.faceLandmarks.length) return null
  const m = sg.segment(c).categoryMask
  const mask = { w: m.width, h: m.height, d: m.getAsUint8Array().slice() }
  m.close()
  const bs = {}
  for (const k of r.faceBlendshapes?.[0]?.categories || []) bs[k.categoryName] = k.score
  return { foto: c, S, bs, pt: r.faceLandmarks[0].map((q) => [q.x, q.y, q.z]), mat: r.facialTransformationMatrixes[0].data, mask }
}
