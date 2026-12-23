// Piso 2, «La Caldera»: el interior de la boca de un volcán dormido, abierto al cielo (datos en datos/pisos/piso2.js).
// Vive lejos de la isla y de la cueva (z ≈ −700): como con la isla, la zona de cada jugador sale de su posición.
// Devuelve lo mismo que crearIsla (grupo, O, zonas, obstaculos, limitarPos, limitarCamara, actualizar) y además:
//   altura(x, z)   alto del suelo en coordenadas del MUNDO (aquí el suelo no es plano: hay saliente, terraza y rampa)
//   lugar(p)       'saliente' | 'terraza' | 'rampa' | 'fondo' | 'agua' | 'pared'
//   cuerda         { arriba, abajo }: los dos extremos de la cuerda (la única bajada del saliente)
//   ambiente       niebla y exposición sugeridas para cuando el jugador está aquí
// El suelo es una grilla de 1 m; altura() interpola los mismos triángulos que se dibujan, así nadie flota ni se hunde.
import { crearPasto } from './pasto.js';
import { texturaMineral, mineral, canto, agua, espumaMovil } from './paisaje_caldera.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { utileria } from './recursos.js';
import { azarConSemilla, ruido3, limitar, suave, lerp, anguloHacia } from './util.js';
import { crearArboles, radioTronco } from './arboles.js';
import { materialBloques } from './piedra.js';
import { crearFuego, chispaRedonda } from './fuego.js';

export const ORIGEN_VOLCAN = new THREE.Vector3(0, 0, -700);
export const enVolcan = (p) => p.z < -350 && p.z > -1050;   // el piso 3 (laberinto.js) vive en z ≈ −2200

const PASO = 1;             // metros entre vértices del suelo
const MEDIO = 170;          // el suelo cubre de −170 a +170 en x y en z (locales)
const PENDIENTE_MAX = 1;    // tan(45°): más empinado que esto no se sube caminando
const PIE_MAX = 1.15;        // más empinado que esto (≈49°) no se puede estar parado: se resbala hacia abajo
const PROFUNDO = 0.8;       // con el agua más arriba que esto no se puede seguir (no se nada, por ahora)

