// El protagonista: un modelo de pocos polígonos hecho en código sobre el esqueleto de personaje_modular.js.
// - Se modela una sola vez, en la pose de reposo del hombre (brazos abiertos, mirando a +Z, en metros). Para la mujer, los
//   puntos se corren a las medidas de su esqueleto (deformar) y el resto es igual.
// - Los pesos de cada punto se copian del cuerpo del pack (el más cercano): dobla igual que los demás personajes. Lo rígido
//   (hombreras, mochila, farol, cabeza) dice su hueso a mano.
// - Todo el cuerpo sale en UNA malla con color por triángulo; la cara va aparte, con una textura pintada con 8 expresiones.
// - La capa y el farol tienen huesos propios que se mecen al andar (animarExtras).
// Las listas de lo que se puede elegir están en datos/protagonista.js.
import * as THREE from 'three';
import { azarConSemilla, lerp, limitar, suave } from './util.js';
import { COLORES_PELO, colorPiel, colorOjos } from '../datos/apariencia.js';
import { TUNICAS, PANOS, CUEROS, METALES, PIEZAS_P } from '../datos/protagonista.js';

// Zonas de color. Cada triángulo lleva una; el color sale de lo elegido.
const Z = { piel: 0, pelo: 1, tela: 2, ribete: 3, pano: 4, cuero: 5, oscuro: 6, metal: 7, hebilla: 8, saco: 9, pantalon: 10, vidrio: 11, suela: 12, bolso: 13 };

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const MENTON = 1.484;          // altura del mentón en la pose de reposo del hombre
const CARA_M = 0.32;         // metros de cara que cubre un cuadro de la textura
export const HUESOS_EXTRA = {   // nombre → [padre, posición de reposo]
  capa_1: ['pelvis', [0, 0.955, -0.115]], capa_2: ['capa_1', [0, 0.79, -0.15]], capa_3: ['capa_2', [0, 0.62, -0.18]],
  farol: ['spine_03', [0.2, 1.135, -0.2]],
};
const FAROL_CINTO = [0.215, 0.985, -0.115];   // sin mochila cuelga del cinturón

// ---------- taller: puntos con peso y triángulos con zona ----------
// Un punto es { x, y, z, w }: w = [[hueso, peso]…] o null (se copia del cuerpo).
class Taller {
  constructor(semilla) { this.rng = azarConSemilla(semilla); this.p = []; this.t = []; }
  punto(x, y, z, w = null) { this.p.push({ x, y, z, w }); return this.p.length - 1; }
  tri(a, b, c, zona, tono = 1, varia = 0.09) { this.t.push([a, b, c, zona, tono * (1 - varia / 2 + this.rng() * varia)]); }
  cuad(a, b, c, d, zona, tono = 1, varia = 0.09) { const k = 1 - varia / 2 + this.rng() * varia; this.tri(a, b, c, zona, tono * k, 0.03); this.tri(a, c, d, zona, tono * k, 0.03); }
  // Aro de n puntos alrededor de c, en el plano (u, v). e < 1 = más cuadrado.
  aro(c, u, v, ru, rv, n, { e = 1, fase = 0, w = null, f = null, desde = 0, hasta = Math.PI * 2, abierto = false } = {}) {
    const r = [];
    for (let j = 0; j < n; j++) {
      const a = desde + fase + ((hasta - desde) * j) / (abierto ? n - 1 : n), cc = Math.cos(a), ss = Math.sin(a);
      const cu = Math.sign(cc) * Math.abs(cc) ** e * ru, cv = Math.sign(ss) * Math.abs(ss) ** e * rv, k = f ? f(a, j) : 1;
      r.push(this.punto(c[0] + (u[0] * cu + v[0] * cv) * k, c[1] + (u[1] * cu + v[1] * cv) * k, c[2] + (u[2] * cu + v[2] * cv) * k, w));
    }
    return r;
  }
  // Une aros seguidos. zona y tono: valor o función (aro k, lado j).
  coser(aros, zona, tono = 1, { cerrado = true, tapaIni = false, tapaFin = false, varia = 0.09 } = {}) {
    const val = (q, k, j) => (typeof q === 'function' ? q(k, j) : q);
    for (let k = 0; k < aros.length - 1; k++) {
      const A = aros[k], B = aros[k + 1], n = A.length;
      for (let j = 0; j < (cerrado ? n : n - 1); j++) { const j2 = (j + 1) % n, z = val(zona, k, j); if (z == null) continue; this.cuad(A[j], B[j], B[j2], A[j2], z, val(tono, k, j), varia); }
    }
    if (tapaIni) this.tapa(aros[0], val(zona, 0, 0), val(tono, 0, 0));
    if (tapaFin) this.tapa(aros[aros.length - 1], val(zona, aros.length - 2, 0), val(tono, aros.length - 2, 0));
  }
  tapa(aro, zona, tono = 1, sube = [0, 0, 0]) {
    const c = [0, 0, 0]; for (const i of aro) { c[0] += this.p[i].x; c[1] += this.p[i].y; c[2] += this.p[i].z; }
    const m = this.punto(c[0] / aro.length + sube[0], c[1] / aro.length + sube[1], c[2] / aro.length + sube[2], this.p[aro[0]].w);
    aro.forEach((i, j) => this.tri(i, aro[(j + 1) % aro.length], m, zona, tono));
  }
  // Caja redondeada (bolsitos, hebillas): c = centro, medidas = medio ancho/alto/fondo, ejes opcionales.
  bulto(c, [a, b, d], zona, { w, tono = 1, e = 0.5, n = 8, ejes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], infla = 1.0 } = {}) {
    const [u, v, k] = ejes, en = (h) => [c[0] + v[0] * h, c[1] + v[1] * h, c[2] + v[2] * h];
    const aros = [[-1, 0.82], [-0.7, 1], [0.7, 1 * infla], [1, 0.82 * infla]].map(([h, r]) => this.aro(en(h * b), u, k, a * r, d * r, n, { e, w, fase: Math.PI / n }));
    this.coser(aros, zona, (q) => tono * (q === 0 ? 0.8 : q === 2 ? 1.12 : 1), { tapaIni: true, tapaFin: true });
  }
  // Tubo por una lista de puntos [x, y, z, radio, w?]; el corte queda perpendicular al camino.
  tubo(camino, n, zona, { tono = 1, aplasta = 1, arriba = [0, 1, 0], tapas = true, e = 1, fase = 0 } = {}) {
    const P = camino.map((q) => V3(q[0], q[1], q[2])), up = V3(...arriba);
    const aros = P.map((p, i) => {
      const d = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
      const u = V3().crossVectors(d, up).normalize(), v = V3().crossVectors(u, d).normalize();
      return this.aro([p.x, p.y, p.z], u.toArray(), v.toArray(), camino[i][3], camino[i][3] * aplasta, n, { w: camino[i][4] || null, e, fase });
    });
    this.coser(aros, zona, tono, { tapaIni: tapas, tapaFin: tapas });
    return aros;
  }
}

// ---------- medidas ----------
// Silueta del torso (y, medio ancho, frente, espalda) de la túnica.
const TORSO = [[0.9, 0.15, 0.108, -0.115], [0.985, 0.138, 0.098, -0.108], [1.06, 0.133, 0.094, -0.104], [1.15, 0.146, 0.1, -0.118], [1.24, 0.166, 0.108, -0.134], [1.32, 0.174, 0.104, -0.142], [1.385, 0.158, 0.082, -0.138], [1.435, 0.115, 0.05, -0.122], [1.475, 0.075, 0.03, -0.095]];
function torsoEn(y) {
  let i = 0; while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++;
  const a = TORSO[i], b = TORSO[i + 1], k = limitar((y - a[0]) / (b[0] - a[0]), 0, 1);
  return a.map((q, j) => lerp(q, b[j], k));
}
// z de la superficie del torso en (x, y), por delante o por detrás.
function pielTorso(x, y, delante = true) {
  const [, w, zf, zb] = torsoEn(y), zc = (zf + zb) / 2, d = (zf - zb) / 2, k = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** 2.3)) ** 0.85;
  return zc + (delante ? 1 : -1) * d * k;
}

// ---------- piezas ----------
const PIEZA = {};
const LADOS = [[1, 'l'], [-1, 'r']];

