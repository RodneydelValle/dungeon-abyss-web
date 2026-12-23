import { ambienteCueva, calcita, sitiosTeas, suavizar } from './ambiente_cueva.js';
// Generador de cueva recta a partir de los datos de un piso (datos/pisos/pisoN.js).
// Eje: la cueva avanza hacia -Z. s = distancia recorrida desde el muro del fondo (z = -s).
import * as THREE from 'three';
import { superficie } from './texturas.js';
import { cofre } from './costa.js';
import { crearFuego } from './fuego.js';
import { azarConSemilla, ruido3, ruido1, suave, lerp, limitar } from './util.js';
import { utileria } from './recursos.js';
import { crearAcumulador, materialVivo } from './malla.js';
import { crearCaverna, tonosDe } from './caverna.js';
import { decorarCornisa } from './cornisa.js';
import { crearMina } from './mina.js';

const DS = 0.7;   // separación entre anillos de roca
const M = 34;     // puntos por anillo (arco de pared a pared)

export async function crearCueva(piso, escena) {
  const T = piso.tramos;
  const rng = azarConSemilla(piso.semilla);
  const col = Object.fromEntries(Object.entries(piso.colores).map(([k, v]) => [k, new THREE.Color(v)]));

  const rangos = [];
  let acc = 0;
  for (const t of T) { rangos.push([acc, acc + t.largo]); acc += t.largo; }
  const L = acc;

  // Tramos 'pasillos': muros de roca a lo largo dividen el tramo en `pasillos` pasillos paralelos que se separan al
  // entrar y se vuelven a juntar al salir. offs = centro de cada muro y centros = centro de cada pasillo (desde el eje).
  const DENTRO = 4;   // los muros empiezan y terminan a 4 m de los bordes del tramo (ahí el tramo ya tiene todo su ancho)
  const pasillos = {};
  T.forEach((t, i) => {
    if (t.tipo !== 'pasillos') return;
    const n = t.pasillos || 3, muro = t.muro || 1.8, lw = (t.ancho - (n - 1) * muro) / n;
    pasillos[i] = {
      n, muro, lw, s0: rangos[i][0] + DENTRO, s1: rangos[i][1] - DENTRO,
      offs: Array.from({ length: n - 1 }, (_, k) => -t.ancho / 2 + (k + 1) * lw + (k + 0.5) * muro),
      centros: Array.from({ length: n }, (_, k) => -t.ancho / 2 + lw / 2 + k * (lw + muro)),
    };
  });

  const tramoEn = (s) => { for (let i = 0; i < rangos.length; i++) if (s < rangos[i][1]) return i; return rangos.length - 1; };
  function perfil(s) {
    const i = tramoEn(limitar(s, 0, L - 0.001));
    let a = T[i].ancho, h = T[i].alto;
    const B = 3.5, dIni = s - rangos[i][0], dFin = rangos[i][1] - s;
    if (dIni < B && i > 0) { const w = suave(0.5 + dIni / (2 * B)); a = lerp(T[i - 1].ancho, a, w); h = lerp(T[i - 1].alto, h, w); }
    else if (dFin < B && i < T.length - 1) { const w = suave(0.5 + dFin / (2 * B)); a = lerp(T[i + 1].ancho, a, w); h = lerp(T[i + 1].alto, h, w); }
    return { a, h };
  }
  const fase = piso.semilla * 0.013;
  const cx = (s) => Math.sin(s * 0.045 + fase) * 1.2 + ruido1(s * 0.06, 2) * 0.7;
  const hw = (s) => perfil(s).a / 2 + ruido1(s * 0.17, 5) * 0.45;
  const alto = (s) => perfil(s).h + ruido1(s * 0.11, 9) * 0.5;
  // Alto del techo a dx metros del eje (la misma curva del arco de roca).
  const techoEn = (s, dx) => {
    const frac = limitar(Math.abs(dx) / hw(s), 0, 0.999), cc = Math.pow(frac, 1 / 0.6);
    return Math.pow(Math.sqrt(Math.max(0, 1 - cc * cc)), 0.85) * alto(s);
  };
  // Muros entre pasillos en s: x de su centro y medio grosor (en las puntas se afinan hasta 0).
  const xMuro = (s, P, k) => cx(s) + P.offs[k] + ruido1(s * 0.12, 30 + k) * 0.35;
  const medioMuro = (s, P) => { const u = Math.min(s - P.s0, P.s1 - s); return u <= 0 ? 0 : (P.muro / 2) * suave(Math.min(1, u / 2.2)); };
  const pasilloCerca = (s, m = 0) => Object.values(pasillos).find((P) => s > P.s0 - m && s < P.s1 + m);
  function murosEn(s) {
    const P = pasilloCerca(s);
    if (!P) return [];
    const h = medioMuro(s, P);
    return P.offs.map((_, k) => ({ x: xMuro(s, P, k), h, k }));
  }
  // Centro del carril que hay que dejar libre en x: el eje, o el centro del pasillo más cercano entre muros
  // (también en la boca de cada pasillo, 6 m antes y después de los muros).
  function centroCarril(x, s) {
    const P = pasilloCerca(s, 6);
    if (!P) return cx(s);
    let mejor = cx(s);
    for (const c of P.centros) if (Math.abs(x - (cx(s) + c)) < Math.abs(x - mejor)) mejor = cx(s) + c;
    return mejor;
  }

  // Cuánto se abre la cueva hacia la gran caverna en s: 0 = cerrada, 1 = sin pared derecha ni medio techo (piso.caverna).
  const vista = piso.caverna || null;
  function apertura(s) {
    let a = 0;
    for (const [d, h] of vista?.ventanas || []) a = Math.max(a, suave(limitar(Math.min(s - d, h - s) / 3.5, 0, 1)));
    return a;
  }

  // piso.mina: la roca facetada, el arroyo y todo lo de la imagen del dueño (src/mina.js). Sin eso, la roca de siempre.
  const mina = piso.mina ? crearMina(piso.mina, { cx, hw, alto, techoEn, apertura, pasillos }) : null;

  // ---------- roca: paredes y techo ----------
  // Los puntos de cada anillo son siempre M + 1 (abierto o cerrado): así el azar que usa tri() no cambia y todo lo que
  // viene después (recursos, decorado) queda donde estaba.
  function puntoAnillo(s, j) {
    const ap = apertura(s), t0 = ap > 0 ? lerp(-0.32, 1.72 + ruido1(s * 0.4, 21) * 0.22, ap) : -0.32;
    const t = t0 + (Math.PI + 0.32 - t0) * (j / M);
    const c = Math.cos(t), sn = Math.sin(t);
    const w = hw(s), H = alto(s), x0 = cx(s);
    const dx = Math.sign(c) * Math.pow(Math.abs(c), 0.6) * w;
    const y = sn >= 0 ? Math.pow(sn, 0.85) * H : sn * 1.2;
    const k = suave(limitar(y / 1.6, 0, 1));
    let nx = Math.sign(dx) || 1, ny = k * Math.sign(y) * 0.9;
    if (Math.abs(dx) < w * 0.5) nx *= Math.abs(dx) / (w * 0.5);
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    const z = -s;
    const n = (ruido3((x0 + dx) * 0.38, y * 0.38, z * 0.38) * 0.5 + 0.5) * 1.15 + (ruido3((x0 + dx) * 1.2 + 7, y * 1.2, z * 1.2) * 0.5 + 0.5) * 0.35;
    return new THREE.Vector3(x0 + dx + nx * n, y + ny * n, z + ruido3(dx * 0.5, y * 0.5, z * 0.5 + 40) * 0.25);
  }

  const acRoca = crearAcumulador(azarConSemilla(piso.semilla + 5)), acSuelo = crearAcumulador(rng);
  let ac = acRoca;   // dónde caen los triángulos (roca o suelo); las mallas se arman al final, con la luz pintada
  const tmpC = new THREE.Color();
  function tri(a, b, c, base, oscuro, H, brillo = 1, id = null) {
    if (mina) { rng(); mina.cara(a, b, c, ac === acSuelo ? 'suelo' : 'roca', H, id); return; }   // gasta el mismo azar: nada se mueve
    ac.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    ac.bri.push(0, 0, 0, 0, 0, 0, 0, 0, 0);
    const cy = (a.y + b.y + c.y) / 3, czz = (a.z + b.z + c.z) / 3, cxx = (a.x + b.x + c.x) / 3;
    const m = limitar(cy / Math.max(1, H) * 0.75 + ruido3(cxx * 0.7, cy * 0.7, czz * 0.7) * 0.3 + 0.1, 0, 1);
    tmpC.copy(base).lerp(oscuro, m).multiplyScalar((0.82 + rng() * 0.3) * brillo);
    for (let q = 0; q < 3; q++) ac.col.push(tmpC.r, tmpC.g, tmpC.b);
  }

  const nAnillos = Math.ceil(L / DS);
  const anillos = [];
  for (let i = 0; i <= nAnillos; i++) {
    const s = Math.min(L, i * DS);
    const fila = [];
    for (let j = 0; j <= M; j++) fila.push(puntoAnillo(s, j));
    anillos.push({ s, fila });
  }
  mina?.facetar(anillos.map((a) => a.fila));
  for (let i = 0; i < nAnillos; i++) {
    const A = anillos[i].fila, B = anillos[i + 1].fila, H = alto(anillos[i].s);
    for (let j = 0; j < M; j++) {
      tri(A[j], B[j], B[j + 1], col.roca, col.rocaOscura, H, 1, [i, j, 0]);
      tri(A[j], B[j + 1], A[j + 1], col.roca, col.rocaOscura, H, 1, [i, j, 1]);
    }
  }

  // Tapas: muro del fondo (s = 0) y muro final con la puerta de la bajada (s = L).
  const PUERTA = { medio: 1.25, alto: 3.05 };
  function tapa(s, haciaAfuera, conPuerta) {
    const borde = anillos[haciaAfuera > 0 ? 0 : anillos.length - 1].fila.slice();
    const izq = borde[M], der = borde[0];
    for (let q = 1; q < 8; q++) borde.push(new THREE.Vector3(lerp(izq.x, der.x, q / 8), -0.45, lerp(izq.z, der.z, q / 8)));
    const H = alto(s), x0 = cx(s);
    const centro = new THREE.Vector3(x0, H * 0.42, -s);
    const R = 7, filas = [];
    for (let k = 0; k <= R; k++) {
      const f = k / R;
      filas.push(borde.map((p) => {
        const v = p.clone().lerp(centro, f);
        if (k > 0) v.z += haciaAfuera * (Math.sin(f * Math.PI / 2) * 1.3 + (ruido3(v.x * 0.6, v.y * 0.6, s) * 0.5 + 0.5) * 0.5 * (1 - f * 0.5));
        return v;
      }));
    }
    const n = borde.length;
    for (let k = 0; k < R; k++) {
      for (let j = 0; j < n; j++) {
        const a = filas[k][j], b = filas[k][(j + 1) % n], c = filas[k + 1][(j + 1) % n], d = filas[k + 1][j];
        for (const [p, q, r] of [[a, b, c], [a, c, d]]) {
          if (conPuerta) {
            const mx = (p.x + q.x + r.x) / 3 - x0, my = (p.y + q.y + r.y) / 3;
            if (Math.abs(mx) < PUERTA.medio + 0.15 && my < PUERTA.alto + 0.1) continue;
          }
          tri(p, q, r, col.roca, col.rocaOscura, H, 0.9);
        }
      }
    }
  }
  tapa(0, +1, false);
  tapa(L, -1, true);

  // Muros entre pasillos: una franja de roca del suelo al techo (la parte de arriba queda metida en el techo).
  // Contorno en planta: lado izquierdo hacia adelante y lado derecho de vuelta; en las puntas los dos lados se juntan.
  const NIVELES = [0, 0.1, 0.22, 0.36, 0.5, 0.65, 0.8, 1];
  for (const P of Object.values(pasillos)) {
    for (let k = 0; k < P.offs.length; k++) {
      const ss = [];
      for (let s = P.s0; s < P.s1; s += DS * 0.8) ss.push(s);
      ss.push(P.s1);
      const contorno = [...ss.map((s) => ({ s, lado: -1 })), ...ss.slice().reverse().map((s) => ({ s, lado: +1 }))];
      const filas = NIVELES.map((f) => contorno.map(({ s, lado }) => {
        const x0 = xMuro(s, P, k), h = medioMuro(s, P), tope = techoEn(s, x0 - cx(s)) + 1.0;
        const y = lerp(-0.4, tope, f), z = -s;
        // Más ancho abajo, con bultos de roca; en las puntas (h ≈ 0) se redondea igual.
        const n = (ruido3(x0 * 0.45, y * 0.45, z * 0.45) * 0.5 + 0.5) * 0.4 + (1 - f) * 0.22;
        return new THREE.Vector3(x0 + lado * (h + n * Math.min(1, h / 0.35 + 0.3)), y, z + ruido3(x0, y * 0.5, z * 0.5 + 70) * 0.12);
      }));
      const H = alto((P.s0 + P.s1) / 2), nC = contorno.length, idM = 1000 * (k + 1);
      mina?.facetar(filas, true);
      for (let q = 0; q < NIVELES.length - 1; q++) {
        for (let j = 0; j < nC; j++) {
          const a = filas[q][j], b = filas[q][(j + 1) % nC], c = filas[q + 1][(j + 1) % nC], d = filas[q + 1][j];
          tri(a, b, c, col.roca, col.rocaOscura, H, 1, [q + idM, j, 1]);
          tri(a, c, d, col.roca, col.rocaOscura, H, 1, [q + idM, j, 0]);
        }
      }
    }
  }

  // ---------- suelo ----------
  ac = acSuelo;
  const K = 16, filasSuelo = [];
  for (let i = 0; i <= nAnillos; i++) {
    const s = Math.min(L, i * DS), w = hw(s) + 1.8, x0 = cx(s), fila = [];
    for (let k = 0; k <= K; k++) {
      const x = x0 - w + (2 * w * k) / K, z = -s + (k % 2 ? 0.12 : -0.12);
      fila.push(new THREE.Vector3(x, ruido3(x * 0.6, 3, z * 0.6) * 0.06, z));
    }
    filasSuelo.push(fila);
  }
  mina?.facetar(filasSuelo);
  const sueloClaro = col.suelo.clone().multiplyScalar(1.15), colPasto = new THREE.Color(vista?.colores.musgo || piso.colores.suelo), tmpS = new THREE.Color();
  for (let i = 0; i < nAnillos; i++) {
    const A = filasSuelo[i], B = filasSuelo[i + 1];
    for (let k = 0; k < K; k++) {
      // Orden de los vértices: la cara mira hacia arriba. Al revés (como estaba hasta el 13-12) el suelo no se
      // dibujaba desde arriba: se veía el vacío negro y la antorcha no lo alumbraba.
      const pasto = vista ? limitar(ruido3(A[k].x * 0.45, 8, A[k].z * 0.45) * 0.9 + 0.35, 0, 1) * (0.3 + 0.6 * apertura(anillos[i].s)) : 0;
      const base = pasto ? tmpS.copy(sueloClaro).lerp(colPasto, pasto) : sueloClaro;
      tri(A[k], B[k + 1], B[k], base, col.rocaOscura, 6, 1, [i, k, 0]);
      tri(A[k], A[k + 1], B[k + 1], base, col.rocaOscura, 6, 1, [i, k, 1]);
    }
  }
  // ---------- el acantilado de la gran caverna ----------
  // Desde el borde cortado de la cueva la roca sigue hacia arriba, y desde el borde del suelo, hacia el fondo. Donde la
  // cueva está cerrada pasa por fuera de su pared (2,6 m), así desde la cornisa se ve una sola montaña.
  const NC = 13, acRisco = crearAcumulador(azarConSemilla(piso.semilla + 6));   // aparte: recibe además la luz pareja de la caverna
  function acantilado(s, k, abajo) {
    const dentro = s >= 0 && s <= L, u = k / NC, fuera = limitar(Math.max(-s - 20, s - L - 15) / 30, 0, 1);
    if (abajo) {
      const y = lerp(0, vista.fondo - 2, u ** 1.2), x0 = cx(s) + hw(s) + 1.8;
      const x = x0 + (1 - apertura(s)) * 0.9 * Math.min(1, k) + Math.min(1, k) * (0.3 + (ruido3(3, y * 0.09, s * 0.09) + 0.35) * 2.6 + ruido3(9, y * 0.3, s * 0.3) * 0.7) - y * 0.05;
      return new THREE.Vector3(lerp(x, vista.centro.x + 2, fuera), y, -s + (k ? ruido3(y * 0.4, 5, s * 0.4) * 0.4 : 0));
    }
    const p = dentro ? (anillos.find((a) => a.s === s)?.fila[0] ?? puntoAnillo(s, 0)) : new THREE.Vector3(cx(s) + hw(s) + 0.6, -0.4, -s);
    if (!k) return p;
    const y = lerp(p.y, vista.techo, u ** 1.35), q = suave(Math.min(1, k / 2));
    const x = p.x + q * lerp(2.6, 0.7, apertura(s)) + (ruido3(14, y * 0.08, s * 0.08) + 0.2) * 3.2 * Math.min(1, u * 3) + ruido3(y * 0.35, 6, s * 0.35) * 0.8 * q + (y - p.y) * 0.05;
    return new THREE.Vector3(lerp(x, vista.centro.x + 2, fuera), y, p.z + ruido3(y * 0.4, 7, s * 0.4) * 0.4);
  }
  if (vista) {
    const S = [], cR = new THREE.Color(vista.colores.roca), cA = new THREE.Color(vista.colores.rocaAzul), cM = new THREE.Color(vista.colores.musgo), cT = new THREE.Color();
    for (let s = -64; s < 0; s += 2) S.push(s);
    for (const a of anillos) S.push(a.s);
    for (let s = L + 2; s < 158; s += 2) S.push(s);
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3();
    const cara = (a, b, c) => {
      nn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
      const y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
      cT.copy(cR).lerp(cA, limitar(ruido3(2, y * 0.09, z * 0.07) * 0.6 + 0.4, 0, 1));
      if (Math.abs(nn.y) > 0.45) cT.lerp(cM, limitar((Math.abs(nn.y) - 0.45) * 2.5, 0, 0.9));
      acRisco.tri(a, b, c, cT, null, 0.26);
    };
    for (const abajo of [false, true]) {
      const filas = S.map((s) => Array.from({ length: NC + 1 }, (_, k) => acantilado(s, k, abajo)));
      for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < NC; k++) {
        const a = filas[i][k], b = filas[i + 1][k], c = filas[i + 1][k + 1], d = filas[i][k + 1];
        cara(a, b, c); cara(a, c, d);
      }
    }
  }
  // ---------- bajada al piso siguiente (detrás de la puerta del muro final) ----------
  const xF = cx(L), zF = -L;
  const piedraOsc = new THREE.MeshStandardMaterial({ color: 0x3b3530, flatShading: true, roughness: 1 });
  const piedraCla = new THREE.MeshStandardMaterial({ color: 0x4e463f, flatShading: true, roughness: 0.95 });
  const bajada = new THREE.Group();
  const caja = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); bajada.add(m); return m; };
  caja(0.6, 3.5, 0.7, xF - PUERTA.medio - 0.3, 1.75, zF + 0.35, piedraCla);
  caja(0.6, 3.5, 0.7, xF + PUERTA.medio + 0.3, 1.75, zF + 0.35, piedraCla);
  caja(3.9, 0.55, 0.8, xF, 3.35, zF + 0.35, piedraCla).rotation.z = 0.02;
  for (let k = 0; k < 12; k++) caja(2.5, 0.4, 0.75, xF, -0.2 - 0.4 * k, zF - 0.1 - 0.75 * k, k % 2 ? piedraCla : piedraOsc);
  caja(0.4, 9, 11, xF - 1.45, -1.0, zF - 5, piedraOsc);
  caja(0.4, 9, 11, xF + 1.45, -1.0, zF - 5, piedraOsc);
  const techoB = caja(3.3, 0.4, 11, xF, 1.4, zF - 5.5, piedraOsc); techoB.rotation.x = -0.32;
  caja(3.3, 9, 0.4, xF, -2, zF - 10.5, piedraOsc);
  const luzBajada = new THREE.PointLight(0x5a8cff, 25, 12, 1.4);
  luzBajada.position.set(xF, -3.2, zF - 7);
  bajada.add(luzBajada);
  escena.add(bajada);

  // ---------- colisiones y ayudas ----------
  const obstaculos = [], copas = [];   // copas: sombreros de hongo que la cámara esquiva (src/cornisa.js)
  const finCampamento = T[0].tipo === 'campamento' ? rangos[0][1] : 0;
  function limitarPos(p, r) {
    let s = limitar(-p.z, 0.8 + r, L - 1.0 - r);
    p.z = -s;
    const c = cx(s), w = hw(s) - r - 0.2;
    p.x = limitar(p.x, c - w, c + w);
    for (const o of obstaculos) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-4) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; }
    }
    s = -p.z;
    // Muros entre pasillos: sale por el lado más cercano (en las puntas el muro es fino y se resbala por el costado).
    for (const mu of murosEn(s)) {
      const m = mu.h + 0.25 + r, dx = p.x - mu.x;
      if (mu.h > 0 && Math.abs(dx) < m) p.x = mu.x + (dx >= 0 ? m : -m);
    }
    const w2 = hw(s) - r - 0.2, c2 = cx(s);
    p.x = limitar(p.x, c2 - w2, c2 + w2);
  }
  // dueño: la posición del jugador; entre muros, la cámara se queda en su mismo pasillo (no atraviesa la roca).
  function limitarCamara(p, dueño) {
    const s = limitar(-p.z, 0.6, L - 0.6);
    p.z = -s;
    const c = cx(s), w = hw(s) - 0.35, H = alto(s), ap = apertura(s);
    p.x = limitar(p.x, c - w, c + w + ap * 1.6);   // en la cornisa puede asomarse un poco más allá del borde
    for (const h of copas) {
      const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz);
      // Sale hacia el centro de la cueva; de un poste de la mina, hacia el lado del jugador (si no, el poste lo tapa).
      if (d < h.r && p.y > h.y0 && p.y < h.y1) p.x = h.x + (Math.sign((h.poste && dueño ? dueño.x : c) - h.x) || 1) * Math.sqrt(h.r * h.r - dz * dz);
    }
    const muros = murosEn(s);
    if (muros.length) {
      const ref = dueño ? dueño.x : p.x;
      let izq = -Infinity, der = Infinity;
      for (const mu of muros) {
        if (mu.x < ref) izq = Math.max(izq, mu.x + mu.h + 0.4); else der = Math.min(der, mu.x - mu.h - 0.4);
      }
      if (izq < der) p.x = limitar(p.x, izq, der);
    }
    // Si el muro no la dejó correrse y todavía queda un poste entre ella y el jugador, pasa por delante del poste.
    if (dueño && mina) for (const h of mina.postes) {
      const ux = dueño.x - p.x, uz = dueño.z - p.z, l = Math.hypot(ux, uz) || 1, hx = h.x - p.x, hz = h.z - p.z;
      const delante = (hx * ux + hz * uz) / l, alLado = Math.abs(hx * uz - hz * ux) / l;
      if (delante > -0.3 && delante < 1.3 && delante + 1.2 < l && alLado < 0.45 && p.y < h.y1) { p.x += ux / l * (delante + 0.45); p.z += uz / l * (delante + 0.45); }
    }
    const frac = limitar(Math.abs(p.x - c) / hw(s), 0, 0.999);
    const cc = Math.pow(frac, 1 / 0.6), techo = Math.pow(Math.sqrt(Math.max(0, 1 - cc * cc)), 0.85) * H - 0.35;
    const sinTecho = ap * suave(limitar(((p.x - c) / hw(s) + 0.4) / 0.3, 0, 1));   // ahí no hay techo que atravesar
    p.y = limitar(p.y, 0.35, Math.max(0.8, lerp(techo, 8, sinTecho)));
  }

  const ocupados = [];
  const libre = (x, z, d) => ocupados.every((o) => Math.hypot(o.x - x, o.z - z) > d + o.r);
  // Un punto junto a una pared del tramo i. lado = hacia dónde queda la pared (-1 izquierda, +1 derecha).
  // En un tramo con pasillos también sirven las caras de los muros; con `pasillo` solo las paredes de ese pasillo.
  // soloCueva: solo la roca de la cueva, no los muros (las raíces se meten 1,9 m en la pared y atravesarían un muro).
  function puntoJuntoPared(i, sepMin, sepMax, distLibre = 1.2, margen = 1.2, pasillo = null, soloCueva = false, azar = rng) {
    const P = pasillos[i];
    for (let intento = 0; intento < 40; intento++) {
      let [a, b] = rangos[i];
      if (P) { a = P.s0; b = P.s1; }
      const s = lerp(a + margen, b - margen, azar());
      if (s > L - 4.5) continue;
      const sep = lerp(sepMin, sepMax, azar());
      let x, lado;
      if (P) {
        let k = pasillo ?? Math.floor(azar() * P.n);
        lado = azar() < 0.5 ? -1 : 1;
        if (soloCueva) {
          if (pasillo == null) k = lado < 0 ? 0 : P.n - 1;
          else if (k === 0) lado = -1;
          else if (k === P.n - 1) lado = +1;
          else return null;   // el pasillo del medio no toca la roca de la cueva
        }
        // La pared de ese lado: la de la cueva en los pasillos de las orillas, o la cara de un muro.
        const km = lado < 0 ? k - 1 : k;
        if (km < 0 || km >= P.offs.length) x = cx(s) + lado * (hw(s) - sep);
        else x = xMuro(s, P, km) - lado * (medioMuro(s, P) + 0.25 + sep);
      } else {
        lado = azar() < 0.5 ? -1 : 1;
        if (lado > 0 && (soloCueva || sepMax === 0) && apertura(s) > 0) lado = -1;   // raíces y flechas clavadas necesitan pared
        x = cx(s) + lado * (hw(s) - sep);
      }
      if (libre(x, -s, distLibre)) return { s, x, z: -s, lado };
    }
    return null;
  }

  // ---------- campamento ----------
  const zonas = { finCampamento, L };
  const deco = new THREE.Group();
  escena.add(deco);
  // carril: el decorado con colisión nunca invade el carril central (CARRIL m a cada lado del eje), así siempre hay paso.
  const CARRIL = 1.25;
  async function poner(url, x, z, { alto: altoObj, escala, giro = 0, colision = 0, y = 0, emisivo, volcar = false, tinte, carril = true } = {}) {
    const u = await utileria(url, { emisivo });
    if (tinte) {
      const ct = new THREE.Color(tinte.color);
      u.escena.traverse((o) => { if (o.isMesh) { o.material.color.lerp(ct, tinte.mezcla).multiplyScalar(0.85 + rng() * 0.25); o.material.flatShading = true; o.material.needsUpdate = true; } });
    }
    const e = altoObj ? altoObj / u.tam.y : (escala ?? 1);
    const g = new THREE.Group();
    u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
    if (url.endsWith('/estalagmitas.glb')) {
      // Mantener las dimensiones originales y los mismos espacios de paso.
      g.add(calcita(u.tam.x, u.tam.y, u.tam.z, tinte));
    } else g.add(u.escena);
    g.scale.setScalar(e);
    if (volcar) g.rotation.x = Math.PI;
    g.rotation.y = giro;
    g.position.set(x, y, z);
    const r = Math.max(u.tam.x, u.tam.z) * e * 0.5, dePiedra = mina && /estalagmitas|roca_musgo|rocas_volcanicas/.test(url);
    if (colision && carril) {
      const c = centroCarril(x, -z), lado = Math.sign(x - c) || 1, rr = r * colision;
      if (Math.abs(x - c) - rr < CARRIL) { x = c + lado * (CARRIL + rr); g.position.x = x; }
    }
    if (dePiedra) {   // la misma roca, facetada y en el mismo lugar
      const h = u.tam.y * e;
      if (volcar) mina.punta({ x, y, z, r: h * 0.17, h });
      else if (url.includes('estalagmitas')) for (const [f, ox, oz] of [[1, 0, 0], [0.55, 0.62, 0.2], [0.4, -0.5, 0.45]]) mina.punta({ x: x + ox * r * 0.7, y: 0, z: z + oz * r * 0.7, r: r * 0.55 * (0.5 + f * 0.5), h: h * f, baja: false });
      else mina.bloque({ x, z, r: r * 0.85, h: h * 1.15 + 0.3, musgo: 0.7 });
    } else deco.add(g);
    if (colision) obstaculos.push({ x, z, r: r * colision });
    ocupados.push({ x, z, r: r * 0.8 });
    return g;
  }

  const E = (n) => `modelos/entorno/${n}.glb`;
  const TINTE_ROCA = { color: piso.colores.roca, mezcla: 0.78 };
  if (T[0].tipo === 'campamento') {
    // piso.campamento: { fogata, mesa, salida }. Desde que existe la isla, la fogata y la mesa están afuera.
    const cfg = piso.campamento || {};
    if (cfg.fogata !== false) {
      const sF = 7.2, xFog = cx(sF) - 0.4;
      zonas.fogata = { x: xFog, z: -sF };
      await poner(E('fogata'), xFog, -sF, { escala: 1.1, colision: 0.8, carril: false });
      zonas.animarFuego = crearFuego(escena, xFog, 0.18, -sF, { luz: 28 }).animar;
      await poner(E('caldero'), cx(10.5) - hw(10.5) + 1.5, -10.5, { escala: 1.15, giro: 0.4, colision: 0.9, carril: false });
    }
    if (cfg.mesa !== false) {
      const sM = 4.4, xM = cx(sM) + hw(sM) - 1.6;
      zonas.mesa = { x: xM, z: -sM };
      await poner(E('yunque'), xM, -sM, { escala: 1.25, giro: -Math.PI / 2, colision: 0.9, carril: false });
    }
    await poner(E('barril'), cx(2.4) - hw(2.4) + 1.0, -2.4, { escala: 1.1, colision: 0.9, carril: false });
    const baul = cofre();
    baul.position.set(cx(4.6) - hw(4.6) + 1.3, 0, -4.6);
    baul.scale.setScalar(1.1);
    baul.rotation.y = Math.PI / 2;
    deco.add(baul);
    obstaculos.push({ x: baul.position.x, z: -4.6, r: 0.45 });
    ocupados.push({ x: baul.position.x, z: -4.6, r: 0.4 });
    zonas.inicio = { x: cx(3.2) - 0.6, z: -3.2 };
    if (cfg.salida) {
      // Luz del día que entra por la boca: por ahí se sale a la playa (E).
      zonas.salida = { x: cx(1.4), z: -1.4 };
      // Luz con forma de arco: blanca al centro, celeste hacia los bordes, transparente afuera.
      const lz = document.createElement('canvas'); lz.width = 64; lz.height = 96;
      const g = lz.getContext('2d'), img = g.createImageData(64, 96);
      for (let py = 0; py < 96; py++) for (let px = 0; px < 64; px++) {
        const dx = (px - 32) / 30, d = py > 52 ? Math.abs(dx) : Math.hypot(dx, (py - 52) / 50);
        const a = 1 - Math.min(1, Math.max(0, (d - 0.5) / 0.5)), k = (py * 64 + px) * 4, w = Math.min(1, (1 - d) * 1.6);
        img.data[k] = 200 + 55 * w; img.data[k + 1] = 222 + 33 * w; img.data[k + 2] = 255; img.data[k + 3] = 255 * a * a;
      }
      g.putImageData(img, 0, 0);
      const boca = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lz), transparent: true, depthWrite: false, fog: false }));
      boca.position.set(cx(0.3), 2.0, -0.3);
      boca.rotation.y = Math.PI;
      const luzDia = new THREE.PointLight(0xd6ecff, 34, 13, 1.4);
      luzDia.position.set(cx(1.0), 2.4, -1.0);
      escena.add(boca, luzDia);
    }
  }
  zonas.escalera = { x: xF, z: zF + 1.6 };

  // ---------- puntos para recursos (antes que el decorado, para que no queden tapados) ----------
  const puntosRecurso = [];
  for (const r of piso.recursos) {
    for (let q = 0, reintentos = 0; q < r.cantidad; q++) {
      // La flor es chica: cabe más cerca de lo demás (si no, en una sala con hongos y piedras a veces no queda lugar).
      const p = r.tipo === 'raiz' ? puntoJuntoPared(r.tramo, 0.0, 0.0, 2.2, 1.5, r.pasillo, true)
        : r.tipo === 'flor' ? (puntoJuntoPared(r.tramo, 0.7, 2.2, 1.4, 1.5, r.pasillo) || puntoJuntoPared(r.tramo, 0.6, 3.0, 0.9, 1.0, r.pasillo))
        : puntoJuntoPared(r.tramo, 0.9, 1.8, 2.2, 1.5, r.pasillo);
      if (!p) continue;
      const cercaFogata = r.tramo === 0 && zonas.fogata && Math.hypot(p.x - zonas.fogata.x, p.z - zonas.fogata.z) < 2.5;
      const cercaMesa = r.tramo === 0 && zonas.mesa && Math.hypot(p.x - zonas.mesa.x, p.z - zonas.mesa.z) < 2.0;
      if ((cercaFogata || cercaMesa) && reintentos++ < 20) { q--; continue; }
      ocupados.push({ x: p.x, z: p.z, r: 1.0 });
      puntosRecurso.push({ tipo: r.tipo, ...p, hw: hw(p.s), cx: cx(p.s) });
    }
  }

  // ---------- decorado ----------
  const d = piso.decorado || {};
  const tramosNoCamp = T.map((t, i) => i).filter((i) => T[i].tipo !== 'campamento');
  const tramoAzar = (lista = tramosNoCamp) => lista[Math.floor(rng() * lista.length)];
  for (let q = 0; q < (d.estalagmitas || 0); q++) {
    const p = puntoJuntoPared(q < 3 ? 0 : tramoAzar(), 0.5, 1.6, 1.2);
    if (p) await poner(E('estalagmitas'), p.x, p.z, { alto: lerp(1.2, 2.6, rng()), giro: rng() * 6.28, colision: 0.7, tinte: TINTE_ROCA, y: -0.06 });
  }
  for (let q = 0; q < (d.estalactitas || 0); q++) {
    const i = q < 2 ? 0 : tramoAzar();
    const [a, b] = rangos[i];
    const s = lerp(a + 1, b - 1, rng()), dx0 = (rng() * 2 - 1) * 0.65, dxr = apertura(s) > 0.1 ? -0.42 - Math.abs(dx0) * 0.4 : dx0, w = hw(s), H = alto(s);
    const frac = Math.abs(dxr), cc = Math.pow(frac, 1 / 0.6), techo = Math.pow(Math.sqrt(Math.max(0, 1 - cc * cc)), 0.85) * H;
    const largo = lerp(1.6, 2.8, rng());
    await poner(E('estalagmitas'), cx(s) + dxr * w, -s, { alto: largo, giro: rng() * 6.28, volcar: true, y: techo + 1.2, tinte: TINTE_ROCA });
    ocupados.pop();
  }
  const rocas = ['roca_musgo', 'rocas_volcanicas'];
  for (let q = 0; q < (d.rocas || 0); q++) {
    const p = puntoJuntoPared(q < 2 ? 0 : tramoAzar(), 0.4, 1.4, 1.2);
    if (p) await poner(E(rocas[q % 2]), p.x, p.z, { alto: lerp(0.5, 1.1, rng()), giro: rng() * 6.28, colision: 0.75, tinte: { color: piso.colores.roca, mezcla: 0.55 } });
  }
  const salas = T.map((t, i) => i).filter((i) => T[i].tipo === 'sala' || T[i].tipo === 'escalera');
  const lucesCristal = [], lucesPintadas = [];
  for (let q = 0; q < (d.cristales || 0); q++) {
    const p = puntoJuntoPared(salas[q % salas.length], 0.3, 0.9, 1.5);
    if (!p) continue;
    await poner(E('cristales'), p.x, p.z, { alto: lerp(0.9, 1.6, rng()), giro: rng() * 6.28, colision: 0.7, emisivo: { mallas: [''], color: '#2a7cff', intensidad: 0.9 } });
    if (vista && (apertura(p.s) > 0 || (mina && p.s < 36))) { lucesPintadas.push({ x: p.x - p.lado * 0.6, y: 1.2, z: p.z, color: new THREE.Color(0x58a8ff), fuerza: 1.6, alcance: 6 }); continue; }   // su lugar lo toman las antorchas
    const luz = new THREE.PointLight(0x58a8ff, 14, 11, 1.4);
    luz.position.set(p.x - p.lado * 0.6, 1.2, p.z);
    escena.add(luz); lucesCristal.push(luz);
  }
  // Cristales en la punta de cada muro de pasillos (con luz los de la entrada): desde el cruce se ven las tres bocas.
  for (const P of Object.values(pasillos)) {
    for (let k = 0; k < P.n - 1; k++) {
      for (const [s, conLuz] of [[P.s0 + 0.5, true], [P.s1 - 0.5, false]]) {
        const x = xMuro(s, P, k);
        await poner(E('cristales'), x, -s, { alto: 1.4, giro: rng() * 6.28, colision: 0.6, carril: false, emisivo: { mallas: [''], color: '#2a7cff', intensidad: 0.9 } });
        if (!conLuz) continue;
        const luz = new THREE.PointLight(0x58a8ff, 14, 11, 1.4);
        luz.position.set(x, 1.4, -s + 1.0);
        escena.add(luz); lucesCristal.push(luz);
      }
    }
  }
  for (let q = 0; q < (d.calaveras || 0); q++) {
    const p = puntoJuntoPared(salas[q % salas.length], 0.4, 1.0, 1.0);
    if (p) await poner(E('calaveras'), p.x, p.z, { escala: 1.4, giro: rng() * 6.28 });
  }

  // ---------- hallazgos: cofres y flechas de madera clavadas (datos/hallazgos.js) ----------
  // Después del decorado y con su propio azar: agregar uno no mueve nada de lo que ya estaba. El cofre no se atraviesa.
  // Las flechas van contra la pared (o la cara de un muro); `lado` dice hacia dónde queda.
  const puntosHallazgo = [];
  const azarH = azarConSemilla(piso.semilla + 31);
  for (const h of piso.hallazgos || []) {
    for (let q = 0; q < h.cantidad; q++) {
      const cofre = h.tipo === 'cofre';
      // Si no hay lugar holgado (las salas tienen mucho decorado contra la roca), se prueba más ajustado.
      const pas = h.pasillo ?? null;
      const p = cofre
        ? (puntoJuntoPared(h.tramo, 0.6, 0.8, 1.6, 1.5, pas, false, azarH) || puntoJuntoPared(h.tramo, 0.5, 1.0, 1.0, 1.0, pas, false, azarH) || puntoJuntoPared(h.tramo, 0.5, 1.4, 0.7, 0.8, pas, false, azarH))
        : (puntoJuntoPared(h.tramo, 0, 0, 1.2, 1.5, pas, false, azarH) || puntoJuntoPared(h.tramo, 0, 0, 0.7, 1.0, pas, false, azarH) || puntoJuntoPared(h.tramo, 0, 0, 0.3, 0.6, pas, false, azarH));   // en el túnel, entre raíces y estalagmitas
      if (!p) continue;
      if (h.lugar) Object.assign(p, { s: h.lugar.s, x: cx(h.lugar.s) + h.lugar.dx, z: -h.lugar.s, lado: h.lugar.lado, y: h.lugar.y });   // puesto a mano (sobre su repisa)
      ocupados.push({ x: p.x, z: p.z, r: cofre ? 0.8 : 0.5 });
      if (cofre) obstaculos.push({ x: p.x, z: p.z, r: p.y ? 1.05 : 0.5 });
      puntosHallazgo.push({ tipo: h.tipo, ...p, hw: hw(p.s), cx: cx(p.s) });
    }
  }

  // En un tramo con pasillos, dentro de uno (pasillo = su número; si no se dice, uno al azar), entre sus muros.
  function puntoParaCriatura(i, r = rng, pasillo = null) {
    const P = pasillos[i];
    let [a, b] = rangos[i];
    if (P) { a = P.s0; b = P.s1; }
    const k = P ? (pasillo ?? Math.floor(r() * P.n)) : null;
    for (let intento = 0; intento < 30; intento++) {
      const s = lerp(a + 1.5, b - 1.5, r());
      const x = P ? cx(s) + P.centros[k] + (r() * 2 - 1) * Math.max(0.3, P.lw / 2 - 1.0) : cx(s) + (r() * 2 - 1) * Math.max(0.3, hw(s) - 1.2);
      if (obstaculos.every((o) => Math.hypot(o.x - x, o.z + s) > o.r + 0.8)) return { x, z: -s, s, pasillo: k };
    }
    const s = (a + b) / 2;
    return { x: cx(s) + (P ? P.centros[k] : 0), z: -s, s, pasillo: k };
  }
  // En qué pasillo está x en s (null fuera de los muros).
  function pasilloEn(x, s) {
    const P = pasilloCerca(s);
    if (!P) return null;
    return P.offs.filter((_, k) => x > xMuro(s, P, k)).length;
  }

  // ---------- la cornisa, la gran caverna y las mallas de roca y suelo con la luz pintada ----------
  let caverna = null, antorchasCornisa = [];
  if (vista) {
    const tonos = tonosDe(vista.colores), azarC = azarConSemilla(vista.semilla + 1), acDeco = crearAcumulador(azarC);
    const c = decorarCornisa(acDeco, azarC, { datos: vista, tonos, cx, hw, L, apertura, libre, bordeTecho: (s) => puntoAnillo(s, 0), soloAbierto: !!mina });
    caverna = crearCaverna(escena, { ...vista, bordeAlto: (s) => acantilado(s, NC, false).x }, { cx, hw, fuegos: c.fuegos });
    lucesPintadas.push(...caverna.luces, ...c.luces); copas.push(...c.copas);
    antorchasCornisa = c.antorchas;
    const adorno = acDeco.malla('vivo', lucesPintadas); adorno.name = 'cornisa'; escena.add(adorno);
  }
  if (vista) {
    const lz = vista.luz, tono = (v, k) => new THREE.Color(v[0] * k, v[1] * k, v[2] * k);
    const risco = acRisco.malla('vivo', lucesPintadas, { arriba: tono(lz.arriba, 0.55), abajo: tono(lz.abajo, 0.6), clave: tono(lz.clave, 0.6), dir: new THREE.Vector3(0.7, 0.5, 0.5).normalize() });
    risco.name = 'risco'; escena.add(risco);
  }
  let roca;
  if (mina) {
    const sitios = sitiosTeas(rangos, pasillos, hw), calor = new THREE.Color(piso.mina.fuego);
    const fijos = [...puntosRecurso, ...puntosHallazgo.map((p) => ({ ...p, r: 1 })), ...obstaculos, { ...zonas.escalera, r: 1.6 }, ...(zonas.salida ? [{ ...zonas.salida, r: 1.8 }] : [])];
    mina.vestir({ filas: anillos, L, rangos, obstaculos, fijos, sitios: sitios.filter((q) => !q.centro || Math.abs(q.centro) > 5) });
    for (const q of sitios) { const P = pasilloCerca(q.s); lucesPintadas.push({ x: cx(q.s) + q.centro + q.lado * (P ? P.lw / 2 - 0.5 : hw(q.s) - 0.3), y: 2.4, z: -q.s, color: calor, fuerza: 1.5, alcance: 5.5 }); }
    copas.push(...mina.postes);
    for (const q of mina.teas) lucesPintadas.push({ x: q.x, y: q.y + 0.4, z: q.z + 0.2, color: calor, fuerza: 2.2, alcance: 6.5 });
    roca = mina.mallas(escena, lucesPintadas).roca;
  } else {
    roca = acRoca.malla('vivo', lucesPintadas);
    const suelo = acSuelo.malla('vivo', lucesPintadas);
    suavizar(roca.geometry);
    roca.material = materialVivo({ flatShading: false, ...superficie(roca.geometry, 'roca', 3.8, 'tunel') });
    suavizar(suelo.geometry);
    suelo.material = materialVivo({ flatShading: false, roughness: 1, ...superficie(suelo.geometry, 'roca', 2.6) });
    roca.name = 'roca'; suelo.name = 'suelo';
    escena.add(roca, suelo);
  }
  const ambiente = ambienteCueva(escena, roca, rangos, pasillos, cx, hw, {
    apertura, antorchas: antorchasCornisa, luzAntorcha: vista?.luzAntorcha, copas: copas.filter((h) => !h.poste), teasMarco: mina?.teas,
  });

  return {
    apertura, caverna,
    L, rangos, tramos: T, cx, hw, alto, tramoEn, obstaculos, zonas, puntosRecurso, puntosHallazgo, lucesCristal,
    limitarPos, limitarCamara, puntoParaCriatura, pasillos, murosEn, pasilloEn, centroCarril, mina, teas: ambiente.teas,
    apoyo: (p) => mina?.apoyo(p) ?? 0,   // las piedras para cruzar el arroyo
    actualizar(t, dt, pos) {
      ambiente(t, dt, pos);
      zonas.animarFuego?.(t, dt);
      caverna?.actualizar(t);
      mina?.actualizar(t, dt, pos);
      lucesCristal.forEach((l, k) => { l.intensity = 13 + Math.sin(t * 1.3 + k * 2) * 2.5; });
    },
  };
}
