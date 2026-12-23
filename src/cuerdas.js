// La cuerda con gancho (pedido del dueño, 22-12): se lanza con G, el gancho se clava junto a un borde de La Caldera y la
// cuerda se abre hacia el vacío y cuelga con física propia. Con E te agarras: W sube mano sobre mano, S se desliza,
// A y D balancean y Espacio te suelta. Números en datos/cuerda.js. Sin librerías: puntos unidos por tramos (Verlet).
// Cada jugador simula todas las cuerdas; por la red van solo «puse una aquí», «la saqué» y quién cuelga de cuál.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUERDA, CUERDA_LIBRE as C } from '../datos/cuerda.js';
import { firme } from './caldera.js';
import { SEPARACION } from './trepa.js';
import { limitar } from './util.js';

const V = THREE.Vector3;
const N = Math.round(C.largo / C.tramo) + 1;   // puntos de la cuerda
const PASO = 1 / 90, VUELTAS = 24;             // paso fijo de la física y repasos de los tramos en cada paso
const SUB = 3, LADOS = 6, ANILLOS = (N - 1) * SUB + 1;   // tubo que se dibuja
const suave = (u) => u * u * (3 - 2 * u);

// ---------- dibujo ----------
function texturaTrenza() {   // hebras en diagonal; se repite sin costura
  const L = 32, d = new Uint8Array(L * L * 4), oscuro = [112, 78, 36], claro = [226, 184, 106];
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const h = Math.sin(((x + y) % 16) / 16 * Math.PI) ** 0.6, k = (y * L + x) * 4;
    for (let c = 0; c < 3; c++) d[k + c] = oscuro[c] + (claro[c] - oscuro[c]) * h;
    d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, L, L);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function geometriaTubo() {
  const g = new THREE.BufferGeometry(), n = ANILLOS * (LADOS + 1), uv = new Float32Array(n * 2), ind = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < ANILLOS; i++) for (let j = 0; j <= LADOS; j++) {
    const k = i * (LADOS + 1) + j;
    uv[k * 2] = j / LADOS; uv[k * 2 + 1] = (i * C.tramo / SUB) / (C.radio * 5);
    if (i < ANILLOS - 1 && j < LADOS) { const s = k + LADOS + 1; ind.push(k, k + 1, s, k + 1, s + 1, s); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ind);
  return g;
}
// Gancho de tres colmillos amarrados: el amarre en el origen y los colmillos hacia +z, abiertos y con la punta de vuelta.
function geometriaGancho() {
  const piezas = [], pintar = (g, color) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); piezas.push(g);
  };
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3 + Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
    const curva = new THREE.CatmullRomCurve3([[0.025, 0.05], [0.035, 0.26], [0.12, 0.36], [0.22, 0.31], [0.27, 0.19]].map(([r, z]) => new V(ux * r, uy * r, z)));
    const g = new THREE.TubeGeometry(curva, 10, 0.034, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {   // se afina hasta la punta
      const u = Math.floor(i / 7) / 10, q = curva.getPointAt(u), f = 1 - 0.88 * u * u;
      p.setXYZ(i, q.x + (p.getX(i) - q.x) * f, q.y + (p.getY(i) - q.y) * f, q.z + (p.getZ(i) - q.z) * f);
    }
    pintar(g, '#efe6cf');
  }
  for (const z of [0.06, 0.11, 0.16, 0.21]) pintar(new THREE.TorusGeometry(0.058, 0.02, 5, 9).translate(0, 0, z), '#b98a48');
  pintar(new THREE.TorusGeometry(0.05, 0.016, 5, 10).rotateY(Math.PI / 2), '#7a5a34');
  const g = mergeGeometries(piezas); g.computeVertexNormals();
  return g;
}