PIEZA.base = (T) => {
  // Túnica.
  const n = 16;
  const aros = TORSO.map(([y, w, zf, zb]) => T.aro([0, y, (zf + zb) / 2], [1, 0, 0], [0, 0, 1], w, (zf - zb) / 2, n, { e: 0.86, fase: Math.PI / n }));
  T.coser(aros, (k, j) => (j === 3 || j === 4 ? Z.tela : (j === 2 || j === 5) && k > 0 ? Z.tela : Z.tela), (k, j) => (j === 3 ? 1.22 : j === 4 ? 1.1 : j >= 8 && j <= 15 ? 0.82 : 0.96) * (0.9 + k * 0.03));
  // Costura del medio y broches.
  for (let k = 0; k < 5; k++) {
    const y0 = 1.05 + k * 0.07, y1 = y0 + 0.07, q = (x, y) => T.punto(x, y, pielTorso(x, y) + 0.006);
    T.cuad(q(-0.011, y0), q(-0.011, y1), q(0.011, y1), q(0.011, y0), Z.ribete, 0.8);
  }
  // Correa cruzada: del hombro derecho a la cadera izquierda.
  { const f = []; for (let k = 0; k <= 9; k++) { const u = k / 9, y = lerp(1.44, 1.0, u), x = lerp(-0.1, 0.118, u), q = (dx, dy, dz) => T.punto(x + dx, y + dy, pielTorso(x + dx, y + dy) + dz); f.push([q(-0.016, -0.012, 0.004), q(-0.013, -0.01, 0.014), q(0.013, 0.01, 0.014), q(0.016, 0.012, 0.004)]); }
    T.coser(f, Z.cuero, (k, j) => (j === 1 ? 1.05 : 0.8), { cerrado: false }); }
  T.bulto([-0.012, 1.262, pielTorso(-0.012, 1.262) + 0.014], [0.019, 0.016, 0.006], Z.hebilla, { ejes: [[0.45, -0.89, 0], [0.89, 0.45, 0], [0, 0, 1]], n: 6 });
  // Cuello de piel.
  T.coser([1.4, 1.45, 1.5, 1.54].map((y, k) => T.aro([0, y, lerp(-0.045, -0.022, k / 3)], [1, 0, 0], [0, 0, 1], 0.054, 0.056, 8, { w: [['neck_01', 0.4 + k * 0.2], [k < 2 ? 'spine_03' : 'Head', 0.6 - k * 0.2]] })), Z.piel, 0.72);
  for (const [s, l] of LADOS) {
    const X = [0, 0, 1], Y = [0, 1, 0];
    // Manga corta con ribete.
    T.coser([[0.135, 0.07, 0.082], [0.175, 0.078, 0.082], [0.225, 0.071, 0.074], [0.27, 0.068, 0.07], [0.274, 0.074, 0.076], [0.3, 0.074, 0.076], [0.3, 0.052, 0.054]].map(([x, ry, rz], k) => T.aro([s * x, 1.37 - (k < 2 ? 0.005 : 0), -0.055], X, Y, rz, ry, 9, { fase: 0.2 })),
      (k) => (k >= 3 ? Z.ribete : Z.tela), (k) => (k === 5 ? 0.5 : k >= 3 ? 0.95 : 0.98));
    // Brazo a la vista.
    T.coser([[0.27, 0.047], [0.33, 0.051], [0.39, 0.046], [0.445, 0.041], [0.5, 0.045], [0.56, 0.042], [0.64, 0.034], [0.71, 0.029]].map(([x, r], k) => T.aro([s * x, 1.366, -0.058 - (k > 2 && k < 6 ? 0.006 : 0) + (k > 5 ? 0.014 : 0)], X, Y, r * 1.02, r, 8)), Z.piel, (k, j) => (j >= 4 ? 0.86 : 1));
    // Pierna del pantalón, con pliegues.
    T.coser([[0.955, 0.076, 0.1, 0], [0.86, 0.085, 0.102, 0.002], [0.75, 0.078, 0.09, -0.002], [0.64, 0.071, 0.079, -0.01], [0.55, 0.067, 0.071, -0.02], [0.48, 0.066, 0.066, -0.024], [0.41, 0.064, 0.066, -0.034], [0.3, 0.056, 0.058, -0.05]]
      .map(([y, rx, rz, z], k) => T.aro([s * (k < 2 ? 0.074 : 0.081), y, z], [1, 0, 0], X, rx, rz, 10, { f: (a, j) => 1 + (k > 1 && k < 7 ? ((j + k) % 2 ? 0.035 : -0.03) : 0) })), Z.pantalon, (k) => 1.12 - k * 0.02);
    // Bota: caña con vuelta, correa con hebilla, pie y suela.
    const caña = [[0.375, 0.074, 0.076, -0.046], [0.335, 0.077, 0.079, -0.048], [0.33, 0.066, 0.069, -0.049], [0.24, 0.06, 0.066, -0.056], [0.16, 0.056, 0.063, -0.058], [0.095, 0.056, 0.066, -0.054]];
    T.coser([T.aro([s * 0.083, 0.372, -0.046], [1, 0, 0], X, 0.06, 0.062, 10), ...caña.map(([y, rx, rz, z]) => T.aro([s * 0.085, y, z], [1, 0, 0], X, rx, rz, 10))], Z.cuero, (k) => (k === 0 ? 0.6 : k < 3 ? 1.18 : 0.92 + (k % 2) * 0.05));
    const pie = [[-0.128, 0.026, 0.055], [-0.11, 0.044, 0.1], [-0.05, 0.053, 0.135], [0.0, 0.055, 0.118], [0.045, 0.058, 0.085], [0.09, 0.059, 0.07], [0.125, 0.049, 0.058], [0.15, 0.026, 0.038]];
    const suelo = (z) => lerp(-0.04, -0.014, limitar((z + 0.11) / 0.24, 0, 1));
    const pesoPie = (z) => { const b = suave(limitar((z - 0.03) / 0.06, 0, 1)); return b <= 0 ? [[`foot_${l}`, 1]] : b >= 1 ? [[`ball_${l}`, 1]] : [[`foot_${l}`, 1 - b], [`ball_${l}`, b]]; };
    const corte = (ancho, y0, alto, z, w) => [[-1, 0], [-1, 0.45], [-0.62, 0.86], [0, 1], [0.62, 0.86], [1, 0.45], [1, 0]].map(([a, b]) => T.punto(s * 0.089 + a * ancho, y0 + b * alto, z, w));
    const arosPie = pie.map(([z, w, h]) => corte(w, suelo(z) + 0.02, h - suelo(z) - 0.02 - 0.012, z, pesoPie(z)));
    T.coser(arosPie, Z.cuero, (k) => (k >= 5 ? 1.22 : k === 4 ? 0.84 : 1), { cerrado: false });
    T.tapa(arosPie[0], Z.cuero, 0.9); T.tapa(arosPie[7], Z.cuero, 1.15);
    const arosSuela = pie.map(([z, w]) => { const k = w + 0.006, q = pesoPie(z), y = suelo(z), zz = z + (z < -0.1 ? -0.006 : z > 0.13 ? 0.008 : 0); return [T.punto(s * 0.089 - k, y + 0.024, zz, q), T.punto(s * 0.089 + k, y + 0.024, zz, q), T.punto(s * 0.089 + k, y, zz, q), T.punto(s * 0.089 - k, y, zz, q)]; });
    T.coser(arosSuela, Z.suela, (k, j) => (j === 0 ? 0.8 : 1), { tapaIni: true, tapaFin: true });
    const wT = [[`foot_${l}`, 0.7], [`calf_${l}`, 0.3]];
    T.coser([[0.115, 0.062, 0.071], [0.118, 0.066, 0.075], [0.145, 0.066, 0.074], [0.148, 0.06, 0.068]].map(([y, a, b]) => T.aro([s * 0.085, y, -0.053], [1, 0, 0], X, a, b, 10, { w: wT })), Z.oscuro, 1.15);
    T.bulto([s * 0.138, 0.131, -0.022], [0.012, 0.018, 0.018], Z.hebilla, { w: wT, n: 6, ejes: [[0.8, 0, 0.6 * s], [0, 1, 0], [-0.6 * s, 0, 0.8]].map((q) => q) });
  }
  // Cadera del pantalón (se ve por la abertura de la túnica).
  T.coser([[0.97, 0.138, 0.098], [0.9, 0.146, 0.104], [0.84, 0.12, 0.092], [0.8, 0.05, 0.06]].map(([y, w, d]) => T.aro([0, y, -0.004], [1, 0, 0], [0, 0, 1], w, d, 12)), Z.pantalon, 0.9);
  // Faldón de la túnica: seis paños con ribete, abiertos al frente y a los costados.
  const paño = (a0, a1, largo, cae) => {
    const cols = 4, filas = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, f = [];
      for (let c = 0; c <= cols; c++) {
        const a = lerp(a0, a1, c / cols), y = lerp(0.965, largo, u) - (k === 4 ? cae[c] : 0), rx = lerp(0.149, 0.196, u ** 0.9), rz = lerp(0.112, 0.158, u ** 0.9), x = Math.sin(a) * rx, z = Math.cos(a) * rz - 0.006;
        const m = 0.78 * suave(limitar(u * 1.15, 0, 1)), l = suave(limitar(x / 0.09 * 0.5 + 0.5, 0, 1));
        f.push(T.punto(x, y, z, [['pelvis', 1 - m], ['thigh_l', m * l], ['thigh_r', m * (1 - l)]]));
      }
      filas.push(f);
    }
    // ribete: última fila y las orillas (tira aparte, un poco por fuera)
    T.coser(filas, (k, c) => (k === 3 ? Z.ribete : Z.tela), (k, c) => (k === 3 ? 0.92 : (c === 0 || c === 3 ? 0.88 : 1.02) * (1 - k * 0.03)), { cerrado: false });
    for (const c of [0, cols]) for (let k = 0; k < 4; k++) {
      const s = c ? -1 : 1, q = (f, d) => { const p = T.p[filas[f][c]], a = lerp(a0, a1, c / cols) + s * Math.sign(a1 - a0) * d, r = Math.hypot(p.x, p.z + 0.006); void r; const rx = lerp(0.149, 0.196, (f / 4) ** 0.9) + 0.004, rz = lerp(0.112, 0.158, (f / 4) ** 0.9) + 0.004; return T.punto(Math.sin(a) * rx, p.y, Math.cos(a) * rz - 0.006, p.w); };
      T.cuad(q(k, 0), q(k + 1, 0), q(k + 1, 0.11), q(k, 0.11), Z.ribete, 0.95);
    }
  };
  const g = Math.PI / 180;
  for (const s of [1, -1]) {
    paño(s * 7 * g, s * 62 * g, 0.665, s > 0 ? [-0.02, 0, 0.012, 0.02, 0.012] : [-0.02, 0, 0.012, 0.02, 0.012]);
    paño(s * 66 * g, s * 118 * g, 0.69, [0.012, 0.018, 0.012, 0.004, -0.004]);
    paño(s * 122 * g, s * 178 * g, 0.675, [0, 0.01, 0.016, 0.01, 0]);
  }
  // Cinturón, hebilla, bolsitos y cuchillo.
  const wC = [['pelvis', 0.75], ['spine_01', 0.25]];
  T.coser([[0.945, 0.15, 0.112], [0.95, 0.159, 0.121], [0.99, 0.154, 0.116], [0.995, 0.143, 0.105]].map(([y, w, d]) => T.aro([0, y, -0.005], [1, 0, 0], [0, 0, 1], w, d, 16, { e: 0.9, fase: Math.PI / 16, w: wC })), Z.cuero, (k) => (k === 1 ? 1 : 0.75));
  { const z = 0.121, q = (x, y, dz) => T.punto(x, y, z + dz, wC), a = 0.03, b = 0.027, i = 0.018, h = 0.015, cy = 0.969;
    const fuera = [[-a, -b], [a, -b], [a, b], [-a, b]], dentro = [[-i, -h], [i, -h], [i, h], [-i, h]];
    const F0 = fuera.map(([x, y]) => q(x, cy + y, -0.006)), F1 = fuera.map(([x, y]) => q(x * 0.94, cy + y * 0.94, 0.01)), D1 = dentro.map(([x, y]) => q(x, cy + y, 0.01)), D0 = dentro.map(([x, y]) => q(x, cy + y, -0.002));
    T.coser([F0, F1, D1, D0], Z.hebilla, (k, j) => (k === 1 ? [0.9, 0.95, 1.2, 1.1][j] : 0.75), { varia: 0.03 }); T.bulto([0.004, cy, z + 0.009], [0.013, 0.004, 0.003], Z.hebilla, { w: wC, n: 6 }); }
  const bolsito = (ang, y, [a, b, d]) => { const x = Math.sin(ang), z = Math.cos(ang), c = [x * (0.162 + d * 0.6), y, z * (0.122 + d * 0.6) - 0.005], ej = [[z, 0, -x], [0, 1, 0], [x, 0, z]];
    T.bulto(c, [a, b, d], Z.cuero, { w: wC, ejes: ej, tono: 0.9 }); T.bulto([c[0] + x * d * 0.35, y + b * 0.42, c[2] + z * d * 0.35], [a * 1.08, b * 0.6, d * 0.85], Z.oscuro, { w: wC, ejes: ej, tono: 1.25 }); T.bulto([c[0] + x * d * 1.25, y + b * 0.02, c[2] + z * d * 1.25], [0.007, 0.007, 0.004], Z.hebilla, { w: wC, ejes: ej, n: 6 }); };
  bolsito(-78 * g, 0.935, [0.036, 0.038, 0.022]); bolsito(-122 * g, 0.94, [0.03, 0.032, 0.02]); bolsito(100 * g, 0.935, [0.034, 0.038, 0.022]);
  { const w = [['pelvis', 0.8], ['thigh_l', 0.2]];   // cuchillo en su vaina
    T.tubo([[0.095, 0.99, 0.125, 0.017, w], [0.118, 0.93, 0.124, 0.016, w], [0.143, 0.86, 0.115, 0.012, w], [0.152, 0.835, 0.112, 0.004, w]], 6, Z.oscuro, { tono: 1.1, aplasta: 0.55 });
    T.tubo([[0.098, 0.983, 0.127, 0.02, w], [0.093, 0.996, 0.127, 0.02, w]], 6, Z.hebilla, { aplasta: 0.7 });
    T.tubo([[0.092, 0.998, 0.127, 0.01, w], [0.077, 1.04, 0.127, 0.011, w]], 6, Z.cuero, { tono: 1.25 }); T.tubo([[0.077, 1.04, 0.127, 0.014, w], [0.073, 1.052, 0.127, 0.009, w]], 6, Z.hebilla); }
};

PIEZA.manos = (T, zona) => {   // con guantes (zona cuero oscuro) o a mano limpia (piel)
  const guante = zona !== Z.piel;
  const D = { index: [0.01, 1.374, [0.8, 0.843, 0.863, 0.887]], middle: [-0.017, 1.373, [0.802, 0.846, 0.873, 0.896]], ring: [-0.042, 1.372, [0.804, 0.848, 0.871, 0.89]], pinky: [-0.064, 1.363, [0.801, 0.84, 0.857, 0.874]] };
  const g = guante ? 1.18 : 1;
  for (const [s, l] of LADOS) {
    const X = [0, 0, 1], Y = [0, 1, 0], mano = [[`hand_${l}`, 1]];
    T.coser([[0.685, 0.03, 0.03, -0.038], [0.715, 0.034, 0.026, -0.034], [0.75, 0.043, 0.023, -0.029], [0.785, 0.047, 0.021, -0.027], [0.81, 0.045, 0.017, -0.027]].map(([x, rz, ry, z], k) => T.aro([s * x, 1.37, z], X, Y, rz * g, ry * g, 8, { e: 0.8, w: k ? mano : [[`hand_${l}`, 0.6], [`lowerarm_${l}`, 0.4]] })), zona, (k, j) => (j < 4 ? 1.05 : 0.85), { tapaFin: true });
    for (const [d, [z, y, xs]] of Object.entries(D)) {
      const r = (d === 'pinky' ? 0.0098 : 0.0115) * g, h = (k) => `${d}_0${k}_${l}`;
      T.tubo([[s * (xs[0] - 0.012), y, z, r * 1.05, mano], [s * xs[0], y, z, r * 1.08, [[`hand_${l}`, 0.4], [h(1), 0.6]]], [s * (xs[1] - 0.004), y, z, r, [[h(1), 0.6], [h(2), 0.4]]], [s * xs[2], y, z, r * 0.94, [[h(2), 0.5], [h(3), 0.5]]], [s * (xs[3] + 0.008), y - 0.002, z, r * 0.66, [[h(3), 1]]]], 5, zona, { tono: 1.02, fase: 0.3 });
    }
    const p = [[0.715, 1.356, -0.008], [0.756, 1.331, 0.013], [0.788, 1.312, 0.028], [0.814, 1.298, 0.041]], t = (k) => `thumb_0${k}_${l}`;
    T.tubo([[s * p[0][0], p[0][1], p[0][2], 0.018 * g, mano], [s * p[1][0], p[1][1], p[1][2], 0.015 * g, [[t(1), 0.6], [t(2), 0.4]]], [s * p[2][0], p[2][1], p[2][2], 0.013 * g, [[t(2), 0.5], [t(3), 0.5]]], [s * p[3][0], p[3][1], p[3][2], 0.008 * g, [[t(3), 1]]]], 5, zona, { tono: 0.95 });
    if (guante) {
      T.coser([[0.668, 0.04, 0.042], [0.672, 0.046, 0.048], [0.7, 0.043, 0.041], [0.704, 0.036, 0.034]].map(([x, ry, rz]) => T.aro([s * x, 1.369, -0.037], X, Y, rz, ry, 8, { w: [[`hand_${l}`, 0.45], [`lowerarm_${l}`, 0.55]] })), Z.cuero, 1.05);
      T.bulto([s * 0.765, 1.397, -0.026], [0.022, 0.004, 0.033], Z.cuero, { w: mano, tono: 1.05, e: 0.6 });   // refuerzo del dorso
    }
  }
};

PIEZA.brazales = (T) => {
  for (const [s, l] of LADOS) {
    const X = [0, 0, 1], Y = [0, 1, 0], w = [[`lowerarm_${l}`, 1]], eje = (x) => [s * x, 1.367, lerp(-0.066, -0.042, limitar((x - 0.47) / 0.22, 0, 1))];
    T.coser([[0.484, 0.046], [0.478, 0.06], [0.505, 0.061], [0.51, 0.053], [0.57, 0.053], [0.63, 0.047], [0.665, 0.046], [0.668, 0.053], [0.686, 0.052], [0.686, 0.036]].map(([x, r]) => T.aro(eje(x), X, Y, r * 1.02, r, 9, { w, fase: 0.17 })),
      (k) => (k === 1 || k === 0 || k >= 6 ? Z.oscuro : Z.cuero), (k) => (k === 1 ? 1.35 : k === 4 ? 0.9 : k >= 6 ? 1.35 : 1.05));
    // placa de metal por encima, en dos escamas
    for (const [x0, x1, r0, r1] of [[0.515, 0.585, 0.058, 0.061], [0.575, 0.655, 0.055, 0.056]]) {
      const filas = [x0, (x0 + x1) / 2, x1].map((x, k) => T.aro(eje(x), X, Y, lerp(r0, r1, k / 2) + 0.003, lerp(r0, r1, k / 2) + 0.003, 5, { w, desde: 0.45, hasta: Math.PI - 0.45, abierto: true, f: (a, j) => (j === 2 ? 1.08 : 1) }));
      T.coser(filas, Z.cuero, (k, j) => (j < 2 ? 1.28 : 1.08), { cerrado: false });
    }
  }
};

