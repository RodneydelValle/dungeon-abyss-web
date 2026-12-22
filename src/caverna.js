// La gran caverna que se ve desde la cornisa del piso 1 (pedido del dueño, 22-12: «quiero que se vea así», con una imagen
// de una cueva azul y violeta con hongos gigantes, cascadas, puentes, ruinas y antorchas). Es PAISAJE: no se camina, no
// choca y no da nada. Los números y colores están en datos/pisos/piso1.js → caverna.
// Todo sale en una sola malla con la luz pintada (src/malla.js) y se mueve en la GPU (agua, bruma, llamas y motas), así
// que cuesta poco y no agrega luces de verdad.
import * as THREE from 'three';
import { azarConSemilla, ruido3, suave, lerp, limitar } from './util.js';
import { crearAcumulador, hongo, cristales, matriz as M } from './malla.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Los tonos de hongos y cristales, listos para malla.js.
export function tonosDe(colores) {
  const C = (h) => new THREE.Color(h);
  return {
    violeta: { sombrero: C(colores.hongoVioleta), claro: C('#e08cff'), tallo: C('#7c62b0'), laminas: C('#c84cff') },
    magenta: { sombrero: C(colores.hongoMagenta), claro: C('#ff8ade'), tallo: C('#8a5c9c'), laminas: C('#ff48c4') },
    azul: { sombrero: C(colores.hongoAzul), claro: C('#8cc8ff'), tallo: C('#6474b8'), laminas: C('#4a9cff') },
    cian: C(colores.cristalCian), rosa: C(colores.cristalRosa), fuego: C('#ff9a3c'),
  };
}