// volcan: el mundo de La Caldera. grupo: donde se dibujan (en el origen: coordenadas del mundo).
// avisar(texto, color) y sfx, para lo que le pasa a la cuerda propia.
export function crearCuerdas({ volcan, grupo, red, avisar, sfx }) {
  const lista = [];
  const matCuerda = new THREE.MeshStandardMaterial({ map: texturaTrenza(), roughness: 1 });
  const matGancho = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true });
  const geoGancho = geometriaGancho();
  const alto = (x, z) => volcan.altura(x, z);
  const pend = (x, z) => volcan.pendienteLocal(x - volcan.O.x, z - volcan.O.z);
  let acum = 0;

  // ---------- dónde se clava ----------
  // Busca un borde por donde miras (y un poco a los lados): el primero con una caída de más de C.caida metros.
  function buscarAgarre(pos, yaw) {
    const choca = (x, z) => volcan.obstaculos.some((o) => Math.hypot(x - volcan.O.x - o.x, z - volcan.O.z - o.z) < o.r + 0.15);
    let mejor = null;
    for (const giro of [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) {
      const dx = Math.sin(yaw + giro), dz = Math.cos(yaw + giro);
      for (let d = 0.2, previo = pos.y; d <= C.alcance; d += 0.1) {
        const x = pos.x + dx * d, z = pos.z + dz * d, h = alto(x, z);
        if (h - previo > 0.25 || choca(x, z)) break;   // una pared, un tronco o una roca
        if (pend(x, z) > 1.3 && alto(x + dx * 0.2, z + dz * 0.2) < h) {
          const [gx, gz] = volcan.gradiente(x, z), g = Math.hypot(gx, gz), ux = -gx / g, uz = -gz / g;   // cuesta abajo
          if (h - Math.min(...[0.6, 1.2, 1.8, 2.4].map((k) => alto(x + ux * k, z + uz * k))) < C.caida) break;
          let k = 0.45; while (k < 2.2 && (pend(x - ux * k, z - uz * k) > 0.7 || choca(x - ux * k, z - uz * k))) k += 0.15;
          const ax = x - ux * k, az = z - uz * k;
          if (k < 2.2 && volcan.lugar({ x: ax, z: az }) !== 'agua' && (!mejor || d + Math.abs(giro) * 3 < mejor.d)) {
            mejor = { d: d + Math.abs(giro) * 3, ancla: new V(ax, alto(ax, az) + 0.07, az), dir: { x: ux, z: uz }, borde: k, yBorde: previo, cuelga: true };
          }
          break;
        }
        previo = h;
      }
    }
    if (mejor) return mejor;
    let d = 0.3;   // sin borde: queda tendida en el suelo
    while (d < C.sinBorde) { const x = pos.x + Math.sin(yaw) * (d + 0.2), z = pos.z + Math.cos(yaw) * (d + 0.2); if (pend(x, z) > 0.9 || choca(x, z) || volcan.lugar({ x, z }) === 'agua') break; d += 0.2; }
    const ax = pos.x + Math.sin(yaw) * d, az = pos.z + Math.cos(yaw) * d;
    return { ancla: new V(ax, alto(ax, az) + 0.07, az), dir: { x: -Math.sin(yaw), z: -Math.cos(yaw) }, borde: 0, yBorde: alto(ax, az), cuelga: false };
  }

  // ---------- poner y sacar ----------
  function poner({ id, dueno = null, mia = false, ancla, dir, borde, yBorde, cuelga, mano = null }) {
    const c = { id, dueno, mia, ancla: new V(ancla.x, ancla.y, ancla.z), dir, borde, yBorde, cuelga, viva: true,
      fase: mano ? 'vuelo' : 'suelta', t: 0, mano: mano && new V(mano.x, mano.y, mano.z), cargas: new Set(), ajenas: [], quieta: 0, sucia: true,
      p: new Float64Array(N * 3), q: new Float64Array(N * 3), w: new Float64Array(N) };
    c.tubo = new THREE.Mesh(geometriaTubo(), matCuerda); c.tubo.receiveShadow = true;
    c.tubo.geometry.boundingSphere = new THREE.Sphere(c.ancla.clone(), C.largo + 8);
    c.gancho = new THREE.Mesh(geoGancho, matGancho); c.gancho.rotation.order = 'YXZ';
    grupo.add(c.tubo, c.gancho);
    for (let i = 0; i < N; i++) {   // la que ya estaba puesta cuando llegué: abierta hacia afuera, y cae sola
      const d = i * C.tramo;
      c.p.set(c.mano ? [c.mano.x, c.mano.y, c.mano.z] : [c.ancla.x + dir.x * d, c.ancla.y + 0.1, c.ancla.z + dir.z * d], i * 3);
    }
    c.q.set(c.p); clavarGancho(c); lista.push(c);
    return c;
  }
  function clavarGancho(c) { c.gancho.position.copy(c.ancla); c.gancho.rotation.set(0.32, Math.atan2(-c.dir.x, -c.dir.z), 0); }
  function sacar(c) {
    const k = lista.indexOf(c); if (k < 0) return;
    lista.splice(k, 1); c.viva = false;
    grupo.remove(c.tubo, c.gancho); c.tubo.geometry.dispose();
  }
  const porId = (id) => lista.find((c) => c.id === id);
  const mensaje = (c, extra) => { const r = (v) => +v.toFixed(3); return { t: 'cuerda', op: 'pon', id: c.id, a: c.ancla.toArray().map(r), d: [r(c.dir.x), r(c.dir.z)], b: r(c.borde), yb: r(c.yBorde), cu: c.cuelga ? 1 : 0, ...extra }; };

  // La lanza el jugador local desde la mano.
  function lanzar(pos, yaw) {
    const mano = new V(pos.x + Math.sin(yaw) * 0.4, pos.y + 1.4, pos.z + Math.cos(yaw) * 0.4);
    const c = poner({ ...buscarAgarre(pos, yaw), id: Math.random().toString(36).slice(2, 10), mia: true, mano });
    if (red.conectado) red.enviar(mensaje(c, { m: mano.toArray().map((v) => +v.toFixed(2)) }));
    return c;
  }
  function recoger(c) { if (!c.viva) return false; sacar(c); if (red.conectado) red.enviar({ t: 'cuerda', op: 'saca', id: c.id }); return true; }
  red.on('cuerda', (m) => {
    if (typeof m.id !== 'string') return;
    if (m.op === 'saca') { const c = porId(m.id); if (c && !c.mia && c.dueno === m.de) sacar(c); return; }
    const num = (l, n) => Array.isArray(l) && l.length === n && l.every(Number.isFinite);
    if (m.op !== 'pon' || porId(m.id) || !num(m.a, 3) || !num(m.d, 2) || !num([m.b, m.yb], 2) || lista.filter((c) => c.dueno === m.de && !c.mia).length >= C.maximo) return;
    poner({ id: m.id.slice(0, 12), dueno: m.de, ancla: new V(...m.a), dir: { x: m.d[0], z: m.d[1] }, borde: limitar(m.b, 0, 3), yBorde: m.yb, cuelga: !!m.cu, mano: num(m.m, 3) ? new V(...m.m) : null });
  });
  red.on('entra', (m) => { for (const c of lista) if (c.mia) red.enviar(mensaje(c, { para: m.id })); });
  red.on('sale', (m) => { for (const c of [...lista]) if (!c.mia && c.dueno === m.id) sacar(c); });
  red.on('desconectado', () => { for (const c of [...lista]) if (!c.mia) sacar(c); });

  // ---------- física ----------
  const punto = (c, s, sal = new V()) => {
    const u = limitar(s / C.tramo, 0, N - 1.001), i = Math.floor(u) * 3, f = u - Math.floor(u), p = c.p;
    return sal.set(p[i] + (p[i + 3] - p[i]) * f, p[i + 1] + (p[i + 4] - p[i + 1]) * f, p[i + 2] + (p[i + 5] - p[i + 2]) * f);
  };
  function pasoFisico(c, h) {
    const { p, q, w } = c, freno = Math.exp(-C.freno * h);
    w.fill(1); w[0] = 0;
    const cargar = (s, kg) => { const u = limitar(s / C.tramo, 0, N - 1.001), i = Math.floor(u), f = u - i; if (i) w[i] = 1 / (1 / w[i] + kg * (1 - f)); w[i + 1] = 1 / (1 / w[i + 1] + kg * f); };
    for (const a of c.cargas) cargar(a.s, C.peso);
    for (const a of c.ajenas) cargar(a.s, C.peso * 6);
    for (let i = 1; i < N; i++) {
      const k = i * 3;
      for (let e = 0; e < 3; e++) { const v = (p[k + e] - q[k + e]) * freno; q[k + e] = p[k + e]; p[k + e] += limitar(v, -0.25, 0.25) - (e === 1 ? C.gravedad * h * h : 0); }
    }
    // El balanceo empuja la cuerda desde donde te agarras; a la de otro jugador la lleva su mano.
    for (const a of c.cargas) { const u = a.s / C.tramo, i = Math.max(1, Math.floor(u)); for (const j of [i, i + 1]) if (j < N) { p[j * 3] += a.ax * h * h; p[j * 3 + 2] += a.az * h * h; } }
    for (const a of c.ajenas) { const i = Math.max(1, Math.round(a.s / C.tramo)) * 3; if (i < N * 3) { p[i] += (a.x - p[i]) * 0.5; p[i + 1] += (a.y - p[i + 1]) * 0.5; p[i + 2] += (a.z - p[i + 2]) * 0.5; } }
    for (let v = 0; v < VUELTAS; v++) {
      for (let m = 0; m < N - 1; m++) {
        const i = v % 2 ? N - 2 - m : m, a = i * 3, b = a + 3, wa = w[i], wb = w[i + 1];
        const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const f = (d - C.tramo) / d / (wa + wb) * (d > C.tramo ? 1 : 0.25);   // estirarse no; doblarse y juntarse, un poco
        p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa;
        p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
      }
    }
    let mayor = 0;
    for (let i = 1; i < N; i++) {
      const k = i * 3, tope = i * C.tramo;   // ningún punto queda más lejos del gancho que su largo de cuerda
      const lx = p[k] - p[0], ly = p[k + 1] - p[1], lz = p[k + 2] - p[2], l = Math.sqrt(lx * lx + ly * ly + lz * lz);
      if (l > tope) { const f = tope / l; p[k] = p[0] + lx * f; p[k + 1] = p[1] + ly * f; p[k + 2] = p[2] + lz * f; }
      const hs = alto(p[k], p[k + 2]) + C.radio;
      if (p[k + 1] < hs) {   // contra la roca: sale por la normal y el roce la frena
        const [gx, gz] = volcan.gradiente(p[k], p[k + 2]), n = Math.sqrt(1 + gx * gx + gz * gz), nx = -gx / n, ny = 1 / n, nz = -gz / n, pen = (hs - p[k + 1]) / n;
        p[k] += nx * pen; p[k + 1] += ny * pen; p[k + 2] += nz * pen;
        const roce = c.cargas.size + c.ajenas.length && tope > c.borde + 0.2 ? C.rocePeso : C.roce;   // con alguien colgando resbala por la pared: así se balancea
        const vx = p[k] - q[k], vy = p[k + 1] - q[k + 1], vz = p[k + 2] - q[k + 2], vn = vx * nx + vy * ny + vz * nz;
        q[k] += (vx - vn * nx) * roce + Math.min(0, vn) * nx; q[k + 1] += (vy - vn * ny) * roce + Math.min(0, vn) * ny; q[k + 2] += (vz - vn * nz) * roce + Math.min(0, vn) * nz;
      }
      mayor = Math.max(mayor, Math.abs(p[k] - q[k]), Math.abs(p[k + 1] - q[k + 1]), Math.abs(p[k + 2] - q[k + 2]));
    }
    c.quieta = mayor < 0.0012 && !c.cargas.size && !c.ajenas.length ? c.quieta + h : 0;
  }

  // El lanzamiento: el gancho vuela en arco con la cuerda detrás; al clavarse, el resto se abre hacia el vacío.
  const enVuelo = new V();
  function vuelo(c, h) {
    c.t += h;
    const { p, q } = c;
    q.set(p);
    if (c.fase === 'vuelo') {
      const u = Math.min(1, c.t / C.vuelo), D = Math.max(0.05, c.mano.distanceTo(c.ancla) * u);
      enVuelo.lerpVectors(c.mano, c.ancla, u); enVuelo.y += Math.sin(u * Math.PI) * 0.9;
      for (let i = 0; i < N; i++) {
        const f = Math.min(1, i * C.tramo / D), comba = Math.sin(f * Math.PI) * 0.25;
        p[i * 3] = enVuelo.x + (c.mano.x - enVuelo.x) * f; p[i * 3 + 1] = enVuelo.y + (c.mano.y - enVuelo.y) * f - comba; p[i * 3 + 2] = enVuelo.z + (c.mano.z - enVuelo.z) * f;
      }
      c.gancho.position.copy(enVuelo); c.gancho.rotation.set(u * 12, Math.atan2(-c.dir.x, -c.dir.z), 0);
      if (u >= 1) { c.t = 0; c.fase = c.cuelga ? 'abre' : 'suelta'; c.desde = p.slice(); q.set(p); clavarGancho(c); sfx.gancho?.(); if (c.mia) avisar(c.cuelga); }
    } else {
      const u = Math.min(1, c.t / C.abre), e = 1 - (1 - u) ** 2;
      for (let i = 1; i < N; i++) {
        const k = i * 3, d = i * C.tramo * 0.97, ola = Math.sin(limitar(e * 1.15 - i / N * 0.3, 0, 1) * Math.PI) * 1.1;
        p[k] = c.desde[k] + (c.ancla.x + c.dir.x * d - c.desde[k]) * e; p[k + 2] = c.desde[k + 2] + (c.ancla.z + c.dir.z * d - c.desde[k + 2]) * e;
        p[k + 1] = Math.max(c.desde[k + 1] + (c.ancla.y - 0.02 * d * d - c.desde[k + 1]) * e + ola, alto(p[k], p[k + 2]) + C.radio);
      }
      if (u >= 1) { c.fase = 'suelta'; for (let i = 0; i < N; i++) { q[i * 3] = p[i * 3] - c.dir.x * 0.012; q[i * 3 + 1] = p[i * 3 + 1]; q[i * 3 + 2] = p[i * 3 + 2] - c.dir.z * 0.012; } }
    }
    p[0] = c.fase === 'vuelo' ? enVuelo.x : c.ancla.x; p[1] = c.fase === 'vuelo' ? enVuelo.y : c.ancla.y; p[2] = c.fase === 'vuelo' ? enVuelo.z : c.ancla.z;
  }

  // El tubo pasa suave por los puntos (Catmull-Rom) y no se mete en la roca entre punto y punto.
  const T = new V(), Nn = new V(), B = new V(), centro = new Float32Array(ANILLOS * 3);
  function dibujar(c) {
    const { p } = c, pos = c.tubo.geometry.attributes.position, nor = c.tubo.geometry.attributes.normal;
    for (let i = 0; i < ANILLOS; i++) {
      const s = Math.min(N - 2, Math.floor(i / SUB)), t = i / SUB - s, a = Math.max(0, s - 1) * 3, b = s * 3, d = b + 3, e = Math.min(N - 1, s + 2) * 3;
      for (let k = 0; k < 3; k++) {
        const p0 = p[a + k], p1 = p[b + k], p2 = p[d + k], p3 = p[e + k];
        centro[i * 3 + k] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
      }
      const x = centro[i * 3], z = centro[i * 3 + 2], hs = alto(x, z) + C.radio * 0.8;
      if (centro[i * 3 + 1] < hs && c.fase === 'suelta') { const [gx, gz] = volcan.gradiente(x, z), n2 = 1 + gx * gx + gz * gz, pen = (hs - centro[i * 3 + 1]) / n2; centro[i * 3] -= gx * pen; centro[i * 3 + 1] += pen; centro[i * 3 + 2] -= gz * pen; }
    }
    Nn.set(0, 1, 0.01);
    for (let i = 0; i < ANILLOS; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(ANILLOS - 1, i + 1) * 3;
      T.set(centro[b] - centro[a], centro[b + 1] - centro[a + 1], centro[b + 2] - centro[a + 2]);
      if (T.lengthSq() < 1e-10) T.set(0, 0, 1); T.normalize();
      Nn.addScaledVector(T, -Nn.dot(T)); if (Nn.lengthSq() < 1e-6) Nn.set(T.y, -T.x, 0.01).addScaledVector(T, -(T.y * T.y - T.x * T.x + 0.01 * T.z)); Nn.normalize();
      B.crossVectors(T, Nn);
      for (let j = 0; j <= LADOS; j++) {
        const g = j / LADOS * Math.PI * 2, u = Math.cos(g), v = Math.sin(g), k = i * (LADOS + 1) + j, nx = Nn.x * u + B.x * v, ny = Nn.y * u + B.y * v, nz = Nn.z * u + B.z * v;
        pos.setXYZ(k, centro[i * 3] + nx * C.radio, centro[i * 3 + 1] + ny * C.radio, centro[i * 3 + 2] + nz * C.radio); nor.setXYZ(k, nx, ny, nz);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }

  // remotos: los otros jugadores (src/remotos.js); el que cuelga de una de estas cuerdas la tensa con su peso.
  function actualizar(dt, remotos = []) {
    if (!lista.length) return;
    for (const c of lista) c.ajenas.length = 0;
    for (const r of remotos) {
      const m = r.cuerda, c = m?.c && porId(m.c);
      if (!c || !r.listo || !Number.isFinite(m.s)) continue;
      const lejos = SEPARACION + C.mano * (m.pendiente || 0);
      c.ajenas.push({ s: limitar(m.s, 0, C.largo), x: r.pos.x + Math.sin(r.yaw) * lejos, y: r.pos.y + C.mano, z: r.pos.z + Math.cos(r.yaw) * lejos });
    }
    acum = Math.min(0.1, acum + dt);
    while (acum >= PASO) {
      acum -= PASO;
      for (const c of lista) {
        if (c.fase !== 'suelta') vuelo(c, PASO);
        else if (c.quieta < 0.7 || c.cargas.size || c.ajenas.length) pasoFisico(c, PASO);
        else continue;
        c.sucia = true;
      }
    }
    for (const c of lista) if (c.sucia) { c.sucia = false; dibujar(c); }
  }

  // ---------- agarrarse ----------
  // Qué cuerda hay a mano: por el gancho (de pie, para bajar o recogerla) o por la cuerda (abajo, o de un salto).
  function cercana(pos, enSuelo) {
    let mejor = null;
    for (const c of lista) {
      if (c.fase !== 'suelta') continue;
      const d = Math.hypot(pos.x - c.ancla.x, pos.z - c.ancla.z);
      if (enSuelo && d < 2.1 && Math.abs(pos.y - c.ancla.y) < 1.2 && (c.cuelga || c.mia) && (!mejor || d < mejor.d)) mejor = { cuerda: c, donde: 'gancho', d };
      if (!c.cuelga) continue;
      for (let i = Math.ceil((c.borde + 0.4) / C.tramo); i < N; i++) {
        const k = i * 3, dh = Math.hypot(pos.x - c.p[k], pos.z - c.p[k + 2]), dy = Math.abs(c.p[k + 1] - pos.y - C.mano + 0.1), e = dh + dy * 0.8;
        if (dh < 1.15 && dy < 0.75 && (!mejor || e < mejor.d)) mejor = { cuerda: c, donde: 'cuerda', d: e, s: i * C.tramo };
      }
    }
    return mejor;
  }

  // Lo que el jugador «tiene en las manos» mientras cuelga (lo usa src/jugador.js). s: metros de cuerda desde el gancho.
  const arriba = new V(), abajo = new V(), mano = new V();
  function tomar(c, s) {
    const carga = { s: limitar(s, c.borde + 0.1, C.largo - 0.2), ax: 0, az: 0 };
    c.cargas.add(carga);
    let vel = 0, yaw = Math.atan2(-c.dir.x, -c.dir.z), avisado = false;
    const pos = new V(), veloc = new V(), post = { resto: 0, pendiente: 0, lado: 0, peso: 1, desliza: 0, c: c.id, s: 0 };
    function ubicar(dt) {
      punto(c, carga.s, mano); punto(c, Math.max(c.borde + 0.05, carga.s - 0.7), arriba).sub(punto(c, carga.s + 0.4, abajo));   // cómo va la cuerda ahí
      const [gx, gz] = volcan.gradiente(mano.x, mano.z), g = Math.hypot(gx, gz);
      if (g > 0.8) { const q = Math.atan2(gx, gz); yaw += Math.atan2(Math.sin(q - yaw), Math.cos(q - yaw)) * Math.min(1, dt * 5); }   // de cara a la pared
      const fx = Math.sin(yaw), fz = Math.cos(yaw), y = Math.max(0.25, arriba.y), k = Math.min(1, dt * 12);
      post.pendiente += (limitar((arriba.x * fx + arriba.z * fz) / y, -0.35, 0.8) - post.pendiente) * k;
      post.lado += (limitar((arriba.x * fz - arriba.z * fx) / y, -0.7, 0.7) - post.lado) * k;
      const lejos = SEPARACION + C.mano * post.pendiente;
      pos.set(mano.x - fx * lejos, mano.y - C.mano, mano.z - fz * lejos);
      let toca = false;
      for (let i = 0; i < 3; i++) {   // el cuerpo no se mete en la roca
        const h = alto(pos.x, pos.z); if (pos.y >= h) break;
        const [ax, az] = volcan.gradiente(pos.x, pos.z), n2 = 1 + ax * ax + az * az, pen = (h - pos.y) / n2;
        toca = n2 < 1 + volcan.PIE_MAX ** 2; pos.x -= ax * pen; pos.y += pen; pos.z -= az * pen;
      }
      post.resto = +(carga.s + C.mano - c.borde).toFixed(3); post.s = +carga.s.toFixed(2);
      return toca;
    }
    ubicar(1);
    return {
      cuerda: c, pos, post, get yaw() { return yaw; }, get vel() { return vel; }, get s() { return carga.s; },
      // sube: 1 sube, -1 baja. ex, ez: hacia dónde se balancea. Devuelve null, 'arriba', 'abajo' (pisó el suelo) o 'suelta'.
      paso(dt, sube, ex, ez) {
        if (!c.viva) return 'suelta';
        const quiere = sube > 0 ? -CUERDA.subir * (1 - 0.32 * Math.cos(carga.s * 4 * Math.PI)) : sube < 0 ? CUERDA.bajar : 0;
        vel += limitar(quiere - vel, -C.frena * dt, (quiere > 0 ? C.acelera : C.frena) * dt);
        const s = carga.s + vel * dt, fin = C.largo - 0.2;
        if (s >= fin) { if (vel > 1 && !avisado) { avisado = true; avisar('corta'); } vel = 0; }
        if (s <= c.borde + 0.1 && vel < 0) { carga.s = c.borde + 0.1; ubicar(dt); return 'arriba'; }
        carga.s = limitar(s, c.borde + 0.1, fin);
        carga.ax = ex * C.balanceo; carga.az = ez * C.balanceo;
        post.desliza = vel > 0.6 ? 1 : 0;
        return ubicar(dt) && (vel > 0.1 || sube < 0) ? 'abajo' : null;
      },
      // Velocidad de la cuerda donde te agarras (para salir con vuelo al soltarte).
      velocidad() { const i = Math.round(carga.s / C.tramo) * 3; return veloc.set(c.p[i] - c.q[i], c.p[i + 1] - c.q[i + 1], c.p[i + 2] - c.q[i + 2]).divideScalar(PASO).clampLength(0, 9); },
      soltar() { c.cargas.delete(carga); c.quieta = 0; },
    };
  }

  // Bajar desde el gancho: unos pasos hasta el borde y a colgarse. Subir: del borde al suelo firme.
  function entradas(c) {
    const { x: ux, z: uz } = c.dir, bx = c.ancla.x + ux * (c.borde + SEPARACION), bz = c.ancla.z + uz * (c.borde + SEPARACION);
    return { borde: new V(bx, c.yBorde, bz), firme: firme(volcan, new V(c.ancla.x - ux * 0.5, c.ancla.y, c.ancla.z - uz * 0.5), -ux, -uz) };
  }

  // Al cargar, una muestra a la vista deja compilado su material (como bolsas.js).
  let muestra = null;
  function preparar(si) {
    if (si) { const g = geometriaTubo(); muestra = [new THREE.Mesh(g, matCuerda), new THREE.Mesh(geoGancho, matGancho)]; muestra.forEach((m) => { m.frustumCulled = false; m.receiveShadow = m.material === matCuerda; grupo.add(m); }); }
    else if (muestra) { muestra.forEach((m) => grupo.remove(m)); muestra[0].geometry.dispose(); muestra = null; }
  }

  return { lista, lanzar, recoger, cercana, tomar, entradas, actualizar, preparar, buscarAgarre, poner, sacar, punto, mias: () => lista.filter((c) => c.mia).length };
}