PIEZA.hombreras = (T) => {
  for (const [s, l] of LADOS) {
    const X = [0, 0, 1], Y = [0, 1, 0];
    // Tres placas montadas: la de arriba tapa el hombro; las otras bajan por el brazo.
    for (const [x0, x1, r0, r1, b, w] of [
      [0.178, 0.246, 0.082, 0.092, 0.42, [[`upperarm_${l}`, 0.9], [`clavicle_${l}`, 0.1]]],
      [0.098, 0.2, 0.07, 0.102, 0.2, [[`upperarm_${l}`, 0.6], [`clavicle_${l}`, 0.4]]],
    ]) {
      const aro = (x, r, caida = 0) => T.aro([s * x, 1.372 + caida, -0.055], X, Y, r * 1.05, r, 7, { w, desde: b - 0.25, hasta: Math.PI - b + 0.25, abierto: true, f: (a, j) => (j === 3 ? 1.05 : 1) });
      const A = aro(x0, r0), B = aro((x0 + x1) / 2, lerp(r0, r1, 0.62)), C = aro(x1, r1), D = aro(x1 + 0.004, r1 - 0.012), E = aro(x1 - 0.014, r1 + 0.003), F = aro(x1 + 0.002, r1 + 0.004);
      T.coser([A, B, C, D], Z.metal, (k, j) => (k === 2 ? 0.55 : (j === 2 || j === 3 ? 1.12 : 0.92) * (k ? 1.04 : 0.96)), { cerrado: false });
      T.coser([E, F], Z.metal, 1.35, { cerrado: false });
    }
  }
};

PIEZA.rodilleras = (T) => {
  for (const [s, l] of LADOS) {
    const w = [[`calf_${l}`, 1]], c = s * 0.083;
    const placa = (filas, zona, tono) => T.coser(filas.map(([y, r, z, abre]) => T.aro([c, y, z], [1, 0, 0], [0, 0, 1], r, r, 7, { w, desde: Math.PI / 2 - abre, hasta: Math.PI / 2 + abre, abierto: true, f: (a, j) => (j === 3 ? 1.09 : j === 2 || j === 4 ? 1.03 : 1) })), zona, tono, { cerrado: false });
    const claro = (k, j) => (j === 2 || j === 3 ? 1.12 : 0.88);
    placa([[0.405, 0.077, -0.036, 1.2], [0.365, 0.08, -0.04, 1.25], [0.335, 0.08, -0.043, 1.0], [0.31, 0.076, -0.046, 0.55]], Z.metal, (k, j) => claro(k, j) * 0.86);
    placa([[0.545, 0.07, -0.012, 0.75], [0.52, 0.079, -0.016, 1.15], [0.46, 0.083, -0.022, 1.3], [0.405, 0.083, -0.03, 1.15], [0.4, 0.072, -0.03, 1.15]], Z.metal, (k, j) => (k === 3 ? 0.5 : claro(k, j) * (k === 0 ? 1.2 : 1)));
    T.coser([[0.425, 0.073], [0.43, 0.077], [0.45, 0.077], [0.455, 0.073]].map(([y, r]) => T.aro([c, y, -0.03], [1, 0, 0], [0, 0, 1], r, r, 9, { w })), Z.oscuro, 1);
  }
};

PIEZA.bufanda = (T) => {
  const n = 14, rng = T.rng;
  const vuelta = (y, rx, rz, z0, grueso, frente, w, giro) => {
    const aros = [], fr = Array.from({ length: n }, () => 0.86 + rng() * 0.3);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + giro, f = Math.sin(a) * 0.5 + 0.5, dir = [Math.cos(a), 0, Math.sin(a)], g = grueso * fr[j] * (1 + f * 0.22);
      aros.push(T.aro([dir[0] * rx, y - frente * f ** 2 + Math.sin(a * 3 + giro) * 0.004, z0 + dir[2] * rz], dir, [0, 1, 0], g * 0.95, g * 1.12, 6, { w, fase: 0.4 + a * 0.35 }));
    }
    aros.push(aros[0]);
    T.coser(aros, Z.pano, (k, j) => [1.15, 1.2, 0.98, 0.78, 0.72, 0.95][j] * (k % 2 ? 1.04 : 0.95), { varia: 0.14 });
  };
  vuelta(1.436, 0.14, 0.122, -0.03, 0.041, 0.04, [['spine_03', 0.75], ['neck_01', 0.25]], 0.1);
  vuelta(1.484, 0.12, 0.11, -0.026, 0.033, 0.05, [['spine_03', 0.3], ['neck_01', 0.7]], 0.5);
  // El pliegue que cae en punta sobre el pecho.
  const w = [['spine_03', 1]], filas = [[1.44, 0.12, 0.115], [1.4, 0.104, 0.136], [1.355, 0.064, 0.137], [1.315, 0.02, 0.127]].map(([y, a, z], k) => [-1, -0.5, 0, 0.5, 1].map((u) => T.punto(u * a, y + Math.abs(u) * 0.012, z - u * u * (0.035 + k * 0.004) + (u === 0 ? 0.008 : 0), w)));
  T.coser(filas, Z.pano, (k, j) => [0.86, 1.1, 1.0, 0.8][j] * (1.04 - k * 0.04), { cerrado: false, varia: 0.14 });
};

PIEZA.capa = (T) => {
  // Cuelga del cinturón por atrás y termina en puntas. Cada fila pesa en su hueso (capa_1…3).
  const cols = 10, filas = [], ys = [0.975, 0.92, 0.85, 0.775, 0.7, 0.625, 0.545], picos = [-0.055, 0.02, 0.06, -0.01, -0.06, 0.05, -0.04, 0.0, 0.065, 0.02, -0.05];
  ys.forEach((y, k) => {
    const u = k / (ys.length - 1), f = [], b = limitar((0.955 - y) / 0.17, 0, 2.4), i = Math.min(2, Math.floor(b)), m = suave(limitar((b - i - 0.55) / 0.45, 0, 1));
    const w = i >= 2 || m <= 0 ? [[`capa_${i + 1}`, 1]] : [[`capa_${i + 1}`, 1 - m], [`capa_${i + 2}`, m]];
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols - 0.5) * 2, ang = a * lerp(1.42, 1.2, u), rx = lerp(0.157, 0.29, u), rz = lerp(0.126, 0.215, u), pliegue = (c % 2 ? 1 : -1) * 0.012 * u;
      f.push(T.punto(Math.sin(ang) * rx, y + (k === ys.length - 1 ? picos[c] : 0), -0.006 - Math.cos(ang) * rz * (k ? 1 : 0.98) - pliegue, w));
    }
    filas.push(f);
  });
  T.coser(filas, Z.pano, (k, c) => (c % 2 ? 1.08 : 0.84) * (1.04 - k * 0.025), { cerrado: false, varia: 0.08 });
};

PIEZA.mochila = (T) => {
  const w = [['spine_03', 0.65], ['spine_02', 0.35]], z0 = -0.212, X = [1, 0, 0], K = [0, 0, 1];
  // Cuerpo, tapa, bolsillo y costados.
  T.coser([[0.995, 0.104, 0.06], [1.01, 0.13, 0.074], [1.11, 0.138, 0.082], [1.24, 0.138, 0.08], [1.33, 0.128, 0.072], [1.355, 0.1, 0.055]].map(([y, a, b]) => T.aro([0, y, z0], X, K, a, b, 12, { e: 0.55, w, fase: Math.PI / 12 })), Z.bolso, (k) => [0.8, 1.0, 1.05, 1.12, 1.15][k], { tapaIni: true, tapaFin: true });
  const tapa = [[1.362, -0.155, 0.118], [1.368, -0.225, 0.135], [1.345, -0.3, 0.139], [1.29, -0.318, 0.141], [1.23, -0.318, 0.14], [1.215, -0.312, 0.132]].map(([y, z, a]) => [-1, -0.92, -0.45, 0, 0.45, 0.92, 1].map((u, j) => T.punto(u * a, y - (j === 0 || j === 6 ? 0.012 : 0) + (j === 3 && y < 1.24 ? -0.012 : 0), z + (j === 0 || j === 6 ? 0.018 : 0), w)));
  T.coser(tapa, Z.bolso, (k, j) => 1.32 * (k === 4 ? 0.7 : (k < 2 ? 1.12 : 0.95) * (j === 0 || j === 5 ? 0.85 : 1)), { cerrado: false });
  T.bulto([0, 1.09, -0.302], [0.088, 0.06, 0.026], Z.bolso, { w, tono: 1.15, e: 0.45 }); T.bulto([0, 1.126, -0.308], [0.093, 0.026, 0.027], Z.bolso, { w, tono: 1.5, e: 0.45 });
  for (const s of [1, -1]) {
    T.bulto([s * 0.152, 1.1, -0.215], [0.026, 0.07, 0.05], Z.bolso, { w, tono: 1.1, e: 0.5 }); T.bulto([s * 0.155, 1.152, -0.215], [0.03, 0.024, 0.054], Z.bolso, { w, tono: 1.45, e: 0.5 });
    // correas de la tapa con hebilla
    T.coser([[1.372, -0.225], [1.352, -0.31], [1.29, -0.328], [1.2, -0.33], [1.15, -0.338], [1.06, -0.334]].map(([y, z]) => [T.punto(s * 0.068 - 0.012, y, z, w), T.punto(s * 0.068 + 0.012, y, z, w)]), Z.cuero, 1.05, { cerrado: false });
    T.bulto([s * 0.068, 1.205, -0.331], [0.017, 0.015, 0.005], Z.hebilla, { w, n: 6 });
    // tirantes: por delante del hombro y hasta el costado
    const f = []; for (const [x, y, d] of [[0.088, 1.34, -1], [0.094, 1.42, -1], [0.1, 1.452, 0], [0.108, 1.42, 1], [0.118, 1.35, 1], [0.126, 1.26, 1], [0.14, 1.17, 1], [0.152, 1.11, 0]]) {
      const z = d ? pielTorso(x, y, d > 0) + d * 0.012 : y > 1.4 ? -0.03 : -0.02;
      f.push([T.punto(s * (x - 0.017), y + (d ? 0 : 0.004), z, null), T.punto(s * (x + 0.017), y, z - (d > 0 ? 0.014 : 0), null)]);
    }
    T.coser(f, Z.cuero, 0.88, { cerrado: false });
    T.bulto([s * 0.121, 1.3, pielTorso(0.121, 1.3) + 0.016], [0.02, 0.012, 0.005], Z.hebilla, { n: 6 });
  }
  // Saco de dormir enrollado, con el espiral a la vista y dos amarras.
  const yR = 1.426, zR = -0.246, r = 0.066, medio = 0.186;
  const rollo = [-1, -0.62, 0, 0.62, 1].map((u, k) => T.aro([u * medio, yR, zR], [0, 0, 1], [0, 1, 0], r * (k % 4 ? 1.03 : 0.96), r * (k % 4 ? 1.03 : 0.96), 10, { w }));
  T.coser(rollo, Z.saco, (k, j) => (j >= 1 && j <= 4 ? 1.14 : j >= 6 && j <= 8 ? 0.72 : 0.95), {});
  for (const s of [1, -1]) {
    let antes = rollo[s > 0 ? 4 : 0];
    [[0.78, 1.15], [0.6, 0.62], [0.42, 1.1], [0.22, 0.6]].forEach(([k, tono], i) => { const a = T.aro([s * (medio + (i % 2 ? -0.004 : 0.006)), yR - 0.002 * i, zR], [0, 0, 1], [0, 1, 0], r * k, r * k, 10, { w }); T.coser([antes, a], Z.saco, tono); antes = a; });
    T.tapa(antes, Z.saco, 1.15, [s * 0.004, 0, 0]);
    T.coser([-0.014, -0.012, 0.012, 0.014].map((d, k) => T.aro([s * 0.095 + d, yR, zR], [0, 0, 1], [0, 1, 0], r * (k % 3 ? 1.12 : 1.02), r * (k % 3 ? 1.12 : 1.02), 10, { w })), Z.cuero, 0.95);
    T.bulto([s * 0.095, yR - 0.01, zR - r * 1.16], [0.014, 0.014, 0.004], Z.hebilla, { w, n: 6 });
  }
};

const FAROL = 1.18;
PIEZA.farol = (T) => {
  const antes = T.p.length;
  const w = [['farol', 1]], [x, , z] = HUESOS_EXTRA.farol[1], X = [1, 0, 0], K = [0, 0, 1], y = 0.985;
  const hex = (yy, r) => T.aro([x, yy, z], X, K, r, r, 6, { w });
  // argolla y asa
  T.tubo([0, 1, 2, 3, 4, 5, 6].map((k) => { const a = (k / 6) * Math.PI; return [x + Math.cos(a) * 0.03, y + 0.092 + Math.sin(a) * 0.045, z, 0.0042, w]; }), 5, Z.oscuro, { tono: 1.3, arriba: [0, 0, 1] });
  T.tubo([[x, y + 0.13, z, 0.005, w], [x, y + 0.165, z, 0.005, w]], 5, Z.oscuro, { arriba: [0, 0, 1], tono: 1.2 });
  // techo, vidrio con cuatro travesaños y base
  T.coser([hex(y + 0.105, 0.01), hex(y + 0.096, 0.02), hex(y + 0.076, 0.03), hex(y + 0.056, 0.058), hex(y + 0.046, 0.058), hex(y + 0.046, 0.04)], Z.cuero, (k) => [1.3, 1.1, 1.25, 0.85, 0.5][k], { tapaIni: true });
  T.coser([hex(y + 0.046, 0.04), hex(y - 0.036, 0.043)], Z.vidrio, 1);
  T.coser([hex(y - 0.036, 0.046), hex(y - 0.036, 0.055), hex(y - 0.05, 0.057), hex(y - 0.06, 0.044)], Z.cuero, (k) => [1.2, 0.95, 0.7][k], { tapaFin: true });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; T.tubo([[x + Math.cos(a) * 0.045, y - 0.038, z + Math.sin(a) * 0.045, 0.005, w], [x + Math.cos(a) * 0.043, y + 0.05, z + Math.sin(a) * 0.043, 0.005, w]], 4, Z.oscuro, { tono: 1.15, arriba: [0, 0, 1], tapas: false }); }
  T.coser([hex(y + 0.002, 0.044), hex(y + 0.01, 0.046), hex(y + 0.014, 0.044)], Z.oscuro, 1.15);
  const y0 = HUESOS_EXTRA.farol[1][1]; for (const p of T.p.slice(antes)) { p.x = x + (p.x - x) * FAROL; p.y = y0 + (p.y - y0) * FAROL; p.z = z + (p.z - z) * FAROL; }
};

