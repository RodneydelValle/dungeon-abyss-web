// Árboles pintados (pedido 13-12: «los árboles deben ser más bonitos, menos low poly y más grandes y gruesos»; el
// dueño eligió el estilo Small Magic). Un tronco grueso que se abre en ramas, con raíces que asoman, y una copa de
// miles de pinceladas de hojas que miran a la cámara y se mecen con el viento.
//
// Adaptación de Small Magic v2.2.1 (MIT, Copyright (c) 2026 Patch). Originales sin tocar en terceros/small_magic/:
// meadow_world.js (tree, pine, clump, trunk), paint.js (la forma de cada pincelada y la corteza en planos), shape.js
// (roll, knead, ball) y noise.js. Lo que cambió:
//  - sin magia (quemar, helar, arrancar, romper en partes) ni la tierra bajo las raíces;
//  - luz y sombras de three: MeshLambertMaterial con el sol de la zona y su sombra real (src/sombras.js). Cada
//    pincelada se ilumina con la normal de la copa en ese punto, no con la de su cuadradito; la corteza también recibe
//    y proyecta sombra;
//  - menos pinceladas por copa y una versión lejana más simple con el mismo esqueleto (THREE.LOD): el bosque tiene ~200;
//  - cada especie se arma en unas pocas variantes y se repite girada y escalada (las mallas se comparten);
//  - el sauce (cortinas de hojas que cuelgan) y el ciprés (pino angosto) son nuevos.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LEJOS = 55;   // metros desde los que se dibuja la versión simple de cada árbol

// ---------- ruido y dado con semilla (noise.js de Small Magic) ----------
const perm = new Uint8Array(512);
{
  let s = 20261110;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y) => ((h & 1) ? -x : x) + ((h & 2) ? -y : y);
