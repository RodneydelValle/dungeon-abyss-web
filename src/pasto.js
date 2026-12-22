// Pasto y flores hechos en código: se mueven con el viento y se apartan al pisarlos.
//
// Adaptado de grass.js y air.js de «Small Magic» v2.2.1 (Patch, licencia MIT, Copyright (c) 2026 Patch).
// Los originales sin tocar y su licencia están en terceros/small_magic/. Lo que cambió: se quitó lo de los hechizos,
// el fuego, la escarcha, las sombras y las luces de Small Magic; la luz sale del sol y del cielo de la isla, todo va en
// coordenadas de la isla (su grupo vive en z ≈ +300) y la altura es la de la malla de arena, triángulo por triángulo.
//
// Cada hoja es una tira delgada, ancha al pie y en punta. No están plantadas: cada una tiene un lugar dentro de un
// cuadro que se repite alrededor de la cámara, así el pasto es tupido cerca y se ralea con la distancia, donde ya lo
// pinta el suelo. Lo que es una hoja (alto, verde, hacia dónde se inclina) lo calcula ella misma en cada cuadro, desde
// el mapa del suelo, el viento y quién la está pisando. Las flores son la misma idea: un tallo y una cabeza que mira
// a la cámara.
import * as THREE from 'three';
import { azarConSemilla } from './util.js';

// ---------- lo que comparten todas las capas ----------
const COMUN = /* glsl */ `
uniform float uT;
uniform vec3 uOrigen;
uniform vec4 uViento;
uniform vec4 uPisa[4];
uniform sampler2D tAltura;
uniform vec4 uMalla;
uniform sampler2D tTipo;
uniform vec4 uMapa;
uniform vec3 uV1; uniform vec3 uV2; uniform vec3 uV3; uniform vec3 uV4;
float aHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float aNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aHash(i), aHash(i + vec2(1, 0)), f.x), mix(aHash(i + vec2(0, 1)), aHash(i + vec2(1, 1)), f.x), f.y); }
// La altura de la arena en un punto, igual que la malla: dos triángulos por metro, con las alturas de sus vértices.
float alturaEn(vec2 p) {
  vec2 g = clamp(p - uMalla.xy, vec2(0.0), uMalla.zw - 0.001);
  vec2 i = floor(g), f = g - i;
  ivec2 c = ivec2(i);
  float hb = texelFetch(tAltura, c + ivec2(0, 1), 0).r, hd = texelFetch(tAltura, c + ivec2(1, 0), 0).r;
  if (f.x + f.y <= 1.0) { float ha = texelFetch(tAltura, c, 0).r; return ha + (hd - ha) * f.x + (hb - ha) * f.y; }
  float hc = texelFetch(tAltura, c + ivec2(1, 1), 0).r;
  return hc + (hb - hc) * (1.0 - f.x) + (hd - hc) * (1.0 - f.y);
}
vec2 mapaUv(vec2 p) { return (p - uMapa.xy) * uMapa.zw; }
// El verde del pasto en un lugar: al pie y en la punta.
void pradera(vec2 xz, out vec3 pie, out vec3 punta) {
  float a = aNoise(xz * 0.03 + 3.0) * 0.65 + aNoise(xz * 0.09 + 31.0) * 0.35, tupido = aNoise(xz * 0.07 + 17.0), seco = aNoise(xz * 0.016 + 40.0);
  punta = mix(uV1, uV2, smoothstep(0.3, 0.72, a));
  punta = mix(punta, uV3, smoothstep(0.6, 0.86, seco) * 0.45);
  punta = mix(punta, uV4, smoothstep(0.58, 0.9, tupido) * 0.6);
  pie = punta * vec3(0.32, 0.5, 0.55);
}
`;
// La luz de una zona para un shader propio (la usan el pasto y cualquier otra cosa pintada a mano, como árboles).
// En el shader: color = albedo * (uSolCol * cuánto sol + uCieloCol * cuánto cielo); uSol apunta hacia el sol.
export const LUZ = /* glsl */ `
uniform vec3 uSol; uniform vec3 uSolCol; uniform vec3 uCieloCol;
`;
/** Uniforms de LUZ desde las luces de la zona, como las reparte three (difusa = color / π).
 *  luces: { sol: DirectionalLight, cielo: HemisphereLight }; el sol y su target deben colgar del mismo grupo.
 *  ajuste: { sol, cielo } multiplica cada parte (el pasto usa sol 0,6 y cielo 1 para calzar con la arena). */