// ---------- cabeza ----------
// Cortes de la cabeza: [alto sobre el mentón, medio ancho, frente, atrás] (z contada desde CZ).
const CZ = -0.02;
// (perfil de las cabezas de animé que mandó el dueño: frente abombada, quijada corta y horizontal, mentón en punta)
const CRANEO = [[0.022, 0.016, 0.085, 0.03], [0.027, 0.028, 0.0925, 0.005], [0.036, 0.044, 0.0955, -0.02], [0.05, 0.061, 0.0945, -0.045], [0.066, 0.077, 0.0935, -0.066], [0.085, 0.088, 0.0925, -0.084], [0.11, 0.0955, 0.0925, -0.1], [0.145, 0.1, 0.096, -0.114], [0.185, 0.103, 0.1025, -0.123], [0.22, 0.1, 0.097, -0.122], [0.25, 0.087, 0.078, -0.107], [0.276, 0.061, 0.044, -0.076], [0.294, 0.022, 0.006, -0.03]];
const NIVELES = [0.022, 0.027, 0.036, 0.05, 0.059, 0.066, 0.075, 0.0855, 0.0925, 0.099, 0.109, 0.122, 0.135, 0.147, 0.16, 0.18, 0.205, 0.23, 0.254, 0.276, 0.294];
const GIROS = [0, 4.5, 10, 17, 25, 34, 44, 55, 68, 82, 98, 118, 145, 180];   // grados desde el frente: más puntos en la cara
const CABEZA = [['Head', 1]];
const campana = (v, a) => Math.exp(-(v * v) / (2 * a * a));
// Relieve de la cara: cuenca de los ojos, pómulos, nariz chica en punta, labios y mentón.
function relieve(x, h) {
  const nariz = h > 0.0985 ? limitar((0.146 - h) / 0.0475, 0, 1) ** 1.5 : limitar((h - 0.0885) / 0.01, 0, 1);
  return -0.0085 * campana(Math.abs(x) - 0.052, 0.021) * campana(h - 0.143, 0.018) + 0.0035 * campana(Math.abs(x) - 0.064, 0.02) * campana(h - 0.098, 0.017)
    + 0.0175 * campana(x, 0.0058) * nariz + 0.0022 * campana(x, 0.02) * campana(h - 0.0655, 0.006) - 0.0022 * campana(x, 0.024) * campana(h - 0.051, 0.006) + 0.0035 * campana(x, 0.018) * campana(h - 0.034, 0.008);
}
function cabeza(T) {   // va a la malla de la cara (con textura)
  const giros = [...GIROS.map((g) => -g), ...GIROS.slice(1, -1).reverse()];
  const aros = NIVELES.map((h) => {
    let i = 0; while (i < CRANEO.length - 2 && h > CRANEO[i + 1][0]) i++;
    const A = CRANEO[i], B = CRANEO[i + 1], k = limitar((h - A[0]) / (B[0] - A[0]), 0, 1), [, w, zf, zb] = A.map((q, j) => lerp(q, B[j], k)), zc = lerp(zf, zb, 0.42);
    return giros.map((g) => {
      const a = (g * Math.PI) / 180, c = Math.sin(a), q = Math.cos(a), x = Math.sign(c) * Math.abs(c) ** 0.88 * w;
      return T.punto(x, MENTON + h, CZ + (q > 0 ? zc + (zf - zc) * q ** 0.7 + relieve(x, h) * suave(limitar(q * 2, 0, 1)) : zc + (zb - zc) * Math.abs(q) ** 0.95), CABEZA);
    });
  });
  T.coser(aros, Z.piel, 0.86, { tapaIni: true, tapaFin: true, varia: 0 });
}
PIEZA.orejas = (T) => {
  for (const s of [1, -1]) {
    const q = (dx, dy, dz) => T.punto(s * (0.0935 + dx), MENTON + 0.126 + dy, CZ - 0.022 + dz, CABEZA);
    const o = [q(0, -0.04, 0.016), q(0.004, 0.012, 0.022), q(0.014, 0.036, 0.012), q(0.029, 0.036, -0.012), q(0.033, 0.012, -0.024), q(0.024, -0.02, -0.018), q(0.01, -0.043, 0)];
    const d = [q(0.007, -0.024, 0.008), q(0.01, 0.01, 0.012), q(0.022, 0.022, -0.006), q(0.019, -0.008, -0.01)], h = q(0.006, -0.002, 0);
    for (const [a, b, c] of [[o[0], o[1], d[1]], [o[0], d[1], d[0]], [o[1], o[2], d[1]], [o[2], d[2], d[1]], [o[2], o[3], d[2]], [o[3], o[4], d[2]], [o[4], d[3], d[2]], [o[4], o[5], d[3]], [o[5], o[6], d[3]], [o[6], d[0], d[3]], [o[6], o[0], d[0]]]) T.tri(a, b, c, Z.piel, 0.98, 0.05);
    for (let k = 0; k < 4; k++) T.tri(d[k], d[(k + 1) % 4], h, Z.piel, 0.7, 0.04);
    const at = q(0, 0.004, -0.02); for (let k = 2; k < 6; k++) T.tri(o[k], o[k + 1], at, Z.piel, 0.82, 0.05);   // por atrás
  }
};