function noise(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y, l = (p, q, t) => p + (q - p) * t;
  return l(l(grad(perm[a], x, y), grad(perm[b], x - 1, y), u), l(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u), v) * 1.4;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// ---------- formas hechas a mano (shape.js de Small Magic) ----------
function smooth(g) {
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}
const n3 = (x, y, z, s) => 0.6 * noise(x + s, y + z * 0.71) + 0.6 * noise(z - s * 1.3, x * 0.83 - y * 0.57 + 5);
// Amasa una pieza fuera de lo perfecto: `amount` hacia adentro o afuera, en bultos de `grain` por metro.
function knead(g, amount = 0.02, grain = 1.6, seed = 1) {
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = amount * n3(v.x * grain, v.y * grain, v.z * grain, seed);
    p.setXYZ(i, v.x + n.getX(i) * k, v.y + n.getY(i) * k, v.z + n.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
// Un rollo amasado entre las manos: pasa por `points`, del grosor `radius` (número, o función de 0 a 1 a lo largo),
// con las puntas redondeadas.
function roll(points, radius, { around = 8, every = 0.14 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), len = curve.getLength(), R = typeof radius === 'function' ? radius : () => radius;
  const n = Math.max(3, Math.round(len / every)), e0 = Math.min(R(0), len * 0.35), e1 = Math.min(R(1), len * 0.35), stops = [];
  for (const k of [0, 0.1, 0.32, 0.66]) stops.push((k * e0) / len);
  for (let i = 0; i <= n; i++) stops.push((e0 + (len - e0 - e1) * (i / n)) / len);
  for (const k of [0.66, 0.32, 0.1, 0]) stops.push(1 - (k * e1) / len);
  const pos = [], index = [], p = new THREE.Vector3(), t = new THREE.Vector3(), nrm = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(), m = stops.length;
  curve.getTangentAt(0, t);
  if (Math.abs(t.y) > 0.9) nrm.set(1, 0, 0);
  stops.forEach((u) => {
    curve.getPointAt(u, p); curve.getTangentAt(u, t);
    nrm.addScaledVector(t, -nrm.dot(t)).normalize(); b.crossVectors(t, nrm);
    const s = u * len;
    let r = R(u);
    if (s < e0) r *= Math.sqrt(Math.max(0, 1 - (1 - s / e0) ** 2)); else if (len - s < e1) r *= Math.sqrt(Math.max(0, 1 - (1 - (len - s) / e1) ** 2));
    for (let k = 0; k < around; k++) {
      const a = (k / around) * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      pos.push(p.x + nrm.x * ca + b.x * sa, p.y + nrm.y * ca + b.y * sa, p.z + nrm.z * ca + b.z * sa);
    }
  });
  for (let i = 0; i < m - 1; i++) for (let k = 0; k < around; k++) {
    const k1 = (k + 1) % around, a = i * around + k, a1 = i * around + k1, c = (i + 1) * around + k, c1 = (i + 1) * around + k1;
    index.push(a, a1, c, a1, c1, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return smooth(g);
}

// ---------- colores de las copas (de lo hondo y oscuro a la punta al sol) ----------
const C = (h) => new THREE.Color(h);
export const PALETAS = {
  verde: { ramp: ['#0f4a3a', '#1f7a3c', '#4fa83a', '#9fd040', '#e2e85a'], oro: '#f4d84a' },
  calido: { ramp: ['#1f5236', '#3c8a3a', '#84b838', '#cfd844', '#f6ec6a'], oro: '#ffd24a' },
  abedul: { ramp: ['#245a2c', '#3f8a34', '#86be3e', '#cde05a', '#f2f286'], oro: '#ffe066' },
  arrayan: { ramp: ['#0b3626', '#16562e', '#2a7634', '#5e9e3a', '#a8c852'] },
  sauce: { ramp: ['#24502e', '#447e38', '#7cae44', '#b4d468', '#e0ec98'] },
  pino: { ramp: ['#062a30', '#0d4038', '#1b5c40', '#3c8448', '#86b050'] },
  cipres: { ramp: ['#04201d', '#09332c', '#134836', '#28663e', '#588e44'] },
};

// ---------- sombreadores ----------
const RUIDO = /* glsl */ `
float aHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float aNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aHash(i), aHash(i + vec2(1, 0)), f.x), mix(aHash(i + vec2(0, 1)), aHash(i + vec2(1, 1)), f.x), f.y); }
float aHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float aNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash3(i), aHash3(i + vec3(1, 0, 0)), f.x), mix(aHash3(i + vec3(0, 1, 0)), aHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(aHash3(i + vec3(0, 0, 1)), aHash3(i + vec3(1, 0, 1)), f.x), mix(aHash3(i + vec3(0, 1, 1)), aHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;
const CELDAS = /* glsl */ `
vec3 cHash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
void cells3(vec3 p, out float edge, out vec3 id, out vec3 centre) {
  vec3 n = floor(p), f = fract(p), mg = vec3(0.0), mr = vec3(0.0); float md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), r = g + cHash3(n + g) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = mg + vec3(float(i), float(j), float(k)), r = g + cHash3(n + g) - f, dr = r - mr;
    if (dot(dr, dr) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(dr)));
  }
  edge = md; id = cHash3(n + mg + 17.0); centre = mr;
}
`;
// Una pincelada son cuatro esquinas en un mismo punto (offset), abiertas hacia el ojo. dabS: medio ancho y medio alto;
// dabB: giro, semilla, tipo (0 hojas, 1 ramillete de agujas, 2 mancha blanda) y cuánto se mece; dabC: color y «inner»
// (0 en lo hondo de la copa, 1 en la superficie); crown: hacia dónde mira, hacia afuera de la copa.
const PINCEL_PARS = /* glsl */ `
attribute vec3 offset; attribute vec3 crown; attribute vec4 dabC; attribute vec2 dabS; attribute vec4 dabB;
uniform float uTiempo; uniform vec3 uViento;
varying vec2 vC; flat varying vec4 vDab; flat varying vec4 vCol;
${RUIDO}`;
// (el viento se mide en el mundo, para que todo el bosque se mezca hacia el mismo lado; el árbol puede estar girado y escalado)
const PINCEL_VERTICE = /* glsl */ `
  vec3 transformed = offset;
  float dSeed = fract(dabB.y);
  mat3 dM = mat3(modelMatrix); float dS2 = dot(dM[0], dM[0]);
  vec3 dMundo = (modelMatrix * vec4(offset, 1.0)).xyz;
  float dRafaga = aNoise(dMundo.xz * 0.05 - uViento.xy * uTiempo * 0.85);
  vec2 dEmpuje = uViento.xy * uViento.z * dabB.w * (0.05 + 0.28 * dRafaga * dRafaga) * (0.6 + 0.4 * sin(uTiempo * 1.3 + dMundo.y * 0.7 + dSeed * 6.0));
  transformed += transpose(dM) * vec3(dEmpuje.x, 0.0, dEmpuje.y) / dS2;
  transformed.y += dabB.w * 0.03 * sin(uTiempo * 2.1 + dSeed * 40.0) * uViento.z / sqrt(dS2);
`;
const PINCEL_PROYECTAR = /* glsl */ `
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  {
    float a = dabB.x + dabB.w * 0.16 * sin(uTiempo * 1.7 + dSeed * 30.0) * uViento.z;
    vec2 o = position.xy * dabS * sqrt(dS2);
    mvPosition.xy += vec2(cos(a) * o.x - sin(a) * o.y, sin(a) * o.x + cos(a) * o.y);
    vC = position.xy; vDab = dabB; vCol = dabC;
  }
  gl_Position = projectionMatrix * mvPosition;`;
// La forma de la pincelada (paint.js, tal cual). dR: 0 en el medio de la marca más cercana, 1 en su borde.
const PINCEL_FORMA = /* glsl */ `
  vec2 dP = vC; float dSeed = fract(vDab.y), dK = vDab.z, dR = 2.0, dTone = 0.0;
  if (dK < 0.5) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      if (fi > 3.5 + dSeed * 3.5) break;
      vec3 h = fract(sin(vec3(fi * 12.9898 + dSeed * 91.7, fi * 78.233 + dSeed * 47.3, fi * 37.719 + dSeed * 13.1)) * 43758.5453);
      vec2 q = dP - (h.xy - 0.5) * 1.05;
      float a = (h.z - 0.5) * 1.9, ca = cos(a), sa = sin(a);
      q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
      float s = 0.3 + 0.16 * h.x, y = q.y / s;
      float r = abs(y) < 1.0 ? abs(q.x + 0.1 * s * sin(y * 2.5 + h.y * 9.0)) / (s * 0.5 * pow(1.0 - y * y, 0.7) + 0.004) : 2.0;
      if (r < dR) { dR = r; dTone = h.z * 2.0 - 1.0; }
    }
  } else if (dK < 1.5) {
    for (int i = 0; i < 9; i++) {
      float fi = float(i), side = mod(fi, 2.0) * 2.0 - 1.0, at = -0.85 + fi * 0.2;
      vec2 h = fract(sin(vec2(fi * 12.9898 + dSeed * 91.7, fi * 78.233 + dSeed * 47.3)) * 43758.5453);
      vec2 from = vec2(0.0, at), dir = normalize(vec2(side * (0.75 + 0.3 * h.x), -0.55 - 0.3 * h.y));
      vec2 q = dP - from; float al = dot(q, dir), len = 0.62 + 0.25 * h.x;
      float r = (al > 0.0 && al < len) ? abs(dot(q, vec2(-dir.y, dir.x))) / (0.085 * (1.0 - al / len) + 0.02) : 2.0;
      if (r < dR) { dR = r; dTone = h.y * 2.0 - 1.0; }
    }
    dR = min(dR, abs(dP.x) / 0.05 + step(0.9, abs(dP.y)) * 2.0);
  } else {
    float ang = atan(dP.y, dP.x);
    dR = length(dP) * (1.0 + 0.14 * sin(ang * 3.0 + dSeed * 40.0) + 0.08 * sin(ang * 5.0 + dSeed * 91.0));
  }`;

function materiales(uniformes) {
  // Hojas: la luz y la sombra las pone three (el sol de la zona); el color, la pincelada.
  const hojas = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
  hojas.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = PINCEL_PARS + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = crown;')
      .replace('#include <begin_vertex>', PINCEL_VERTICE)
      .replace('#include <project_vertex>', PINCEL_PROYECTAR);
    s.fragmentShader = 'varying vec2 vC; flat varying vec4 vDab; flat varying vec4 vCol;\n' + s.fragmentShader
      .replace('void main() {', `void main() {${PINCEL_FORMA}
  float dAA = fwidth(dR) + 1e-4, dA = 1.0 - smoothstep(1.0 - dAA, 1.0 + dAA, dR);
  dA *= smoothstep(1.0, 3.0, length(vViewPosition));   // (la cámara que pasa por una copa no ve una pared de hojas)
  if (dA < 0.3) discard;`)
      // (lo hondo de la copa, más oscuro; cada marca con un poco más o menos de pintura)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vCol.rgb * (1.0 + 0.2 * dTone) * (0.42 + 0.58 * vCol.a); diffuseColor.a = dA;')
      // (la normal es la de la copa en ese punto, sin darla vuelta por la cara del cuadradito)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
      // contra el sol, las hojas del borde de la copa se encienden (la luz pasa a través)
      .replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
  outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(1.0, 0.92, 0.3) * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0), 3.0) * vCol.a * vCol.a * 0.35;
#endif
#include <opaque_fragment>`);
  };
  hojas.customProgramCacheKey = () => 'arboles-hojas';
  // La sombra de las hojas tiene su forma (y se mece con ellas).
  const sombraHojas = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  sombraHojas.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = PINCEL_PARS + s.vertexShader.replace('#include <begin_vertex>', PINCEL_VERTICE).replace('#include <project_vertex>', PINCEL_PROYECTAR);
    s.fragmentShader = 'varying vec2 vC; flat varying vec4 vDab; flat varying vec4 vCol;\n' + s.fragmentShader.replace('void main() {', `void main() {${PINCEL_FORMA}\n  if (dR > 1.0) discard;`);
  };
  sombraHojas.customProgramCacheKey = () => 'arboles-hojas-sombra';

  // Corteza pintada a planos (paint.js): cada plano de un tono, con una línea oscura entre planos; vetas a lo largo,
  // musgo donde mira al cielo y, en el abedul, rayas negras de través. kind = (planos por metro, semilla, musgo, rayas).
  const corteza = new THREE.MeshLambertMaterial({ vertexColors: true });
  corteza.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 kind; varying vec3 vRest; varying vec4 vKind; varying vec3 vNl;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRest = position; vKind = kind; vNl = normal;');
    s.fragmentShader = RUIDO + CELDAS + 'varying vec3 vRest; varying vec4 vKind; varying vec3 vNl;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float sEdge; vec3 sId, sMid;
    // (planos alargados a lo largo del tronco; en el abedul, al revés: tiras de través. De lejos, cuando cada plano
    // mide pocos píxeles, las líneas y el tono de cada plano se apagan para que no salga un granulado)
    vec3 sP = (vRest + vKind.y) * vKind.x; sP.y *= mix(0.45, 2.2, vKind.w);
    cells3(sP, sEdge, sId, sMid);
    float sLejos = smoothstep(0.1, 0.32, length(fwidth(sP)));
    vec3 sBase = diffuseColor.rgb, sAlb = sBase * (0.8 + 0.4 * mix(sId.x, 0.5, sLejos));
    sAlb *= 0.86 + 0.28 * smoothstep(0.35, 0.65, aNoise(vec2(dot(vRest.xz, vec2(1.7, 1.3)) * 1.6, vRest.y * 0.35) + vKind.y));
    sAlb = mix(sAlb, sBase * vec3(0.3, 0.26, 0.4), (1.0 - smoothstep(0.01, 0.04, sEdge)) * 0.7 * (1.0 - sLejos));
    float sRaya = smoothstep(0.66, 0.72, aNoise(vec2(atan(vRest.x, vRest.z) * 1.6, vRest.y * 4.5) + vKind.y * 3.0));
    sAlb = mix(sAlb, vec3(0.09, 0.08, 0.07), sRaya * vKind.w);
    float sMusgo = vKind.z * smoothstep(0.25, 0.75, normalize(vNl).y + (aNoise3(vRest * 1.4) - 0.5) * 0.9);
    sAlb = mix(sAlb, vec3(0.2, 0.34, 0.11) * (0.8 + 0.4 * aNoise3(vRest * 3.0)), sMusgo);
    diffuseColor.rgb = sAlb;
  }`);
  };
  corteza.customProgramCacheKey = () => 'arboles-corteza';
  return { hojas, sombraHojas, corteza };
}

// ---------- armado de un árbol (meadow/world.js de Small Magic) ----------
// R: el esqueleto (dónde van el tronco, las ramas y cada copa); R2: el detalle (cada pincelada). Separados, para que la
// versión lejana tenga el mismo esqueleto que la cercana aunque lleve muchas menos pinceladas.
function armado(semilla, sol) {
  const R = rng(semilla), R2 = rng(semilla * 7919 + 13);
  const off = [], cro = [], col = [], tam = [], bri = [], solidos = [];
  let seed = semilla % 97;
  const tmp = new THREE.Color(), nrm = new THREE.Vector3();
  function pincelada(x, y, z, { w, h = w, turn = 0, seed: s = 0.5, kind = 0, colour, normal, inner = 1, sway = 0.5 }) {
    off.push(x, y, z); cro.push(normal.x, normal.y, normal.z); col.push(colour.r, colour.g, colour.b, inner);
    tam.push(w, h); bri.push(turn, Math.min(s, 0.999), kind, sway);
  }
  function solido(g, colour, { escala = 13, musgo = 0, rayas = 0 } = {}) {
    const n = g.attributes.position.count, c = C(colour), cs = new Float32Array(n * 3), ks = new Float32Array(n * 4), sd = (seed++ * 7.31) % 50;
    for (let i = 0; i < n; i++) { cs.set([c.r, c.g, c.b], i * 3); ks.set([escala, sd, musgo, rayas], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
    g.setAttribute('kind', new THREE.BufferAttribute(ks, 4));
    solidos.push(g);
  }
  function armar() {
    const n = off.length / 3, hojas = new THREE.InstancedBufferGeometry();
    hojas.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    hojas.setIndex([0, 1, 2, 0, 2, 3]);
    // (normal de relleno: sin ella three compila el material como «flat» y no declara vNormal; la que vale es crown)
    hojas.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    hojas.setAttribute('offset', new THREE.InstancedBufferAttribute(new Float32Array(off), 3));
    hojas.setAttribute('crown', new THREE.InstancedBufferAttribute(new Float32Array(cro), 3));
    hojas.setAttribute('dabC', new THREE.InstancedBufferAttribute(new Float32Array(col), 4));
    hojas.setAttribute('dabS', new THREE.InstancedBufferAttribute(new Float32Array(tam), 2));
    hojas.setAttribute('dabB', new THREE.InstancedBufferAttribute(new Float32Array(bri), 4));
    hojas.instanceCount = n;
    // (la esfera que la contiene, para no dibujarla fuera de la vista: la que mediría three es la del cuadradito)
    const caja = new THREE.Box3(), p = new THREE.Vector3();
    let wMax = 0;
    for (let i = 0; i < n; i++) { caja.expandByPoint(p.set(off[i * 3], off[i * 3 + 1], off[i * 3 + 2])); wMax = Math.max(wMax, tam[i * 2], tam[i * 2 + 1]); }
    caja.expandByScalar(wMax + 0.6);   // + lo que se mece
    hojas.boundingBox = caja; hojas.boundingSphere = caja.getBoundingSphere(new THREE.Sphere());
    let corteza = null;
    if (solidos.length) { corteza = mergeGeometries(solidos); corteza.computeBoundingSphere(); }
    return { hojas, corteza, pinceladas: n, alto: caja.max.y };
  }
  return { R, R2, tmp, nrm, sol, pincelada, solido, armar, sigSemilla: () => seed++ };
}

function rampa(K, pal, t) {
  t = Math.min(0.999, Math.max(0, t)) * 4;
  const i = Math.floor(t);
  return K.tmp.copy(pal.ramp[i]).lerp(pal.ramp[i + 1], t - i);
}

// Un tronco: rollo amasado y raíces que asoman alrededor del pie.
function tronco(K, pts, rad, color, { around, every, amount, grain, escala, musgo, rayas, raices = 6 }) {
  K.solido(knead(roll(pts, rad, { around, every }), amount, grain, K.sigSemilla()), color, { escala, musgo, rayas });
  const rr = rad(0) * 0.8, b0 = pts[0], giro = K.sigSemilla() * 1.7;
  for (let i = 0; i < raices; i++) {
    const a = (i / raices) * TAU + giro, l = rr * (1.25 + 0.35 * ((i * 7) % 3)), ca = Math.cos(a), sa = Math.sin(a);
    K.solido(roll([V(b0.x + ca * rr * 0.3, b0.y + 0.5, b0.z + sa * rr * 0.3), V(b0.x + ca * l * 0.55, b0.y + 0.17, b0.z + sa * l * 0.55),
      V(b0.x + Math.cos(a + 0.3) * l, b0.y - 0.08, b0.z + Math.sin(a + 0.3) * l)], (u) => rad(0.05) * (0.42 - 0.24 * u), { around: 7, every: 0.3 }),
    color, { escala: 14, musgo: musgo * 0.6, rayas: 0 });
  }
}

// Una mata de hojas: una mancha oscura y pinceladas por toda ella y sueltas por su borde. mid: el centro de la copa.
function copa(K, c, r, pal, mid, { hoja = 0.28, dens = 60, squash = 0.8, sway = 0.6 } = {}, matas = null) {
  matas?.push([c.x, c.y, c.z, r]);
  const { R2, tmp, nrm, sol } = K;
  nrm.copy(c).sub(mid); if (nrm.lengthSq() < 1e-6) nrm.set(0, 1, 0); nrm.normalize();
  K.pincelada(c.x, c.y - r * 0.08, c.z, { w: r * 0.86, h: r * 0.8 * squash, turn: R2() * TAU, seed: R2(), kind: 2, colour: rampa(K, pal, 0.12 + 0.1 * R2()), normal: nrm.clone(), inner: 0.35, sway });
  const n = Math.round(dens * r * r);
  for (let i = 0; i < n * 1.3; i++) {
    const borde = i >= n, u = R2() * 2 - 1, a = R2() * TAU, s = Math.sqrt(1 - u * u), k = borde ? 0.95 + 0.32 * R2() : 0.4 + 0.6 * Math.cbrt(R2());
    const px = c.x + Math.cos(a) * s * r * k, py = c.y + u * r * squash * k, pz = c.z + Math.sin(a) * s * r * k;
    // (hacia dónde mira: mitad desde su mata, mitad desde la copa entera)
    nrm.set(Math.cos(a) * s, u, Math.sin(a) * s).multiplyScalar(0.55).add(V(px - mid.x, py - mid.y, pz - mid.z).normalize().multiplyScalar(0.75)).normalize();
    // (su verde: más claro cuanto más mira al cielo y al sol; la luz de three hace el resto)
    const tono = 0.28 + 0.32 * (nrm.dot(sol) * 0.5 + 0.5) + 0.2 * (nrm.y * 0.5 + 0.5) + 0.22 * (R2() - 0.5) + (borde ? 0.05 : 0);
    rampa(K, pal, tono);
    if (pal.oro && tono > 0.68 && R2() < 0.12) tmp.lerp(pal.oro, 0.5);
    tmp.offsetHSL((R2() - 0.5) * 0.025, 0, (R2() - 0.5) * 0.04);
    const w = hoja * (0.75 + 0.6 * R2()) * (borde ? 0.8 : 1);
    K.pincelada(px, py, pz, { w, turn: R2() * TAU, seed: R2(), kind: 0, colour: tmp, normal: nrm.clone(), inner: borde ? 1 : 0.45 + 0.55 * Math.min(1, k), sway });
  }
}

// Las cortinas del sauce: hebras de hojas que cuelgan de cada mata y se mecen mucho.
function cortinas(K, matas, pal, lejos, hoja) {
  const { R2, tmp, nrm } = K;
  for (const [cx, cy, cz, r] of matas) {
    const hebras = lejos ? 2 : Math.round(4 + r * 1.6);
    for (let i = 0; i < hebras; i++) {
      const a = R2() * TAU, d = r * (0.55 + 0.45 * R2()), largo = r * (1.3 + 0.9 * R2()), paso = lejos ? 0.55 : 0.2, n = Math.max(2, Math.round(largo / paso));
      let x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = cy - r * 0.2 * R2();
      for (let s = 0; s < n; s++) {
        const u = s / n;
        y -= paso; x += Math.cos(a) * paso * 0.14 * (1 - u); z += Math.sin(a) * paso * 0.14 * (1 - u);
        nrm.set(Math.cos(a), 0.25, Math.sin(a)).normalize();
        rampa(K, pal, 0.38 + 0.35 * (1 - u) + 0.2 * (R2() - 0.5));
        const w = hoja * (lejos ? 1.7 : 0.85) * (1 - 0.3 * u);
        K.pincelada(x, y, z, { w, h: w * 1.35, turn: (R2() - 0.5) * 0.5, seed: R2(), kind: 0, colour: tmp, normal: nrm.clone(), inner: 0.85, sway: 1.1 + u });
      }
    }
  }
}

// Árbol redondo (roble, arrayán, abedul, sauce): un tronco que se abre en horquilla, ramas hacia la copa, y la copa un
// domo de matas de hojas. copa = ancho de la copa / alto; grosor multiplica el tronco.
function redondo(K, o) {
  const { h, pal, lejos, copa: cf = 0.45, corteza = '#8f5a3c', grosor = 1, musgo = 0.35, rayas = 0, hoja = 0.28, dens = 60, horquilla = 0.42, sauce = false } = o;
  const R = K.R, spread = h * cf, lean = (R() - 0.5) * 1.2;
  const y0 = -0.25, r0 = (0.1 + h * 0.034) * grosor;
  const fork = V(lean * 0.4 + (R() - 0.5) * 0.4, y0 + h * horquilla, (R() - 0.5) * 0.4), top = V(lean, y0 + h * 0.66, (R() - 0.5) * 0.5), mid = V(lean, y0 + h * 0.66, 0);
  const pts = [V(0, y0, 0), V(lean * 0.1 + (R() - 0.5) * 0.3, y0 + h * 0.2, (R() - 0.5) * 0.3), fork, top];
  const rad = (t) => r0 * (1.3 - 0.95 * t) * (1 + 0.9 * Math.max(0, 0.1 - t) / 0.1);
  if (!lejos) tronco(K, pts, rad, corteza, { around: 14, every: 0.3, amount: 0.035, grain: 2.2, escala: 13, musgo, rayas });
  else K.solido(roll(pts, rad, { around: 7, every: 1.2 }), corteza, { escala: 6, musgo, rayas });
  const opc = lejos ? { hoja: hoja * 1.9, dens: dens * 0.25 } : { hoja, dens };
  const matas = [];
  copa(K, top.clone().add(V(0, spread * 0.55, 0)), spread * 0.52, pal, mid, opc, matas);
  for (let i = 0; i < 3; i++) copa(K, top.clone().add(V((R() - 0.5) * spread * 0.9, spread * (0.5 + 0.3 * R()), (R() - 0.5) * spread * 0.9)), spread * 0.36, pal, mid, opc, matas);
  const ramas = 7;
  for (let i = 0; i < ramas; i++) {
    const a = (i / ramas) * TAU + R() * 0.6, out = spread * (0.62 + 0.22 * R()), end = V(mid.x + Math.cos(a) * out, mid.y + (R() - 0.25) * spread * 0.4, mid.z + Math.sin(a) * out);
    const from = fork.clone().lerp(top, R() * 0.7);
    if (!lejos) K.solido(roll([from, from.clone().lerp(end, 0.55).add(V(0, 0.2 * out, 0)), end], (t) => r0 * (0.46 - 0.36 * t), { around: 8, every: 0.4 }), corteza, { escala: 16, musgo: musgo * 0.6, rayas });
    copa(K, end, spread * (0.4 + 0.12 * R()), pal, mid, opc, matas);
    copa(K, V(end.x + (R() - 0.5) * spread * 0.5, end.y + spread * (0.22 + 0.2 * R()), end.z + (R() - 0.5) * spread * 0.5), spread * (0.3 + 0.1 * R()), pal, mid, opc, matas);
  }
  for (let i = 0; i < 4; i++) copa(K, V(mid.x + (R() - 0.5) * spread * 0.9, mid.y + spread * (0.3 + 0.3 * R()), mid.z + (R() - 0.5) * spread * 0.9), spread * (0.34 + 0.1 * R()), pal, mid, opc, matas);
  if (sauce) cortinas(K, matas, pal, lejos, hoja);
}

// Pino (abeto, ciprés): un tallo alto y oscuro, pisos de ramas que se doblan y levantan la punta, y muñones abajo.
// alcance = largo de las ramas de abajo / alto (0,3 el abeto; el ciprés, angosto, mucho menos); pisos multiplica cuántos.
function pino(K, o) {
  const { h, pal, lejos, alcance = 0.3, pisos = 1, corteza = '#6a4030', grosor = 1, musgo = 0.2 } = o;
  const { R, R2, tmp, nrm, sol } = K;
  const y0 = -0.25, r0 = (0.16 + h * 0.016) * grosor;
  const pts = [V(0, y0, 0), V((R() - 0.5) * 0.3, y0 + h * 0.5, (R() - 0.5) * 0.3), V(0, y0 + h * 0.98, 0)];
  const rad = (t) => r0 * (1.25 - 1.1 * t) * (1 + 0.7 * Math.max(0, 0.08 - t) / 0.08);
  if (!lejos) tronco(K, pts, rad, corteza, { around: 12, every: 0.5, amount: 0.02, grain: 2.5, escala: 12, musgo, rayas: 0, raices: 5 });
  else K.solido(roll(pts, rad, { around: 6, every: 1.5 }), corteza, { escala: 6, musgo });
  // (el piso de abajo arranca alto: la punta caída de sus ramas queda sobre la cabeza y se puede caminar bajo el pino)
  const tiers = Math.round(h * 0.95 * pisos), from = Math.max(0.2, (2.6 + 0.45 * h * alcance) / h), base = 0.5 * Math.min(1, alcance / 0.3);
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1), y = y0 + h * (from + (1 - from) * t), reach = (1 - t) ** 0.85 * h * alcance + base, arms = 7 + Math.floor(R() * 2);
    for (let j = 0; j < arms; j++) {
      const a = (j / arms) * TAU + k * 0.9 + R() * 0.5, dx = Math.cos(a), dz = Math.sin(a), len = reach * (0.75 + 0.4 * R()), steps = Math.max(3, Math.round(len / (lejos ? 0.8 : 0.27)));
      for (let s = 1; s <= steps; s++) {
        const u = s / steps, out = len * u, droop = -len * 0.34 * Math.sin(u * 2.4) + len * 0.1 * u * u;
        nrm.set(dx * 0.6, 0.75, dz * 0.6).normalize();
        rampa(K, pal, (0.25 + 0.55 * u + 0.25 * (R2() - 0.5)) * (0.7 + 0.3 * (nrm.dot(sol) * 0.5 + 0.5)));
        const w = (lejos ? 1.0 : 0.44) * (1.05 - 0.4 * u) * (0.85 + 0.3 * R2());
        // (la rama misma bajo las agujas: una mancha oscura y plana, para que el pino sea algo macizo y no una neblina de rayas)
        if (s % 2 === 1 || lejos) K.pincelada(dx * out * 0.96, y + droop - 0.1, dz * out * 0.96, { w: w * 1.15, h: w * 0.42, turn: (R2() - 0.5) * 0.3, seed: R2(), kind: 2, colour: pal.ramp[0].clone().lerp(pal.ramp[1], 0.3 + 0.5 * u), normal: nrm.clone(), inner: 0.4 + 0.5 * u, sway: 0.3 + 0.5 * u });
        K.pincelada(dx * out + (R2() - 0.5) * 0.15, y + droop + (R2() - 0.5) * 0.1, dz * out + (R2() - 0.5) * 0.15, { w, h: w * 1.05, turn: (R2() - 0.5) * 0.7, seed: R2(), kind: 1, colour: tmp, normal: nrm.clone(), inner: 0.45 + 0.55 * u, sway: 0.3 + 0.5 * u });
      }
    }
  }
  if (!lejos) for (let i = 0; i < 5; i++) {
    const a = R2() * TAU, y = y0 + h * (0.1 + 0.2 * R2()), l = 0.5 + 0.9 * R2();
    K.solido(roll([V(0, y, 0), V(Math.cos(a) * l, y + 0.15 * l, Math.sin(a) * l)], (t) => (0.06 - 0.045 * t) * (1 + h * 0.03), { around: 5, every: 0.5 }), '#4a2c26', { escala: 14 });
  }
}

// Radio del tronco a la altura del cuerpo (para el choque), según la especie y el alto.
export function radioTronco(especie, alto) {
  const g = especie.grosor ?? 1;
  return especie.forma === 'pino' ? (0.16 + alto * 0.016) * g * 1.1 : (0.1 + alto * 0.034) * g * 1.15;
}

/**
 * sol: dirección hacia el sol de la zona (aclara las hojas que lo miran). Devuelve:
 *  moldes(nombre, especie) → variantes armadas de una especie (datos/pisos/piso2.js → especies), cada una con su versión
 *    cercana y lejana; plantar(grupo, molde, x, y, z, { giro, escala, inclX, inclZ }) → el árbol (un THREE.LOD);
 *  actualizar(t): el viento; viento: { x, z, fuerza }.
 */
export function crearArboles({ sol = V(0.4, 0.8, 0.45) } = {}) {
  const dirSol = sol.clone().normalize();
  const uniformes = { uTiempo: { value: 0 }, uViento: { value: new THREE.Vector3(0.8, 0.6, 1) } };
  const mats = materiales(uniformes);
  let cuantas = 0;

  function moldes(nombre, especie, { variantes = 3, semilla = 1 } = {}) {
    const alto = (especie.alto[0] + especie.alto[1]) / 2;   // cada árbol se escala desde aquí
    let hn = 0; for (const ch of nombre) hn = (hn * 31 + ch.charCodeAt(0)) >>> 0;
    const base = PALETAS[especie.paleta ?? (especie.forma === 'pino' ? 'pino' : 'verde')];
    const lista = [];
    for (let v = 0; v < variantes; v++) {
      const s = (hn % 9973) * 13 + semilla * 101 + v * 977 + 1;
      // (cada variante con su verde: un poco más claro, amarillo o azulado, según «tinte»)
      const az = rng(s + 5), amp = especie.tinte ?? 0.15, k = [1 + (az() - 0.5) * amp, 1 + (az() - 0.5) * amp * 1.4, 1 + (az() - 0.5) * amp * 0.6];
      const pal = { ramp: base.ramp.map((h) => { const c = C(h); return c.setRGB(c.r * k[0], c.g * k[1], c.b * k[2]); }), oro: base.oro ? C(base.oro) : null };
      const armar = (lejos) => {
        const K = armado(s, dirSol), o = { ...especie, h: alto, pal, lejos, sauce: especie.forma === 'sauce' };
        (especie.forma === 'pino' ? pino : redondo)(K, o);
        return K.armar();
      };
      const cerca = armar(false), lejos = armar(true);
      cuantas += cerca.pinceladas;
      lista.push({ cerca, lejos, alto, nombre });
    }
    return lista;
  }

  function version(g) {
    const grupo = new THREE.Group();
    const hojas = new THREE.Mesh(g.hojas, mats.hojas);
    hojas.customDepthMaterial = mats.sombraHojas;
    hojas.castShadow = hojas.receiveShadow = true;
    grupo.add(hojas);
    if (g.corteza) {
      const c = new THREE.Mesh(g.corteza, mats.corteza);
      c.castShadow = c.receiveShadow = true;
      grupo.add(c);
    }
    return grupo;
  }

  function plantar(grupo, molde, x, y, z, { giro = 0, escala = 1, inclX = 0, inclZ = 0 } = {}) {
    const lod = new THREE.LOD();
    lod.name = molde.nombre ?? 'arbol';
    lod.addLevel(version(molde.cerca), 0, 0.08);
    lod.addLevel(version(molde.lejos), LEJOS, 0.08);
    lod.position.set(x, y, z);
    lod.rotation.set(inclX, giro, inclZ);
    lod.scale.setScalar(escala);
    grupo.add(lod);
    return lod;
  }

  return {
    moldes, plantar, uniformes,
    actualizar(t) { uniformes.uTiempo.value = t; },
    get pinceladasPorMolde() { return cuantas; },
  };
}