export function crearCaverna(grupo, datos, { cx, hw, fuegos: fuegosCerca = [] }) {
  const rng = azarConSemilla(datos.semilla), entre = (a, b) => a + (b - a) * rng();
  const ac = crearAcumulador(rng), luces = [];
  const C = Object.fromEntries(Object.entries(datos.colores).map(([k, v]) => [k, new THREE.Color(v)]));
  const T = tonosDe(datos.colores);
  const { centro: O, radio: R, techo: TECHO, fondo: FONDO } = datos;
  const fuegos = [], brumas = [];   // [x, y, z, tamaño]
  const cc = new THREE.Color();

  // ---------- roca ----------
  // De lado, de violeta a azul según el ruido y la altura; arriba, musgo.
  const colorRoca = (p, n, musgo = 1) => {
    const m = ruido3(p.x * 0.06, p.y * 0.09, p.z * 0.06) * 0.5 + 0.5;
    cc.copy(C.roca).lerp(C.rocaAzul, limitar(m * 1.1 - p.y * 0.008, 0, 1));
    if (Math.abs(n.y) > 0.5 && p.y < TECHO - 14) cc.lerp(C.musgo, musgo * limitar((Math.abs(n.y) - 0.5) * 2.4, 0, 1));
    return cc;
  };
  const vn = V(0, 0, 0), u1 = V(0, 0, 0), u2 = V(0, 0, 0), ce = V(0, 0, 0);
  function cara(a, b, c, musgo = 1) {   // triángulo de roca mirando hacia el centro de la caverna
    vn.crossVectors(u1.subVectors(b, a), u2.subVectors(c, a)).normalize();
    ce.copy(a).add(b).add(c).divideScalar(3);
    const alReves = vn.x * (O.x + R.x * 0.35 - ce.x) + vn.y * (4 - ce.y) + vn.z * (O.z - ce.z) < 0;
    const col = colorRoca(ce, vn, musgo);
    if (alReves) ac.tri(a, c, b, col); else ac.tri(a, b, c, col);
  }

  // Pared del fondo: media elipse, con repisas y más angosta arriba (bóveda).
  function pared(a, y) {
    const c = Math.cos(a), s = Math.sin(a);
    let k = 1 + ruido3(c * 2.4 + 9, y * 0.045, s * 2.4) * 0.1 + ruido3(c * 7, y * 0.13, s * 7) * 0.035;
    k += (suave((((y + 50) / 13) % 1)) - 0.5) * 0.05;                       // repisas cada 13 m
    if (y > 12) k *= 1 - 0.32 * ((y - 12) / (TECHO - 12)) ** 2;
    return V(O.x + R.x * k * c, y + ruido3(c * 9, y * 0.2, s * 9) * 0.9, O.z - R.z * k * s);
  }
  const NA = 92, NY = 27, filas = [];
  for (let j = 0; j <= NY; j++) {
    const y = lerp(FONDO - 2, TECHO, j / NY), f = [];
    for (let i = 0; i <= NA; i++) f.push(pared(-Math.PI / 2 + (Math.PI * i) / NA, y));
    filas.push(f);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) {
    const a = filas[j][i], b = filas[j][i + 1], c = filas[j + 1][i + 1], d = filas[j + 1][i];
    if ((i + j) % 2) { cara(a, b, c, 0.18); cara(a, c, d, 0.18); } else { cara(a, b, d, 0.18); cara(b, c, d, 0.18); }
  }
  // Bóveda: del borde de arriba de la cornisa (donde termina el acantilado cercano) hasta la pared del fondo.
  const NU = 16, alto = (u, x, z) => TECHO + Math.sin(u * Math.PI) * 13 + ruido3(x * 0.07, 3, z * 0.07) * 4 * Math.sin(u * Math.PI);
  const boveda = filas[NY].map((q) => {
    const x0 = datos.bordeAlto(-q.z), f = [];
    for (let k = 0; k <= NU; k++) { const u = k / NU, x = lerp(x0, q.x, u); f.push(V(x, k === NU ? q.y : alto(u, x, q.z), q.z)); }
    return f;
  });
  for (let i = 0; i < NA; i++) for (let k = 0; k < NU; k++) {
    const a = boveda[i][k], b = boveda[i + 1][k], c = boveda[i + 1][k + 1], d = boveda[i][k + 1];
    cara(a, b, c, 0); cara(a, c, d, 0);
  }
  const estalactita = (x, y, z, l) => ac.geo(new THREE.ConeGeometry(l * entre(0.11, 0.17), l, 6, 2), M(x, y - l / 2 + 1, z, 1, 1, 1, rng() * 6, Math.PI + entre(-0.07, 0.07), entre(-0.07, 0.07)), (p, n) => colorRoca(p, n, 0), null, 0.3);
  for (let k = 0; k < datos.estalactitas; k++) {
    const i = Math.floor(entre(8, NA - 8)), j = 1 + Math.floor(rng() * (NU - 2)), q = boveda[i][j];
    estalactita(q.x + entre(-2, 2), q.y, q.z + entre(-2, 2), 3 + rng() ** 2 * 17);
  }

  // Pilar de roca que sube desde el fondo, con una meseta con musgo arriba.
  const pilares = [];
  function pilar(x, z, r, y) {
    const L = 11, alturas = [FONDO - 2, FONDO + 9, lerp(FONDO, y, 0.45), lerp(FONDO, y, 0.7), y - 5.5, y - 2, y - 0.35, y];
    const anchos = [1.7, 1.25, 0.86, 0.78, 0.86, 1.04, 1.06, 0.93], semilla = rng() * 50, anillo = [];
    alturas.forEach((h, q) => {
      const f = [];
      for (let j = 0; j < L; j++) {
        const a = (j / L) * Math.PI * 2, k = r * anchos[q] * (1 + ruido3(Math.cos(a) * 1.7 + semilla, h * 0.11, Math.sin(a) * 1.7) * 0.3);
        f.push(V(x + Math.cos(a) * k, h + (q > 0 && q < 6 ? ruido3(a * 2, h, semilla) * 1.3 : 0), z + Math.sin(a) * k));
      }
      anillo.push(f);
    });
    const colPilar = (p, n) => { colorRoca(p, n, 0); if (p.y > y - 1.2) cc.lerp(C.musgo, 0.75); return cc; };
    const poner = (a, b, c) => { vn.crossVectors(u1.subVectors(b, a), u2.subVectors(c, a)).normalize(); ce.copy(a).add(b).add(c).divideScalar(3); ac.tri(a, b, c, colPilar(ce, vn), null, 0.3); };
    for (let q = 0; q < alturas.length - 1; q++) for (let j = 0; j < L; j++) {
      const j2 = (j + 1) % L, a = anillo[q][j], b = anillo[q][j2], c = anillo[q + 1][j2], d = anillo[q + 1][j];
      poner(a, c, b); poner(a, d, c);
    }
    const tapa = V(x, y + 0.35, z), ult = anillo[alturas.length - 1];
    for (let j = 0; j < L; j++) ac.tri(tapa, ult[(j + 1) % L], ult[j], cc.copy(C.musgo).lerp(C.musgoClaro, rng() * 0.8), null, 0.25);
    const p = { x, y: y + 0.15, z, r };
    pilares.push(p);
    return p;
  }

  // ---------- madera, tela y fuego ----------
  const caja = (w, h, d, m, color, brillo) => ac.geo(new THREE.BoxGeometry(w, h, d), m, color, brillo, 0.25);
  // Viga entre dos puntos.
  const ejeY = V(0, 1, 0), qV = new THREE.Quaternion(), dV = V(0, 0, 0);
  function viga(a, b, grueso, color) {
    dV.subVectors(b, a); const l = dV.length();
    const m = new THREE.Matrix4().compose(V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), qV.setFromUnitVectors(ejeY, dV.normalize()), V(1, 1, 1));
    caja(grueso, l, grueso, m, color);
  }
  function antorcha(x, y, z, h = 2.4, fuerza = 1) {
    viga(V(x, y - 0.3, z), V(x, y + h, z), 0.26, C.madera);
    ac.geo(new THREE.CylinderGeometry(0.42, 0.22, 0.5, 6), M(x, y + h + 0.1, z), C.maderaOscura);
    fuegos.push([x, y + h + 0.75, z, 1.5]);
    luces.push({ x, y: y + h + 0.6, z, color: T.fuego, fuerza: 2.6 * fuerza, alcance: 13 });
  }
  function arbusto(x, y, z, t) {
    viga(V(x, y - 0.2, z), V(x + t * 0.1, y + t * 1.1, z), t * 0.16, C.maderaOscura);
    for (let k = 0; k < 4; k++) {
      const s = t * entre(0.45, 0.8);
      ac.geo(new THREE.IcosahedronGeometry(1, 1), M(x + entre(-0.6, 0.6) * t, y + t * entre(1.1, 1.7), z + entre(-0.6, 0.6) * t, s * 1.25, s * 0.72, s * 1.25, rng() * 6), (p, n) => cc.copy(C.hoja).lerp(C.musgoClaro, limitar(n.y, 0, 1) * 0.6), null, 0.3);
    }
  }
  // Puente colgante con tablas, cuerdas y una antorcha en cada punta.
  function puente(a, b, comba) {
    const A = V(a.x, a.y, a.z), B = V(b.x, b.y, b.z), largo = A.distanceTo(B), n = Math.round(largo / 0.75), lado = V(-(B.z - A.z), 0, B.x - A.x).normalize();
    const en = (u) => { const p = A.clone().lerp(B, u); p.y -= Math.sin(u * Math.PI) * comba; return p; };
    const giro = Math.atan2(B.x - A.x, B.z - A.z);
    for (let k = 0; k <= n; k++) {
      if (rng() < 0.05) continue;   // alguna tabla falta
      const p = en(k / n);
      caja(1.9 + rng() * 0.25, 0.14, 0.52, M(p.x, p.y, p.z, 1, 1, 1, giro + entre(-0.05, 0.05), 0, entre(-0.05, 0.05)), C.madera);
    }
    for (const s of [-1, 1]) for (const h of [0.05, 1.15]) for (let k = 0; k < 14; k++) {
      const p = en(k / 14).addScaledVector(lado, s), q = en((k + 1) / 14).addScaledVector(lado, s);
      p.y += h; q.y += h;
      viga(p, q, 0.09, C.cuerda);
      if (h > 1) viga(p, V(p.x, p.y - h, p.z), 0.07, C.cuerda);
    }
    for (const [q, u] of [[A, 0], [B, 1]]) for (const s of [-1, 1]) {
      const p = q.clone().addScaledVector(lado, s * 1.1);
      if (s > 0) antorcha(p.x, p.y, p.z, 2.2); else viga(V(p.x, p.y - 0.6, p.z), V(p.x, p.y + 1.9, p.z), 0.3, C.madera);
      if (u === 2) break;
    }
  }
  // Tarima de madera sobre postes, con baranda.
  function tarima(x, y, z, w, d, giro) {
    const m0 = M(x, y, z, 1, 1, 1, giro), en = (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m0);
    for (let k = 0; k < w / 0.6; k++) caja(0.54, 0.18, d, m0.clone().multiply(M(-w / 2 + 0.3 + k * 0.6, 0, 0)), C.madera);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) viga(en(sx * w * 0.44, 0.1, sz * d * 0.42), en(sx * w * 0.4, -9 - rng() * 4, sz * d * 0.36), 0.36, C.maderaOscura);
    for (const sz of [-1, 1]) {
      for (let k = 0; k <= 4; k++) viga(en(-w / 2 + (w * k) / 4, 0, sz * d / 2), en(-w / 2 + (w * k) / 4, 1.15, sz * d / 2), 0.15, C.madera);
      for (const h of [0.6, 1.1]) viga(en(-w / 2, h, sz * d / 2), en(w / 2, h, sz * d / 2), 0.11, C.madera);
    }
    const t = en(w * 0.44, 0, d / 2); antorcha(t.x, t.y, t.z, 2.3);
  }
  // Toldo de campamento: dos aguas de tela y postes.
  function toldo(x, y, z, giro, tela) {
    const m0 = M(x, y, z, 1, 1, 1, giro), en = (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) viga(en(sx * 2, -0.2, sz * 1.5), en(sx * 2, 2.1, sz * 1.5), 0.16, C.madera);
    const cumbre = [en(-2.5, 3.2, 0), en(2.5, 3.2, 0)];
    for (const sz of [-1, 1]) ac.cuad(cumbre[0], cumbre[1], en(2.5, 2, sz * 2), en(-2.5, 2, sz * 2), tela, cc.copy(tela).multiplyScalar(0.12).clone(), 0.2);
    caja(1, 0.8, 1, m0.clone().multiply(M(1.1, 0.3, 0.6)), C.madera); caja(0.7, 0.6, 0.7, m0.clone().multiply(M(-1, 0.2, 0.5, 1, 1, 1, 0.5)), C.maderaOscura);
    const f = en(0, 0.35, 3); fuegos.push([f.x, f.y + 0.3, f.z, 2.4]);
    luces.push({ x: f.x, y: f.y + 1, z: f.z, color: T.fuego, fuerza: 3.4, alcance: 15 });
  }

  // ---------- acueducto en ruinas ----------
  function acueducto({ a, b, y, arcos, alto: H, fondo = 4 }) {
    const A = V(a[0], y, a[1]), B = V(b[0], y, b[1]), W = A.distanceTo(B), paso = W / arcos, pil = paso * 0.24;
    const m0 = new THREE.Matrix4().makeRotationY(Math.atan2(-(B.z - A.z), B.x - A.x)).setPosition(A.x, y - H, A.z);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, H); sh.lineTo(W, H); sh.lineTo(W, 0);
    const hArco = H - 2.2 - (paso - pil) / 2;
    for (let k = arcos - 1; k >= 0; k--) {
      const x0 = k * paso + pil / 2, x1 = (k + 1) * paso - pil / 2, r = (x1 - x0) / 2;
      sh.lineTo(x1, 0); sh.lineTo(x1, hArco);
      for (let q = 1; q <= 9; q++) { const t = (q / 9) * Math.PI; sh.lineTo((x0 + x1) / 2 + Math.cos(t) * r, hArco + Math.sin(t) * r); }
      sh.lineTo(x0, 0);
    }
    sh.closePath();
    const piedra = (p, n) => { const f = ruido3(p.x * 0.35, p.y * 0.5, p.z * 0.35) * 0.5 + 0.5; cc.copy(C.piedra).lerp(C.rocaAzul, f * 0.55); if (n.y > 0.6) cc.lerp(C.musgo, 0.6); return cc; };
    ac.geo(new THREE.ExtrudeGeometry(sh, { depth: fondo, bevelEnabled: false }), m0, piedra, null, 0.24);
    for (let k = 0; k <= arcos; k++) {   // los pies bajan hasta el fondo, cada vez más anchos
      const x = k * paso, h = y - H - FONDO + 2;
      ac.geo(new THREE.BoxGeometry(pil * 1.12, h, fondo * 1.15, 1, 5, 1), m0.clone().multiply(M(x, -h / 2 + 0.1, fondo / 2)), piedra, null, 0.3);
      caja(pil * 1.45, 0.9, fondo * 1.4, m0.clone().multiply(M(x, 0.1, fondo / 2)), C.piedra);
    }
    for (const z of [0.25, fondo - 0.25]) for (let x = 0.5; x < W; x += 1.5) if (rng() < 0.72) caja(0.95, 0.7 + rng() * 0.8, 0.5, m0.clone().multiply(M(x, H + 0.4, z)), C.piedra);
    for (let k = 1; k < arcos; k += 2) { const p = V(k * paso, H, 0.3).applyMatrix4(m0); antorcha(p.x, p.y, p.z, 2.6, 1.3); }
  }
  // Torre en ruinas, con ventanas encendidas.
  function torre(x, y, z, r, h) {
    const piedra = (p, n) => { cc.copy(C.piedra).lerp(C.rocaAzul, (ruido3(p.x * 0.5, p.y * 0.6, p.z * 0.5) * 0.5 + 0.5) * 0.6); if (n.y > 0.7) cc.lerp(C.musgo, 0.5); return cc; };
    const giro = rng() * 1.5;
    ac.geo(new THREE.CylinderGeometry(r * 0.92, r, h, 8, 5), M(x, y + h / 2, z, 1, 1, 1, giro), piedra, null, 0.3);
    ac.geo(new THREE.CylinderGeometry(r * 1.16, r * 0.95, 1.3, 8), M(x, y + h + 0.5, z, 1, 1, 1, giro), piedra, null, 0.3);
    for (let k = 0; k < 8; k++) if (rng() < 0.75) { const a = (k / 8) * 6.283 + giro; caja(1, 1.2 + rng(), 0.8, M(x + Math.cos(a) * r, y + h + 1.7, z + Math.sin(a) * r, 1, 1, 1, -a), C.piedra); }
    for (let k = 0; k < 5; k++) {
      const a = Math.PI + entre(-0.9, 0.9), hy = y + h * entre(0.3, 0.88);   // miran hacia la cornisa (−x)
      caja(0.5, 1.7, 0.9, M(x + Math.cos(a) * r * 0.9, hy, z + Math.sin(a) * r * 0.9, 1, 1, 1, -a), T.fuego, cc.copy(T.fuego).multiplyScalar(1.3).clone());
      luces.push({ x: x + Math.cos(a) * (r + 1), y: hy, z: z + Math.sin(a) * (r + 1), color: T.fuego, fuerza: 1.2, alcance: 6 });
    }
  }

  // ---------- se arma el paisaje con los datos ----------
  for (const d of datos.pilares) {
    const p = pilar(d.x, d.z, d.r, d.y);
    for (const h of d.hongos || []) {
      const l = hongo(ac, rng, { x: p.x + h.x, y: p.y, z: p.z + h.z, alto: h.alto, r: h.r, dx: h.r * entre(-0.3, 0.3), dz: h.r * entre(-0.3, 0.3), tono: T[h.tono || 'violeta'], detalle: 14, fuerza: 1.25 });
      luces.push(l);
    }
    if (d.toldo) toldo(p.x + (d.toldo.x || 0), p.y, p.z + (d.toldo.z || 0), d.toldo.giro || 0, C[d.toldo.tela || 'tela']);
    if (d.torre) torre(p.x + (d.torre.x || 0), p.y - 0.4, p.z + (d.torre.z || 0), d.torre.r, d.torre.alto);
    if (d.tarima) tarima(p.x + d.tarima.x, p.y + 0.1, p.z + d.tarima.z, d.tarima.w, d.tarima.d, d.tarima.giro || 0);
    for (let k = 0; k < (d.cristales ?? 2); k++) {
      const a = rng() * 6.28, f = d.r * entre(0.45, 0.85), tono = rng() < 0.55 ? T.cian : T.rosa;
      luces.push(cristales(ac, rng, { x: p.x + Math.cos(a) * f, y: p.y, z: p.z + Math.sin(a) * f, alto: entre(1.4, 3.4), tono, cuantos: 5, fuerza: 1.3 }));
    }
    for (let k = 0; k < (d.arbustos ?? 1); k++) { const a = rng() * 6.28, f = d.r * entre(0.35, 0.8); arbusto(p.x + Math.cos(a) * f, p.y, p.z + Math.sin(a) * f, entre(0.9, 1.9)); }
  }
  for (const p of datos.puentes) {
    const A = pilares[p.de], B = pilares[p.a], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz);
    puente({ x: A.x + (dx / l) * A.r * 0.86, y: A.y + 0.15, z: A.z + (dz / l) * A.r * 0.86 }, { x: B.x - (dx / l) * B.r * 0.86, y: B.y + 0.15, z: B.z - (dz / l) * B.r * 0.86 }, p.comba);
  }
  datos.acueductos.forEach(acueducto);
  // Más pilares, hongos y cristales al azar hacia el fondo, lejos de lo puesto a mano.
  for (let k = 0, puestos = 0; k < 400 && puestos < datos.relleno; k++) {
    const x = entre(30, 92), z = entre(-128, 30), r = entre(2.6, 6), y = entre(-32, -6);
    if (((x - O.x) / R.x) ** 2 + ((z - O.z) / R.z) ** 2 > 0.66 || pilares.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 5)) continue;
    const p = pilar(x, z, r, y), n = 1 + Math.floor(rng() * 3);
    for (let q = 0; q < n; q++) {
      const rr = entre(1.6, 3.6);
      luces.push(hongo(ac, rng, { x: x + entre(-0.6, 0.6) * r, y: p.y, z: z + entre(-0.6, 0.6) * r, alto: rr * entre(1.6, 3.2), r: rr, tono: [T.violeta, T.magenta, T.azul][Math.floor(rng() * 3)], detalle: 10, fuerza: 1.1 }));
    }
    if (rng() < 0.6) luces.push(cristales(ac, rng, { x: x + entre(-0.5, 0.5) * r, y: p.y, z: z + entre(-0.5, 0.5) * r, alto: entre(1.5, 4), tono: rng() < 0.6 ? T.cian : T.rosa, fuerza: 1.2 }));
    puestos++;
  }

  // ---------- cascadas ----------
  const uT = { value: 0 };
  const niebla = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const matAgua = new THREE.ShaderMaterial({
    uniforms: { ...niebla(), uT: { value: 0 }, hondo: { value: new THREE.Color(datos.colores.agua) }, claro: { value: new THREE.Color(datos.colores.espuma) } },
    vertexShader: `varying vec2 vU; varying float vAncho; attribute float ancho; varying float vFogDepth;
      void main() { vU = uv; vAncho = ancho; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFogDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    // Franjas verticales de distinto tono que caen a distinta velocidad (agua «de cuchillo», como la pintura de la imagen).
    fragmentShader: `uniform float uT; uniform vec3 hondo, claro, fogColor; uniform float fogDensity; varying vec2 vU; varying float vAncho; varying float vFogDepth;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float u = vU.x * vAncho, col = floor(u * 1.6 + ruido(vec2(u * 0.7, vU.y * 0.12)) * 1.2);
        float v = vU.y + uT * (7.0 + h(vec2(col, 3.0)) * 4.0);
        float n = ruido(vec2(col * 7.3 + u * 0.9, v * 0.16)) * 0.6 + ruido(vec2(u * 3.0, v * 0.5)) * 0.4;
        vec3 c = mix(hondo, claro, smoothstep(0.32, 0.78, n * 0.75 + h(vec2(col, 9.0)) * 0.35));
        float borde = min(vU.x, 1.0 - vU.x) * vAncho + (ruido(vec2(vU.y * 0.35, uT * 1.5)) - 0.5) * 0.7;
        float a = smoothstep(0.05, 0.6, borde) * 0.94;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.6 * (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)));   // sin tono de película: el agua queda celeste viva
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  });
  matAgua.uniforms.uT = uT;
  const azulAgua = new THREE.Color('#5ab4ff');
  for (const c of datos.cascadas) {
    const pos = [], uv = [], an = [], idx = [], n = Math.max(6, Math.round((c.desde - c.hasta) / 4)), N = 5;
    for (let k = 0; k <= n; k++) {
      const u = k / n, y = lerp(c.desde, c.hasta, u), w = c.ancho * (0.82 + 0.3 * u) / 2, sal = -2.5 + 7 * suave(Math.min(1, u * 3));   // nace adentro de la roca y se separa al caer
      const p = c.angulo !== undefined ? pared(c.angulo, Math.min(y, c.desde - 3)) : V(c.x, y, c.z);
      const nx = O.x - p.x, nz = O.z - p.z, l = Math.hypot(nx, nz), ux = c.dir ? c.dir[0] : nx / l, uz = c.dir ? c.dir[1] : nz / l;
      for (let q = 0; q <= N; q++) {
        const f = q / N - 0.5, curva = (0.25 - f * f) * 2.4;
        pos.push(p.x + ux * (sal + curva) - uz * f * 2 * w, y, p.z + uz * (sal + curva) + ux * f * 2 * w);
        uv.push(q / N, y); an.push(w * 2);
      }
      if (k % 2 === 0) luces.push({ x: p.x + ux * (sal + 3), y, z: p.z + uz * (sal + 3), color: azulAgua, fuerza: 0.95, alcance: 9 + c.ancho * 1.6 });
      if (k === n) for (let q = 0; q < 6; q++) brumas.push([p.x + ux * (sal + 2) - uz * entre(-1, 1) * w * 1.3, y + entre(0, 3), p.z + uz * (sal + 2) + ux * entre(-1, 1) * w * 1.3, c.ancho * entre(1.1, 1.9)]);
    }
    for (let k = 0; k < n; k++) for (let q = 0; q < N; q++) { const a = k * (N + 1) + q, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('ancho', new THREE.Float32BufferAttribute(an, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, matAgua); m.name = 'cascada'; m.renderOrder = 1; grupo.add(m);
  }

  // El agua del fondo y la bruma que la tapa.
  {
    const g = new THREE.CircleGeometry(150, 40); g.rotateX(-Math.PI / 2);
    const lago = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: datos.colores.lago })); lago.position.set(O.x + 40, FONDO + 1, O.z); lago.name = 'lago'; grupo.add(lago);
    for (let k = 0; k < datos.bruma; k++) brumas.push([entre(12, 92), entre(FONDO + 3, FONDO + 17), entre(-125, 32), entre(16, 32)]);
  }

  // ---------- puntos de luz: llamas, bruma y motas (una pasada cada uno, todo en la GPU) ----------
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const escalaPx = { value: 600 };
  function puntos(lista, { color, alfa, mover, aditivo, titila }) {
    const n = lista.length, pos = new Float32Array(n * 3), dat = new Float32Array(n * 2), col = new Float32Array(n * 3);
    lista.forEach((p, i) => { pos.set(p.slice(0, 3), i * 3); dat[i * 2] = p[3]; dat[i * 2 + 1] = rng(); const q = p[4] || color; col.set([q.r, q.g, q.b], i * 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...niebla(), uT: { value: 0 }, escalaPx: { value: 0 }, mapa: { value: tex } },
      vertexShader: `attribute vec2 dat; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uT, escalaPx, fogDensity;
        void main() { float f = dat.y * 6.283; vec3 p = position; ${mover}
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z; vC = color;
          vA = ${alfa.toFixed(3)} * (${titila}) * exp(-fogDensity * fogDensity * d * d * ${aditivo ? '0.8' : '0.25'}) * smoothstep(0.5, ${aditivo ? '1.5' : '14.0'}, d);
          gl_PointSize = min(700.0, dat.x * escalaPx / max(0.2, d)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D mapa; varying vec3 vC; varying float vA;
        void main() { gl_FragColor = vec4(vC, texture2D(mapa, gl_PointCoord).a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: true, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    m.uniforms.uT = uT; m.uniforms.escalaPx = escalaPx;
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = aditivo ? 3 : 2; grupo.add(pts);
    return pts;
  }
  const llama = 'p.y += sin(uT * 9.0 + f) * 0.06;', tiembla = '0.82 + 0.12 * sin(uT * 13.0 + f * 3.0) + 0.06 * sin(uT * 29.0 + f * 7.0)';
  fuegos.push(...fuegosCerca);   // las llamas de la cornisa, en la misma pasada
  puntos(fuegos.map(([x, y, z, t]) => [x, y, z, t * 4.2]), { color: new THREE.Color('#ff7a22'), alfa: 0.5, mover: llama, aditivo: true, titila: tiembla });
  puntos(fuegos.map(([x, y, z, t]) => [x, y, z, t]), { color: new THREE.Color('#ffe2a0'), alfa: 1, mover: llama, aditivo: true, titila: tiembla });
  puntos(brumas, { color: new THREE.Color(datos.colores.bruma), alfa: 0.17, mover: 'p.x += sin(uT * 0.07 + f) * 3.0; p.y += sin(uT * 0.11 + f * 2.0) * 1.2;', aditivo: false, titila: '1.0' });
  const motas = [];
  for (let k = 0; k < datos.motas; k++) {
    const cerca = k < datos.motas * 0.45, s = entre(2, 100);
    motas.push([cerca ? cx(s) + hw(s) + entre(-2, 14) : entre(14, 70), cerca ? entre(0.3, 7) : entre(-22, 20), cerca ? -s : entre(-110, 12), cerca ? entre(0.05, 0.13) : entre(0.2, 0.5), [T.violeta.claro, T.cian, T.rosa, T.azul.claro][k % 4]]);
  }
  puntos(motas, { color: T.cian, alfa: 0.9, mover: 'p += vec3(sin(uT * 0.23 + f * 3.0), sin(uT * 0.31 + f * 5.0), cos(uT * 0.19 + f * 7.0)) * 1.4;', aditivo: true, titila: '0.5 + 0.5 * sin(uT * (0.7 + dat.y) + f * 9.0)' });

  const paisaje = ac.malla('pintado', luces, {
    arriba: new THREE.Color(...datos.luz.arriba), abajo: new THREE.Color(...datos.luz.abajo), clave: new THREE.Color(...datos.luz.clave), dir: V(...datos.luz.dir).normalize(),
  });
  paisaje.name = 'gran_caverna';
  grupo.add(paisaje);

  return {
    luces, triangulos: ac.triangulos, fuegos: fuegos.length,
    actualizar(t) { uT.value = t; escalaPx.value = innerHeight * 0.83; },   // 0,83 ≈ 1 / (2·tan(62° / 2)): el campo de visión del juego
  };
}