// ---------- pelo ----------
const C_PELO = [0, MENTON + 0.158, CZ - 0.006], R_PELO = [0.117, 0.146, 0.122];
// Casquete: el pelo pegado al cráneo. frente = altura (grados) de la línea del pelo por delante; nuca = por detrás.
function casquete(T, { frente = 44, nuca = -28, lados = -2, k = 1.045, kf = k, tono = 0.8 } = {}) {
  nHoja++;
  const N = 20, F = 6, filas = [];
  const borde = (az) => { const q = Math.abs(((az + 540) % 360) - 180); return q < 38 ? frente : q < 82 ? lerp(frente, lados, suave((q - 38) / 44)) : q < 118 ? lerp(lados, nuca, suave((q - 82) / 36)) : nuca; };
  for (let f = 0; f <= F; f++) {
    const r = []; for (let j = 0; j < N; j++) { const az = (j / N) * 360, el = lerp(88, borde(az), f / F), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, kz = lerp(kf, k, suave(limitar((1 - Math.cos(a)) * 0.9, 0, 1))), kk = f === F ? kz * 0.955 : kz; r.push(T.punto(C_PELO[0] + Math.sin(a) * Math.cos(e) * R_PELO[0] * kk, C_PELO[1] + Math.sin(e) * R_PELO[1] * kk, C_PELO[2] + Math.cos(a) * Math.cos(e) * R_PELO[2] * kk, CABEZA)); }
    filas.push(r);
  }
  const desde = T.t.length; T.coser(filas, Z.pelo, tono, { tapaIni: true, varia: 0.05 }); for (const t of T.t.slice(desde)) t[5] = `${nHoja}:c`;
}
// Mecha en forma de hoja (como en la hoja del protagonista): nace angosta, se ensancha y termina en punta, con un lomo al
// medio. Va de una dirección a otra ([az, el] → [az, el]) siguiendo el cráneo. g = cuánto se despega en la base, el medio
// y la punta. cuelga = metros que sigue cayendo derecho (pelo largo). panza = dónde es más ancha (0-1).
const dirPelo = (az, el) => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
function mecha(T, [az0, el0], [az1, el1], ancho, { g = [1.08, 1.24, 1.24], tono = 1, cuelga = 0, pico = 0.02, base = 0.45, panza = 0.5, lomo = 0.045, w = CABEZA } = {}) {
  const d0 = dirPelo(az0, el0), d1 = dirPelo(az1, el1), ang = Math.max(1e-3, d0.angleTo(d1)), M = ang > 0.9 ? 6 : 5, pts = [];
  const en = (d, k) => V3(C_PELO[0] + d.x * R_PELO[0] * k, C_PELO[1] + d.y * R_PELO[1] * k, C_PELO[2] + d.z * R_PELO[2] * k), total = M + (cuelga ? 3 : 0);
  const arco = (u) => d0.clone().multiplyScalar(Math.sin((1 - u) * ang) / Math.sin(ang)).addScaledVector(d1, Math.sin(u * ang) / Math.sin(ang)).normalize();
  const perfil = (u) => (u < panza ? lerp(base, 1, Math.sin((u / panza) * Math.PI / 2)) : lerp(pico, 1, Math.cos(((u - panza) / (1 - panza)) * Math.PI / 2) ** 0.85));
  const tan = V3(), lado = V3(), aros = [], tb = tono * (0.94 + T.rng() * 0.12);
  for (let i = 0; i <= total; i++) {
    const u = Math.min(1, i / M), d = arco(u), k = (1 - u) ** 2 * g[0] + 2 * u * (1 - u) * g[1] + u * u * g[2], a = (ancho / 2) * perfil(i / total), caida = Math.max(0, i - M) / 3;
    tan.copy(arco(Math.min(1, u + 0.05))).sub(arco(Math.max(0, u - 0.05))).normalize(); lado.crossVectors(tan, d).normalize();
    const f = [-1, 0, 1].map((q) => { const e = d.clone().addScaledVector(lado, (q * a) / (0.12 * k)).normalize(), p = en(e, k - (q ? lomo * Math.min(1, perfil(i / total) * 1.2) : 0)); if (caida) { p.y -= cuelga * caida; p.x += d.x * 0.02 * caida; p.z += d.z * 0.01 * caida; } return p; });
    if (i === total && pico < 0.1) f.forEach((p) => p.copy(f[1]));
    aros.push(f.map((p) => T.punto(p.x, p.y, p.z, w)));
  }
  coserHoja(T, aros, (k, j) => tb * (j ? 0.93 : 1.07) * (0.86 + (k / total) * 0.3));
}
// Cose una hoja (aros de 3 puntos: orilla, lomo, orilla). Cada lado del lomo es un grupo de normales suaves (ver peinar).
let nHoja = 0;
function coserHoja(T, aros, tono) {
  nHoja++;
  for (let k = 0; k < aros.length - 1; k++) for (let j = 0; j < 2; j++) {
    const A = aros[k], B = aros[k + 1], g = `${nHoja}:${j}`, a = tono(k, j), b = tono(k + 1, j), o = (q) => (q === 1 ? 1.2 : 0.62);   // o: lomo claro, orillas oscuras
    T.t.push([A[j], B[j], B[j + 1], Z.pelo, a, g, [a * o(j), b * o(j), b * o(j + 1)]], [A[j], B[j + 1], A[j + 1], Z.pelo, a, g, [a * o(j), b * o(j + 1), a * o(j + 1)]]);
  }
}
// Hoja en posiciones exactas: raíz, dos codos y punta, en [x, alto sobre el mentón, z] (así se copió el pelo de la imagen).
// Con dos codos la punta se abre hacia afuera. hijas: mechones más cortos que nacen de ella y se abren a sus lados.
function hoja(T, a, c, d, b, ancho, { tono = 1, panza = 0.42, base = 0.5, n = 7, hijas = 1, alza = 0 } = {}) {
  const Q = [a, c, d, b].map((q) => V3(Math.abs(q[0]) > 0.1 ? Math.sign(q[0]) * (0.1 + (Math.abs(q[0]) - 0.1) * 0.8) : q[0], MENTON + q[1], CZ + q[2])), centro = V3(0, MENTON + 0.19, CZ - 0.01);
  const en = (u) => { const w = 1 - u; return Q[0].clone().multiplyScalar(w ** 3).addScaledVector(Q[1], 3 * w * w * u).addScaledVector(Q[2], 3 * w * u * u).addScaledVector(Q[3], u ** 3); };
  const marco = (u) => { const p = en(u), t = en(Math.min(1, u + 0.02)).sub(en(Math.max(0, u - 0.02))).normalize(), nn = p.clone().sub(centro); nn.addScaledVector(t, -nn.dot(t)).normalize(); return { p, t, nn, l: V3().crossVectors(t, nn).normalize() }; };
  const aros = [], tb = tono * (0.94 + T.rng() * 0.12);
  for (let i = 0; i <= n; i++) {
    const u = i / n, { p, nn, l } = marco(u);
    const w = i === n ? 0 : (ancho / 2) * (u < panza ? lerp(base, 1, Math.sin((u / panza) * Math.PI / 2)) : Math.cos(((u - panza) / (1 - panza)) * Math.PI / 2) ** 0.95), cae = w * 0.16 + (w * w) / 0.24;
    aros.push([-1, 0, 1].map((q) => { const h = (q ? -cae : w * 0.16) + alza; return T.punto(p.x + l.x * w * q + nn.x * h, p.y + l.y * w * q + nn.y * h, p.z + l.z * w * q + nn.z * h, CABEZA); }));
  }
  coserHoja(T, aros, (k, j) => tb * (j ? 0.93 : 1.06) * (0.8 + (k / n) * 0.42));
  for (let k = 0; k < hijas; k++) {
    const q = (k % 2 ? -1 : 1) * (T.rng() < 0.5 && hijas === 1 ? -1 : 1), u0 = 0.12 + T.rng() * 0.16, u1 = 0.76 + T.rng() * 0.16, w = ancho / 2, h = (x) => [x.x, x.y - MENTON, x.z - CZ];
    const m0 = marco(u0), m1 = marco(lerp(u0, u1, 0.4)), m2 = marco(lerp(u0, u1, 0.74)), m3 = marco(u1), abre = 0.95 + T.rng() * 0.45;
    hoja(T, h(m0.p.addScaledVector(m0.l, q * w * 0.25)), h(m1.p.addScaledVector(m1.l, q * w * 0.5)), h(m2.p.addScaledVector(m2.l, q * w * 0.62)), h(m3.p.addScaledVector(m3.l, q * w * abre).addScaledVector(m3.nn, 0.008)), ancho * (0.66 + T.rng() * 0.14), { tono: tb * (0.94 + T.rng() * 0.24), panza: 0.45, base: 0.3, n: 5, hijas: 0, alza: 0.007 + k * 0.003 });
  }
}
const varios = (T, lista, fn) => lista.forEach((q, i) => fn(q, i, T.rng));
const az_ = (r, n) => (r() - 0.5) * 2 * n;
// Remolino: de ahí nacen las mechas (arriba, un poco adelante y a su izquierda).
const R0 = [0.045, 0.362, 0.045];
function flequillo(T) {
  hoja(T, R0, [-0.06, 0.39, 0.125], [-0.128, 0.235, 0.115], [-0.088, 0.094, 0.078], 0.092, { tono: 0.84, hijas: 1 });   // patilla derecha
  hoja(T, R0, [0.095, 0.365, 0.105], [0.13, 0.23, 0.105], [0.09, 0.098, 0.074], 0.08, { tono: 0.86, hijas: 1 });      // patilla izquierda
  hoja(T, R0, [-0.05, 0.39, 0.145], [-0.1, 0.262, 0.148], [-0.077, 0.18, 0.113], 0.09, { tono: 0.94, hijas: 1 });
  hoja(T, R0, [0.08, 0.375, 0.125], [0.116, 0.26, 0.125], [0.081, 0.182, 0.106], 0.062, { tono: 0.98, hijas: 1 });
  hoja(T, R0, [-0.02, 0.38, 0.16], [-0.074, 0.25, 0.16], [-0.046, 0.164, 0.123], 0.074, { tono: 0.98, hijas: 0 });
  hoja(T, R0, [0.014, 0.365, 0.165], [-0.044, 0.232, 0.158], [-0.004, 0.143, 0.123], 0.098, { tono: 1.06, hijas: 0 });   // la punta larga entre los ojos
  hoja(T, R0, [0.022, 0.37, 0.16], [-0.022, 0.265, 0.168], [-0.03, 0.196, 0.14], 0.05, { tono: 1.16, hijas: 0, alza: 0.008 });
  hoja(T, R0, [0.066, 0.365, 0.14], [0.062, 0.29, 0.15], [0.05, 0.222, 0.126], 0.06, { tono: 0.96, hijas: 0 });
  hoja(T, R0, [0.05, 0.355, 0.145], [0.014, 0.26, 0.156], [0.028, 0.198, 0.132], 0.05, { tono: 1.14, hijas: 0 });
}
// Nuca: puntas cortas pegadas al cuello (sin esto el pelo terminaba en una línea recta).
function nuca(T) { varios(T, [112, 133, 156, 180, 204, 227, 248], (az, i, r) => mecha(T, [az, -2], [az + az_(r, 4), -50 + Math.abs(az - 180) * 0.16], 0.07, { g: [1.07, 1.12, 1.12], tono: 0.72, base: 0.8, panza: 0.3 })); }
const PELOS = [
  (T) => {   // Rebelde (el de la referencia): voluminoso, en capas, con más vuelo hacia su derecha
    casquete(T, { k: 1.17, kf: 1.1, nuca: -34, frente: 40, lados: 6, tono: 0.4 });
    // Nuca y detrás de las orejas (la capa de abajo, la más oscura).
    for (const [x, h, z] of [[-0.1, 0.066, -0.055], [0.1, 0.066, -0.055], [-0.055, 0.03, -0.095], [0.055, 0.03, -0.095], [0, 0.014, -0.11]]) hoja(T, [x * 0.8, 0.2, -0.115], [x * 1.15, 0.15, z - 0.05], [x * 1.05, 0.09, z - 0.02], [x * 1.22, h, z - 0.02], 0.086, { tono: 0.66, base: 0.8, hijas: 1 });
    for (const s of [1, -1]) {
      hoja(T, [s * 0.09, 0.27, -0.02], [s * 0.15, 0.22, -0.05], [s * 0.132, 0.13, -0.05], [s * 0.15, 0.07, -0.075], 0.09, { tono: 0.72, base: 0.6, hijas: 1 });
      hoja(T, [s * 0.03, 0.3, -0.11], [s * 0.095, 0.28, -0.19], [s * 0.085, 0.17, -0.175], [s * 0.105, 0.1, -0.198], 0.112, { tono: 0.78, base: 0.6 });
      hoja(T, [s * 0.03, 0.37, -0.03], [s * 0.165, 0.37, -0.11], [s * 0.165, 0.26, -0.125], [s * 0.21, 0.2, -0.155], 0.122, { tono: 0.9 });
      hoja(T, [s * 0.01, 0.385, -0.03], [s * 0.09, 0.41, -0.18], [s * 0.1, 0.27, -0.195], [s * 0.128, 0.19, -0.232], 0.122, { tono: 0.95 });
      hoja(T, [s * 0.015, 0.385, -0.01], [s * 0.08, 0.445, -0.12], [s * 0.13, 0.37, -0.145], [s * 0.19, 0.345, -0.185], 0.1, { tono: 1.04 });
    }
    // Costados: dos capas entre el flequillo y la parte de atrás.
    for (const s of [1, -1]) {
      hoja(T, [s * 0.06, 0.345, -0.03], [s * 0.15, 0.32, -0.05], [s * 0.152, 0.21, -0.055], [s * 0.176, 0.148, -0.082], 0.112, { tono: 0.82 });
      hoja(T, [s * 0.04, 0.37, 0.0], [s * 0.14, 0.375, -0.03], [s * 0.158, 0.29, -0.045], [s * 0.21, 0.246, -0.075], 0.112, { tono: 0.94 });
      hoja(T, [s * 0.075, 0.3, 0.01], [s * 0.135, 0.27, 0.0], [s * 0.13, 0.19, -0.015], [s * 0.142, 0.132, -0.035], 0.096, { tono: 0.76 });
    }
    hoja(T, [0.01, 0.385, 0], [0, 0.415, -0.19], [-0.01, 0.26, -0.21], [0.015, 0.14, -0.225], 0.14, { tono: 1.0 });
    hoja(T, [0.02, 0.388, 0.01], [0.03, 0.45, -0.1], [0.03, 0.39, -0.19], [0.055, 0.355, -0.24], 0.098, { tono: 1.08 });
    // Su derecha (la izquierda de quien lo mira): barre hacia afuera, con las puntas que se abren.
    hoja(T, [-0.07, 0.28, 0.02], [-0.138, 0.25, 0.035], [-0.142, 0.17, 0.025], [-0.176, 0.112, 0.0], 0.092, { tono: 0.78 });
    hoja(T, [-0.04, 0.33, 0.03], [-0.15, 0.33, 0.055], [-0.168, 0.232, 0.045], [-0.24, 0.186, 0.012], 0.118, { tono: 0.9 });
    hoja(T, [-0.01, 0.36, 0.03], [-0.125, 0.39, 0.055], [-0.163, 0.3, 0.045], [-0.246, 0.276, 0.005], 0.12, { tono: 0.98 });
    hoja(T, [0.02, 0.37, 0.025], [-0.07, 0.445, 0.04], [-0.133, 0.375, 0.03], [-0.216, 0.384, -0.012], 0.112, { tono: 1.05 });
    hoja(T, [0.04, 0.367, 0.02], [-0.02, 0.468, 0.015], [-0.082, 0.424, 0.0], [-0.158, 0.45, -0.04], 0.092, { tono: 1.1, hijas: 1 });
    // Su izquierda.
    hoja(T, [0.07, 0.28, 0.02], [0.132, 0.25, 0.035], [0.134, 0.17, 0.025], [0.163, 0.116, 0.0], 0.086, { tono: 0.78 });
    hoja(T, [0.05, 0.33, 0.03], [0.142, 0.325, 0.05], [0.152, 0.236, 0.04], [0.21, 0.194, 0.01], 0.106, { tono: 0.9 });
    hoja(T, [0.05, 0.35, 0.03], [0.132, 0.375, 0.045], [0.15, 0.3, 0.035], [0.216, 0.27, 0.0], 0.106, { tono: 0.99 });
    hoja(T, R0, [0.1, 0.412, 0.03], [0.13, 0.355, 0.015], [0.19, 0.344, -0.02], 0.086, { tono: 1.07, hijas: 1 });
    flequillo(T);
    hoja(T, [0.045, 0.36, 0.03], [0.026, 0.445, 0.03], [-0.02, 0.463, 0.01], [-0.086, 0.492, -0.02], 0.056, { tono: 1.16, hijas: 1 });              // el mechón parado
    hoja(T, [0.047, 0.36, 0.045], [0.07, 0.4, 0.045], [0.1, 0.42, 0.04], [0.07, 0.448, 0.03], 0.026, { tono: 1.16, base: 0.7, hijas: 0 });   // y el chico enroscado
  },
  (T) => {   // Corto de puntas
    casquete(T, { frente: 40, nuca: -42, lados: 0, k: 1.07, tono: 0.62 });
    nuca(T);
    varios(T, [84, 108, 132, 156, 180, 204, 228, 252, 276], (az, i, r) => mecha(T, [az, 36], [az + az_(r, 8), -12 + r() * 6], 0.082, { g: [1.06, 1.14, 1.17], tono: 0.84 }));
    varios(T, [64, 92, 121, 150, 180, 210, 239, 268, 296], (az, i, r) => mecha(T, [az, 64], [az + az_(r, 12), 20 + r() * 8], 0.09, { g: [1.08, 1.22, 1.32], tono: 0.96 }));
    varios(T, [-56, -36, -17, 2, 21, 40, 58], (az, i, r) => mecha(T, [az * 0.8, 76], [az + az_(r, 8), 32 + r() * 6], 0.07, { g: [1.08, 1.24, 1.3], tono: 1.06 }));
    varios(T, [30, 100, 170, 240, 310], (az, i, r) => mecha(T, [az + 50, 84], [az, 50], 0.082, { g: [1.1, 1.28, 1.36], tono: 1.1 }));
  },
  (T) => {   // Hacia atrás
    casquete(T, { frente: 38, nuca: -42, lados: 0, k: 1.07 });
    nuca(T);
    varios(T, [98, 118, 139, 160, 180, 200, 221, 242, 262], (az, i, r) => mecha(T, [az, 22], [az + az_(r, 5), -44 + r() * 8], 0.07, { g: [1.04, 1.12, 1.2], tono: 0.84 }));
    varios(T, [[66, 18, 128, 2], [60, 32, 142, 14], [48, 40, 156, 26], [34, 44, 166, 36]], ([a, e, b, h]) => { for (const s of [1, -1]) mecha(T, [s * a, e], [s * b, h], 0.076, { g: [1.03, 1.2, 1.34], tono: 0.98 }); });
    varios(T, [[21, 45, 190, 44], [7, 46, 176, 50], [-8, 46, 168, 42], [-22, 45, 196, 38]], ([a, e, b, h]) => mecha(T, [a, e], [b, h], 0.072, { g: [1.03, 1.3, 1.34], tono: 1.08 }));
  },
  (T) => {   // Melena
    casquete(T, { k: 1.07 });
    varios(T, [84, 103, 122, 141, 160, 180, 200, 219, 238, 257, 276], (az, i, r) => mecha(T, [az, 30], [az + az_(r, 4), -34], 0.074, { g: [1.06, 1.22, 1.24], cuelga: 0.05 + r() * 0.02, tono: 0.86 }));
    varios(T, [76, 102, 128, 154, 180, 206, 232, 258, 284], (az, i, r) => mecha(T, [az, 66], [az + az_(r, 6), -22], 0.088, { g: [1.09, 1.32, 1.32], cuelga: 0.035 + r() * 0.02 }));
    varios(T, [60, 110, 160, 210, 260, 305], (az) => mecha(T, [az, 86], [az, 18], 0.094, { g: [1.12, 1.33, 1.3], tono: 1.06 }));
    flequillo(T);
  },
  (T) => {   // Largo suelto
    casquete(T, { k: 1.07 });
    varios(T, [88, 106, 124, 143, 161, 180, 199, 217, 236, 254, 272], (az, i, r) => mecha(T, [az, 24], [az, -32], 0.078, { g: [1.06, 1.26, 1.34], cuelga: 0.2 + r() * 0.04, tono: 0.84 }));
    varios(T, [80, 105, 130, 155, 180, 205, 230, 255, 280], (az, i, r) => mecha(T, [az, 66], [az, -20], 0.092, { g: [1.09, 1.34, 1.42], cuelga: 0.17 + r() * 0.05, tono: 0.98 }));
    varios(T, [60, 110, 160, 210, 260, 305], (az) => mecha(T, [az, 86], [az, 14], 0.098, { g: [1.12, 1.34, 1.36], tono: 1.06 }));
    for (const s of [1, -1]) mecha(T, [s * 50, 74], [s * 74, -24], 0.05, { g: [1.09, 1.3, 1.22], cuelga: 0.1, tono: 1.1 });
    flequillo(T);
  },
  (T) => {   // Cola de caballo
    casquete(T, { nuca: -42, k: 1.07, tono: 0.7 });
    varios(T, [[92, -14, 162, 30], [118, -32, 170, 27], [148, -40, 176, 25]], ([a, e, b, h]) => { for (const s of [1, -1]) mecha(T, [s * a, e], [s * b, h], 0.1, { g: [1.06, 1.15, 1.13], pico: 0.5, tono: 0.86 }); });
    varios(T, [[72, 26, 165, 38], [56, 52, 170, 44], [30, 70, 174, 48]], ([a, e, b, h]) => { for (const s of [1, -1]) mecha(T, [s * a, e], [s * b, h], 0.108, { g: [1.08, 1.19, 1.13], pico: 0.5, tono: 1 }); });
    hoja(T, [0, 0.262, -0.142], [0, 0.35, -0.27], [0.012, 0.19, -0.315], [0.03, 0.035, -0.245], 0.105, { tono: 0.92, base: 0.42, hijas: 2 });
    hoja(T, [0, 0.268, -0.145], [0.02, 0.37, -0.25], [0.055, 0.21, -0.305], [0.082, 0.075, -0.25], 0.08, { tono: 1.02, base: 0.4 });
    hoja(T, [0, 0.268, -0.145], [-0.02, 0.37, -0.25], [-0.05, 0.22, -0.305], [-0.068, 0.095, -0.262], 0.08, { tono: 1.0, base: 0.4 });
    hoja(T, [0, 0.27, -0.14], [0, 0.385, -0.235], [-0.005, 0.26, -0.315], [-0.012, 0.13, -0.29], 0.075, { tono: 1.1, base: 0.4 });
    T.tubo([[0, MENTON + 0.256, CZ - 0.122, 0.031, CABEZA], [0, MENTON + 0.278, CZ - 0.16, 0.03, CABEZA]], 8, Z.pano, { arriba: [1, 0, 0] });
    for (const s of [1, -1]) mecha(T, [s * 56, 66], [s * 76, -34], 0.052, { g: [1.09, 1.2, 1.12], cuelga: 0.045, tono: 1.06 });
    flequillo(T);
  },
  (T) => {   // Dos coletas
    casquete(T, { nuca: -42, k: 1.07, tono: 0.7 });
    varios(T, [[174, -40, 124, 6], [170, -8, 122, 14], [168, 26, 118, 26], [150, 58, 112, 34]], ([a, e, b, h]) => { for (const s of [1, -1]) mecha(T, [s * a, e], [s * b, h], 0.1, { g: [1.07, 1.14, 1.12], pico: 0.5, tono: 0.9 }); });
    for (const s of [1, -1]) {
      hoja(T, [s * 0.1, 0.212, -0.062], [s * 0.21, 0.3, -0.1], [s * 0.3, 0.1, -0.1], [s * 0.232, -0.09, -0.06], 0.1, { tono: 0.92, base: 0.42, hijas: 2 });
      hoja(T, [s * 0.1, 0.216, -0.062], [s * 0.2, 0.31, -0.12], [s * 0.27, 0.13, -0.15], [s * 0.24, -0.03, -0.13], 0.082, { tono: 1.02, base: 0.4 });
      hoja(T, [s * 0.1, 0.216, -0.058], [s * 0.21, 0.31, -0.06], [s * 0.29, 0.15, -0.05], [s * 0.262, 0.0, -0.02], 0.074, { tono: 1.08, base: 0.4 });
      T.tubo([[s * 0.092, MENTON + 0.205, CZ - 0.056, 0.028, CABEZA], [s * 0.128, MENTON + 0.224, CZ - 0.068, 0.028, CABEZA]], 8, Z.pano, {});
      mecha(T, [s * 40, 72], [s * 98, 18], 0.1, { g: [1.09, 1.21, 1.12], pico: 0.4 }); mecha(T, [s * 56, 66], [s * 74, -34], 0.052, { g: [1.09, 1.2, 1.12], cuelga: 0.04, tono: 1.06 });
    }
    flequillo(T);
  },
  (T) => {   // Cresta: púas en fila, de la frente a la nuca
    casquete(T, { frente: 40, nuca: -42, lados: 0, k: 1.065, tono: 0.55 });
    for (let i = 0; i < 11; i++) {
      const t = ((48 + i * 15.5) * Math.PI) / 180, p = (a, k, e) => [0, C_PELO[1] + Math.sin(a) * (R_PELO[1] * k + e), C_PELO[2] + Math.cos(a) * (R_PELO[2] * k + e)], alto = 0.125 * (1 - Math.abs(i - 4) * 0.075), tb = 0.86 + (i % 2) * 0.22;
      T.tubo([[...p(t, 0.98, 0), 0.034, CABEZA], [...p(t + 0.06, 1, alto * 0.42), 0.03, CABEZA], [...p(t + 0.2, 1, alto * 0.78), 0.017, CABEZA], [...p(t + 0.36, 1, alto), 0.001, CABEZA]], 5, Z.pelo, { tono: tb, arriba: [1, 0, 0], tapas: false });
    }
  },
  (T) => casquete(T, { frente: 40, nuca: -42, lados: 0, k: 1.065, tono: 0.72 }),   // Rapado
  () => {},   // Calvo
];

