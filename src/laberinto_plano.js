// Plano del piso 3 «El Laberinto» como datos puros (sin three.js, se prueba con node): la grilla de baldosas, las salas,
// la entrada, la puerta sellada al piso 4, las antorchas y los cofres. Sale IGUAL para todos los jugadores: todo nace de
// datos.semilla, con un azar propio por sistema (trazado, salas, vueltas, antorchas, cofres). Así, agregar algo
// después (trampas, mímicos, criaturas: etapas 2 y 3) no mueve los pasillos, y las bolsas y lo tirado (que se guardan
// por posición) siguen cayendo en el mismo lugar.
//
// Grilla: (2·ancho+1) × (2·largo+1) baldosas. Las impares en x y en z son CELDAS (pasillo de `celda` m); las pares
// son MUROS (`muro` m de grueso). Entre dos celdas vecinas hay una baldosa de muro que se abre o no (el «paso»); las
// baldosas par-par son pilares y quedan siempre (en las salas son columnas). x crece al este, z al sur: la entrada
// está al sur (z grande) y la puerta del piso 4 al norte (z chico). Coordenadas LOCALES, con la grilla centrada en 0.
import { azarConSemilla } from './util.js';

export const SOLIDO = 0, LIBRE = 1;
const DIRS = [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'o']];

