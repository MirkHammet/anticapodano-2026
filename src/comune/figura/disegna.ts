// Disegna un personaggio finito con WebGL2 e basta: niente three, così va anche sui telefoni.
// Stesso aspetto degli avatar: vertici a scatti, trame un po' storte, luce per vertice, colori a 15 bit retinati.
import { SNODI } from './pose'

export type Modello = {
  v: number
  /** Da chi dipende (-1 nessuno) e dove sta. */
  snodi: [number, number, number, number][]
  parti: { em: number; aff: number; colore?: [number, number, number]; trama?: string; p: string; n: string; u: string }[]
}
export type Vista = { /** Giro su sé stesso, in radianti. */ giro: number; /** Vicino al volto invece che figura intera. */ busto?: boolean }
export type Disegno = { disegna: (pose: Float32Array, vista: Vista) => void; libera: () => void }

const VERTICI = `#version 300 es
precision highp float;
layout(location=0) in vec4 p; layout(location=1) in vec4 n; layout(location=2) in vec2 u;
uniform mat4 S[${SNODI}]; uniform mat4 V; uniform vec2 res; uniform float em, aff;
out vec3 vC; out vec2 vU; out float vW;
const vec3 L = vec3(-.4616, .5539, .6924);
void main(){
  mat4 m = S[int(p.w)];
  vec4 q = V * (m * vec4(p.xyz / 8192., 1.));
  vec2 h = res * .5;
  q.xy = (floor(q.xy / q.w * h) + .5) / h * q.w;
  gl_Position = q;
  vec3 N = normalize(mat3(m) * n.xyz);
  vC = mix(vec3(.42,.4,.48) + max(dot(N, L), 0.) * vec3(.7,.67,.72) + max(.4 - N.y * .6, 0.) * vec3(.1,.05,.12), vec3(1.), em);
  float w = mix(1., q.w, aff);
  vU = u / 4096. * w; vW = w;
}`
const PUNTI = `#version 300 es
precision mediump float;
uniform sampler2D t; in vec3 vC; in vec2 vU; in float vW; out vec4 c;
const float M[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
void main(){
  vec4 k = texture(t, vU / vW);
  if (k.a < .5) discard;
  ivec2 i = ivec2(gl_FragCoord.xy) & 3;
  float b = (M[i.y * 4 + i.x] + .5) / 16. * .8;
  c = vec4(min(floor(min(k.rgb * vC, 1.) * 31. + b) / 31., 1.), 1.);
}`

const byte = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
type M4 = Float32Array
/** a · b, per colonne come in WebGL. */
function per(a: M4, b: M4): M4 {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}
/** Z, poi X, poi Y, come le braccia del corpo originale. */
function snodo(x: number, y: number, z: number, px: number, py: number, pz: number): M4 {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
  return new Float32Array([
    e * c - f * b * d, f * c + e * b * d, -a * d, 0,
    -f * a, e * a, b, 0,
    e * d + f * b * c, f * d - e * b * c, a * c, 0,
    px, py, pz, 1,
  ])
}

/** Null se il telefono non ha WebGL2: chi chiama tiene l'immagine. */
export async function prepara(tela: HTMLCanvasElement, m: Modello): Promise<Disegno | null> {
  const trame = await Promise.all(m.parti.map(async (p) => {
    if (!p.trama) return null
    const i = new Image()
    i.src = p.trama
    await i.decode()
    return i
  }))
  const g = tela.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!g) return null
  const programma = g.createProgram()!
  for (const [tipo, testo] of [[g.VERTEX_SHADER, VERTICI], [g.FRAGMENT_SHADER, PUNTI]] as const) {
    const s = g.createShader(tipo)!
    g.shaderSource(s, testo)
    g.compileShader(s)
    g.attachShader(programma, s)
  }
  g.linkProgram(programma)
  if (!g.getProgramParameter(programma, g.LINK_STATUS)) return null
  g.useProgram(programma)
  const u = (n: string) => g.getUniformLocation(programma, n)
  const [uS, uV, uRes, uEm, uAff] = [u('S'), u('V'), u('res'), u('em'), u('aff')]
  const parti = m.parti.map((p, i) => {
    const vao = g.createVertexArray()
    g.bindVertexArray(vao)
    const punti = byte(p.p)
    ;([[punti, 4, g.SHORT], [byte(p.n), 4, g.BYTE], [byte(p.u), 2, g.SHORT]] as const).forEach(([dati, n, tipo], k) => {
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
      g.bufferData(g.ARRAY_BUFFER, dati, g.STATIC_DRAW)
      g.enableVertexAttribArray(k)
      g.vertexAttribPointer(k, n, tipo, false, 0, 0)
    })
    const trama = g.createTexture()
    g.bindTexture(g.TEXTURE_2D, trama)
    if (trame[i]) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, trame[i])
    else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([...(p.colore ?? [255, 255, 255]), 255]))
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
    return { vao, trama, quanti: punti.length / 8, em: p.em, aff: p.aff }
  })
  g.enable(g.DEPTH_TEST)
  g.clearColor(0, 0, 0, 0)
  const S = new Float32Array(SNODI * 16)
  return {
    disegna(pose, { giro, busto }) {
      const [w, h] = [tela.width, tela.height]
      g.viewport(0, 0, w, h)
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
      const mondo: M4[] = []
      m.snodi.forEach(([su, x, y, z], i) => {
        const k = i * 4
        // la testa resta dritta di fianco: x prima di z conta solo per le braccia, gli altri angoli sono piccoli
        const q = snodo(pose[k], pose[k + 1], pose[k + 2], x, y + pose[k + 3], z)
        mondo[i] = per(su < 0 ? snodo(0, giro, 0, 0, 0, 0) : mondo[su], q)
        S.set(mondo[i], i * 16)
      })
      // figura intera: dai piedi alle braccia alzate; busto: spalle e testa
      const [alto, centro] = busto ? [2.1, 2.5] : [3.8, 1.8]
      const fov = busto ? 0.42 : 0.5
      const largo = w / h
      const d = Math.max(alto, (busto ? 1.9 : 2.7) / largo) / 2 / Math.tan(fov / 2)
      const f = 1 / Math.tan(fov / 2), v = d - 3, l = d + 4
      const P = new Float32Array([f / largo, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + v) / (v - l), -1, 0, 0, (2 * l * v) / (v - l), 0])
      const V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -centro, -d, 1])
      g.uniformMatrix4fv(uS, false, S)
      g.uniformMatrix4fv(uV, false, per(P, V))
      g.uniform2f(uRes, w, h)
      for (const p of parti) {
        g.bindVertexArray(p.vao)
        g.bindTexture(g.TEXTURE_2D, p.trama)
        g.uniform1f(uEm, p.em)
        g.uniform1f(uAff, p.aff)
        g.drawArrays(g.TRIANGLES, 0, p.quanti)
      }
    },
    libera: () => g.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