// ---------- la mujer: los mismos puntos corridos a su esqueleto ----------
const tabla = (l) => (v) => { if (v <= l[0][0]) return l[0][1] + (v - l[0][0]); for (let i = 1; i < l.length; i++) if (v <= l[i][0]) return lerp(l[i - 1][1], l[i][1], (v - l[i - 1][0]) / (l[i][0] - l[i - 1][0])); const u = l[l.length - 1]; return u[1] + (v - u[0]); };
const yM = tabla([[0.061, 0.054], [0.481, 0.543], [0.934, 0.965], [1.033, 1.034], [1.135, 1.136], [1.263, 1.258], [1.373, 1.35], [1.465, 1.419], [1.541, 1.48]]);
const xBrazo = tabla([[0, 0], [0.1, 0.082], [0.177, 0.126], [0.449, 0.362], [0.708, 0.563], [0.8, 0.636], [0.896, 0.725]]);
const zM = tabla([[0.061, -0.015], [0.481, -0.018], [0.934, -0.03], [1.033, -0.012], [1.135, 0.002], [1.263, -0.008], [1.373, -0.026], [1.465, -0.033], [1.541, -0.045]].map(([a, b]) => [a, b]));
const anchoM = tabla([[0.3, 0.9], [0.6, 0.98], [0.85, 1.05], [0.97, 1.02], [1.07, 0.87], [1.18, 0.86], [1.3, 0.84], [1.45, 0.86], [1.5, 1]]);
function deformar(p) {
  const { x, y, z } = p, ax = Math.abs(x), s = Math.sign(x);
  if (p.w?.[0][0] === 'Head' && p.w[0][1] === 1) { p.x = x * 0.965 * (y < MENTON + 0.1 && z > CZ - 0.02 ? lerp(0.83, 1, limitar((y - MENTON) / 0.1, 0, 1)) : 1); p.y = y - 0.061; p.z = z - 0.045; return; }
  if (ax > 0.3 && y > 1.2) { p.x = s * xBrazo(ax); p.y = 1.35 + (y - 1.373) * 0.88; p.z = -0.082 + (z + 0.056) * 0.88 + limitar((ax - 0.5) / 0.3, 0, 1) * 0.004; return; }
  const zz = Math.min(0, zM(limitar(y, 0.061, 1.541)) > 1 ? 0 : zM(limitar(y, 0.061, 1.541))), b = y > 1.2 ? suave(limitar((ax - 0.1) / 0.1, 0, 1)) * suave(limitar((y - 1.2) / 0.1, 0, 1)) : 0;
  p.x = lerp(x * limitar(anchoM(limitar(y, 0.3, 1.5)), 0.8, 1.1), s * xBrazo(ax), b);
  p.y = yM(y); p.z = z * (y > 0.98 && y < 1.4 ? 0.94 : 1) + zz + (z > 0 && y > 1.12 && y < 1.34 ? 0.014 * Math.sin(((y - 1.12) / 0.22) * Math.PI) : 0);
}