export function uniformesLuz({ sol, cielo }, ajuste = { sol: 1, cielo: 1 }) {
  return {
    uSol: { value: sol.position.clone().sub(sol.target.position).normalize() },
    uSolCol: { value: sol.color.clone().multiplyScalar(sol.intensity * ajuste.sol / Math.PI) },
    uCieloCol: { value: cielo.color.clone().lerp(cielo.groundColor, 0.25).multiplyScalar(cielo.intensity * ajuste.cielo / Math.PI) },
  };
}

// Dónde va una hoja: su lugar en el cuadro, repetido alrededor de la cámara, y si sigue ahí a esa distancia.
const LUGAR = /* glsl */ `
  vec3 gCam = cameraPosition - uOrigen;
  vec2 gCelda = seed.xy * uTile.x;
  vec2 gW = gCelda + floor((gCam.xz - gCelda) / uTile.x + 0.5) * uTile.x;
  float gDist = distance(gW, gCam.xz);
  float gY = alturaEn(gW);
  vec4 gKind = texture2D(tTipo, mapaUv(gW));
  // (se ralea hacia el borde de su cuadro, cada hoja a su distancia, para que no se vea dónde termina el pasto)
  float gKeep = 1.0 - smoothstep(uFade.x, uFade.y, gDist + (seed.z - 0.5) * uFade.z);
  gKeep *= smoothstep(uFade.w - 2.0, uFade.w + 2.0, gDist + (seed.w - 0.5) * 3.0);
`;
// Hacia dónde se inclina: su propio lado, el viento en ráfagas y quien la pisa.
const INCLINAR = /* glsl */ `
  float gAng = seed.z * 18.85;
  vec2 gFace = vec2(cos(gAng), sin(gAng)), gOwn = vec2(-gFace.y, gFace.x);
  float gGust = aNoise(gW * 0.055 - uViento.xy * uT * 0.85); gGust *= gGust;
  float gFlutter = sin(uT * (2.3 + seed.w * 1.7) + seed.z * 40.0 + gW.x * 0.7);
  vec2 gLean = gFace * (0.16 + 0.26 * seed.w) + uViento.xy * uViento.z * (0.22 + 0.95 * gGust) + gOwn * gFlutter * 0.06 * uViento.z;
  for (int i = 0; i < 4; i++) { vec2 dv = gW - uPisa[i].xy; float dl = length(dv); gLean += (dv / max(dl, 0.05)) * (1.0 - smoothstep(0.0, uPisa[i].z, dl)) * uPisa[i].w; }
  float gLL = length(gLean); if (gLL > 1.5) { gLean *= 1.5 / gLL; gLL = 1.5; }
`;

function semillas(cantidad, semilla) {
  const azar = azarConSemilla(semilla), a = new Float32Array(cantidad * 4);
  for (let i = 0; i < a.length; i++) a[i] = azar();
  return a;
}

// Un material sin luces de three (no se recompila al cambiar de zona): el color lo pone el shader, y three le aplica
// la niebla, el tono y el espacio de color como a todo lo demás.
function material(U, propios, { clave, vertexPars, vertex, fragmentPars, fragment, alphaToCoverage = false, cambiarProyeccion }) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaToCoverage });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, propios);
    s.vertexShader = COMUN + vertexPars + '\n' + s.vertexShader.replace('#include <begin_vertex>', vertex);
    if (cambiarProyeccion) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', cambiarProyeccion);
    s.fragmentShader = COMUN + LUZ + fragmentPars + '\n' + s.fragmentShader.replace('#include <opaque_fragment>', fragment + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => clave;
  return m;
}

