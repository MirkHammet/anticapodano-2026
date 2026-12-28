// Motore 3D in stile PlayStation 1: luce per vertice, texture lisce, colori a 15 bit con retinatura leggera.
import * as THREE from 'three'
export { THREE }
export const PI = Math.PI,
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  ease = (t) => {
    t = clamp(t)
    return t * t * (3 - 2 * t)
  },
  back = (t) => {
    t = clamp(t)
    const s = 1.7
    t -= 1
    return t * t * ((s + 1) * t + s) + 1
  }
export const rng = (s) => () => {
  s |= 0
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const hex = (c) => new THREE.Color(c)
// ---- materiale PS1: vertici a scatti, texture affine, luce per vertice, nebbia
const L = {
  L: { value: new THREE.Vector3(-0.5, 0.8, 0.6).normalize() },
  lc: { value: new THREE.Vector3(0.75, 0.72, 0.8) },
  amb: { value: new THREE.Vector3(0.35, 0.33, 0.42) },
  und: { value: new THREE.Vector3(0, 0, 0) },
  fogc: { value: new THREE.Vector3(0.05, 0.02, 0.1) },
  fog: { value: new THREE.Vector2(10, 30) },
  res: { value: new THREE.Vector2(320, 180) },
  flash: { value: 0 },
}
export const G = L
export function mat(map, o = {}) {
  return new THREE.ShaderMaterial({
    side: o.side ?? THREE.DoubleSide,
    transparent: !!o.add,
    ...(o.add ? { blending: THREE.AdditiveBlending, depthWrite: false } : {}),
    uniforms: {
      ...L,
      map: { value: map || white() },
      tint: { value: new THREE.Color(o.c ?? 0xffffff) },
      em: { value: o.em ?? 0 },
      off: { value: new THREE.Vector2(0, 0) },
      rep: { value: new THREE.Vector2(...(o.rep || [1, 1])) },
      aff: { value: o.aff ?? 0.55 },
      hit: { value: 0 },
      nofog: { value: o.nofog ? 1 : 0 },
    },
    vertexShader: `uniform vec3 L,lc,amb,und;uniform vec2 fog,res,off,rep;uniform float aff,flash,em,nofog;varying vec3 vC;varying vec2 vU;varying float vW,vF;
  void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vec4 p=projectionMatrix*mv;vec2 h=res*.5;p.xy=(floor(p.xy/p.w*h)+.5)/h*p.w;gl_Position=p;
  vec3 n=normalize(mat3(modelMatrix)*normal);float d=max(dot(n,L),0.);vC=mix(amb+d*lc+max(-n.y*.6+.4,0.)*und+flash*vec3(.5,.55,.8)*max(n.y*.5+.6,0.),vec3(1.),em);
  float w=mix(1.,p.w,aff);vU=(uv*rep+off)*w;vW=w;vF=nofog>.5?0.:clamp((-mv.z-fog.x)/(fog.y-fog.x),0.,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform vec3 tint,fogc;uniform float hit;varying vec3 vC;varying vec2 vU;varying float vW,vF;
  void main(){vec4 t=texture2D(map,vU/vW);if(t.a<.5)discard;vec3 c=t.rgb*tint*vC;c=mix(c,vec3(1.),hit);gl_FragColor=${o.add ? 'vec4(c*(1.-vF)*' + (o.add === true ? 1 : o.add).toFixed(2) + ',1.)' : 'vec4(mix(c,fogc,vF),1.)'};}`,
  })
}
let _w
function white() {
  if (!_w)
    _w = tex(2, 2, (c) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, 2, 2)
    })
  return _w
}
export function cv(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export function tex(w, h, f, rep) {
  const q = Math.max(1, Math.min(4, Math.floor(256 / Math.max(w, h))))
  const c = cv(w * q, h * q),
    x = c.getContext('2d')
  x.scale(q, q)
  f(x, w, h)
  const t = new THREE.CanvasTexture(c)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.generateMipmaps = false
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (rep) t.repeat.set(...rep)
  return t
}
export function noise(x, w, h, cols, s = 1, seed = 7) {
  if (!w || !h) return
  const r = rng(seed)
  x.fillStyle = cols[0]
  x.fillRect(0, 0, w, h)
  const n = Math.min(900, (((w * h) / (s * s)) * 1.4) | 0)
  for (let k = 0; k < n; k++) {
    x.fillStyle = cols[(r() * cols.length) | 0]
    x.globalAlpha = 0.25 + r() * 0.45
    const a = s * (0.5 + r() * 1.6),
      b = s * (0.4 + r() * 1.2)
    x.beginPath()
    x.ellipse(r() * w, r() * h, a, b, r() * 3, 0, 7)
    x.fill()
  }
  x.globalAlpha = 1
}
export const bricks = (a, b, m, seed = 3, W = 64, H = 64, bw = 16, bh = 8) =>
  tex(W, H, (x) => {
    noise(x, W, H, a, 1, seed)
    const r = rng(seed)
    for (let j = 0; j < H / bh; j++)
      for (let i = -1; i < W / bw; i++) {
        const ox = i * bw + ((j % 2) * bw) / 2
        x.globalAlpha = 0.35 * r()
        x.fillStyle = b
        x.fillRect(ox, j * bh, bw, bh)
        x.globalAlpha = 1
        x.fillStyle = m
        x.fillRect(ox, j * bh, bw, 1)
        x.fillRect(ox, j * bh, 1, bh)
        x.fillStyle = 'rgba(255,255,255,.18)'
        x.fillRect(ox + 1, j * bh + 1, bw - 1, 1)
      }
  })
// ---- modelli
export function box(w, h, d, m, x = 0, y = 0, z = 0, seg = 1) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, 1)
  const o = new THREE.Mesh(g, m)
  o.position.set(x, y, z)
  return o
}
export function cone(r1, r2, h, n, m, x = 0, y = 0, z = 0, open = false) {
  const g = new THREE.CylinderGeometry(r1, r2, h, n >= 8 ? n * 2 : n == 6 || n == 5 ? n + 4 : n, 1, open)
  const o = new THREE.Mesh(g, m)
  o.position.set(x, y, z)
  return o
}
export function ball(r, m, x = 0, y = 0, z = 0, a = 6, b = 4) {
  const g = new THREE.SphereGeometry(r, a * 2, b * 2)
  const o = new THREE.Mesh(g, m)
  o.position.set(x, y, z)
  return o
}
export function lathe(pts, n, m) {
  const g = new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(...p)),
    n * 2,
  )
  return new THREE.Mesh(g, m)
}
export function plane(w, h, m, seg = 1) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, seg, seg), m)
}
export function grp(...o) {
  const g = new THREE.Group()
  o.forEach((k) => k && g.add(k))
  return g
}
// ---- motore
export const Q = { k3: 2, k: 3 }
// ---- facce piane con un filo di sfumatura, come i modelli dell'epoca. Si applica una volta per geometria
export function spigola(g, morb = 0.28) {
  if (g.userData.sp || g.type == 'PlaneGeometry' || g.type == 'CircleGeometry') return g
  const n0 = g.attributes.normal && g.attributes.normal.clone()
  if (n0) {
    g.setAttribute('_n', n0)
  }
  const h = g.index ? g.toNonIndexed() : g
  const p = h.attributes.position,
    m = h.attributes._n || h.attributes.normal,
    N = new Float32Array(p.count * 3),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    q = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    b.sub(a)
    c.sub(a)
    b.cross(c)
    const ok = b.lengthSq() > 1e-14
    b.normalize()
    for (let k = 0; k < 3; k++) {
      q.fromBufferAttribute(m, i + k)
      const s = ok && q.dot(b) < 0 ? -1 : 1
      q.lerp(ok ? c.copy(b).multiplyScalar(s) : q, 1 - morb).normalize()
      N.set([q.x, q.y, q.z], (i + k) * 3)
    }
  }
  h.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  h.deleteAttribute && h.attributes._n && h.deleteAttribute('_n')
  h.userData.sp = 1
  for (const r of g.groups) if (h != g) h.addGroup(r.start, r.count, r.materialIndex)
  return h
}
export class Stage {
  constructor(W, H, fov = 40, k, alfa = false) {
    this.W = W
    this.H = H
    this.K = k || (W > 200 ? Q.k : 4)
    this.K3 = W > 200 ? Q.k3 : 3
    const a = this.K3
    this.r = new THREE.WebGLRenderer({ canvas: cv(W * a, H * a), antialias: true, preserveDrawingBuffer: true, alpha: alfa })
    this.c = this.r.domElement
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace
    THREE.ColorManagement.enabled = false
    this.r.setSize(W * a, H * a, false)
    this.s = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 100)
    this.d3 = cv(W * a, H * a)
    this.y = this.d3.getContext('2d', { willReadFrequently: true })
    this.out = cv(W * this.K, H * this.K)
    this.x = this.out.getContext('2d', { willReadFrequently: true })
    this.x.scale(this.K, this.K)
    this.x.imageSmoothingQuality = 'high'
    L.res.value.set(W * a, H * a)
  }
  bg(f) {
    this.back = cv(this.W * 3, this.H * 3)
    const x = this.back.getContext('2d')
    x.scale(3, 3)
    f(x, this.W, this.H)
    const t = new THREE.CanvasTexture(this.back)
    t.magFilter = t.minFilter = THREE.LinearFilter
    t.generateMipmaps = false
    this.s.background = t
  }
  // la retinatura a 15 bit si fa sull'immagine 3D, non sulle scritte
  render() {
    this.s.traverse((o) => {
      if (o.isMesh && !o.geometry.userData.sp) o.geometry = spigola(o.geometry)
    })
    this.r.render(this.s, this.cam)
    const w = this.d3.width,
      h = this.d3.height,
      y = this.y
    y.clearRect(0, 0, w, h)
    y.drawImage(this.c, 0, 0)
    const d = y.getImageData(0, 0, w, h),
      a = d.data,
      M = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
      k = 31
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4,
          b = ((M[(j & 3) * 4 + (i & 3)] + 0.5) / 16) * 0.8
        a[o] = Math.min(255, (Math.floor((a[o] / 255) * k + b) / k) * 255)
        a[o + 1] = Math.min(255, (Math.floor((a[o + 1] / 255) * k + b) / k) * 255)
        a[o + 2] = Math.min(255, (Math.floor((a[o + 2] / 255) * k + b) / k) * 255)
      }
    y.putImageData(d, 0, 0)
    this.x.clearRect(0, 0, this.W, this.H)
    this.x.drawImage(this.d3, 0, 0, this.W, this.H)
  }
  dither() {}
  proj(v) {
    const p = v.clone().project(this.cam)
    return [(p.x * 0.5 + 0.5) * this.W, (-p.y * 0.5 + 0.5) * this.H]
  }
}