export async function crearVolcan(escena, datos) {
  const O = ORIGEN_VOLCAN;
  const grupo = new THREE.Group();
  grupo.name = 'volcan';
  grupo.position.copy(O);
  escena.add(grupo);
  const azar = azarConSemilla(datos.semilla);
  const C = Object.fromEntries(Object.entries(datos.colores).map(([k, v]) => [k, new THREE.Color(v)]));
  const K = datos.caldera, AG = datos.nivelAgua;
  const S = datos.saliente, T = datos.terraza, RA = datos.rampa, CA = datos.cascada, CU = datos.cuerda, BA = datos.bajada;
  const mat = (color, op = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0, ...op });
  const animables = [];
  const uT = { value: 0 }, tex = texturaMineral(datos.semilla);
  const basalto = mineral(tex, uT);
  const cantos = { roca_musgo: canto(true), rocas_volcanicas: canto(false) };
  const obstaculos = [];   // { x, z, r } en coordenadas locales
  const troncos = [];      // los de los árboles (la cámara no se queda detrás de uno)
  const polar = (x, z) => [Math.hypot(x, z), Math.atan2(x, z)];     // theta desde +z hacia +x
  const punto = (r, th) => [Math.sin(th) * r, Math.cos(th) * r];
  const arco = (th, th0, r) => anguloHacia(th0, th) * r;             // metros a lo largo de la pared

  // ======================================================================
  // FORMA DEL SUELO
  // ======================================================================
  function fondo(x, z) {
    let h = ruido3(x * 0.022, z * 0.022, 3.1) * K.relieveFondo + ruido3(x * 0.09, z * 0.09, 7.7) * 0.3;
    for (const L of datos.lagos) {
      const d = Math.hypot(x - L.x, z - L.z) / L.r;
      if (d < 1) h = AG - L.hondo * (1 - d * d) + ruido3(x * 0.3, z * 0.3, 1.9) * 0.08;
      else if (d < 1.4) h = lerp(AG + 0.12, h, suave((d - 1) / 0.4));
    }
    return h;
  }
  function pared(r, th, x, z) {
    const t = (r - K.radioFondo) / (K.radioBorde - K.radioFondo);
    if (t <= 0) return 0;
    const borde = K.alturaBorde + ruido3(Math.sin(th) * 2.3 + 4, Math.cos(th) * 2.3 + 4, 5.5) * 12;
    const rugoso = ruido3(x * 0.07, z * 0.07, 9.9) * 3.5 + ruido3(x * 0.21, z * 0.21, 2.2) * 1.1;
    if (t <= 1) return borde * Math.pow(t, 0.62) + rugoso * Math.min(1, t * 4);
    return borde + rugoso - (r - K.radioBorde) * 0.55;
  }
  // Las repisas talladas en la pared: saliente (llegada), terraza (primer peldaño) y rampa (bajada al fondo).
  function repisa(r, th) {
    if (r >= S.r0 && r <= S.r1 && Math.abs(arco(th, S.theta, r)) <= S.ancho / 2) return { tipo: 'saliente', alto: S.alto };
    if (r >= T.r0 && r <= Math.max(T.r1, RA.r1)) {
      const s = arco(th, T.theta, 100);
      if (Math.abs(s) <= T.ancho / 2 && r <= T.r1) return { tipo: 'terraza', alto: T.alto };
      const u = (RA.haciaEste ? s : -s) - T.ancho / 2;
      if (u > 0 && u <= RA.largo && r <= RA.r1) return { tipo: 'rampa', k: u / RA.largo };
    }
    return null;
  }
  function forma(x, z) {
    const [r, th] = polar(x, z);
    const rep = repisa(r, th);
    const fino = ruido3(x * 0.6, z * 0.6, 6.6) * 0.05;
    if (rep?.tipo === 'saliente' || rep?.tipo === 'terraza') return rep.alto + fino;
    if (rep?.tipo === 'rampa') return lerp(T.alto, fondo(x, z), rep.k) + fino;
    let h = fondo(x, z) + pared(r, th, x, z);
    // La cascada y la bajada al piso 3: acantilados verticales que se funden con la pared a los lados.
    h = acantilado(CA, x, z, r, th, h);
    if (BA) h = acantilado(BA, x, z, r, th, h);
    return h;
  }
  // Un acantilado ancho y vertical de A.alto en el radio A.base; delante queda el fondo plano (o la poza).
  function acantilado(A, x, z, r, th, h) {
    const sc = Math.abs(arco(th, A.theta, A.base));
    if (sc >= A.ancho * 4) return h;
    const w = 1 - suave(limitar((sc - A.ancho) / (A.ancho * 2.8), 0, 1));
    const filo = A.base + ruido3(x * 0.25, z * 0.25, 3.7) * 0.8 * Math.min(1, sc / A.ancho);
    if (r >= filo) {
      const tope = A.alto + ruido3(x * 0.15, z * 0.15, 4.4) * 2.5 * Math.min(1, sc / A.ancho);
      return Math.max(h, lerp(h, tope, w));
    }
    return lerp(h, fondo(x, z), w);
  }

  // Grilla de alturas: lo que se dibuja y lo que se pisa son los mismos triángulos.
  const N = Math.round((2 * MEDIO) / PASO) + 1;
  const alturas = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) alturas[j * N + i] = forma(-MEDIO + i * PASO, -MEDIO + j * PASO);
  function alturaLocal(x, z) {
    const fx = limitar((x + MEDIO) / PASO, 0, N - 1.0001), fz = limitar((z + MEDIO) / PASO, 0, N - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h00 = alturas[j * N + i], h10 = alturas[j * N + i + 1], h01 = alturas[(j + 1) * N + i], h11 = alturas[(j + 1) * N + i + 1];
    return u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }

  // Pendiente del triángulo bajo (x, z): [dh/dx, dh/dz].
  function gradienteLocal(x, z) {
    const fx = limitar((x + MEDIO) / PASO, 0, N - 1.0001), fz = limitar((z + MEDIO) / PASO, 0, N - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h00 = alturas[j * N + i], h10 = alturas[j * N + i + 1], h01 = alturas[(j + 1) * N + i], h11 = alturas[(j + 1) * N + i + 1];
    return u + v <= 1 ? [(h10 - h00) / PASO, (h01 - h00) / PASO] : [(h11 - h01) / PASO, (h11 - h10) / PASO];
  }
  const pendienteLocal = (x, z) => Math.hypot(...gradienteLocal(x, z));

  // ======================================================================
  // LO QUE PINTA EL SUELO: bosques, senderos, lagos, fumarolas
  // ======================================================================
  const tramos = [];
  for (const s of datos.senderos) for (let k = 0; k + 1 < s.length; k++) tramos.push([s[k], s[k + 1]]);
  function distSendero(x, z) {
    let m = Infinity;
    for (const [[ax, az], [bx, bz]] of tramos) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = limitar(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return m;
  }
  const densBosque = (x, z) => datos.bosques.reduce((m, b) => Math.max(m, suave(limitar(1 - Math.hypot(x - b.x, z - b.z) / b.r, 0, 1))), 0);
  const lagoEn = (x, z) => datos.lagos.reduce((m, L) => Math.min(m, Math.hypot(x - L.x, z - L.z) / L.r), Infinity);
  const distFumarola = (x, z) => datos.fumarolas.reduce((m, f) => Math.min(m, Math.hypot(x - f.x, z - f.z)), Infinity);

  function colorSuelo(x, z, h, pend, c) {
    const [r, th] = polar(x, z);
    const n = ruido3(x * 0.15, z * 0.15, 8.1), n2 = ruido3(x * 0.6, z * 0.6, 3.3);
    const rep = repisa(r, th);
    const esPared = !rep && (pend > 0.95 || r > K.radioFondo + 1.5);
    if (esPared) {
      c.copy(C.roca).multiplyScalar(0.85 + n * 0.16 + n2 * 0.05);
      c.lerp(C.rocaClara, suave(limitar((Math.sin(h * 0.3 + n * 1.6) - 0.2) / 0.6, 0, 1)) * 0.45);   // estratos
      const veta = ruido3(x * 0.04, h * 0.12, z * 0.04);
      if (veta > 0.5) c.lerp(C.vetaRoja, limitar((veta - 0.5) * 3, 0, 0.45));                  // vetas de óxido
      if (h < 22 && pend < 1.6 && n > 0.25) c.lerp(C.musgo, 0.4);                               // musgo abajo
      if (h > K.alturaBorde - 10) c.lerp(C.rocaClara, 0.35);
      return c;
    }
    if (rep) {
      c.copy(rep.tipo === 'rampa' ? C.tierra : C.rocaClara).multiplyScalar(0.9 + n2 * 0.08);
      if (rep.tipo === 'rampa') c.lerp(C.sendero, 0.35 + n * 0.2);
      if (rep.tipo !== 'rampa' && n > 0.2) c.lerp(C.musgo, rep.tipo === 'terraza' ? 0.4 : 0.25);
      return c;
    }
    c.copy(C.pasto).lerp(C.pastoClaro, limitar(0.3 + n * 0.5, 0, 1)).multiplyScalar(0.94 + n2 * 0.06);
    c.lerp(C.bosque, densBosque(x, z) * 0.8);
    const ds = distSendero(x, z);
    if (ds < 1.9) c.lerp(C.sendero, suave(1 - ds / 1.9) * 0.85);
    const dl = lagoEn(x, z);
    if (dl < 1) c.copy(C.arenaLago).lerp(C.aguaHonda, limitar((1 - dl) * 1.6, 0, 1));
    else if (dl < 1.18) c.lerp(C.arenaLago, suave(1 - (dl - 1) / 0.18));
    const df = distFumarola(x, z);
    if (df < 9) c.lerp(C.azufre, Math.pow(1 - df / 9, 1.4) * (0.75 + n2 * 0.25));
    if (r > K.radioFondo - 5) c.lerp(C.tierra, (r - (K.radioFondo - 5)) / 6.5);                // pie de la pared
    if (pend > 0.6) c.lerp(C.roca, limitar((pend - 0.6) * 2, 0, 0.8));
    return c;
  }

  {
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
    const c = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -MEDIO + i * PASO, z = -MEDIO + j * PASO, h = alturas[k];
      const hx = alturas[j * N + Math.min(N - 1, i + 1)] - alturas[j * N + Math.max(0, i - 1)];
      const hz = alturas[Math.min(N - 1, j + 1) * N + i] - alturas[Math.max(0, j - 1) * N + i];
      const pend = Math.hypot(hx, hz) / (2 * PASO);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      colorSuelo(x, z, h, pend, c);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let q = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, d = a + N, e = d + 1;   // a=(i,j) b=(i+1,j) d=(i,j+1) e=(i+1,j+1)
      idx[q++] = a; idx[q++] = d; idx[q++] = b;
      idx[q++] = d; idx[q++] = e; idx[q++] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const suelo = new THREE.Mesh(geo, basalto);
    suelo.name = 'suelo';
    grupo.add(suelo);
  }

  // ======================================================================
  // CIELO, SOL Y NUBES
  // ======================================================================
  const hemi = new THREE.HemisphereLight(0xc6e3ff, 0x877459, 1.72);
  const sol = new THREE.DirectionalLight(C.sol, 3.05);
  sol.position.set(94, 116, 75);
  // Relleno desde el lado contrario: la luz que rebota en la pared iluminada (si no, la pared sur se ve negra).
  const rebote = new THREE.DirectionalLight(0xc6d6e6, 1.1);
  rebote.position.set(-60, 40, -110);
  const blanco = new THREE.Object3D();
  grupo.add(hemi, sol, rebote, blanco);
  sol.target = blanco;
  rebote.target = blanco;
  {
    const geoCielo = new THREE.SphereGeometry(950, 32, 16);
    const colC = [], pc = geoCielo.attributes.position;
    for (let i = 0; i < pc.count; i++) {
      const y = pc.getY(i) / 950;
      const cc = C.horizonte.clone().lerp(C.cielo, limitar(Math.pow(Math.max(0, y), 0.5) * 1.2, 0, 1));
      colC.push(cc.r, cc.g, cc.b);
    }
    geoCielo.setAttribute('color', new THREE.Float32BufferAttribute(colC, 3));
    const cielo = new THREE.Mesh(geoCielo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    cielo.renderOrder = -10;
    grupo.add(cielo);
    const disco = new THREE.Mesh(new THREE.CircleGeometry(34, 24), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false, transparent: true, opacity: 0.95 }));
    disco.position.copy(sol.position).normalize().multiplyScalar(900);
    disco.lookAt(0, 0, 0);
    grupo.add(disco);
  }
  {
    const nubes = new THREE.Group();
    grupo.add(nubes);
    const matNube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8f9fb0, emissiveIntensity: 0.6, flatShading: true, roughness: 1, fog: false });
    for (let k = 0; k < datos.nubes; k++) {
      const partes = [];
      const bultos = 4 + Math.floor(azar() * 4);
      for (let b = 0; b < bultos; b++) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const s = 5 + azar() * 7;
        g.scale(s * (1.1 + azar() * 0.6), s * (0.55 + azar() * 0.3), s);
        g.translate((b - bultos / 2) * 7 + azar() * 4, azar() * 3, azar() * 8 - 4);
        partes.push(g);
      }
      const geo = mergeGeometries(partes);
      partes.forEach((g) => g.dispose());
      const nube = new THREE.Mesh(geo, matNube);
      const ang = azar() * Math.PI * 2, dist = k < 5 ? 30 + azar() * 90 : 140 + azar() * 260;
      nube.position.set(Math.sin(ang) * dist, 112 + azar() * 60, Math.cos(ang) * dist);
      nube.rotation.y = azar() * Math.PI;
      nube.userData.altura = nube.position.y;
      nube.userData.fase = azar() * 6;
      nubes.add(nube);
    }
    animables.push((t) => {
      nubes.rotation.y = t * 0.0035;
      for (const n of nubes.children) n.position.y = n.userData.altura + Math.sin(t * 0.15 + n.userData.fase) * 1.5;
    });
  }

  // ======================================================================
  // AGUA: lagos, cascada y su canal
  // ======================================================================

  {
    const matLago = agua(tex, uT, C);
    for (const L of datos.lagos) {
      const disco = new THREE.RingGeometry(0, L.r * 1.12, 96, 40);
      const p = disco.attributes.position;
      const fondo = Float32Array.from({ length: p.count }, (_, i) =>
        AG - alturaLocal(L.x + p.getX(i), L.z - p.getY(i)));
      disco.setAttribute('profundidad', new THREE.BufferAttribute(fondo, 1));
      const m = new THREE.Mesh(disco, matLago);
      m.rotation.x = -Math.PI / 2;
      m.position.set(L.x, AG, L.z);
      m.name = 'lago_' + L.id;
      grupo.add(m);
    }
  }
  // Textura de chorros para la cascada y el canal (se desliza con el tiempo).
  function texChorros(semilla) {
    const lz = document.createElement('canvas'); lz.width = 64; lz.height = 256;
    const g = lz.getContext('2d');
    const a = azarConSemilla(semilla);
    g.fillStyle = 'rgba(205,235,248,0.55)'; g.fillRect(0, 0, 64, 256);
    for (let k = 0; k < 70; k++) {
      const x = a() * 64, y = a() * 256, l = 30 + a() * 120, w = 1 + a() * 3;
      g.fillStyle = `rgba(255,255,255,${0.35 + a() * 0.6})`;
      g.fillRect(x, y, w, l); g.fillRect(x, y - 256, w, l);
    }
    const tex = new THREE.CanvasTexture(lz);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const [cbx, cbz] = punto(CA.base - 0.45, CA.theta);
  {
    const alto = CA.alto - 2.6 - AG;
    const geo = new THREE.PlaneGeometry(CA.ancho * 0.8, alto, 8, 40);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const caida = alto / 2 - p.getY(i);
      p.setZ(i, Math.sqrt(Math.max(0, caida)) * 0.36 + Math.sin(p.getX(i) * 1.7) * 0.15);   // el agua sale del borde y se curva
      p.setX(i, p.getX(i) * (1 + (caida / alto) * 0.25));                                     // y se abre al caer
    }
    geo.computeVertexNormals();
    const capas = [];
    for (const [semilla, op, vel, rep] of [[11, 0.78, 0.55, 1.4], [27, 0.9, 0.9, 2.2]]) {
      const tex = texChorros(semilla);
      tex.repeat.set(1.5, rep);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: C.cascada, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
      espumaMovil(m.material, tex, uT, true);
      m.position.set(cbx, AG + alto / 2, cbz);
      m.rotation.y = CA.theta + Math.PI;
      m.renderOrder = 2;
      m.name = 'cascada';
      grupo.add(m);
      capas.push([tex, vel]);
    }
    // La grieta de la que brota el agua, arriba del acantilado.
    const grieta = new THREE.Mesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: 0x1c1410 }));
    grieta.scale.set(CA.ancho * 0.42, 1.9, 1);
    const [gx, gz] = punto(CA.base - 0.7, CA.theta);
    grieta.position.set(gx, CA.alto - 2.6, gz);
    grieta.rotation.y = CA.theta + Math.PI;
    grupo.add(grieta);
    animables.push((t) => { for (const [tex, vel] of capas) tex.offset.y = (t * vel) % 1; });
    // Espuma donde cae.
    const espuma = new THREE.Mesh(new THREE.CircleGeometry(CA.ancho * 0.75, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    espumaMovil(espuma.material, tex, uT, false);
    espuma.renderOrder = 3;
    espuma.rotation.x = -Math.PI / 2;
    const [ex, ez] = punto(CA.base - 2.6, CA.theta);
    espuma.position.set(ex, AG + 0.065, ez);
    grupo.add(espuma);
    animables.push((t) => { const k = 1 + Math.sin(t * 3.1) * 0.06; espuma.scale.set(k, k, 1); espuma.material.opacity = 0.45 + Math.sin(t * 4.3) * 0.1; });
  }

  // ======================================================================
  // VAPOR Y NEBLINA (partículas con transparencia propia, que respetan la niebla)
  // ======================================================================
  const texHumo = (() => {
    const lz = document.createElement('canvas'); lz.width = lz.height = 64;
    const g = lz.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(lz);
  })();
  const escalaPx = { value: 600 };
  function particulas(cantidad, color, mover) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cantidad * 3), alfa = new Float32Array(cantidad), tam = new Float32Array(cantidad);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('alfa', new THREE.BufferAttribute(alfa, 1));
    geo.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { mapa: { value: texHumo }, color: { value: new THREE.Color(color) } }]),
      vertexShader: `attribute float alfa; attribute float tam; varying float vA; uniform float escalaPx;
        #include <fog_pars_vertex>
        void main() { vA = alfa; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = tam * escalaPx / max(0.1, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D mapa; uniform vec3 color; varying float vA;
        #include <fog_pars_fragment>
        void main() { vec4 t = texture2D(mapa, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true, depthWrite: false, fog: true,
    });
    m.uniforms.escalaPx = escalaPx;
    m.uniforms.mapa.value = texHumo;
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    grupo.add(pts);
    const fases = Array.from({ length: cantidad }, () => [azar(), azar(), azar()]);
    animables.push((t) => {
      for (let i = 0; i < cantidad; i++) mover(i, t, fases[i], pos, alfa, tam);
      geo.attributes.position.needsUpdate = true; geo.attributes.alfa.needsUpdate = true; geo.attributes.tam.needsUpdate = true;
    });
  }
  for (const f of datos.fumarolas) {
    const y0 = alturaLocal(f.x, f.z);
    particulas(26, 0xf2f2ee, (i, t, [a, b, c], pos, alfa, tam) => {
      const e = (t * (0.11 + c * 0.05) + a) % 1;
      pos[i * 3] = f.x + (b - 0.5) * 1.2 + e * 4.5;
      pos[i * 3 + 1] = y0 + 0.3 + e * 11;
      pos[i * 3 + 2] = f.z + (c - 0.5) * 1.2 + e * 1.5;
      alfa[i] = Math.sin(e * Math.PI) * 0.42;
      tam[i] = 1.2 + e * 6;
    });
  }
  {
    const [mx, mz] = punto(CA.base - 3, CA.theta);
    particulas(46, 0xeef8fc, (i, t, [a, b, c], pos, alfa, tam) => {
      const e = (t * (0.16 + c * 0.08) + a) % 1;
      const ang = b * Math.PI * 2, rr = 1 + e * 7;
      pos[i * 3] = mx + Math.sin(ang) * rr;
      pos[i * 3 + 1] = AG + 0.2 + e * 7 * (0.4 + c * 0.6);
      pos[i * 3 + 2] = mz + Math.cos(ang) * rr;
      alfa[i] = Math.sin(e * Math.PI) * 0.5;
      tam[i] = 2 + e * 5;
    });
  }

  // ======================================================================
  // ÁRBOLES, PLANTAS Y ROCAS (instanciados: una llamada de dibujo por parte de cada modelo)
  // ======================================================================
  const E = (n) => `modelos/entorno/${n}.glb`;
  async function molde(nombre) {
    if (cantos[nombre]) return { tam: { y: 1 }, partes: [{ geo: cantos[nombre], mat: basalto, m: new THREE.Matrix4(), nombre: 'basalto' }] };
    const u = await utileria(E(nombre));
    u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
    u.escena.updateMatrixWorld(true);
    const partes = [];
    u.escena.traverse((o) => { if (o.isMesh) partes.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone(), nombre: o.name.toLowerCase() }); });
    return { partes, tam: u.tam };
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3();
  function plantar(nombre, md, lista, { sin = [] } = {}) {
    if (!lista.length) return;
    for (const parte of md.partes) {
      if (sin.some((n) => parte.nombre.includes(n))) continue;
      const im = new THREE.InstancedMesh(parte.geo, parte.mat, lista.length);
      im.name = `${nombre}_${parte.nombre}`;
      lista.forEach((a, i) => {
        const esc = a.alto / md.tam.y;
        e4.set(a.inclX || 0, a.giro, a.inclZ || 0);
        q4.setFromEuler(e4);
        m4.compose(p4.set(a.x, a.y, a.z), q4, s4.set(esc * (a.ancho || 1), esc, esc * (a.ancho || 1)));
        m4.multiply(parte.m);
        im.setMatrixAt(i, m4);
        if (a.tinte) im.setColorAt(i, a.tinte);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      grupo.add(im);
    }
  }
  const tinte = (amp) => new THREE.Color(1 + (azar() - 0.5) * amp, 1 + (azar() - 0.5) * amp * 1.4, 1 + (azar() - 0.5) * amp * 0.6);

  const pradera = crearPasto({
    origen: O, malla: { x0: -100, z0: -100, ancho: 200, fondo: 200 },
    altura: alturaLocal, luces: { sol, cielo: hemi }, datos: datos.pasto,
    crece(x, z) {
      if (Math.hypot(x,z) > K.radioFondo - 2 || lagoEn(x,z) < 1.04 || distFumarola(x,z) < 5) return 0;
      return limitar((distSendero(x,z)-1.35)*.68,0,1) * (.76+.35*ruido3(x*.18,1,z*.18));
    },
    flores: (x,z) => .28+.7*ruido3(x*.21,7,z*.21),
  });
  grupo.add(pradera.grupo);

  const frenteBajada = BA ? punto(BA.base - 6, BA.theta) : [0, 0];
  // Dónde no crece nada: lagos, senderos, fumarolas, el pie de la pared, bajo la cascada y delante de la bajada.
  function libre(x, z, margen = 0) {
    const [r] = polar(x, z);
    if (r > K.radioFondo - 2.5 - margen) return false;
    for (const L of datos.lagos) if (Math.hypot(x - L.x, z - L.z) < L.r * 1.08 + margen) return false;
    if (distSendero(x, z) < 2.3 + margen) return false;
    if (distFumarola(x, z) < 7 + margen) return false;
    if (BA && Math.hypot(x - frenteBajada[0], z - frenteBajada[1]) < 18 + margen) return false;
    return true;
  }
  const arboles = [];   // { x, z, r } para no encimarlos
  const separado = (x, z, r) => arboles.every((a) => Math.hypot(x - a.x, z - a.z) > (a.r + r) * 0.72);
  const porEspecie = {};
  function arbol(especie, x, z) {
    const ed = datos.especies[especie];
    const alto = lerp(ed.alto[0], ed.alto[1], azar());
    const rCopa = alto * 0.28;
    if (!separado(x, z, rCopa)) return false;
    arboles.push({ x, z, r: rCopa });
    // (ancho y tinte ya no se usan: los árboles pintados varían por molde. Se sortean igual para no correr lo que viene después)
    (porEspecie[especie] ||= []).push({ x, z, y: alturaLocal(x, z) - 0.05, alto, giro: azar() * Math.PI * 2, ancho: 0.9 + azar() * 0.25, tinte: tinte(ed.tinte), inclX: (azar() - 0.5) * 0.06, inclZ: (azar() - 0.5) * 0.06 });
    obstaculos.push({ x, z, r: radioTronco(ed, alto) });
    troncos.push(obstaculos[obstaculos.length - 1]);
    return true;
  }
  for (const b of datos.bosques) {
    let puestos = 0;
    for (let intento = 0; intento < b.cantidad * 14 && puestos < b.cantidad; intento++) {
      const ang = azar() * Math.PI * 2, d = Math.sqrt(azar()) * b.r;
      const x = b.x + Math.sin(ang) * d, z = b.z + Math.cos(ang) * d;
      if (!libre(x, z)) continue;
      if (arbol(b.especies[Math.floor(azar() * b.especies.length)], x, z)) puestos++;
    }
  }
  // Árboles sueltos por el resto del fondo, para que no queden manchas peladas.
  for (let k = 0, puestos = 0; k < 400 && puestos < 26; k++) {
    const ang = azar() * Math.PI * 2, d = 10 + azar() * (K.radioFondo - 14);
    const x = Math.sin(ang) * d, z = Math.cos(ang) * d;
    if (!libre(x, z, 1) || densBosque(x, z) > 0.2) continue;
    const esp = ['roble', 'abedul', 'arrayan', 'abeto', 'cipres'][Math.floor(azar() * 5)];
    if (arbol(esp, x, z)) puestos++;
  }
  // Sauces a la orilla de cada lago.
  for (const L of datos.lagos) {
    for (let k = 0, puestos = 0; k < 40 && puestos < datos.orillas.porLago; k++) {
      const ang = azar() * Math.PI * 2, d = L.r * (1.18 + azar() * 0.15);
      const x = L.x + Math.sin(ang) * d, z = L.z + Math.cos(ang) * d;
      if (polar(x, z)[0] > K.radioFondo - 3 || distSendero(x, z) < 2.3) continue;
      if (arbol(datos.orillas.especie, x, z)) puestos++;
    }
  }

  // Plantas, troncos y rocas.
  const plantas = { helechos: [], pastizal: [], tocon: [], tronco_caido: [], roca_musgo: [], rocas_volcanicas: [] };
  const P = datos.plantas;
  function sembrar(lista, cuantos, { enBosque = null, alto = [0.6, 1], margen = 0, conColision = 0, y = 0 } = {}) {
    for (let k = 0, puestos = 0; k < cuantos * 30 && puestos < cuantos; k++) {
      const ang = azar() * Math.PI * 2, d = Math.sqrt(azar()) * (K.radioFondo - 3);
      const x = Math.sin(ang) * d, z = Math.cos(ang) * d;
      if (!libre(x, z, margen)) continue;
      const db = densBosque(x, z);
      if (enBosque === true && db < 0.25) continue;
      if (enBosque === false && db > 0.35) continue;
      if (conColision && !separado(x, z, conColision)) continue;
      const a = lerp(alto[0], alto[1], azar());
      lista.push({ x, z, y: alturaLocal(x, z) + y, alto: a, giro: azar() * Math.PI * 2, ancho: 0.9 + azar() * 0.3, tinte: tinte(0.14) });
      if (conColision) { arboles.push({ x, z, r: conColision }); obstaculos.push({ x, z, r: conColision * 0.8 }); }
      puestos++;
    }
  }
  sembrar(plantas.helechos, P.helechos, { enBosque: true, alto: [0.5, 1.0] });
  sembrar(plantas.pastizal, P.pastizal, { enBosque: false, alto: [0.4, 0.75] });
  sembrar(plantas.tocon, P.tocones, { enBosque: true, alto: [0.5, 0.8], conColision: 0.6 });
  sembrar(plantas.tronco_caido, P.troncosCaidos, { enBosque: true, alto: [0.8, 1.1], conColision: 1.4, y: -0.1 });
  sembrar(plantas.roca_musgo, Math.round(P.rocas * 0.5), { alto: [0.9, 2.2], conColision: 1.1, y: -0.15 });
  // Rocas caídas al pie de la pared (rompen el círculo perfecto de la caldera).
  for (let k = 0, puestos = 0; k < 300 && puestos < P.rocas; k++) {
    const th = azar() * Math.PI * 2 - Math.PI, r = K.radioFondo - 4 + azar() * 3.5;
    const [x, z] = punto(r, th);
    const sr = (RA.haciaEste ? 1 : -1) * arco(th, T.theta, 100);
    if (sr > -T.ancho / 2 - 4 && sr < T.ancho / 2 + RA.largo + 4) continue;   // no tapar la terraza ni la rampa
    if (Math.abs(arco(th, CA.theta, 100)) < CA.ancho * 2.5) continue;
    if (BA && Math.abs(arco(th, BA.theta, 100)) < BA.ancho * 2.2) continue;
    if (lagoEn(x, z) < 1.15 || distFumarola(x, z) < 5) continue;
    const a = 1.6 + azar() * 3.4;
    plantas.rocas_volcanicas.push({ x, z, y: alturaLocal(x, z) - 0.3, alto: a, giro: azar() * Math.PI * 2, ancho: 1.2 + azar() * 0.6, tinte: tinte(0.1) });
    obstaculos.push({ x, z, r: a * 0.7 });
    puestos++;
  }
  // Rocas de la orilla de las fumarolas.
  for (const f of datos.fumarolas) for (let k = 0; k < 4; k++) {
    const ang = k * 1.6 + azar(), d = 2.2 + azar() * 1.5;
    const x = f.x + Math.sin(ang) * d, z = f.z + Math.cos(ang) * d;
    plantas.rocas_volcanicas.push({ x, z, y: alturaLocal(x, z) - 0.2, alto: 0.6 + azar() * 0.7, giro: azar() * 6.3, tinte: new THREE.Color(1.1, 1.05, 0.8) });
  }

  for (const [sec, cuantas, rr] of [[S, 9, [S.r0 + 0.8, S.r1 - 1.5]], [T, 7, [T.r0 + 0.8, T.r1 - 0.8]]]) {
    for (let k = 0, puestas = 0; k < 80 && puestas < cuantas; k++) {
      const s = (azar() - 0.5) * (sec.ancho - 1.2);
      if (Math.abs(s) < 4.6) continue;
      const r = lerp(rr[0], rr[1], azar()), th = sec.theta + s / r;
      const [x, z] = punto(r, th);
      const lista = azar() < 0.65 ? plantas.pastizal : plantas.helechos;
      lista.push({ x, z, y: alturaLocal(x, z), alto: 0.4 + azar() * 0.4, giro: azar() * 6.3, ancho: 1, tinte: tinte(0.14) });
      puestas++;
    }
  }

  // Árboles pintados (src/arboles.js, estilo Small Magic): cada especie en 3 variantes, cerca y lejos.
  const especies = Object.keys(porEspecie);
  const pintados = crearArboles({ sol: sol.position.clone().sub(blanco.position) });
  for (const esp of especies) {
    const ms = pintados.moldes(esp, datos.especies[esp], { semilla: datos.semilla });
    porEspecie[esp].forEach((a, i) => pintados.plantar(grupo, ms[i % ms.length], a.x, a.y, a.z, { giro: a.giro, escala: a.alto / ms[0].alto, inclX: a.inclX, inclZ: a.inclZ }));
  }
  animables.push((t) => pintados.actualizar(t));
  const moldes = Object.fromEntries(await Promise.all(Object.keys(plantas).map(async (n) => [n, await molde(n)])));
  for (const [n, lista] of Object.entries(plantas)) plantar(n, moldes[n], lista, { sin: n === 'rocas_volcanicas' ? ['liquen', 'pasto'] : [] });

  // Grietas de las fumarolas: manchas oscuras y alargadas en el suelo.
  {
    const rand = azarConSemilla(datos.semilla+42);
    const grava = [];
    function banco(x,z,n,radio,tam) {
      for (let i=0; i<n; i++) {
        const [dx,dz] = punto(radio*rand(),rand()*6.283);
        const alto = tam*(.13+.87*rand()**2);
        const px = x+dx, pz = z+dz, y = alturaLocal(px,pz);
        const ancho = 1+rand(), giro = rand()*6.28;
        // Evitar cantos suspendidos en los cortes verticales de la pared.
        if (Math.abs(alturaLocal(px+.4,pz)-alturaLocal(px-.4,pz)) > .5 ||
            Math.abs(alturaLocal(px,pz+.4)-alturaLocal(px,pz-.4)) > .5) continue;
        grava.push({ x:px, z:pz, y:y-alto*.22, alto, ancho, giro });
      }
    }
    for (const r of [...plantas.rocas_volcanicas,...plantas.roca_musgo]) banco(r.x,r.z,10,2.6,.27);
    for (const f of datos.fumarolas) banco(f.x,f.z,42,3,.32);
    for (const L of datos.lagos) for (let i=0; i<22; i++) {
      const [x,z] = punto(L.r*1.04,rand()*6.283);
      banco(L.x+x,L.z+z,9,1.7,.2);
    }
    for (let i=0; i<110; i++) {
      const [x,z] = punto(95.9+rand()*8,.82*rand());
      banco(x,z,6,1,.13);
    }
    for (const lado of [-1,1]) for (let i=0;i<18;i++) banco(lado*(3+rand()*4),105+rand()*10,8,1,.19);
    // Órganos de basalto en la pared exterior, sin invadir la zona transitable.
    const pilares = [];
    for (const lado of [-1,1]) for (let fila=0; fila<3; fila++) {
      for (let i=0; i<8; i++) {
        const th = CA.theta + lado*(.047+.021*i+.006*fila);
        const [x,z] = punto(CA.base-3.3+fila*1.35+rand()*.4,th);
        const alto = 4+(1-i/10)*(rand()*10+fila*11);
        pilares.push({ x,z,y:AG-4, alto:alto+4, ancho:(1.25+rand()*.4)/(alto+4),
          giro:rand()*.65, inclZ:(rand()-.5)*.06, tinte:new THREE.Color(0x514d48).multiplyScalar(.7+rand()*.65) });
        if (!fila) banco(x,z,14,2.1,1.38);
      }
    }
    plantar('grava', { tam:{y:1}, partes:[{geo:canto(false,0),mat:basalto,m:new THREE.Matrix4(),nombre:'canto'}] }, grava);
    const columna = new THREE.CylinderGeometry(.91,1.1,1,6,1).translate(0,.5,0);
    const pc = columna.attributes.position;
    for (let i=0;i<pc.count;i++) if (pc.getY(i)>.5) pc.setY(i,1+pc.getX(i)*.042+pc.getZ(i)*.022);
    columna.computeVertexNormals();
    plantar('columnas', { tam:{y:1}, partes:[{geo:columna, mat:mineral(tex,uT,0xffffff,false), m:new THREE.Matrix4(), nombre:'basalto'}] }, pilares);
    const matGrieta = mat(0x261814, { emissive: 0x913415 });
    animables.push(t => { matGrieta.emissiveIntensity = .48+.17*Math.sin(2.4*t)+.08*Math.sin(6*t); });
    for (const f of datos.fumarolas) {
      const y0 = alturaLocal(f.x, f.z);
      for (let k = 0; k < 3; k++) {
        const g = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.12, 6), matGrieta);
        g.scale.set(1.6 + azar(), 1, 0.35 + azar() * 0.2);
        g.position.set(f.x + (azar() - 0.5) * 1.5, y0 + 0.03, f.z + (azar() - 0.5) * 1.5);
        g.rotation.y = azar() * Math.PI;
        grupo.add(g);
      }
    }
  }

  // ======================================================================
  // EL SALIENTE: boca de la cueva, cartel y cuerda
  // ======================================================================
  const madera = mat(0x6e4b2e), maderaOscura = mat(0x4a3220), cuerdaMat = mat(0xc2a36a);
  async function poner(nombre, x, z, { escala = 1, alto, giro = 0, y, colision = 0, ocultar = [] } = {}) {
    const u = await utileria(E(nombre));
    u.escena.traverse((o) => { if (o.isMesh && ocultar.some((n) => o.name.toLowerCase().includes(n))) o.visible = false; });
    const e = alto ? alto / u.tam.y : escala;
    const g = new THREE.Group();
    u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
    if (cantos[nombre]) {
      const roca = new THREE.Mesh(cantos[nombre], basalto);
      roca.scale.set(u.tam.y * .77, u.tam.y * .72, u.tam.y * .8);
      g.add(roca);
    } else g.add(u.escena);
    g.scale.setScalar(e);
    g.rotation.y = giro;
    g.position.set(x, y ?? alturaLocal(x, z), z);
    grupo.add(g);
    if (colision) obstaculos.push({ x, z, r: Math.max(u.tam.x, u.tam.z) * e * 0.5 * colision });
    return g;
  }
  // Boca de la cueva: un arco oscuro en la pared de atrás, con una segunda capa más negra para dar hondura.
  const [bx, bz] = punto(S.r1 - 0.95, datos.boca.theta);
  {
    const arcoForma = (a, h) => {
      const s = new THREE.Shape();
      s.moveTo(-a / 2, 0);
      s.lineTo(-a / 2, h - a / 2);
      s.absarc(0, h - a / 2, a / 2, Math.PI, 0, true);
      s.lineTo(a / 2, 0);
      s.closePath();
      return new THREE.ShapeGeometry(s, 10);
    };
    const giroBoca = datos.boca.theta + Math.PI;
    const capas = [[datos.boca.ancho + 1.1, datos.boca.alto + 0.7, 0x2a221d, 0], [datos.boca.ancho, datos.boca.alto, 0x0d0a08, 0.06], [datos.boca.ancho * 0.7, datos.boca.alto * 0.82, 0x020101, 0.12]];
    for (const [a, h, color, sep] of capas) {
      const m = new THREE.Mesh(arcoForma(a, h), new THREE.MeshBasicMaterial({ color }));
      const [ox, oz] = punto(S.r1 - 0.95 - sep, datos.boca.theta);
      m.position.set(ox, S.alto - 0.05, oz);
      m.rotation.y = giroBoca;
      grupo.add(m);
    }
    // Dovelas biseladas y jambas, con la clave adelantada sobre la boca.
    const radio = datos.boca.ancho/2, arranque = datos.boca.alto-radio;
    const bloques = [], rand = azarConSemilla(datos.semilla+17);
    function sillar(vertices, fondo) {
      const forma = new THREE.Shape(vertices.map(([x,y]) => new THREE.Vector2(x,y)));
      const g = new THREE.ExtrudeGeometry(forma,{depth:fondo,bevelSegments:2,bevelSize:.036,bevelThickness:.048});
      const color = new THREE.Color(0x756958).multiplyScalar(.72+rand()*.5);
      const tonos = new Float32Array(g.attributes.position.count*3);
      for (let i=0;i<tonos.length;i+=3) color.toArray(tonos,i);
      g.setAttribute('color',new THREE.BufferAttribute(tonos,3));
      bloques.push(g);
    }
    for (let i=0;i<15;i++) {
      const a = i*Math.PI/15+.018, b = (i+1)*Math.PI/15-.018;
      const extremo = radio+(i===7 ? 1.06 : .72+rand()*.13);
      const v = (r,t) => [r*Math.cos(t),arranque+r*Math.sin(t)];
      sillar([v(radio,a),v(extremo,a),v(extremo,b),v(radio,b)],i===7 ? .94 : .65+rand()*.13);
    }
    for (const lado of [-1,1]) {
      for (let i=0;i<5;i++) {
        const x = lado*radio, borde = x+lado*(i===4 ? .96 : .78);
        const y = i*arranque/5, fin = y+arranque/5-.091;
        sillar([[x,y],[borde,y],[borde,fin],[x,fin]],i===4 ? .95 : .72);
      }
      const x = bx+lado*(radio+.35), z = bz-1.06;
      const copa = new THREE.Mesh(new THREE.CylinderGeometry(.23,.11,.32,12),maderaOscura);
      copa.position.set(x,S.alto+2.61,z);
      grupo.add(copa);
      const llama = crearFuego(grupo,x,S.alto+2.76,z,{tam:.59,luz:0,chispas:12});
      animables.push((t,dt)=>llama.animar(t,dt ?? 1/60));
    }
    const arco = new THREE.Mesh(mergeGeometries(bloques),basalto);
    arco.position.set(bx,S.alto,bz);
    arco.rotation.y = giroBoca;
    grupo.add(arco);
    const luz = new THREE.PointLight(0xff9f50,19,8);
    luz.position.set(bx,S.alto+3,bz-2.2);
    grupo.add(luz);
    animables.push(t=>{ luz.intensity = 19+1.5*Math.sin(11*t)+Math.sin(23*t); });
    for (const [lado, alto] of [[-1, 2.6], [1, 2.2]]) {
      const [rx, rz] = punto(S.r1 - 1.6, datos.boca.theta + lado * (datos.boca.ancho / 2 + 1.1) / S.r1);
      await poner('rocas_volcanicas', rx, rz, { alto, giro: lado * 1.3, colision: 0.6, ocultar: ['liquen', 'pasto'] });
    }
    obstaculos.push({ x: bx, z: bz + 0.4, r: 0.1 });
  }
  // La bajada al piso 3 (El Laberinto): boca grande de bloques de piedra, como lo de adentro (ver más abajo).
  let zonaBajada = null;
  if (BA) {
    const giro = BA.theta + Math.PI, B = BA.boca;
    // La boca va 2 m por delante del acantilado: la grilla de 1 m dibuja la cara vertical como dientes de
    // sierra que, si la boca va pegada, se asoman por el hueco. El marco tiene grosor y se mete en la roca.
    const FRENTE = BA.base - 2;
    const yBase = alturaLocal(...punto(FRENTE, BA.theta)) - 0.1;
    const capa = (geo, material, r, y = 0) => {
      const m = new THREE.Mesh(geo, material);
      const [ox, oz] = punto(r, BA.theta);
      m.position.set(ox, yBase + y, oz);
      m.rotation.y = giro;
      grupo.add(m);
      return m;
    };
    // Entrada con el aspecto de lo de adentro (pedido 14-12): marco y túnel de bloques de piedra gris azulada, un arco
    // de piedra clara con su clave, dos columnas con antorchas, luz de fuego cálida y, al fondo del hueco, la galería
    // de bloques que baja (pintada en código). Delante, bloques caídos y una pila de calaveras.
    const matBloque = materialBloques(), matClaro = materialBloques({ clara: true });
    const arcoLleno = (a, h) => { const sh = new THREE.Shape(); sh.moveTo(-a / 2, 0); sh.lineTo(-a / 2, h - a / 2); sh.absarc(0, h - a / 2, a / 2, Math.PI, 0, true); sh.lineTo(a / 2, 0); sh.closePath(); return sh; };
    const agujero = (a, h) => { const p = new THREE.Path(); p.moveTo(-a / 2, 0); p.lineTo(-a / 2, h - a / 2); p.absarc(0, h - a / 2, a / 2, Math.PI, 0, true); p.lineTo(a / 2, 0); p.closePath(); return p; };
    {
      const sh = arcoLleno(B.ancho + 2.4, B.alto + 1.6);
      sh.holes.push(agujero(B.ancho, B.alto));
      const marco = new THREE.ExtrudeGeometry(sh, { depth: 2.6, bevelEnabled: false, curveSegments: 16 });
      capa(marco, matBloque, FRENTE + 2.6, -0.3);   // de FRENTE+2,6 (dentro de la roca) a FRENTE: por dentro es el túnel
      // El arco de piedra clara que enmarca el hueco, un poco salido hacia afuera, y su clave arriba.
      const anillo = arcoLleno(B.ancho + 1.3, B.alto + 0.65);
      anillo.holes.push(agujero(B.ancho, B.alto));
      capa(new THREE.ExtrudeGeometry(anillo, { depth: 0.5, bevelEnabled: false, curveSegments: 18 }), matClaro, FRENTE + 0.08, -0.3);
      capa(new THREE.BoxGeometry(1.1, 1.5, 0.75), matClaro, FRENTE - 0.25, B.alto + 0.05);
    }
    // Al fondo del hueco: la galería que baja, pintada (arcos que se achican y bajan hacia una luz de fuego lejana).
    {
      const lz = document.createElement('canvas'); lz.width = 256; lz.height = 288;
      const g = lz.getContext('2d');
      g.fillStyle = '#040405'; g.fillRect(0, 0, 256, 288);
      const fuga = [128, 262], N = 11;
      const anillo = (k) => {
        const t = k / N, e = 1 - 0.9 * Math.pow(t, 0.75);
        return { w: 256 * e, h: 288 * e, cx: fuga[0] + (128 - fuga[0]) * e, base: fuga[1] + (288 - fuga[1]) * e, t };
      };
      const trazo = (r) => { const a = r.w / 2; g.beginPath(); g.moveTo(r.cx - a, r.base); g.lineTo(r.cx - a, r.base - (r.h - a)); g.arc(r.cx, r.base - (r.h - a), a, Math.PI, 0); g.lineTo(r.cx + a, r.base); };
      for (let k = 0; k < N; k++) {
        const r = anillo(k), luz = Math.pow(r.t, 1.6);
        trazo(r); g.closePath();
        const c = [24 + 120 * luz, 26 + 62 * luz, 32 + 10 * luz].map(Math.round);
        g.fillStyle = `rgb(${c})`; g.fill();
        trazo(r); g.strokeStyle = `rgba(10,10,12,${0.9 - 0.4 * r.t})`; g.lineWidth = Math.max(1, 5 * (1 - r.t)); g.stroke();
        // juntas de las dovelas y los escalones (líneas claras en el piso)
        const s = anillo(k + 1);
        g.strokeStyle = `rgba(0,0,0,${0.5 - 0.3 * r.t})`; g.lineWidth = 1;
        for (let q = 1; q < 6; q++) {
          const ang = Math.PI + (q / 6) * Math.PI, a1 = r.w / 2, a2 = s.w / 2;
          g.beginPath(); g.moveTo(r.cx + Math.cos(ang) * a1, r.base - (r.h - a1) + Math.sin(ang) * a1); g.lineTo(s.cx + Math.cos(ang) * a2, s.base - (s.h - a2) + Math.sin(ang) * a2); g.stroke();
        }
        g.strokeStyle = `rgba(${120 + 100 * luz},${90 + 50 * luz},60,${0.35 + 0.3 * luz})`; g.lineWidth = Math.max(1, 3 * (1 - r.t));
        g.beginPath(); g.moveTo(r.cx - r.w / 2 + 2, r.base - 1); g.lineTo(r.cx + r.w / 2 - 2, r.base - 1); g.stroke();
      }
      const gr = g.createRadialGradient(fuga[0], fuga[1] - 10, 0, fuga[0], fuga[1] - 10, 60);
      gr.addColorStop(0, 'rgba(255,170,90,0.85)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 288);
      const sombra = g.createLinearGradient(0, 0, 0, 288);   // arriba más negro: la boca da sombra
      sombra.addColorStop(0, 'rgba(0,0,0,0.75)'); sombra.addColorStop(0.55, 'rgba(0,0,0,0.15)'); sombra.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = sombra; g.fillRect(0, 0, 256, 288);
      const tex = new THREE.CanvasTexture(lz); tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.ShapeGeometry(arcoLleno(B.ancho, B.alto), 16);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / B.ancho + 0.5, p.getY(k) / B.alto);
      capa(geo, new THREE.MeshBasicMaterial({ map: tex }), FRENTE + 0.45);   // no más adentro: desde FRENTE+1 la grilla ya sube al acantilado
    }
    // Umbral de piedra clara a la entrada.
    capa(new THREE.BoxGeometry(B.ancho + 0.4, 0.3, 0.7), matClaro, FRENTE + 0.1, 0.05);
    // Dos columnas con antorchas a los lados.
    const hierro = mat(0x2b2a2c, { roughness: 0.55, metalness: 0.5, flatShading: false });
    const matHalo = new THREE.SpriteMaterial({ map: chispaRedonda(), color: 0xffa050, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const lado of [-1, 1]) {
      const s = lado * (B.ancho / 2 + 1.55), r = FRENTE - 0.55, th = BA.theta + s / r;
      const [cx, cz] = punto(r, th);
      const alto = 5.4, col = new THREE.Group();
      const fuste = new THREE.Mesh(new THREE.BoxGeometry(1.1, alto, 1.1), matClaro);
      fuste.position.y = alto / 2;
      const capitel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 1.4), matClaro);
      capitel.position.y = alto + 0.2;
      const basa = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.4), matClaro);
      basa.position.y = 0.17;
      const soporte = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.5), hierro);
      soporte.position.set(0, 3.05, 0.75);
      const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.18, 8), hierro);
      copa.position.set(0, 3.15, 1.0);
      col.add(fuste, capitel, basa, soporte, copa);
      col.position.set(cx, alturaLocal(cx, cz) - 0.1, cz);
      col.rotation.y = giro;   // +z de la columna hacia el centro del cráter
      grupo.add(col);
      obstaculos.push({ x: cx, z: cz, r: 0.85 });
      col.updateMatrixWorld(true);
      const punta = new THREE.Vector3(0, 3.2, 1.0).applyMatrix4(col.matrix);
      const fuego = crearFuego(grupo, punta.x, punta.y, punta.z, { tam: 0.5, luz: 0, chispas: 10 });
      animables.push((t, dt) => fuego.animar(t, dt ?? 1 / 60));
      const halo = new THREE.Sprite(matHalo);
      halo.scale.setScalar(2.2);
      halo.position.set(punta.x, punta.y + 0.35, punta.z);
      grupo.add(halo);
    }
    // Una sola luz, cálida, delante de la boca (como las antorchas de adentro).
    const luzFuego = new THREE.PointLight(0xff9a48, 55, 24, 1.8);
    const [lx2, lz2] = punto(FRENTE - 2.6, BA.theta);
    luzFuego.position.set(lx2, yBase + 3.2, lz2);
    grupo.add(luzFuego);
    animables.push((t) => { luzFuego.intensity = 55 * (0.92 + 0.06 * Math.sin(t * 9.3) + 0.04 * Math.sin(t * 21.7)); });
    // Bloques caídos y una pila de calaveras delante de la entrada.
    for (let k = 0; k < 9; k++) {
      const lado = k % 2 ? 1 : -1, s = lado * (B.ancho / 2 + 2.6 + azar() * 4.5), r = FRENTE - 0.8 - azar() * 4.5;
      const [hx, hz] = punto(r, BA.theta + s / r);
      const w = 0.5 + azar() * 0.7, bloque = new THREE.Mesh(new THREE.BoxGeometry(w, w * (0.55 + azar() * 0.3), w * (0.7 + azar() * 0.5)), k % 3 ? matBloque : matClaro);
      bloque.position.set(hx, alturaLocal(hx, hz) + w * 0.2, hz);
      bloque.rotation.set((azar() - 0.5) * 0.5, azar() * 6, (azar() - 0.5) * 0.4);
      grupo.add(bloque);
      if (w > 0.85) obstaculos.push({ x: hx, z: hz, r: w * 0.55 });
    }
    {
      const [kx, kz] = punto(FRENTE - 1.4, BA.theta + (B.ancho / 2 + 0.3) / FRENTE);
      await poner('calaveras', kx, kz, { alto: 0.6, giro: 2.1, colision: 0.7 });
    }
    // No se cruza el hueco caminando (detrás no hay túnel): para bajar se usa la zona de enfrente.
    for (let s = -(B.ancho / 2 + 1.2); s <= B.ancho / 2 + 1.2; s += 1) {
      const [ox, oz] = punto(FRENTE + 0.7, BA.theta + s / FRENTE);
      obstaculos.push({ x: ox, z: oz, r: 0.75 });
    }
    zonaBajada = punto(FRENTE - 1, BA.theta);
  }

  // Cartel: escrito en código sobre el panel del letrero de Sculta, mirando a quien sale de la cueva.
  {
    const ca = datos.cartel;
    const [sx, sz] = punto(ca.r, ca.theta);
    const g = await poner('letrero', sx, sz, { escala: 1.75, giro: 0, colision: 0.6 });
    g.rotation.y = Math.atan2(bx - sx, bz - sz) + ca.giro;
    let panel = null;
    g.traverse((o) => { if (o.isMesh && o.name.toLowerCase().includes('panel')) panel = o; });
    if (panel) {
      const lz = document.createElement('canvas'); lz.width = 512; lz.height = 320;
      const c = lz.getContext('2d');
      c.fillStyle = '#c8a878'; c.fillRect(0, 0, 512, 320);
      c.strokeStyle = '#5a3a1c'; c.lineWidth = 6; c.strokeRect(10, 10, 492, 300);
      c.fillStyle = '#3a2412'; c.textAlign = 'center';
      c.font = 'bold 64px Georgia, serif'; c.fillText(ca.titulo, 256, 92);
      c.font = '31px Georgia, serif';
      ca.lineas.forEach((l, k) => c.fillText(l, 256, 160 + k * 52));
      const tex = new THREE.CanvasTexture(lz);
      tex.colorSpace = THREE.SRGBColorSpace;
      panel.geometry = panel.geometry.clone();
      panel.geometry.computeBoundingBox();
      const bb = panel.geometry.boundingBox, uv = [], p = panel.geometry.attributes.position;
      const ancho = bb.max.x - bb.min.x > bb.max.z - bb.min.z;
      for (let i = 0; i < p.count; i++) {
        const u = ancho ? (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x) : (bb.max.z - p.getZ(i)) / (bb.max.z - bb.min.z);
        uv.push(u, (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
      }
      panel.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      panel.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
    }
  }
  // Cuerda: atada a una estaca en el saliente, pasa por el borde y cuelga hasta la terraza, donde queda enrollada.
  const [kx, kz] = punto(CU.estaca, CU.theta);
  const [lx, lz] = punto(S.r0 + 0.02, CU.theta);
  const [fx, fz] = punto(CU.cae, CU.theta);
  {
    const estaca = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.1, 6), madera);
    estaca.position.set(kx, S.alto + 0.45, kz);
    estaca.rotation.x = 0.18;
    grupo.add(estaca);
    for (let k = 0; k < 3; k++) {
      const vuelta = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 5, 10), cuerdaMat);
      vuelta.rotation.x = Math.PI / 2;
      vuelta.position.set(kx, S.alto + 0.55 + k * 0.06, kz);
      grupo.add(vuelta);
    }
    obstaculos.push({ x: kx, z: kz, r: 0.25 });
    const arriba = new THREE.CatmullRomCurve3([
      new THREE.Vector3(kx, S.alto + 0.6, kz),
      new THREE.Vector3(lerp(kx, lx, 0.55), S.alto + 0.12, lerp(kz, lz, 0.55)),
      new THREE.Vector3(lx, S.alto + 0.04, lz),
    ]);
    grupo.add(new THREE.Mesh(new THREE.TubeGeometry(arriba, 10, 0.035, 5), cuerdaMat));
    const colgante = new THREE.Group();
    colgante.position.set(lx, S.alto + 0.02, lz);
    const caida = S.alto - T.alto;
    const baja = new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(fx-lx, -caida+0.12, fz-lz));
    colgante.add(new THREE.Mesh(new THREE.TubeGeometry(baja, 1, 0.035, 12), cuerdaMat));
    grupo.add(colgante);
    for (let k = 0; k < 3; k++) {
      const rollo = new THREE.Mesh(new THREE.TorusGeometry(0.28 - k * 0.03, 0.05, 5, 12), cuerdaMat);
      rollo.rotation.x = Math.PI / 2;
      rollo.position.set(fx, T.alto + 0.05 + k * 0.09, fz);
      grupo.add(rollo);
    }
  }
  // Unas rocas y helechos en el saliente y la terraza, para que no se vean pelados.
  for (const [dth, dr, a] of [[0.06, 2.2, 1.1], [-0.055, 6.5, 0.9], [0.058, 9.5, 1.4]]) {
    const [x, z] = punto(S.r0 + dr, S.theta + dth);
    await poner('roca_musgo', x, z, { alto: a, giro: dth * 40, colision: 0.7 });
  }
  for (const [dth, dr, a] of [[-0.07, 3, 1.3], [-0.05, 7, 1.0]]) {
    const [x, z] = punto(T.r0 + dr, T.theta + dth);
    await poner('rocas_volcanicas', x, z, { alto: a, giro: dth * 30, colision: 0.6, ocultar: ['liquen'] });
  }
  // Los que intentaron bajar por el cráter: huesos y un pedazo de cuerda cortada al pie de la pared.
  {
    const [hx, hz] = punto(K.radioFondo - 2.5, 2.25);
    await poner('calaveras', hx, hz, { escala: 1.2, giro: 0.7 });
    const trozo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(hx + 0.8, alturaLocal(hx, hz) + 0.05, hz - 0.3), new THREE.Vector3(hx + 1.5, alturaLocal(hx, hz) + 0.05, hz + 0.4),
      new THREE.Vector3(hx + 1.1, alturaLocal(hx, hz) + 0.05, hz + 1.2),
    ]), 10, 0.035, 5), cuerdaMat);
    grupo.add(trozo);
  }

  // ======================================================================
  // MOVIMIENTO: pendiente, agua honda, choques y cámara
  // ======================================================================
  function transitableLocal(x0, z0, h0, x1, z1) {
    const h1 = alturaLocal(x1, z1);
    const d = Math.hypot(x1 - x0, z1 - z0);
    if (h1 - h0 > Math.max(0.08, d * PENDIENTE_MAX)) return 'pared';     // demasiado empinado para subir
    if (h1 > h0 - 0.02 && pendienteLocal(x1, z1) > PIE_MAX) return 'pared';   // ni para cruzarlo de lado: ahí se resbala
    // Agua más honda que la cintura, solo dentro de un lago: las lomas del fondo bajan hasta ~1,9 m bajo el nivel del
    // agua en pasto seco, y ahí avisaba «el agua es muy honda» sin agua a la vista (reporte del dueño, 14-12).
    if (AG - h1 > PROFUNDO && h1 < h0 && lagoEn(x1, z1) < 1.12) return 'agua';
    return null;
  }
  let alBorde = null;
  let ultimo = null;   // último punto válido (local), por si no pasan «previo»
  // previo (opcional): { x, y, z } en coordenadas del mundo, de dónde venía el que se mueve. Con «y» se usa la altura
  // real de los pies (sirve en el aire). Sin «previo» se usa el último punto que pasó por aquí.
  function limitarPos(p, r = 0.4, previo = null) {
    let x = p.x - O.x, z = p.z - O.z;
    for (const o of obstaculos) {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
    }
    const rr = Math.hypot(x, z);
    if (rr > S.r1 + 1) { x *= (S.r1 + 1) / rr; z *= (S.r1 + 1) / rr; }
    const desde = previo ? { x: previo.x - O.x, z: previo.z - O.z } : ultimo;
    if (desde) {
      const h0 = previo && Number.isFinite(previo.y) ? Math.max(previo.y - O.y, alturaLocal(desde.x, desde.z) - 0.05) : alturaLocal(desde.x, desde.z);
      const choque = transitableLocal(desde.x, desde.z, h0, x, z);
      if (choque) {
        if (!transitableLocal(desde.x, desde.z, h0, x, desde.z)) z = desde.z;
        else if (!transitableLocal(desde.x, desde.z, h0, desde.x, z)) x = desde.x;
        else { x = desde.x; z = desde.z; }
        alBorde?.(choque);
      }
    }
    p.x = x + O.x; p.z = z + O.z;
    ultimo = { x, z };
  }
  // desde (opcional): la cabeza del jugador. Si la cámara queda dentro de la roca, se acerca hacia él.
  function limitarCamara(p, desde = null) {
    let x = p.x - O.x, z = p.z - O.z;
    const rr = Math.hypot(x, z);
    if (rr > 140) { x *= 140 / rr; z *= 140 / rr; }
    p.x = x + O.x; p.z = z + O.z;
    if (desde) {
      for (let k = 0; k < 16 && p.y < alturaLocal(p.x - O.x, p.z - O.z) + 0.4; k++) p.lerp(desde, 0.15);
      // Los troncos son gruesos: si uno queda entre la cabeza y la cámara, la cámara pasa adelante de él.
      const hx = desde.x - O.x, hz = desde.z - O.z, dx = p.x - desde.x, dz = p.z - desde.z, L2 = dx * dx + dz * dz;
      if (L2 > 1e-4) {
        let t = 1;
        for (const o of troncos) {
          const R = o.r + 0.3, fx = hx - o.x, fz = hz - o.z, c = fx * fx + fz * fz - R * R;
          if (c < 0) continue;   // la cabeza misma está pegada al tronco
          const b = fx * dx + fz * dz;
          if (b >= 0) continue;  // el tronco queda hacia el otro lado
          const disc = b * b - L2 * c;
          if (disc <= 0) continue;
          const tt = (-b - Math.sqrt(disc)) / L2;
          if (tt < t) t = tt;
        }
        if (t < 1) { const k = Math.max(0.08, t - 0.04); p.x = desde.x + dx * k; p.z = desde.z + dz * k; p.y = desde.y + (p.y - desde.y) * k; }
      }
    }
    p.y = Math.max(p.y, alturaLocal(p.x - O.x, p.z - O.z) + 0.45);
  }
  function lugar(p) {
    const x = p.x - O.x, z = p.z - O.z;
    const [r, th] = polar(x, z);
    const rep = repisa(r, th);
    if (rep) return rep.tipo;
    if (alturaLocal(x, z) < AG - 0.05 && lagoEn(x, z) < 1.05) return 'agua';
    return r < K.radioFondo + 0.5 ? 'fondo' : 'pared';
  }

  // ======================================================================
  // ZONAS (en coordenadas del mundo)
  // ======================================================================
  const W = (x, y, z) => ({ x: x + O.x, y: y + O.y, z: z + O.z });
  const [ix, iz] = punto(S.r1 - 3.2, S.theta);
  const [ax, az] = punto(S.r0 + 1.3, CU.theta);
  const [abx, abz] = punto(CU.cae - 1.2, CU.theta);
  const [rpx, rpz] = punto(T.r0 + 1.5, T.theta + ((RA.haciaEste ? 1 : -1) * (T.ancho / 2 + RA.largo - 3)) / 100);
  const [cbx2, cbz2] = punto(CA.base - 4, CA.theta);
  const zonas = {
    inicio: W(ix, S.alto, iz),          // al salir de la cueva del piso 1
    boca: W(bx, S.alto, bz),            // volver a la cueva (al piso 1)
    cuerdaArriba: W(ax, S.alto, az),
    cuerdaAbajo: W(abx, T.alto, abz),
    rampaPie: W(rpx, alturaLocal(rpx, rpz), rpz),
    cascada: W(cbx2, AG, cbz2),
    bajada: zonaBajada ? W(zonaBajada[0], alturaLocal(...zonaBajada), zonaBajada[1]) : null,   // E aquí: bajar al piso 3
    lagos: datos.lagos.map((L) => {
      const d = Math.hypot(L.x, L.z) || 1, ox = L.x - (L.x / d) * L.r * 1.25, oz = L.z - (L.z / d) * L.r * 1.25;
      return { id: L.id, nombre: L.nombre, ...W(L.x, AG, L.z), r: L.r, orilla: W(ox, alturaLocal(ox, oz), oz) };
    }),
    fumarolas: datos.fumarolas.map((f) => W(f.x, alturaLocal(f.x, f.z), f.z)),
  };

  return {
    grupo, O, zonas, obstaculos, limitarPos, limitarCamara, lugar,
    altura: (x, z) => alturaLocal(x - O.x, z - O.z) + O.y,
    alturaLocal,
    transitableLocal,   // (x0, z0, h0, x1, z1) → null si se puede dar ese paso, o 'pared' / 'agua'
    gradiente: (x, z) => gradienteLocal(x - O.x, z - O.z),   // [dh/dx, dh/dz] en el mundo
    pendienteLocal, PIE_MAX,
    cuerda: { arriba: zonas.cuerdaArriba, abajo: zonas.cuerdaAbajo, borde: W(lx, S.alto, lz), largo: S.alto - T.alto, desvio: Math.hypot(fx-lx, fz-lz) },
    nivelAgua: AG + O.y,
    cascada: { x: cbx + O.x, y: AG + O.y, z: cbz + O.z },   // el pie de la cascada, para oírla (src/oido.js)
    ambiente: datos.ambiente,
    escalaParticulas: escalaPx,   // = alto de la ventana / (2·tan(fov/2)); el que dibuja lo ajusta al cambiar el tamaño
    cuenta: { arboles: arboles.length, especies: Object.fromEntries(Object.entries(porEspecie).map(([k, v]) => [k, v.length])) },
    set alBorde(fn) { alBorde = fn; },
    actualizar(t, dt, pisadores) { uT.value = t; pradera.actualizar(t, pisadores); for (const f of animables) f(t, dt); },
  };
}