/** Una capa de pasto. cuadro: lado del cuadro que se repite. desvanece: [desde, hasta, irregular, borde de adentro]. tam: [medio ancho, alto, cuánto se ensancha con la distancia]. */
function crearCapa(U, { hojas, cuadro, tramos, desvanece, tam, semilla }) {
  const pos = [], indices = [];
  for (let j = 0; j < tramos; j++) pos.push(-1, j / tramos, 0, 1, j / tramos, 0);
  pos.push(0, 1, 0);
  for (let j = 0; j < tramos - 1; j++) { const a = j * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  { const a = (tramos - 1) * 2; indices.push(a, a + 1, a + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(semillas(hojas, semilla), 4));
  g.instanceCount = hojas;
  const propios = { uTile: { value: new THREE.Vector2(cuadro, 0) }, uFade: { value: new THREE.Vector4(...desvanece) }, uSize: { value: new THREE.Vector3(...tam) } };
  const m = material(U, propios, {
    clave: 'pasto-hojas',
    vertexPars: 'attribute vec4 seed; uniform vec2 uTile; uniform vec4 uFade; uniform vec3 uSize; varying float vT; varying vec3 vTip; varying vec3 vRoot; varying vec3 vWorld; varying float vGust;',
    vertex: LUGAR + INCLINAR + /* glsl */ `
  float gGrow = smoothstep(0.2, 0.55, gKind.a);
  float gH = uSize.y * (0.5 + 0.8 * seed.w * seed.w + 0.25 * seed.z) * gGrow * gKeep * (0.75 + 0.6 * aNoise(gW * 0.06 + 9.0));
  float gWd = uSize.x * (0.7 + 0.6 * seed.z) * (1.0 + gDist * uSize.z) * step(0.001, gH);
  float gT = position.y;
  // (su ancho queda casi de frente a la cámara: una hoja nunca se ve de canto)
  vec2 gToEye = normalize(gCam.xz - gW + 1e-4), gSq = vec2(-gToEye.y, gToEye.x);
  vec2 gAcross = normalize(mix(gOwn * sign(dot(gOwn, gSq) + 1e-4), gSq, 0.6));
  vec3 transformed = vec3(gW.x, gY - 0.03, gW.y);
  transformed.xz += gLean * gT * gT * gH + gAcross * position.x * gWd * pow(1.0 - gT, 0.7);
  transformed.y += gH * gT * (1.0 - 0.3 * gLL * gLL * gT);
  vec3 gRoot, gTip; pradera(gW, gRoot, gTip);
  gTip *= 0.8 + 0.4 * seed.w;
  gTip = mix(gTip, uV3 * 1.05, step(0.94, seed.z) * 0.7);
  vT = gT; vTip = gTip; vRoot = gRoot; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vGust = gGust;`,
    fragmentPars: 'varying float vT; varying vec3 vTip; varying vec3 vRoot; varying vec3 vWorld; varying float vGust;',
    fragment: /* glsl */ `
  vec3 gAlb = mix(vRoot, vTip, smoothstep(0.0, 0.85, vT));
  vec3 gV = normalize(cameraPosition - vWorld);
  // (contra el sol, la hoja se ve iluminada desde atrás)
  float gBack = pow(max(dot(-gV, uSol), 0.0), 2.0);
  vec3 gC = gAlb * (uSolCol * (0.45 + 0.55 * vT) + uCieloCol * (0.6 + 0.4 * vT));
  gC += gAlb * uSolCol * vec3(0.85, 1.0, 0.3) * gBack * vT * 0.35;
  gC += uSolCol * 0.025 * vGust * vT * vT;
  outgoingLight = gC;`,
  });
  const malla = new THREE.Mesh(g, m);
  malla.frustumCulled = false;
  malla.name = 'pasto';
  return malla;
}

// La forma de la cabeza de una flor según sus pétalos. r: 0 al medio, 1 en el borde. ojo: 1 en el centro.
const CABEZA = /* glsl */ `
  float fN = vKind.x, fRad = length(vC), fAng = atan(vC.y, vC.x), fR, fEye = 0.0, fTone = 0.0;
  if (fN < 1.5) {
    // un ramillete: varias florcitas
    fR = 2.0;
    for (int i = 0; i < 6; i++) { float fi = float(i); vec2 h = fract(sin(vec2(fi * 12.9898 + vKind.y * 91.7, fi * 78.233 + vKind.y * 47.3)) * 43758.5453); float r = length(vC - (h - 0.5) * 1.1) / 0.42; if (r < fR) { fR = r; fTone = h.x * 2.0 - 1.0; } }
  } else {
    float turn = fAng / 6.2832 * fN + vKind.y, k = abs(fract(turn) - 0.5) * 2.0;
    float L = fN > 9.5 ? 0.78 + 0.2 * fract(sin(floor(turn) * 91.3 + vKind.y * 7.0) * 437.5) : 0.72 + 0.26 * sqrt(1.0 - k * k);
    float wide = fN > 9.5 ? 0.7 * sin(3.1416 * clamp(fRad / L, 0.0, 1.0)) + 0.1 : 2.0;
    fR = max(fRad / L, k / wide);
    fTone = k * 2.0 - 1.0;
    fEye = step(fRad, fN > 9.5 ? 0.3 : 0.2);
    if (fEye > 0.5) fR = fRad;
  }
`;

/** Flores: tallos y cabezas, repetidos igual que el pasto. */
function crearFlores(U, { cantidad, cuadro, desvanece, colores, semilla }) {
  const s = semillas(cantidad, semilla);
  const propios = { uTile: { value: new THREE.Vector2(cuadro, 0) }, uFade: { value: new THREE.Vector4(...desvanece) } };
  const FLOR = /* glsl */ `
  // qué flor crece aquí, y si crece: cada tipo se junta en sus propios manchones
  float fZone = aNoise(gW * 0.045 + 70.0), fPick = fract(seed.z * 7.13 + seed.w * 3.7);
  float fKind = fZone < 0.34 ? (fPick < 0.7 ? 0.0 : 3.0) : fZone < 0.52 ? (fPick < 0.75 ? 1.0 : 2.0) : fZone < 0.7 ? (fPick < 0.65 ? 2.0 : 4.0) : (fPick < 0.6 ? 3.0 : 1.0);
  float fThere = step(seed.w, min(1.0, gKind.b * 1.15)) * smoothstep(0.2, 0.55, gKind.a) * gKeep;
  float fTall = (fKind < 0.5 ? 0.46 : fKind < 1.5 ? 0.42 : fKind < 2.5 ? 0.34 : fKind < 3.5 ? 0.3 : 0.38) * (0.75 + 0.5 * seed.z) * fThere;
  vec3 fTop = vec3(gW.x, gY, gW.y); fTop.xz += gLean * 0.42 * fTall; fTop.y += fTall * (1.0 - 0.12 * gLL * gLL);
`;
  const comun = 'attribute vec4 seed; uniform vec2 uTile; uniform vec4 uFade;';
  // --- tallos ---
  const gt = new THREE.InstancedBufferGeometry();
  gt.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3));
  gt.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  gt.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
  gt.instanceCount = cantidad;
  const matTallo = material(U, propios, {
    clave: 'pasto-tallos',
    vertexPars: comun + 'varying vec3 vWorld; varying float vT;',
    vertex: LUGAR + INCLINAR + FLOR + /* glsl */ `
  vec2 fToEye = normalize(gCam.xz - gW + 1e-4), fSq = vec2(-fToEye.y, fToEye.x);
  float fT = position.y;
  vec3 transformed = vec3(gW.x, gY - 0.02, gW.y);
  transformed.xz += gLean * 0.42 * fTall * fT * fT + fSq * position.x * 0.007 * step(0.001, fTall);
  transformed.y += fTall * (1.0 - 0.12 * gLL * gLL) * fT;
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vT = fT;`,
    fragmentPars: 'varying vec3 vWorld; varying float vT;',
    fragment: /* glsl */ `outgoingLight = uV4 * (0.55 + 0.5 * vT) * (uSolCol * (0.5 + 0.5 * vT) + uCieloCol * (0.6 + 0.4 * vT));`,
  });
  // --- cabezas ---
  const gc = new THREE.InstancedBufferGeometry();
  gc.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  gc.setIndex([0, 1, 2, 0, 2, 3]);
  gc.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
  gc.instanceCount = cantidad;
  const matCabeza = material(U, { ...propios, uPetalo: { value: colores } }, {
    clave: 'pasto-flores', alphaToCoverage: true,
    vertexPars: comun + 'uniform vec3 uPetalo[5]; varying vec2 vC; flat varying vec3 vKind; varying vec3 vCol; varying vec3 vWorld;',
    vertex: LUGAR + INCLINAR + FLOR + /* glsl */ `
  vec3 transformed = fTop;
  float fSize = (fKind < 0.5 ? 0.085 : fKind < 1.5 ? 0.06 : fKind < 2.5 ? 0.055 : fKind < 3.5 ? 0.04 : 0.07) * (0.8 + 0.4 * seed.w) * step(0.001, fTall);
  vC = position.xy; vKind = vec3(fKind < 0.5 ? 4.0 : fKind < 1.5 ? 8.0 : fKind < 2.5 ? 13.0 : fKind < 3.5 ? 5.0 : 1.0, seed.z, fSize);
  vCol = uPetalo[int(fKind)] * (0.82 + 0.36 * seed.w); vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    // (la cabeza es un cuadrado de frente a la cámara, puesto donde termina el tallo)
    cambiarProyeccion: 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n  mvPosition.xy += position.xy * fSize;\n  gl_Position = projectionMatrix * mvPosition;',
    fragmentPars: 'varying vec2 vC; flat varying vec3 vKind; varying vec3 vCol; varying vec3 vWorld;',
    fragment: CABEZA + /* glsl */ `
  float fAA = fwidth(fR) + 1e-4, fA = 1.0 - smoothstep(1.0 - fAA, 1.0 + fAA, fR);
  if (fA < 0.03) discard;
  vec3 fAlb = vCol * (1.0 + 0.16 * fTone);
  fAlb = mix(fAlb, fN > 9.5 ? vec3(0.9, 0.5, 0.03) : fN > 6.5 ? vec3(0.03, 0.03, 0.2) : fN > 4.5 ? vec3(0.75, 0.38, 0.02) : vec3(0.02, 0.015, 0.03), fEye);
  vec3 fV = normalize(cameraPosition - vWorld);
  outgoingLight = fAlb * (uSolCol + uCieloCol) + fAlb * uSolCol * 0.5 * pow(max(dot(-fV, uSol), 0.0), 2.0);
  diffuseColor.a = fA;`,
  });
  const tallos = new THREE.Mesh(gt, matTallo), cabezas = new THREE.Mesh(gc, matCabeza);
  const grupo = new THREE.Group();
  for (const m of [tallos, cabezas]) { m.frustumCulled = false; grupo.add(m); }
  grupo.name = 'flores';
  return grupo;
}

/** Una función medida en los vértices de la malla (uno por metro) e interpolada como sus triángulos, igual que los
 *  colores de la arena: así el pasto crece justo donde el suelo se ve verde. */
export function interpolarMalla(fn, malla) {
  const NX = malla.ancho + 1, NZ = malla.fondo + 1, v = new Float32Array(NX * NZ);
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) v[iz * NX + ix] = fn(malla.x0 + ix, malla.z0 + iz);
  return (x, z) => {
    const gx = Math.max(0, Math.min(malla.ancho - 1e-3, x - malla.x0)), gz = Math.max(0, Math.min(malla.fondo - 1e-3, z - malla.z0));
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    const a = v[iz * NX + ix], b = v[(iz + 1) * NX + ix], c = v[(iz + 1) * NX + ix + 1], d = v[iz * NX + ix + 1];
    return fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  };
}

/**
 * Pasto y flores sobre una malla de suelo. Todo en coordenadas locales del grupo donde se agrega.
 * - origen: posición del grupo en el mundo (Vector3).
 * - malla: { x0, z0, ancho, fondo } de la malla de suelo, con un vértice por metro.
 * - altura(x, z): la altura en cada vértice de esa malla.
 * - crece(x, z): cuánto pasto crece ahí (0 a 1). flores(x, z): cuántas flores (0 a 1).
 * - luces: { sol: DirectionalLight, cielo: HemisphereLight } de la zona, para pintar con la misma luz.
 * - datos: datos.pasto de la zona (colores, capas, flores, viento, pisada).
 */
export function crearPasto({ origen, malla, altura, crece, flores, luces, datos }) {
  // Alturas de los vértices de la malla, tal cual (se leen sin filtrar y se interpolan como los triángulos).
  const NX = malla.ancho + 1, NZ = malla.fondo + 1, alturas = new Float32Array(NX * NZ);
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) alturas[iz * NX + ix] = altura(malla.x0 + ix, malla.z0 + iz);
  const tAltura = new THREE.DataTexture(alturas, NX, NZ, THREE.RedFormat, THREE.FloatType);
  tAltura.magFilter = tAltura.minFilter = THREE.NearestFilter;
  tAltura.needsUpdate = true;

  // Dónde crece: por defecto 4 puntos por metro (b: flores, a: pasto).
  const P = datos.resolucion ?? 4, TX = malla.ancho * P, TZ = malla.fondo * P, tipo = new Uint8Array(TX * TZ * 4);
  let conPasto = 0;
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) {
    const x = malla.x0 + (i + 0.5) / P, z = malla.z0 + (j + 0.5) / P, k = (j * TX + i) * 4;
    const a = Math.max(0, Math.min(1, crece(x, z)));
    tipo[k + 2] = Math.round(Math.max(0, Math.min(1, flores(x, z))) * a * 255);
    tipo[k + 3] = Math.round(a * 255);
    if (a > 0.3) conPasto++;
  }
  const tTipo = new THREE.DataTexture(tipo, TX, TZ, THREE.RGBAFormat, THREE.UnsignedByteType);
  tTipo.magFilter = tTipo.minFilter = THREE.LinearFilter;
  tTipo.wrapS = tTipo.wrapT = THREE.ClampToEdgeWrapping;
  tTipo.needsUpdate = true;

  const lin = (c) => new THREE.Color(c);
  const verdes = datos.colores.verdes.map(lin), petalos = datos.colores.flores.map(lin);
  const v = datos.viento, dv = Math.hypot(v.x, v.z) || 1;
  const U = {
    uT: { value: 0 },
    uOrigen: { value: origen.clone() },
    uViento: { value: new THREE.Vector4(v.x / dv, v.z / dv, v.fuerza, 0) },   // dirección (normalizada) y fuerza
    uPisa: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    tAltura: { value: tAltura },
    uMalla: { value: new THREE.Vector4(malla.x0, malla.z0, malla.ancho, malla.fondo) },
    tTipo: { value: tTipo },
    uMapa: { value: new THREE.Vector4(malla.x0, malla.z0, 1 / malla.ancho, 1 / malla.fondo) },
    uV1: { value: verdes[0] }, uV2: { value: verdes[1] }, uV3: { value: verdes[2] }, uV4: { value: verdes[3] },
    ...uniformesLuz(luces, datos.luz),   // el sol pega de lleno en la punta de la hoja
  };
  const grupo = new THREE.Group();
  grupo.name = 'pradera';
  datos.capas.forEach((c, n) => grupo.add(crearCapa(U, { ...c, semilla: 11 + n * 12 })));
  if (datos.flores.cantidad > 0) grupo.add(crearFlores(U, { ...datos.flores, colores: petalos, semilla: 37 }));

  const pisada = datos.pisada;
  return {
    grupo,
    conPasto: conPasto / (P * P),   // metros cuadrados con pasto (para las pruebas)
    uniformes: U,                   // (para las pruebas: viento, pisadas, reloj)
    /** t: reloj en segundos. pisadores: hasta 4 posiciones en el mundo (jugadores) que apartan el pasto. */
    actualizar(t, pisadores = []) {
      U.uT.value = t;
      for (let i = 0; i < 4; i++) {
        const p = pisadores[i], u = U.uPisa.value[i];
        if (p) u.set(p.x - origen.x, p.z - origen.z, pisada.radio, pisada.fuerza); else u.w = 0;
      }
    },
  };
}