export function generarPlano(datos) {
  const CW = datos.celdas.ancho, CH = datos.celdas.largo;
  const { celda, muro } = datos.medidas;
  const NX = 2 * CW + 1, NZ = 2 * CH + 1;
  const T = new Uint8Array(NX * NZ);
  const id = (i, j) => j * NX + i;
  const azar = (k) => azarConSemilla((datos.semilla * 7919 + k * 104729) >>> 0);
  const rTrazado = azar(1), rSalas = azar(2), rVueltas = azar(3), rAntorchas = azar(4), rCofres = azar(5), rMimicos = azar(6);
  const mezclar = (l, r) => { for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; };

  for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CW; cx++) T[id(2 * cx + 1, 2 * cz + 1)] = LIBRE;
  const dentro = (cx, cz) => cx >= 0 && cz >= 0 && cx < CW && cz < CH;
  const paso = (cx, cz, dx, dz) => id(2 * cx + 1 + dx, 2 * cz + 1 + dz);   // la baldosa entre (cx, cz) y su vecina
  const abierto = (cx, cz, dx, dz) => dentro(cx + dx, cz + dz) && T[paso(cx, cz, dx, dz)] === LIBRE;
  const abrir = (cx, cz, dx, dz) => { T[paso(cx, cz, dx, dz)] = LIBRE; };
  const salidas = (cx, cz) => DIRS.filter(([dx, dz]) => abierto(cx, cz, dx, dz)).length;

  // ---- salas: la de la entrada (3 × 2 celdas, al sur y al medio) y unas cuantas más, sin tocarse ----
  const m = Math.floor(CW / 2);
  const salas = [{ x0: m - 1, z0: CH - 2, w: 3, h: 2, tipo: 'entrada' }];
  const choca = (s) => salas.some((o) => s.x0 < o.x0 + o.w + 1 && o.x0 < s.x0 + s.w + 1 && s.z0 < o.z0 + o.h + 1 && o.z0 < s.z0 + s.h + 1);
  for (let intento = 0; intento < 300 && salas.length < 1 + datos.salas; intento++) {
    const w = rSalas() < 0.4 ? 3 : 2, h = w === 3 ? 2 : rSalas() < 0.4 ? 3 : 2;
    const s = { x0: Math.floor(rSalas() * (CW - w + 1)), z0: Math.floor(rSalas() * (CH - h - 1)), w, h, tipo: 'sala' };
    if (!choca(s)) salas.push(s);
  }
  const salaDe = (cx, cz) => salas.find((s) => cx >= s.x0 && cx < s.x0 + s.w && cz >= s.z0 && cz < s.z0 + s.h) || null;

  // ---- trazado: laberinto perfecto (backtracker con pila) desde la celda de la entrada ----
  const visto = new Uint8Array(CW * CH);
  const pila = [[m, CH - 1]];
  visto[(CH - 1) * CW + m] = 1;
  while (pila.length) {
    const [cx, cz] = pila[pila.length - 1];
    const libres = mezclar(DIRS.filter(([dx, dz]) => dentro(cx + dx, cz + dz) && !visto[(cz + dz) * CW + cx + dx]), rTrazado);
    if (!libres.length) { pila.pop(); continue; }
    const [dx, dz] = libres[0];
    abrir(cx, cz, dx, dz);
    visto[(cz + dz) * CW + cx + dx] = 1;
    pila.push([cx + dx, cz + dz]);
  }
  // Las salas se abren por dentro (los pilares quedan como columnas).
  for (const s of salas) {
    for (let cz = s.z0; cz < s.z0 + s.h; cz++) for (let cx = s.x0; cx < s.x0 + s.w; cx++) {
      if (cx + 1 < s.x0 + s.w) abrir(cx, cz, 1, 0);
      if (cz + 1 < s.z0 + s.h) abrir(cx, cz, 0, 1);
    }
  }
  // ---- vueltas: algunos callejones sin salida se abren hacia un vecino (menos ir y volver, más caminos) ----
  const callejones = [];
  for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CW; cx++) if (salidas(cx, cz) === 1) callejones.push([cx, cz]);
  for (const [cx, cz] of mezclar(callejones, rVueltas)) {
    const r = rVueltas();
    if (salidas(cx, cz) !== 1 || r >= datos.vueltas) continue;
    const cerradas = DIRS.filter(([dx, dz]) => dentro(cx + dx, cz + dz) && !abierto(cx, cz, dx, dz));
    if (!cerradas.length) continue;
    cerradas.sort((a, b) => salidas(cx + a[0], cz + a[1]) - salidas(cx + b[0], cz + b[1]));   // mejor hacia otro callejón
    abrir(cx, cz, cerradas[0][0], cerradas[0][1]);
  }

  // ---- distancias desde la entrada (en celdas) y comprobación: se llega a todas ----
  const dist = new Int16Array(CW * CH).fill(-1);
  const cola = [[m, CH - 1]];
  dist[(CH - 1) * CW + m] = 0;
  for (let q = 0; q < cola.length; q++) {
    const [cx, cz] = cola[q];
    for (const [dx, dz] of DIRS) {
      if (!abierto(cx, cz, dx, dz) || dist[(cz + dz) * CW + cx + dx] >= 0) continue;
      dist[(cz + dz) * CW + cx + dx] = dist[cz * CW + cx] + 1;
      cola.push([cx + dx, cz + dz]);
    }
  }
  const alcanzables = cola.length;

  // ---- medidas: bordes de cada baldosa (las impares miden `celda`, las pares `muro`), grilla centrada en 0 ----
  const bordes = (n) => { const b = [0]; for (let i = 0; i < n; i++) b.push(b[i] + (i % 2 ? celda : muro)); const t = b[n] / 2; return b.map((v) => v - t); };
  const xs = bordes(NX), zs = bordes(NZ);
  const centro = (cx, cz) => ({ x: (xs[2 * cx + 1] + xs[2 * cx + 2]) / 2, z: (zs[2 * cz + 1] + zs[2 * cz + 2]) / 2 });
  const H = celda / 2;

  // ---- puertas en el borde: la escalera que sube a La Caldera (sur) y la puerta sellada al piso 4 (norte) ----
  let cxSalida = 0, mejor = -1;
  for (let cx = 0; cx < CW; cx++) if (dist[cx] > mejor) { mejor = dist[cx]; cxSalida = cx; }
  const cE = centro(m, CH - 1), cS = centro(cxSalida, 0);
  const zonas = {
    llegada: { x: cE.x, z: cE.z + H - 2.2 },                     // al pie de la escalera, mirando al norte
    subida: { x: cE.x, z: cE.z + H - 0.9 },                      // E aquí: subir a La Caldera
    escalera: { i: 2 * m + 1, j: NZ - 1, x: cE.x, z: zs[NZ - 1] },
    puerta: { x: cS.x, z: cS.z - H + 0.9 },                      // E aquí: la puerta sellada (piso 4)
    puertaMuro: { i: 2 * cxSalida + 1, j: 0, x: cS.x, z: zs[1] },
    salida: { cx: cxSalida, cz: 0 },
  };

  // ---- antorchas en los muros: las de la sala de entrada vienen prendidas ----
  const antorchas = [];
  const alto = datos.antorchas.alto;
  const ponerAntorcha = (cx, cz, dx, dz, prendida) => {
    const c = centro(cx, cz);
    antorchas.push({ x: c.x + dx * (H - 0.13), y: alto, z: c.z + dz * (H - 0.13), nx: -dx, nz: -dz, prendida, cx, cz });
  };
  const sala0 = salas[0];
  // A los lados de la escalera, y en los muros de los costados de la sala de entrada.
  ponerAntorcha(m - 1, CH - 1, 0, 1, true); ponerAntorcha(m + 1, CH - 1, 0, 1, true);
  for (const [cx, dx] of [[sala0.x0, -1], [sala0.x0 + sala0.w - 1, 1]]) {
    if (!abierto(cx, CH - 2, dx, 0)) ponerAntorcha(cx, CH - 2, dx, 0, true);
    else if (!abierto(cx, CH - 1, dx, 0)) ponerAntorcha(cx, CH - 1, dx, 0, true);
  }
  const sep = datos.antorchas.separacion;
  const celdas = [];
  for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CW; cx++) if (salaDe(cx, cz) !== sala0) celdas.push([cx, cz]);
  for (const [cx, cz] of mezclar(celdas, rAntorchas)) {
    const lados = mezclar(DIRS.filter(([dx, dz]) => !abierto(cx, cz, dx, dz) && !(cx === cxSalida && cz === 0 && dz === -1)), rAntorchas);
    if (!lados.length) continue;
    const c = centro(cx, cz);
    if (antorchas.some((a) => Math.hypot(a.x - c.x, a.z - c.z) < sep)) continue;
    ponerAntorcha(cx, cz, lados[0][0], lados[0][1], false);
  }

  // ---- cofres: al fondo de los callejones más lejanos; si faltan, en las salas ----
  const cofres = [];
  const ponerCofre = (cx, cz, dx, dz) => {   // contra el muro (dx, dz), mirando hacia el otro lado
    const c = centro(cx, cz);
    const x = c.x + dx * (H - 0.55), z = c.z + dz * (H - 0.55);
    cofres.push({ x, z, giro: Math.atan2(-dx, -dz), uso: { x: x - dx * 0.95, z: z - dz * 0.95 }, cx, cz });
  };
  const fondos = [];
  for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CW; cx++) {
    if (salidas(cx, cz) !== 1 || salaDe(cx, cz) || dist[cz * CW + cx] < 4 || (cx === cxSalida && cz === 0)) continue;   // no delante de la puerta trabada
    fondos.push([cx, cz, dist[cz * CW + cx] + rCofres() * 3]);
  }
  fondos.sort((a, b) => b[2] - a[2]);
  for (const [cx, cz] of fondos) {
    if (cofres.length >= datos.cofres) break;
    if (cofres.some((o) => Math.abs(o.cx - cx) + Math.abs(o.cz - cz) < 3)) continue;
    const [dx, dz] = DIRS.find(([ddx, ddz]) => abierto(cx, cz, ddx, ddz));
    ponerCofre(cx, cz, -dx, -dz);
  }
  for (const s of salas.slice(1)) {
    if (cofres.length >= datos.cofres) break;
    const cx = s.x0 + Math.floor(rCofres() * s.w), cz = s.z0;
    if (!abierto(cx, cz, 0, -1)) ponerCofre(cx, cz, 0, -1);
  }
  // Cofres mímicos (etapa 3): datos.mimicos de los cofres son una criatura disfrazada (src/laberinto.js la pone en su
  // lugar y no deja ahí un cofre de verdad). Se eligen con su propio azar: los cofres y la huella no cambian.
  for (const k of mezclar([...cofres.keys()], rMimicos).slice(0, datos.mimicos ?? 0)) cofres[k].mimico = true;

  // Huella del plano: la prueba compara que salga igual en dos cargas.
  let huella = 2166136261;
  for (const v of T) huella = Math.imul(huella ^ v, 16777619) >>> 0;
  for (const a of antorchas) huella = Math.imul(huella ^ Math.round(a.x * 100 + a.z * 7), 16777619) >>> 0;
  for (const c of cofres) huella = Math.imul(huella ^ Math.round(c.x * 100 + c.z * 7), 16777619) >>> 0;

  // ---- consultas ----
  const buscar = (b, v) => { if (v < b[0] || v >= b[b.length - 1]) return -1; let i = 0; while (b[i + 1] <= v) i++; return i; };
  const baldosa = (x, z) => [buscar(xs, x), buscar(zs, z)];
  const solido = (i, j) => i < 0 || j < 0 || i >= NX || j >= NZ || T[id(i, j)] === SOLIDO;
  const solidoEn = (x, z) => { const [i, j] = baldosa(x, z); return solido(i, j); };
  const celdaEn = (x, z) => { const [i, j] = baldosa(x, z); return i % 2 && j % 2 ? { cx: (i - 1) / 2, cz: (j - 1) / 2 } : null; };

  return {
    NX, NZ, CW, CH, T, xs, zs, id, salas, zonas, antorchas, cofres, dist, alcanzables, huella,
    ancho: xs[NX] - xs[0], largo: zs[NZ] - zs[0],
    centro, abierto, salidas, salaDe, baldosa, solido, solidoEn, celdaEn,
  };
}