// ---------- pesos copiados del cuerpo ----------
// guia: { pos (Float32Array en metros, reposo), nombres (por punto: [[hueso, peso]…]) }
function copiarPesos(puntos, guia) {
  const C = 0.05, grilla = guia.grilla ||= (() => { const g = new Map(); for (let i = 0; i < guia.pos.length / 3; i++) { const k = `${Math.floor(guia.pos[i * 3] / C)},${Math.floor(guia.pos[i * 3 + 1] / C)},${Math.floor(guia.pos[i * 3 + 2] / C)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(i); } return g; })();
  for (const p of puntos) {
    if (p.w) continue;
    const ix = Math.floor(p.x / C), iy = Math.floor(p.y / C), iz = Math.floor(p.z / C); let cerca = [];
    for (let R = 1; R <= 4 && cerca.length < 4; R++) {
      cerca = [];
      for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) for (const i of grilla.get(`${ix + a},${iy + b},${iz + c}`) || []) {
        const x = guia.pos[i * 3]; if (Math.abs(p.x) > 0.012 && x * p.x < 0) continue;   // cada pierna mira solo su lado
        cerca.push([(x - p.x) ** 2 + (guia.pos[i * 3 + 1] - p.y) ** 2 + (guia.pos[i * 3 + 2] - p.z) ** 2, i]);
      }
    }
    cerca.sort((a, b) => a[0] - b[0]);
    const suma = new Map();
    for (const [d2, i] of cerca.slice(0, 5)) for (const [h, w] of guia.pesos(i)) if (!/^(thumb|index|middle|ring|pinky)/.test(h)) suma.set(h, (suma.get(h) || 0) + w / (d2 + 1e-5));
    const l = [...suma].sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, b) => a + b[1], 0) || 1;
    p.w = l.length ? l.map(([h, w]) => [h, w / t]) : [['pelvis', 1]];
  }
}

// ---------- armar ----------
const cachePiezas = new Map();
function pieza(sexo, id, guia, hacer) {
  const k = `${sexo}:${id}`;
  if (!cachePiezas.has(k)) {
    const T = new Taller(700 + [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9999); hacer(T);
    if (sexo === 'm') T.p.forEach(deformar);
    copiarPesos(T.p, guia); cachePiezas.set(k, T);
  }
  return cachePiezas.get(k);
}
const col = new THREE.Color();
const colorPelo = (ap) => new THREE.Color(COLORES_PELO[ap.colorPelo].color).lerp(new THREE.Color('#231819'), 0.56);   // más apagado que en el clásico: aquí no lleva textura
function colores(ap) {
  const c = (h) => new THREE.Color(h), t = TUNICAS[ap.tunica], q = CUEROS[ap.cuero], m = METALES[ap.metal], r = [];
  r[Z.piel] = c(colorPiel(ap)); r[Z.pelo] = colorPelo(ap); r[Z.tela] = c(t.color); r[Z.ribete] = c(t.ribete); r[Z.pantalon] = c(t.pantalon);
  r[Z.pano] = c(PANOS[ap.pano].color); r[Z.cuero] = c(q.color); r[Z.oscuro] = c(q.oscuro); r[Z.metal] = c(m.color); r[Z.hebilla] = c(m.hebilla);
  r[Z.saco] = c('#c08f45'); r[Z.vidrio] = c('#ff9412'); r[Z.bolso] = c(q.oscuro).lerp(c('#37343f'), 0.55); r[Z.suela] = c('#2e2220');
  return r;
}
// Junta piezas en una geometría. indices: nombre de hueso → número en el esqueleto.
function juntar(talleres, paleta, indices, uv = null, peinado = null) {
  const n = talleres.reduce((a, T) => a + T.t.length, 0) * 3, pos = new Float32Array(n * 3), co = new Float32Array(n * 3), br = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), tx = uv ? new Float32Array(n * 2) : null;
  let i = 0;
  for (const T of talleres) for (const t of T.t) {
    const vidrio = t[3] === Z.vidrio, a = T.p[t[0]], b = T.p[t[1]], c = T.p[t[2]];
    if (uv) col.setScalar(t[4]); else col.copy(paleta[t[3]]).multiplyScalar(t[4]);
    const atras = uv && (a.z + b.z + c.z) / 3 < uv.z;   // la nuca no lleva cara
    for (const [k3, p] of [a, b, c].entries()) {
      if (t[6]) col.copy(paleta[t[3]]).multiplyScalar(t[6][k3]);
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; co[i * 3] = col.r; co[i * 3 + 1] = col.g; co[i * 3 + 2] = col.b;
      const l = vidrio ? 1.15 : 0.07; br[i * 3] = col.r * l; br[i * 3 + 1] = col.g * l; br[i * 3 + 2] = col.b * l;
      p.w.forEach(([h, w], k) => { if (k < 4) { si[i * 4 + k] = indices.get(h) ?? 0; sw[i * 4 + k] = w; } });
      if (uv) { tx[i * 2] = atras ? 0.02 : p.x / CARA_M + 0.5; tx[i * 2 + 1] = atras ? 0.98 : (p.y - uv.y) / CARA_M; }
      i++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(co, 3)); g.setAttribute('brillo', new THREE.BufferAttribute(br, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(tx, 2));
  g.computeVertexNormals(); g.computeBoundingSphere();
  if (peinado) peinar(g, talleres, peinado);
  return g;
}
// Normales del pelo: suaves a lo largo de cada hoja (con el lomo marcado) y a medias con las de una esfera, para que la luz
// corra pareja por toda la cabeza y no se vea cada cuadrito.
function peinar(g, talleres, centro) {
  const n = g.attributes.normal, m = new Map(), v = new THREE.Vector3(), q = new THREE.Vector3(); let i = 0;
  const cada = (fn) => { i = 0; talleres.forEach((T, a) => { for (const t of T.t) { for (let k = 0; k < 3; k++) fn(t[5] && `${a}:${t[5]}:${t[k]}`, T.p[t[k]], i + k); i += 3; } }); };
  const afuera = (p) => q.set(p.x - centro.x, p.y - centro.y, p.z - centro.z).normalize();
  cada((k, p, j) => { if (!k) return; v.fromBufferAttribute(n, j); if (v.dot(afuera(p)) < 0) v.negate(); if (!m.has(k)) m.set(k, new THREE.Vector3()); m.get(k).add(v); });
  cada((k, p, j) => { if (!k) return; v.copy(m.get(k)).normalize().multiplyScalar(0.8).addScaledVector(afuera(p), 0.36).normalize(); n.setXYZ(j, v.x, v.y, v.z); });
}
// Escalones de luz (de atrás hacia el frente de la luz): sombra, medio tono y luz, con un borde apenas suave.
let texTonos = null;
function tonos() {
  if (!texTonos) {
    const n = 64, d = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const l = (i / (n - 1)) * 2 - 1, q = (a, b) => suave(limitar((l - a) / (b - a), 0, 1)), v = Math.round(255 * (0.1 * q(-0.35, -0.2) + 0.4 * q(0.02, 0.12) + 0.5 * q(0.42, 0.54))); d.set([v, v, v, 255], i * 4); }
    texTonos = new THREE.DataTexture(d, n, 1); texTonos.minFilter = texTonos.magFilter = THREE.LinearFilter; texTonos.needsUpdate = true;
  }
  return texTonos;
}
function materialCuerpo(plano = true) {
  const m = plano ? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide }) : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: tonos(), side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {   // «brillo»: luz propia por punto (el vidrio del farol, y un poco en todo para que se lea a oscuras)
    sh.vertexShader = 'attribute vec3 brillo;\nvarying vec3 vBrillo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBrillo = brillo;');
    // El pelo se ilumina igual por los dos lados de cada mechón (por dentro se veía negro).
    if (!plano) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    sh.fragmentShader = 'varying vec3 vBrillo;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vBrillo;');
  };
  m.customProgramCacheKey = () => `protagonista${plano ? '' : '_pelo'}`;
  return m;
}
function materialCara() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: tonos() });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.085;'); };
  return m;
}

// ---------- la cara: 8 cuadros en una textura de 4×2 ----------
// 0-5 = EXPRESIONES (datos/protagonista.js), 6 = la elegida con los ojos cerrados (pestañeo), 7 = dolor.
const TAM = 512, BASE_CARA = 0.01, CERRADOS = 6, DOLOR = 7;
const CARAS = [
  { abre: 1, ceja: 0.002, giro: 0.3, boca: 'recta' }, { feliz: true, abre: 1, ceja: 0.008, giro: -0.02, boca: 'sonrisa' }, { abre: 1.2, ceja: 0.014, giro: 0.02, boca: 'o' },
  { abre: 0.86, ceja: -0.007, giro: 0.5, boca: 'grito' }, { abre: 0.8, ceja: 0.004, giro: -0.3, boca: 'pena', baja: 0.005 }, { abre: 1, ceja: -0.001, giro: 0.44, boca: 'media' },
];
const mezcla = (a, b, k) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
// Medidas sacadas de la hoja: ojos a 0,146 del mentón, boca a 0,056, cejas a 0,184 (metros).
const H_OJO = 0.139, H_CEJA = 0.1765, H_BOCA = 0.0635, X_OJO = 0.0515;
function pintarCara(g, cx, cy, ap, i) {
  const P = TAM / CARA_M, X = (m) => cx * TAM + TAM / 2 + m * P, Y = (h) => cy * TAM + TAM - (h + BASE_CARA) * P, L = (m) => m * P;
  const mujer = ap.sexo === 'm', piel = colorPiel(ap), iris = colorOjos(ap), pelo = mezcla(`#${colorPelo(ap).getHexString()}`, '#0c0707', 0.62);
  const somb = mezcla(piel, '#7a2f1c', 0.36), linea = '#1a0f10', labio = mezcla(piel, '#4a1410', 0.62), cara = CARAS[i < 6 ? i : i === CERRADOS ? ap.expresion : 3];
  g.save(); g.beginPath(); g.rect(cx * TAM, cy * TAM, TAM, TAM); g.clip();
  g.fillStyle = piel; g.fillRect(cx * TAM, cy * TAM, TAM, TAM);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const pol = (pts, color, alfa = 1) => { g.globalAlpha = alfa; g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.fill(); g.globalAlpha = 1; };
  // Sombra del flequillo en la frente (plana, como dibujo) y mejillas apenas.
  if (ap.peinado < 7) { const q = g.createLinearGradient(0, Y(0.225), 0, Y(0.178)); q.addColorStop(0, somb); q.addColorStop(1, `${somb}00`); g.fillStyle = q; g.globalAlpha = 0.8; g.fillRect(cx * TAM, Y(0.31), TAM, L(0.31 - 0.178)); g.globalAlpha = 1; }
  if (mujer) for (const s of [1, -1]) { const q = g.createRadialGradient(X(s * 0.066), Y(0.1), 0, X(s * 0.066), Y(0.1), L(0.024)), c = mezcla(piel, '#e8402c', 0.5); q.addColorStop(0, c); q.addColorStop(1, `${c}00`); g.globalAlpha = 0.4; g.fillStyle = q; g.fillRect(cx * TAM, cy * TAM, TAM, TAM); g.globalAlpha = 1; }
  if (ap.detalle === 5) {   // barba de días: rayitas por la quijada, el mentón y el bigote
    const q = azarConSemilla(57); g.strokeStyle = pelo; g.lineWidth = L(0.0013); g.globalAlpha = 0.62; g.beginPath();
    for (let k = 0; k < 900; k++) {
      const px = (q() - 0.5) * 0.19, py = 0.018 + q() * 0.085, borde = Math.abs(px) > 0.03 ? 0.05 + (Math.abs(px) - 0.03) * 0.75 : 0.05, bigote = Math.abs(px) < 0.026 && py > 0.071 && py < 0.081;
      if (!(py < borde || bigote) || (Math.abs(px) < 0.008 && py > 0.046 && py < 0.06)) continue;
      g.moveTo(X(px), Y(py)); g.lineTo(X(px + px * 0.03), Y(py - 0.004));
    }
    g.stroke(); g.globalAlpha = 1;
  }
  g.globalAlpha = 0.75; g.strokeStyle = labio; g.lineWidth = L(0.002); g.beginPath(); g.moveTo(X(0.0034), Y(0.1035)); g.quadraticCurveTo(X(0.0042), Y(0.097), X(-0.001), Y(0.0915)); g.stroke(); g.globalAlpha = 1;
  // ---- ojos ----
  const cerrado = i === CERRADOS, dolor = i === DOLOR, feliz = cara.feliz && !dolor;
  for (const s of [1, -1]) {
    const x = (u) => X(s * (X_OJO + u)), y = (v) => Y(H_OJO + v), H = (mujer ? 1.34 : 1.24) * cara.abre;   // u > 0 = hacia afuera
    if (dolor || cerrado || feliz) {
      g.strokeStyle = linea; g.lineWidth = L(0.0062); g.beginPath();
      if (dolor) { g.moveTo(x(0.024), y(0.013)); g.lineTo(x(-0.018), y(-0.001)); g.lineTo(x(0.024), y(-0.013)); }
      else if (feliz) { g.moveTo(x(-0.027), y(-0.006)); g.quadraticCurveTo(x(0), y(0.021), x(0.028), y(-0.006)); }
      else { g.moveTo(x(-0.027), y(-0.006)); g.quadraticCurveTo(x(0.002), y(-0.02), x(0.031), y(-0.004)); }
      g.stroke();
      if (mujer && !dolor) { const v = feliz ? -0.006 : -0.004; g.beginPath(); g.moveTo(x(0.03), y(v)); g.lineTo(x(0.037), y(v + (feliz ? 0.002 : -0.004))); g.stroke(); }
    } else {
      const enoja = limitar(cara.giro - 0.3, 0, 0.4), pena = limitar(-cara.giro, 0, 0.4), A = 0.0182 * H, B = -0.0168 * (H + 1) / 2;   // techo y piso del ojo
      const ti = A * 0.62 - enoja * 0.012, tm = A - (enoja + pena) * 0.008, to = A * 0.86 - pena * 0.02;                                  // párpado: por dentro, al medio y por fuera
      const arriba = (d) => { g.bezierCurveTo(x(-0.027), y(ti * 0.7 + d), x(-0.016), y(ti + (tm - ti) * 0.75 + d), x(0.004), y(tm + d)); g.bezierCurveTo(x(0.016), y(tm + 0.001 + d), x(0.027), y(to + d), x(0.0315), y(0.003 + d * 0.4)); };
      const forma = () => { g.beginPath(); g.moveTo(x(-0.029), y(-0.003)); arriba(0); g.bezierCurveTo(x(0.031), y(-0.01), x(0.025), y(B), x(0.008), y(B)); g.bezierCurveTo(x(-0.012), y(B), x(-0.025), y(B * 0.85), x(-0.029), y(-0.003)); g.closePath(); };
      g.save(); forma(); g.clip();
      g.fillStyle = '#fdf4ec'; g.fillRect(X(-0.15), Y(0.24), L(0.3), L(0.2));
      const iy = 0.0005 - (cara.baja || 0), ix = 0.0005, el = (dx, dy, a, b, c, alfa = 1) => { g.globalAlpha = alfa; g.fillStyle = c; g.beginPath(); g.ellipse(x(ix) + L(dx), y(iy + dy), L(a), L(b), 0, 0, 7); g.fill(); g.globalAlpha = 1; };
      const chico = cara.boca === 'o' ? 0.86 : 1, rx = 0.0194 * chico, ry = 0.0245 * chico * (mujer ? 1.1 : 1), q = g.createLinearGradient(0, y(iy + ry), 0, y(iy - ry));
      q.addColorStop(0, mezcla(iris, '#0d0506', 0.9)); q.addColorStop(0.5, mezcla(iris, '#1c0b0a', 0.68)); q.addColorStop(1, mezcla(iris, '#4a2018', 0.3));
      el(0, 0, rx, ry, mezcla(iris, '#0b0404', 0.86)); el(0, -0.0006, rx * 0.86, ry * 0.88, q);           // borde e iris (oscuro arriba, claro abajo)
      el(0, 0.0004, rx * 0.36, ry * 0.52, '#0a0506');                                                   // pupila alta
      g.globalAlpha = 0.34; g.fillStyle = '#3a1a16'; g.beginPath(); g.moveTo(x(-0.034), y(0.03)); g.lineTo(x(-0.034), y(-0.002)); g.bezierCurveTo(x(-0.022), y(ti - 0.004), x(-0.01), y(tm - 0.0065), x(0.006), y(tm - 0.006)); g.quadraticCurveTo(x(0.024), y(to - 0.004), x(0.034), y(0.001)); g.lineTo(x(0.034), y(0.03)); g.closePath(); g.fill(); g.globalAlpha = 1;   // sombra del párpado
      el(-0.0062, 0.0066, 0.0034, 0.0046, '#ffffff'); el(0.006, -0.0088, 0.002, 0.0024, '#ffe9d2', 0.75);
      g.restore();
      // Pestañas: la línea gruesa de arriba, que engorda hacia afuera, y una fina abajo.
      g.fillStyle = linea; g.beginPath(); g.moveTo(x(-0.0315), y(-0.0045)); arriba(0.0044); g.lineTo(x(mujer ? 0.042 : 0.0365), y(mujer ? 0.0125 : 0.0062)); g.lineTo(x(0.0315), y(-0.0035));
      g.bezierCurveTo(x(0.027), y(to - 0.0025), x(0.016), y(tm - 0.0008), x(0.004), y(tm - 0.0012)); g.bezierCurveTo(x(-0.016), y(ti + (tm - ti) * 0.75 - 0.001), x(-0.026), y(ti * 0.6 - 0.002), x(-0.0315), y(-0.0045)); g.closePath(); g.fill();
      g.strokeStyle = mezcla(piel, '#2a0f0c', 0.75); g.lineWidth = L(0.002); g.beginPath(); g.moveTo(x(0.0285), y(-0.0095)); g.bezierCurveTo(x(0.024), y(B - 0.0006), x(0.014), y(B - 0.0006), x(0.002), y(B - 0.0006)); g.stroke();
    }
    // Ceja: una cuchilla larga, gruesa por dentro y en punta hacia afuera.
    const gr = mujer ? 0.0032 : 0.0054, giro = cara.giro + (dolor ? 0.05 : 0), c = (u, v) => [s * (X_OJO + u), H_CEJA + cara.ceja + v + u * giro - Math.max(0, u - 0.014) * giro * 0.45];
    pol([c(-0.036, -gr * 0.7), c(-0.0345, gr * 0.95), c(-0.012, gr * 1.15), c(0.014, gr * 1.2), c(0.041, gr * 0.1), c(0.014, -gr * 0.75), c(-0.012, -gr * 0.95)], pelo);
  }
  // ---- boca ----
  const hb = H_BOCA, trazo = (f, w = 0.0029, c = labio) => { g.strokeStyle = c; g.lineWidth = L(w); g.beginPath(); f(); g.stroke(); }, boca = dolor ? 'dientes' : cara.boca;
  const abierta = (camino, dientes) => { g.save(); g.beginPath(); camino(); g.closePath(); g.clip(); g.fillStyle = '#571a1c'; g.fillRect(X(-0.05), Y(hb + 0.04), L(0.1), L(0.08)); g.fillStyle = '#c9625c'; g.beginPath(); g.ellipse(X(0), Y(hb - 0.0215), L(0.015), L(0.0095), 0, 0, 7); g.fill(); g.fillStyle = '#fdf8f2'; g.fillRect(X(-0.05), Y(hb + 0.04), L(0.1), L(0.04 - dientes)); g.restore(); trazo(() => { camino(); g.closePath(); }, 0.0026, '#3a1214'); };
  if (boca === 'recta') trazo(() => { g.moveTo(X(-0.0205), Y(hb - 0.0006)); g.quadraticCurveTo(X(0), Y(hb + 0.0012), X(0.0205), Y(hb - 0.0006)); });
  if (boca === 'media') trazo(() => { g.moveTo(X(-0.031), Y(hb + 0.0035)); g.bezierCurveTo(X(-0.018), Y(hb - 0.0018), X(0.01), Y(hb - 0.0022), X(0.031), Y(hb + 0.0045)); g.lineTo(X(0.0335), Y(hb + 0.0068)); }, 0.0028);
  if (boca === 'pena') trazo(() => { g.moveTo(X(-0.017), Y(hb - 0.0045)); g.quadraticCurveTo(X(0), Y(hb + 0.005), X(0.017), Y(hb - 0.0045)); });
  if (boca === 'sonrisa') abierta(() => { g.moveTo(X(-0.029), Y(hb + 0.011)); g.quadraticCurveTo(X(0), Y(hb + 0.006), X(0.029), Y(hb + 0.011)); g.bezierCurveTo(X(0.024), Y(hb - 0.012), X(0.012), Y(hb - 0.021), X(0), Y(hb - 0.021)); g.bezierCurveTo(X(-0.012), Y(hb - 0.021), X(-0.024), Y(hb - 0.012), X(-0.029), Y(hb + 0.011)); }, -0.0005);
  if (boca === 'o') abierta(() => g.ellipse(X(0), Y(hb - 0.003), L(0.0135), L(0.0165), 0, 0, 7), 0.0085);
  if (boca === 'grito') abierta(() => { g.moveTo(X(-0.02), Y(hb + 0.008)); g.quadraticCurveTo(X(0), Y(hb + 0.0135), X(0.02), Y(hb + 0.008)); g.quadraticCurveTo(X(0.026), Y(hb - 0.014), X(0.016), Y(hb - 0.0185)); g.quadraticCurveTo(X(0), Y(hb - 0.0215), X(-0.016), Y(hb - 0.0185)); g.quadraticCurveTo(X(-0.026), Y(hb - 0.014), X(-0.02), Y(hb + 0.008)); }, 0.0035);
  if (boca === 'dientes') { const f = () => { g.moveTo(X(-0.022), Y(hb - 0.006)); g.quadraticCurveTo(X(0), Y(hb + 0.014), X(0.022), Y(hb - 0.006)); g.quadraticCurveTo(X(0), Y(hb - 0.0035), X(-0.022), Y(hb - 0.006)); }; g.fillStyle = '#fdf8f2'; g.beginPath(); f(); g.fill(); trazo(f, 0.0028, '#3a1214'); }
  if (mujer && ['recta', 'media', 'pena'].includes(boca)) { g.globalAlpha = 0.45; g.fillStyle = mezcla(piel, '#b02a30', 0.6); g.beginPath(); g.ellipse(X(0.001), Y(hb - 0.0045), L(0.0105), L(0.0036), 0, 0, 7); g.fill(); g.globalAlpha = 1; }
  else if (['recta', 'media', 'pena'].includes(boca)) { g.globalAlpha = 0.7; trazo(() => { g.moveTo(X(-0.0055), Y(hb - 0.0125)); g.lineTo(X(0.0055), Y(hb - 0.0125)); }, 0.0022, somb); g.globalAlpha = 1; }
  // ---- detalles ----
  const cica = mezcla(piel, '#a8323a', 0.5);
  if (ap.detalle === 1) { g.strokeStyle = mezcla(piel, '#ffffff', 0.15); g.lineWidth = L(0.005); g.beginPath(); g.moveTo(X(0.06), Y(0.204)); g.lineTo(X(0.07), Y(0.172)); g.stroke(); g.strokeStyle = cica; g.lineWidth = L(0.0032); g.beginPath(); g.moveTo(X(0.06), Y(0.204)); g.lineTo(X(0.07), Y(0.172)); g.moveTo(X(0.074), Y(0.119)); g.lineTo(X(0.077), Y(0.1)); g.stroke(); }
  if (ap.detalle === 2) { g.strokeStyle = cica; g.lineWidth = L(0.0034); g.beginPath(); g.moveTo(X(-0.043), Y(0.108)); g.lineTo(X(-0.08), Y(0.074)); for (const u of [0.25, 0.5, 0.75]) { const px = lerp(-0.043, -0.08, u), py = lerp(0.108, 0.074, u); g.moveTo(X(px - 0.004), Y(py + 0.005)); g.lineTo(X(px + 0.004), Y(py - 0.005)); } g.stroke(); }
  if (ap.detalle === 3) { const r = azarConSemilla(31); g.fillStyle = mezcla(piel, '#7a3010', 0.55); g.globalAlpha = 0.8; for (let k = 0; k < 30; k++) { const px = (r() - 0.5) * 0.15, py = 0.108 + (r() - 0.5) * 0.026 - Math.abs(px) * 0.06; g.beginPath(); g.arc(X(px), Y(py), L(0.0013 + r() * 0.0011), 0, 7); g.fill(); } g.globalAlpha = 1; }
  if (ap.detalle === 4) { g.strokeStyle = PANOS[ap.pano].color; g.lineCap = 'butt'; g.lineWidth = L(0.0075); g.beginPath(); for (const s of [1, -1]) { g.moveTo(X(s * 0.034), Y(0.107)); g.lineTo(X(s * 0.088), Y(0.115)); g.moveTo(X(s * 0.038), Y(0.093)); g.lineTo(X(s * 0.082), Y(0.099)); } g.stroke(); }
  if (ap.detalle === 6) { g.strokeStyle = '#1d1719'; g.lineWidth = L(0.007); g.beginPath(); g.moveTo(X(0.13), Y(0.158)); g.lineTo(X(0.053), Y(0.158)); g.lineTo(X(-0.12), Y(0.24)); g.stroke(); g.fillStyle = '#1d1719'; g.beginPath(); g.moveTo(X(0.017), Y(0.176)); g.lineTo(X(0.09), Y(0.172)); g.quadraticCurveTo(X(0.09), Y(0.118), X(0.055), Y(0.11)); g.quadraticCurveTo(X(0.02), Y(0.118), X(0.017), Y(0.176)); g.fill(); g.strokeStyle = '#4a3c3a'; g.lineWidth = L(0.0022); g.stroke(); }
  g.restore();
}
const carasHechas = new Map();
function texturaCara(ap) {
  const k = [ap.sexo, colorPiel(ap), colorOjos(ap), ap.colorPelo, ap.expresion, ap.detalle, ap.detalle === 4 ? ap.pano : 0, ap.peinado < 7 ? 1 : 0].join();
  if (!carasHechas.has(k)) {
    if (carasHechas.size > 24) { const [v, t] = carasHechas.entries().next().value; void t; carasHechas.delete(v); }   // el creador prueba muchas
    const c = document.createElement('canvas'); c.width = TAM * 4; c.height = TAM * 2; const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) pintarCara(g, i % 4, Math.floor(i / 4), ap, i);
    carasHechas.set(k, c);
  }
  const t = new THREE.CanvasTexture(carasHechas.get(k)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(0.25, 0.5);
  return t;
}

const ALZA = 0.05;   // radianes que se alza la cabeza
let texHalo = null;
function halo() {
  if (!texHalo) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,214,120,0.9)'); q.addColorStop(0.3, 'rgba(255,160,50,0.4)'); q.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); texHalo = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHalo, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(0.5); return s;
}

// modelo: grupo del personaje · huesos: Map nombre → hueso · reposo: Map nombre → matriz de reposo vista desde `modelo`
// · sexo · guia: { pos, pesos(i) } del cuerpo del pack (de ahí se copian los pesos).
export function crearProtagonista({ modelo, huesos, reposo, sexo, guia }) {
  const lista = [...huesos.values()], inversas = lista.map((b) => reposo.get(b.name).clone().invert()), extra = {};
  const matriz = new Map(reposo);
  for (const [n, [padre, p]] of Object.entries(HUESOS_EXTRA)) {
    const q = { x: p[0], y: p[1], z: p[2], w: null }; if (sexo === 'm') deformar(q);
    const b = new THREE.Bone(), m = new THREE.Matrix4().makeTranslation(q.x, q.y, q.z); b.name = n;
    new THREE.Matrix4().copy(matriz.get(padre)).invert().multiply(m).decompose(b.position, b.quaternion, b.scale);
    (extra[padre] || huesos.get(padre)).add(b); matriz.set(n, m); lista.push(b); inversas.push(m.clone().invert()); extra[n] = b; b.userData.q0 = b.quaternion.clone();
  }
  const enMochila = extra.farol.position.clone(), enCinto = (() => {
    const q = { x: FAROL_CINTO[0], y: FAROL_CINTO[1], z: FAROL_CINTO[2], w: null }; if (sexo === 'm') deformar(q);
    return V3(q.x, q.y, q.z).applyMatrix4(matriz.get(HUESOS_EXTRA.farol[0]).clone().invert());
  })();
  const indices = new Map(lista.map((b, i) => [b.name, i])), esqueleto = new THREE.Skeleton(lista, inversas);
  const malla = (mat, nombre) => { const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat); m.name = nombre; m.frustumCulled = false; m.bind(esqueleto, new THREE.Matrix4()); modelo.add(m); return m; };
  const cuerpo = malla(materialCuerpo(), 'protagonista'), cara = malla(materialCara(), 'protagonista_cara'), pelo = malla(materialCuerpo(false), 'protagonista_pelo');
  const luz = halo(); luz.position.y = -0.15 * FAROL; extra.farol.add(luz);

  let ap = null, claveG = '', claveC = '', cuadro = 0, tris = 0;
  function verCuadro(i) { cuadro = i; cara.material.map?.offset.set((i % 4) / 4, i < 4 ? 0.5 : 0); }
  function aplicar(a) {
    ap = a;
    const cg = JSON.stringify([colorPiel(a), a.peinado, a.colorPelo, a.tunica, a.pano, a.cuero, a.metal, a.piezas]);
    if (cg !== claveG) {
      claveG = cg;
      const T = [pieza(sexo, 'base', guia, PIEZA.base), pieza(sexo, 'orejas', guia, PIEZA.orejas),
        a.piezas.guantes ? pieza(sexo, 'guantes', guia, (t) => PIEZA.manos(t, Z.oscuro)) : pieza(sexo, 'manos', guia, (t) => PIEZA.manos(t, Z.piel))];
      for (const { id } of PIEZAS_P) if (id !== 'guantes' && a.piezas[id]) T.push(pieza(sexo, id, guia, PIEZA[id]));
      cuerpo.geometry.dispose(); cuerpo.geometry = juntar(T, colores(a), indices);
      pelo.geometry.dispose(); pelo.geometry = juntar([pieza(sexo, `pelo_${a.peinado}`, guia, PELOS[a.peinado] || PELOS[0])], colores(a), indices, null, sexo === 'm' ? V3(0, MENTON + 0.12, CZ - 0.055) : V3(0, MENTON + 0.18, CZ - 0.01));
      if (!cara.geometry.attributes.position) { cara.geometry = suavizar(juntar([pieza(sexo, 'cabeza', guia, cabeza)], null, indices, { y: MENTON - BASE_CARA - (sexo === 'm' ? 0.061 : 0), z: sexo === 'm' ? -0.085 : -0.04 })); }
      tris = [cuerpo, cara, pelo].reduce((q, m) => q + m.geometry.attributes.position.count, 0) / 3;
      luz.visible = !!a.piezas.farol; extra.farol.position.copy(a.piezas.mochila ? enMochila : enCinto);
    }
    const cc = [colorPiel(a), colorOjos(a), a.colorPelo, a.expresion, a.detalle, a.pano, a.peinado].join();
    if (cc !== claveC) { claveC = cc; const m = cara.material, habia = !!m.map; m.map?.dispose(); m.map = texturaCara(a); if (!habia) m.needsUpdate = true; verCuadro(a.expresion); }
  }

  // ---- movimiento propio: capa, farol y cara ----
  let t = Math.random() * 9, vuelo = 0, vVuelo = 0, yAntes = null, vy = 0, pestaneo = 2 + Math.random() * 3, dolor = 0, nAntes = -1;
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e = new THREE.Euler();
  // Orienta un hueso extra a medias entre seguir al cuerpo y colgar derecho (k = cuánto cuelga), con un vaivén (x, z).
  function colgar(b, k, tope, x, z) {
    b.parent.getWorldQuaternion(q1).invert(); modelo.getWorldQuaternion(q2); q3.setFromEuler(e.set(x, 0, z));
    q1.multiply(q2).multiply(q3);                                      // colgando derecho
    q2.copy(b.userData.q0).multiply(q3);                               // pegado al cuerpo
    const ang = q2.angleTo(q1); b.quaternion.copy(q2).slerp(q1, ang > 1e-4 ? Math.min(k, tope / ang) : 0);
  }
  // La cabeza mira un poco más arriba que en los clips (la traen gacha y, con la cámara desde arriba, se perdía la cara).
  const cab = huesos.get('Head'), qClip = new THREE.Quaternion(), qPuesto = new THREE.Quaternion(), ejeX = new THREE.Vector3();
  function alzarCabeza(k) {
    if (cab.quaternion.equals(qPuesto)) cab.quaternion.copy(qClip); else qClip.copy(cab.quaternion);   // si el clip no la movió, no se acumula
    cab.getWorldQuaternion(q1).invert(); modelo.getWorldQuaternion(q2); ejeX.set(1, 0, 0).applyQuaternion(q1.multiply(q2));
    cab.quaternion.multiply(q3.setFromAxisAngle(ejeX, -k)); qPuesto.copy(cab.quaternion);
  }
  function animar(dt, registro, raiz) {
    if (!ap || !cuerpo.visible) return;
    t += dt;
    if (!/^(Death|Dodge)/.test(registro?.anim || '')) alzarCabeza(ALZA);
    const an = registro?.anim || '', corre = /^Run/.test(an), anda = /Walk|Andando/.test(an), rueda = /Dodge/.test(an);
    if (raiz && dt > 0) { const y = raiz.position.y; if (yAntes != null && Math.abs(y - yAntes) < 1) vy += ((y - yAntes) / dt - vy) * Math.min(1, dt * 12); yAntes = y; }
    const caida = limitar(-vy * 0.1, -0.25, 0.8), meta = (corre ? 0.85 : anda ? 0.36 : rueda ? 0.5 : 0.05) + caida;
    vVuelo += ((meta - vuelo) * 60 - vVuelo * 9) * Math.min(dt, 0.04); vuelo += vVuelo * Math.min(dt, 0.04);
    const f = corre ? 11 : anda ? 6.5 : 1.7, amp = corre ? 0.13 : anda ? 0.08 : 0.022, onda = (k) => Math.sin(t * f - k * 1.1) * amp * (0.7 + k * 0.45), lado = (k) => Math.sin(t * f * 0.5 - k) * amp * 0.45;
    if (ap.piezas.capa) {
      colgar(extra.capa_1, 0.55, 0.5, vuelo * 0.5 + onda(0), lado(0));
      extra.capa_2.quaternion.copy(extra.capa_2.userData.q0).multiply(q3.setFromEuler(e.set(vuelo * 0.32 + onda(1), 0, lado(1))));
      extra.capa_3.quaternion.copy(extra.capa_3.userData.q0).multiply(q3.setFromEuler(e.set(vuelo * 0.12 + onda(2), 0, lado(2))));
    }
    if (ap.piezas.farol) { colgar(extra.farol, 0.9, 1.1, Math.sin(t * f * 0.95) * (corre ? 0.3 : anda ? 0.16 : 0.03) + vuelo * 0.2, Math.sin(t * f * 0.5 + 1) * (corre ? 0.2 : anda ? 0.12 : 0.03)); luz.material.opacity = 0.48 + Math.sin(t * 13) * 0.04 + Math.sin(t * 7.3) * 0.05; }
    // Cara
    if (registro && registro.n !== nAntes) { nAntes = registro.n; if (/^Hit/.test(an)) dolor = 0.45; }
    dolor -= dt; pestaneo -= dt; if (pestaneo < -0.12) pestaneo = 2.2 + Math.random() * 3.6;
    const c = /^Death/.test(an) ? CERRADOS : dolor > 0 ? DOLOR : /Attack|Spellcast|Shoot|Throw/.test(an) ? 3 : /^Block/.test(an) ? 5 : /Cheer/.test(an) ? 1 : pestaneo < 0 ? CERRADOS : ap.expresion;
    if (c !== cuadro) verCuadro(c);
  }
  function mostrar(si) { cuerpo.visible = cara.visible = pelo.visible = si; luz.visible = si && !!ap?.piezas.farol; }
  function quitar() { for (const m of [cuerpo, cara, pelo]) { m.removeFromParent(); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } for (const b of Object.values(extra)) b.removeFromParent(); luz.material.dispose(); esqueleto.dispose(); }
  return { cuerpo, cara, pelo, aplicar, animar, mostrar, quitar, huesos: extra, get cuadro() { return cuadro; }, get triangulos() { return tris; } };
}
const FRENTE = new THREE.Vector3(0, 0.12, 1).normalize();
// Lo que mira al frente se ilumina parejo; recién hacia los lados de la quijada cae la sombra, de golpe.
const aplanar = (v) => v.lerp(FRENTE, 0.8 * suave(limitar((v.z - 0.2) / 0.3, 0, 1))).normalize();
// Normales suaves para la cara: con cada triángulo plano, los ojos pintados se veían quebrados.
function suavizar(g) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map(), k = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) { const q = k(i); if (!m.has(q)) m.set(q, new THREE.Vector3()); m.get(q).add(V3(n.getX(i), n.getY(i), n.getZ(i))); }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.copy(m.get(k(i))).normalize(); aplanar(v); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
