// La primera cueva con el aspecto de la imagen del dueño (22-12): roca facetada de planos grandes, gris violeta que se va a
// azul noche, suelo café en manchas, musgo que chorrea en puntas, estalactitas lila, marcos de madera de mina con antorcha,
// un rayo de luz que entra por un hoyo con raíces, vetas de cobre, hongos naranjos y un arroyo con cascada.
// Es solo vista: por dónde se camina sigue saliendo de src/cueva.js (lo que estorba se agrega a sus obstáculos). Usa su
// propio azar, así no mueve recursos, cofres ni criaturas. Los datos van en datos/pisos/piso1.js → mina.
import * as THREE from 'three';
import { crearAcumulador, matriz as M, materialVivo } from './malla.js';
import { azarConSemilla, ruido3, lerp, limitar, suave } from './util.js';

const V3 = THREE.Vector3, V = (x, y, z) => new V3(x, y, z), Y = V(0, 1, 0);
// Número fijo entre 0 y 1 para cada faceta.
const revuelto = (a, b, c = 0) => { const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); };

export function crearMina(datos, { cx, hw, alto, techoEn, apertura, pasillos }) {
  const azar = azarConSemilla(datos.semilla), entre = (a, b) => a + (b - a) * azar();
  const C = Object.fromEntries(Object.entries(datos.colores).map(([k, v]) => [k, new THREE.Color(v)]));
  const acRoca = crearAcumulador(azar), acSuelo = crearAcumulador(azar), ac = crearAcumulador(azar);
  const cc = new THREE.Color(), n = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0);
  const luces = [], teas = [], apoyos = [], postes = [];

  // ---------- roca y suelo ----------
  // Junta de a 2×2 los cuadros de una grilla de puntos: los del medio quedan en el plano de las esquinas, así se ven planos
  // grandes sin cambiar cuántos triángulos hay. cerrada: la última columna sigue en la primera.
  function facetar(filas, cerrada = false) {
    const nI = filas.length, nJ = filas[0].length, medio = (p, a, b) => p.copy(a).add(b).multiplyScalar(0.5);
    const der = (j) => (j + 1 < nJ ? j + 1 : cerrada ? 0 : -1);
    for (let i = 0; i < nI; i++) for (let j = 0; j < nJ; j++) {
      const di = i % 2 && i + 1 < nI, dj = j % 2 && der(j) >= 0;
      if (di && dj) medio(filas[i][j], filas[i - 1][j - 1], filas[i + 1][der(j)]);
    }
    for (let i = 0; i < nI; i++) for (let j = 0; j < nJ; j++) {
      const di = i % 2 && i + 1 < nI, dj = j % 2 && der(j) >= 0;
      if (di && !dj) medio(filas[i][j], filas[i - 1][j], filas[i + 1][j]);
      else if (!di && dj) medio(filas[i][j], filas[i][j - 1], filas[i][der(j)]);
    }
  }
  // Un triángulo de src/cueva.js. que: 'roca' o 'suelo'. id: [fila, columna, 0|1] del triángulo chico en su grilla.
  function cara(a, b, c, que, H, id) {
    const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
    let h, h2;
    if (id) {
      const [i, j, t] = id, mitad = i % 2 === j % 2 ? t : i % 2 ? 0 : 1, I = i >> 1, K = (j >> 1) * 2 + mitad;
      h = revuelto(I, K, que === 'suelo' ? 5 : 1); h2 = revuelto(I, K, 9);
    } else { h = revuelto(Math.round(x * 1.5), Math.round(y * 1.5), Math.round(z * 1.5)); h2 = revuelto(h * 10, 3); }
    if (que === 'suelo') {
      const u = Math.abs(x - cx(-z)) / hw(-z), m = ruido3(x * 0.2, 3, z * 0.2) * 0.9 + (h - 0.5) * 0.7;   // manchas grandes de café
      cc.copy(m > 0.22 ? C.sueloClaro : m > -0.2 ? C.suelo : C.sueloOscuro);
      if (u > 0.72) cc.lerp(C.rocaOscura, limitar((u - 0.72) * 2.4, 0, 0.75));
      if (u > 0.5 && ruido3(x * 0.34, 8, z * 0.34) + (h2 - 0.5) * 0.5 > 0.28) cc.copy(h2 > 0.5 ? C.musgo : C.musgoOscuro);
      acSuelo.tri(a, b, c, cc.multiplyScalar(0.93 + h * 0.14), null, 0);
      return;
    }
    const k = limitar(y / Math.max(1, H) * 0.95 + ruido3(x * 0.16, y * 0.2, z * 0.16) * 0.55 + 0.08, 0, 1);
    cc.copy(C.roca).lerp(C.noche, k);
    if (h2 < 0.14) cc.lerp(C.rocaCafe, 0.5);
    acRoca.tri(a, b, c, cc.multiplyScalar(0.85 + h * 0.32), null, 0);
  }

  // ---------- piezas ----------
  // Roca de caras planas: base, cintura y una tapa plana inclinada. musgo: cuánto chorrea por los lados (0 = nada).
  function bloque({ x, y = -0.3, z, r, h, musgo = 0, lados = 0, chato = 1, oscura = 0, inclina = 0.35, acu = ac }) {
    const N = lados || 5 + Math.floor(azar() * 3), g0 = azar() * 6.28, ix = entre(-inclina, inclina), iz = entre(-inclina, inclina);
    const dx = entre(-0.18, 0.18) * r, dz = entre(-0.18, 0.18) * r, cintura = entre(0.45, 0.7), base = [], medio = [], tapa = [], caras = [];
    for (let k = 0; k < N; k++) {
      const a = g0 + (k + entre(-0.25, 0.25)) / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a) * chato, r0 = r * entre(0.95, 1.12), r1 = r * entre(0.86, 1.02), r2 = r * entre(0.52, 0.7);
      base.push(V(x + c * r0, y, z + s * r0));
      medio.push(V(x + c * r1 + dx * 0.5, y + h * (cintura + entre(-0.09, 0.09)), z + s * r1 + dz * 0.5));
      const px = c * r2, pz = s * r2;
      tapa.push(V(x + px + dx, y + h + px * ix + pz * iz, z + pz + dz));
    }
    const tono = C.roca.clone().lerp(C.noche, oscura).lerp(C.rocaCafe, azar() < 0.2 ? 0.45 : 0), claro = C.rocaClara.clone().lerp(C.noche, oscura * 0.8);
    const lado = (a, b, c, d) => {
      e1.subVectors(b, a); e2.subVectors(d, a); n.crossVectors(e1, e2).normalize();
      cc.copy(tono).lerp(claro, limitar(Math.abs(n.y) * 1.1 - 0.15, 0, 0.7)).multiplyScalar(entre(0.82, 1.15));
      acu.tri(a, b, c, cc, null, 0.05); acu.tri(a, c, d, cc, null, 0.05);
    };
    const centro = tapa.reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(N);
    for (let k = 0; k < N; k++) {
      const q = (k + 1) % N;
      lado(base[k], base[q], medio[q], medio[k]); lado(medio[k], medio[q], tapa[q], tapa[k]);
      caras.push({ p: medio[k].clone().add(medio[q]).add(tapa[q]).add(tapa[k]).multiplyScalar(0.25), n: n.clone().negate() });
      acu.tri(tapa[k], tapa[q], centro, cc.copy(claro), null, 0.06);
    }
    if (musgo) alfombra(tapa, medio, centro, musgo, acu);
    return { centro, alto: y + h, haciaLado: (d) => caras.reduce((m, c) => (c.n.dot(d) > m.n.dot(d) ? c : m)) };   // la cara de arriba que mira hacia d: ahí va el cobre
  }
  // Musgo sobre una tapa: la cubre y baja por los lados en puntas desparejas.
  function alfombra(tapa, abajo, centro, cuanto, acu = ac) {
    const N = tapa.length, sale = (p, f) => { const d = V(p.x - centro.x, 0, p.z - centro.z).normalize(); return p.clone().addScaledVector(d, f); };
    const borde = tapa.map((p) => { const q = sale(p, 0.05); q.y += 0.045; return q; }), c = centro.clone(); c.y += 0.06;
    for (let k = 0; k < N; k++) {
      const q = (k + 1) % N, a = borde[k], b = borde[q], puntas = Math.max(2, Math.round(a.distanceTo(b) / 0.26));
      acu.tri(a, b, c, C.musgoClaro, null, 0.16);
      for (let i = 0; i < puntas; i++) {
        const u0 = i / puntas, u1 = (i + 1) / puntas, p0 = a.clone().lerp(b, u0), p1 = a.clone().lerp(b, u1), f = cuanto * (i % 2 ? entre(0.1, 0.35) : entre(0.45, 1));
        const pie = sale(abajo[k].clone().lerp(abajo[q], (u0 + u1) / 2), 0.05), p = p0.clone().lerp(p1, entre(0.3, 0.7)).lerp(pie, f);
        acu.tri(p0, p, p1, azar() < 0.5 ? C.musgo : C.musgoOscuro, null, 0.2);
      }
    }
  }
  // Punta de piedra (estalactita hacia abajo con baja = true) de 5 o 6 caras, un poco quebrada.
  function punta({ x, y, z, r, h, baja = true, acu = ac }) {
    const N = 5 + Math.floor(azar() * 2), g0 = azar() * 6.28, s = baja ? -1 : 1, dx = entre(-0.12, 0.12) * h, dz = entre(-0.12, 0.12) * h, filas = [];
    for (const [u, f] of [[-0.25, 1.15], [0.12, 0.92], [entre(0.42, 0.55), entre(0.42, 0.55)]]) filas.push(Array.from({ length: N }, (_, k) => { const a = g0 + k / N * Math.PI * 2, rr = r * f * entre(0.88, 1.1); return V(x + Math.cos(a) * rr + dx * u * u, y + s * u * h, z + Math.sin(a) * rr + dz * u * u); }));
    const fin = V(x + dx, y + s * h, z + dz), t = azar();
    for (let k = 0; k < N; k++) {
      const q = (k + 1) % N, tono = cc.copy(baja ? C.estalactita : C.roca).lerp(k % 2 ? C.estalactitaOscura : C.rocaClara, 0.25 + 0.5 * revuelto(k, t)).clone();
      acu.cuad(filas[0][k], filas[0][q], filas[1][q], filas[1][k], tono, null, 0.1); acu.cuad(filas[1][k], filas[1][q], filas[2][q], filas[2][k], tono, null, 0.1);
      acu.tri(filas[2][k], filas[2][q], fin, tono, null, 0.1);
    }
  }
  const qV = new THREE.Quaternion(), dV = V(0, 0, 0);
  // Viga de madera con los cantos disparejos, de a hasta b.
  function viga(a, b, g, color = C.madera, g2 = g) {
    dV.subVectors(b, a); const l = dV.length(), geo = new THREE.BoxGeometry(g, l, g2, 1, 2, 1), p = geo.attributes.position, f = azar() * 9;
    for (let i = 0; i < p.count; i++) { const k = Math.round(p.getY(i) * 3) + (p.getX(i) > 0 ? 7 : 0) + (p.getZ(i) > 0 ? 13 : 0); p.setX(i, p.getX(i) * (0.88 + 0.26 * revuelto(k, f))); p.setZ(i, p.getZ(i) * (0.88 + 0.26 * revuelto(k, f, 2))); }
    ac.geo(geo, new THREE.Matrix4().compose(V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), qV.setFromUnitVectors(Y, dV.normalize()), V(1, 1, 1)), (c, nn) => (Math.abs(nn.z) > 0.6 ? color : cc.copy(color).lerp(C.maderaOscura, 0.45)), null, 0.2);
  }
  function tubito(pts, r0, r1, color, lados = 4) {
    const filas = pts.map((p, i) => {
      dV.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); qV.setFromUnitVectors(Y, dV);
      const r = lerp(r0, r1, i / (pts.length - 1)); return Array.from({ length: lados }, (_, k) => { const a = k / lados * 6.283; return V(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(qV).add(p); });
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < lados; k++) { const q = (k + 1) % lados; ac.cuad(filas[i][k], filas[i + 1][k], filas[i + 1][q], filas[i][q], color, null, 0.3); }
  }
  // Raíz que cuelga y se abre en ramas.
  function raiz(p, largo, r = 0.09, nivel = 0) {
    const pts = [p.clone()], tramos = 4 + Math.floor(azar() * 2); let q = p.clone(), dx = entre(-0.3, 0.3), dz = entre(-0.3, 0.3);
    for (let k = 0; k < tramos; k++) {
      dx = dx * 0.4 + entre(-0.42, 0.42); dz = dz * 0.4 + entre(-0.35, 0.35);
      q = q.clone().add(V(dx * largo / tramos, -largo / tramos, dz * largo / tramos)); pts.push(q);
      if (nivel < 2 && k > 0 && azar() < 0.62) raiz(q, largo * entre(0.3, 0.55), r * 0.55, nivel + 1);
    }
    tubito(pts, r, r * 0.2, cc.copy(C.raiz).lerp(C.musgo, azar() * 0.3).clone());
  }
  // Mata de hojas largas.
  function helecho(x, z, t, y = 0) {
    const N = 6 + Math.floor(azar() * 3), g0 = azar() * 6.28;
    for (let k = 0; k < N; k++) {
      const a = g0 + k / N * 6.28 + entre(-0.25, 0.25), c = Math.cos(a), s = Math.sin(a), l = t * entre(0.75, 1.15), an = t * entre(0.09, 0.13), alza = entre(0.75, 1.1), col = cc.copy(C.hoja).lerp(k % 2 ? C.musgoOscuro : C.musgoClaro, azar() * 0.6).clone();
      const eje = [[0, 0, 0.35], [0.35, 0.62 * alza, 1], [0.75, 0.78 * alza, 0.7], [1.05, 0.5 * alza, 0]].map(([d, h, w]) => [V(x + c * d * l, y + h * l, z + s * d * l), w * an]);
      for (let i = 0; i < 3; i++) {
        const [p, w] = eje[i], [q, w2] = eje[i + 1], P = (o, ww, f) => V(o.x - s * ww * f, o.y, o.z + c * ww * f), hondo = (o) => V(o.x, o.y - an * 0.35, o.z);
        ac.cuad(P(p, w, 1), P(q, w2, 1), hondo(q), hondo(p), col, null, 0.1); ac.cuad(hondo(p), hondo(q), P(q, w2, -1), P(p, w, -1), cc.copy(col).multiplyScalar(0.78).clone(), null, 0.1);
      }
    }
  }
  function honguito(x, z, h, y = 0) {
    const r = h * entre(0.5, 0.62), incl = entre(-0.12, 0.12), m = M(x, y, z, 1, 1, 1, azar() * 6, incl, incl);
    ac.geo(new THREE.CylinderGeometry(h * 0.1, h * 0.17, h * 0.8, 6).translate(0, h * 0.36, 0), m, C.tallo, null, 0.12);
    const perfil = [[0.001, 1], [0.45, 0.93], [0.85, 0.7], [1, 0.52]].map(([a, b]) => new THREE.Vector2(a * r, h * (0.42 + b * 0.58)));
    ac.geo(new THREE.LatheGeometry(perfil, 8), m, (c, nn) => cc.copy(C.hongo).lerp(C.hongoClaro, limitar(nn.y * 0.9 - 0.25, 0, 0.8)), cc.copy(C.hongo).multiplyScalar(0.12).clone(), 0.12);
    ac.geo(new THREE.LatheGeometry([new THREE.Vector2(r, h * 0.72), new THREE.Vector2(h * 0.1, h * 0.8)], 8), m, C.laminas, null, 0.1);
  }
  // Veta de cobre: puntas anaranjadas que salen de la roca en p, hacia la normal nn.
  function cobre(p, nn, t) {
    const lado = V(nn.z, 0, -nn.x).normalize(), up = V(0, 0, 0).crossVectors(nn, lado).normalize(), o = new THREE.Matrix4(), luz = C.cobre.clone().multiplyScalar(0.1);
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4 + entre(-0.3, 0.3), d = k ? t * entre(0.3, 0.62) : 0, g = t * (k ? entre(0.2, 0.34) : 0.44);
      const q = p.clone().addScaledVector(lado, Math.cos(a) * d).addScaledVector(up, Math.sin(a) * d).addScaledVector(nn, g * 0.15), dir = nn.clone().multiplyScalar(1.1).addScaledVector(lado, Math.cos(a) * d / t * 1.5).addScaledVector(up, Math.sin(a) * d / t * 1.5).normalize();
      o.compose(q, qV.setFromUnitVectors(Y, dir), V(g, g * 1.25, g));
      ac.geo(new THREE.OctahedronGeometry(1, 0).rotateY(azar() * 3), o, (c, m) => cc.copy(C.cobre).lerp(m.y > 0.1 ? C.cobreClaro : C.cobreOscuro, 0.25 + 0.6 * Math.abs(m.y)), luz, 0.16);
    }
  }
  // Marco de mina: dos postes, dintel y tirantes en diagonal, todo un poco chueco. ancho = de poste a poste.
  function marco({ s, dx = 0, ancho, h = 3, tea = 0, roto = false }, obstaculos) {
    const x = cx(s) + dx, z = -s, a = ancho / 2, g = 0.34, P = (q, y, f = 0) => V(x + q, y, z + f), t = () => entre(-0.08, 0.08);
    for (const l of [-1, 1]) {
      viga(P(l * a, -0.2, t()), P(l * (a - 0.12) + t(), h + 0.12, t()), g, C.madera, g * 0.9);
      viga(P(l * (a - 0.1), h - 1.05, 0.06), P(l * (a - 0.98), h - 0.02, 0.06), 0.2);
      obstaculos.push({ x: x + l * a, z, r: 0.24 });
      postes.push({ x: x + l * a, z, r: 1.1, y0: -1, y1: h + 0.3, poste: true });   // la cámara los rodea (cueva.limitarCamara)
      bloque({ x: x + l * (a + 0.28), z: z + entre(-0.35, 0.35), r: entre(0.4, 0.55), h: entre(0.6, 0.95), musgo: azar() < 0.5 ? 0.6 : 0 });
    }
    viga(P(-a - 0.5, h + 0.12 + t(), 0.05), P(a + 0.5, h + 0.12 + t(), 0.05), 0.36, C.madera, 0.4);
    if (roto) viga(P(-a - 0.35, h + 0.42, -0.2), P(a * 0.75, h + 0.95, -0.25), 0.3, C.madera, 0.28);
    if (tea) teas.push({ x: x + tea * a, y: h - 0.95, z: z + 0.66 });
  }

  // Contra qué queda la pared a esa altura: la busca en los anillos de roca de la cueva.
  let anillos = [];
  function pared(s, lado, y) {
    const f = anillos[limitar(Math.round(s / 0.7), 0, anillos.length - 1)].fila, c = cx(s); let m = null, d = 1e9;
    for (const p of f) if ((p.x - c) * lado > 0) { const e = Math.abs(p.y - y); if (e < d) { d = e; m = p; } }
    return m;
  }

  // ---------- lo que viste la cueva ----------
  // fijos: puntos que no se tapan (recursos, cofres, flechas clavadas). sitios: antorchas de pared [{ s, lado }].
  function vestir({ filas, L, rangos, obstaculos, fijos, sitios }) {
    anillos = filas;
    const lejosDe = (x, z, r) => fijos.every((p) => Math.hypot(p.x - x, p.z - z) > r + (p.r ?? 0.75));
    const cercaTea = (s, lado) => sitios.some((t) => t.lado === lado && Math.abs(t.s - s) < 1.5);
    const A = datos.arroyo, enAgua = (x, z, m = 0) => !!A && distArroyo(x, z).d < m;
    // Rocas grandes contra las dos paredes.
    for (const lado of [-1, 1]) for (let s = 1.2; s < L - 2.5;) {
      const sala = hw(s) > 5, r = sala ? entre(1.0, 1.75) : entre(0.7, 1.15), x = cx(s) + lado * (hw(s) + 0.3 + r * (sala ? 0.2 : 0.42)), z = -s;
      const abierta = lado > 0 && apertura(s) > 0.02;
      if (!abierta && lejosDe(x, z, r * 0.75) && !enAgua(x, z, 0.5)) {
        const h = cercaTea(s, lado) ? entre(0.7, 1.25) : sala ? entre(1.2, 3.6) : entre(0.8, 2.3);
        const b = bloque({ x, z, r, h, musgo: azar() < 0.42 ? entre(0.5, 0.95) : 0, oscura: azar() * 0.35 });
        if (sala && azar() < 0.75) { const r2 = r * entre(0.45, 0.7), x2 = x - lado * entre(0.3, 0.6), z2 = z + entre(-1, 1) * r; if (lejosDe(x2, z2, r2) && !enAgua(x2, z2, 0.4)) bloque({ x: x2, z: z2, r: r2, h: h * entre(0.25, 0.5), musgo: azar() < 0.35 ? 0.7 : 0 }); }
        if (azar() < 0.2 && h > 1.1) { const c = b.haciaLado(V(-lado, 0, entre(-0.2, 0.5)).normalize()); cobre(c.p, c.n, entre(0.24, 0.36)); }
      }
      s += r * entre(1.05, 1.6);
    }
    // Repisas con musgo que chorrea por la pared, puntas en el techo, matas y hongos naranjos.
    for (let s = 2; s < L - 3; s += entre(1.6, 3.4)) {
      const lado = azar() < 0.5 ? -1 : 1, H = alto(s), y = entre(0.42, 0.68) * H;
      if ((lado > 0 && apertura(s) > 0.02) || cercaTea(s, lado)) continue;
      const p = pared(s, lado, y), r = entre(0.6, hw(s) > 5 ? 1.35 : 0.85); if (!p) continue;
      bloque({ x: p.x + lado * 0.15, y: p.y - 0.45, z: -s, r, h: 0.5, musgo: entre(0.8, 1.5), inclina: 0.2, oscura: 0.45 });
      if (azar() < 0.4) helecho(p.x - lado * r * 0.3, -s, entre(0.3, 0.5), p.y + 0.08);
    }
    for (let k = 0; k < datos.puntas; k++) {
      const s = entre(1.5, L - 2), f = entre(-0.72, 0.72); if (f > -0.3 && apertura(s) > 0.02) continue;
      const w = hw(s) * f, H = techoEn(s, w), h = Math.min(entre(0.5, 2.1), H - 3.1); if (h < 0.35 || (datos.rayo && Math.hypot(s - datos.rayo.s, w - datos.rayo.dx) < 2.2)) continue;
      punta({ x: cx(s) + w, y: H + 0.75, z: -s, r: h * entre(0.2, 0.3), h: h + 0.75 });
      if (azar() < 0.6) punta({ x: cx(s) + w + entre(0.3, 0.6), y: H + 0.75, z: -s + entre(-0.4, 0.4), r: h * 0.17, h: h * 0.5 + 0.75 });
    }
    for (let k = 0; k < datos.matas; k++) {
      const s = entre(1.5, L - 3), lado = azar() < 0.5 ? -1 : 1, x = cx(s) + lado * (hw(s) - entre(0.05, 1.0)), z = -s;
      if ((lado > 0 && apertura(s) > 0.02) || !lejosDe(x, z, 0.45) || enAgua(x, z, 0.25)) continue;
      const q = azar(); if (q < 0.62) helecho(x, z, entre(0.35, 0.72)); else { honguito(x, z, entre(0.3, 0.55)); honguito(x + entre(0.2, 0.4), z + entre(-0.35, 0.35), entre(0.18, 0.32)); }
      if (azar() < 0.5) bloque({ x: x + entre(-0.6, 0.6), y: -0.12, z: z + entre(-0.5, 0.5), r: entre(0.15, 0.3), h: entre(0.18, 0.34) });
    }
    for (let k = 0; k < datos.piedritas; k++) { const s = entre(2, L - 4), x = cx(s) + entre(-0.8, 0.8) * hw(s), z = -s; if (!enAgua(x, z, 0.2) && lejosDe(x, z, 0.1)) bloque({ x, y: -0.06, z, r: entre(0.09, 0.24), h: entre(0.08, 0.15) }); }
    for (const m of datos.marcos) marco(m, obstaculos);
    // Los de los pasillos van anchos y un poco adentro: se entra en diagonal sin chocar con el poste.
    for (const P of Object.values(pasillos)) for (const c of P.centros) marco({ s: P.s0 + 0.2, dx: c, ancho: P.lw - 0.2, h: 3.1, tea: c === 0 ? -1 : 0, roto: c === 0 }, obstaculos);
    for (const g of datos.grupos || []) grupoRocas(g, obstaculos);
    for (const r of datos.ruedas || []) rueda(r);
    for (const [s, dx, h] of datos.hongos || []) honguito(cx(s) + dx, -s, h);
    if (datos.rayo) hoyo(datos.rayo);
    if (A) arroyo(A, obstaculos);
    for (const r of datos.repisas || []) bloque({ x: cx(r.s) + r.dx, z: -r.s, r: r.r, h: r.y + 0.3, musgo: 1.1, inclina: 0, lados: 7 });
  }
  // Rocas altas con vetas de cobre (como las de la izquierda de la imagen).
  function grupoRocas({ s, dx, rocas }, obstaculos) {
    for (const [ox, oz, r, h, veta = 0, musgo = 0] of rocas) {
      const x = cx(s) + dx + ox, z = -s + oz, b = bloque({ x, z, r, h, musgo, inclina: 0.25 });
      obstaculos.push({ x, z, r: r * 0.92 });
      if (veta) { const c = b.haciaLado(V(cx(s) - x, 0, 2.4).normalize()); cobre(c.p, c.n, veta); }
    }
  }
  function rueda({ s, dx, r, giro = 0.5, y = 0 }) {   // rueda de carreta apoyada, con dos tablas en el suelo
    const m = new THREE.Matrix4().compose(V(cx(s) + dx, y + r * 0.93, -s), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.28, giro, 0.12, 'YXZ')), V(1, 1, 1)), P = (a, d, f = 0) => V(Math.cos(a) * d, Math.sin(a) * d, f).applyMatrix4(m), N = 12;
    for (let k = 0; k < N; k++) viga(P(k / N * 6.283 - 0.02, r), P((k + 1) / N * 6.283 + 0.02, r), 0.15, k % 5 === 3 ? C.maderaOscura : C.madera, 0.17);
    for (let k = 0; k < 7; k++) viga(P(k / 7 * 6.283, 0.08), P(k / 7 * 6.283, r), 0.085, C.maderaOscura);
    ac.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8).rotateX(Math.PI / 2), m, C.madera, null, 0.2);
    const x = cx(s) + dx, z = -s; viga(V(x + 0.5, 0.06, z + 0.75), V(x + 1.75, 0.07, z + 0.45), 0.2, C.maderaOscura, 0.08); viga(V(x + 0.9, 0.12, z + 0.35), V(x + 1.55, 0.05, z + 1.0), 0.17, C.madera, 0.08);
  }

  // ---------- el hoyo del techo: cielo, raíces y rayo de luz ----------
  let grupoRayo = null;
  function hoyo({ s, dx, r, cae }) {
    const x = cx(s) + dx, z = -s, H = techoEn(s, dx) + 0.35, N = 9, borde = Array.from({ length: N }, (_, k) => { const a = k / N * 6.283, d = r * entre(0.75, 1.12); return V(x + Math.cos(a) * d, H + entre(-0.05, 0.05), z + Math.sin(a) * d * 0.8); });
    const cielo = new THREE.BufferGeometry(), pc = [], col = [];
    for (let k = 0; k < N; k++) { const a = borde[k], b = borde[(k + 1) % N], t = entre(0.85, 1.1); pc.push(x, H + 0.1, z, a.x, a.y, a.z, b.x, b.y, b.z); for (let q = 0; q < 3; q++) col.push(C.cielo.r * t, C.cielo.g * t, C.cielo.b * t); }
    cielo.setAttribute('position', new THREE.Float32BufferAttribute(pc, 3)); cielo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    grupoRayo = new THREE.Group(); grupoRayo.add(new THREE.Mesh(cielo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
    for (let k = 0; k < 13; k++) { const a = k / 13 * 6.283, d = r * entre(1.12, 1.4), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.85; bloque({ x: px, y: H + 0.55, z: pz, r: entre(0.45, 0.8), h: -entre(0.65, 1.15), oscura: 0.55, musgo: 0 }); }   // labio de roca
    for (let k = 0; k < 7; k++) { const a = entre(0, 6.283), d = r * entre(0.85, 1.35); raiz(V(x + Math.cos(a) * d, H + 0.1, z + Math.sin(a) * d * 0.8), entre(1.3, 2.9), entre(0.11, 0.18)); }
    for (let k = 0; k < 9; k++) {   // musgo que asoma por el borde
      const a = k / 9 * 6.283 + entre(-0.2, 0.2), d = r * 1.18, t = V(-Math.sin(a), 0, Math.cos(a) * 0.85), p = V(x + Math.cos(a) * d, H - 0.42, z + Math.sin(a) * d * 0.85), w = entre(0.3, 0.6);
      for (let i = -2; i < 2; i++) ac.tri(p.clone().addScaledVector(t, i * w * 0.5), p.clone().addScaledVector(t, (i + 1) * w * 0.5), p.clone().addScaledVector(t, (i + 0.5) * w * 0.5).add(V(0, -entre(0.2, 0.65), 0)), azar() < 0.5 ? C.musgo : C.musgoOscuro, null, 0.2);
    }
    // Haces: planos con brillo que se apagan hacia el suelo.
    const pr = [], cr = [], pie = V(x + cae.dx, 0, z + cae.dz), tono = C.rayo;
    // [ángulo, corrimiento, ancho, brillo]: cuatro que se ven anchos al venir por el camino y dos cruzados para verlos de lado.
    for (const [a, o, k, f] of [[-0.3, -0.5, 0.3, 0.2], [0.12, -0.06, 0.36, 0.26], [0.35, 0.34, 0.2, 0.2], [-0.12, 0.66, 0.24, 0.14], [1.35, 0.2, 0.34, 0.14], [1.8, -0.3, 0.26, 0.12]]) {
      const w0 = r * k, w1 = w0 * 2.3, c = Math.cos(a), sn = Math.sin(a), ox = a < 1 ? o * r : 0, oz = a < 1 ? 0 : o * r;
      const t0 = V(x + ox, H, z + oz), t1 = V(pie.x + ox * 2.1, 0.02, pie.z + oz * 2.1), P = (p, w) => p.clone().add(V(c * w, 0, sn * w));
      const q = [[P(t0, -w0), P(t0, 0), P(t0, w0)], [P(t1, -w1), P(t1, 0), P(t1, w1)]], b = [[f * 0.45, f, f * 0.45], [0, 0, 0]];
      for (const l of [0, 1]) for (const [i, m] of [[0, l], [0, l + 1], [1, l + 1], [0, l], [1, l + 1], [1, l]]) { pr.push(q[i][m].x, q[i][m].y, q[i][m].z); cr.push(tono.r * b[i][m], tono.g * b[i][m], tono.b * b[i][m]); }
    }
    const haz = new THREE.BufferGeometry(); haz.setAttribute('position', new THREE.Float32BufferAttribute(pr, 3)); haz.setAttribute('color', new THREE.Float32BufferAttribute(cr, 3));
    const luz = new THREE.Mesh(haz, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); luz.name = 'rayo'; luz.renderOrder = 3; grupoRayo.add(luz);
    for (const [f, k, al] of [[0.08, 2.4, 6.5], [0.45, 1.0, 5.5], [0.82, 1.3, 5]]) luces.push({ x: lerp(x, pie.x, f), y: lerp(H - 0.4, 0.4, f), z: lerp(z, pie.z, f), color: C.rayo, fuerza: k, alcance: al });
  }

  // ---------- el arroyo: baja de la pared, pasa por la sala y se pierde entre las rocas ----------
  let agua = null;
  const camino = datos.arroyo?.puntos.map(([s, dx, w]) => ({ x: cx(s) + dx, z: -s, w })) ?? [];
  function distArroyo(x, z) {   // d < 0 = en el agua
    let m = { d: 1e9 };
    for (let i = 0; i < camino.length - 1; i++) {
      const a = camino[i], b = camino[i + 1], ux = b.x - a.x, uz = b.z - a.z, t = limitar(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz), 0, 1), w = lerp(a.w, b.w, t);
      const d = Math.hypot(x - a.x - ux * t, z - a.z - uz * t) - w; if (d < m.d) m = { d, i, t, ux, uz, w };
    }
    return m;
  }
  const NIVEL = 0.055;   // el agua tapa apenas los pies: se cruza caminando
  function arroyo(A, obstaculos) {
    const grupo = new THREE.Group(), acA = crearAcumulador(azar), PA = 0.62, xs = camino.map((p) => p.x), zs = camino.map((p) => p.z);
    const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + 1.5, z0 = Math.min(...zs) - 2, z1 = Math.max(...zs) + 2;
    const nx = Math.ceil((x1 - x0) / PA), nz = Math.ceil((z1 - z0) / PA), P = (i, k) => { const x = x0 + i * PA + (revuelto(i, k) - 0.5) * 0.4, z = z0 + k * PA + (revuelto(k, i, 4) - 0.5) * 0.4; return V(x, NIVEL + (revuelto(i, k, 8) - 0.5) * 0.02, z); };
    const br = new THREE.Color();
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const t of [[P(i, k), P(i, k + 1), P(i + 1, k + 1)], [P(i, k), P(i + 1, k + 1), P(i + 1, k)]]) {
      const c = distArroyo((t[0].x + t[1].x + t[2].x) / 3, (t[0].z + t[1].z + t[2].z) / 3).d, dd = t.map((p) => distArroyo(p.x, p.z)); if (dd.every((q) => q.d > 0)) continue;
      t.forEach((p, m) => {   // las puntas que caen afuera se traen a la orilla: el borde queda parejo
        const q = dd[m]; if (q.d <= 0.06) return;
        const a = camino[q.i], ex = a.x + q.ux * q.t, ez = a.z + q.uz * q.t, l = (q.w + 0.06) / (q.w + q.d); p.set(ex + (p.x - ex) * l, 0.012, ez + (p.z - ez) * l);
      });
      cc.copy(C.agua).lerp(c > -0.3 ? C.aguaClara : C.aguaOscura, 0.15 + 0.45 * azar()); br.copy(cc).multiplyScalar(0.2);
      acA.tri(t[0], t[1], t[2], cc, br, 0.08);
    }
    // Orillas: piedras y musgo a los dos lados, con huecos para pasar.
    for (let i = 0; i < camino.length - 1; i++) {
      const a = camino[i], b = camino[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      for (const lado of [-1, 1]) for (let d = entre(0, 0.4); d < l; d += entre(0.45, 0.95)) {
        const w = lerp(a.w, b.w, d / l) + entre(0.05, 0.3), x = a.x + ux * d - uz * lado * w, z = a.z + uz * d + ux * lado * w;
        if (distArroyo(x, z).d < -0.05 || azar() < 0.2) continue;
        const r = entre(0.2, 0.42); bloque({ x, y: -0.1, z, r, h: entre(0.16, 0.34), musgo: azar() < 0.6 ? 0.9 : 0, inclina: 0.15 });
        if (azar() < 0.18) helecho(x - uz * lado * 0.3, z + ux * lado * 0.3, entre(0.28, 0.5));
      }
    }
    for (const [s, dx, r] of A.piedras) { const x = cx(s) + dx, z = -s; bloque({ x, y: -0.15, z, r, h: 0.32, inclina: 0, lados: 7 }); apoyos.push({ x, z, r: r * 0.85, y: 0.17 }); }
    const mAgua = acA.malla('vivo', luces); mAgua.name = 'arroyo'; grupo.add(mAgua);

    // Cascada: una hoja de agua que cae de la pared, con la textura bajando.
    const K = A.cascada, kx = cx(K.s) + K.dx, kz = -K.s, L2 = 128, H2 = 256, d = new Uint8Array(L2 * H2 * 4), tonos = [C.agua, C.aguaClara, C.espuma, C.aguaOscura].map((c) => c.clone().convertLinearToSRGB());
    // Franjas anchas y, encima, vetas largas en punta: las que se ven bajar.
    const pinta = (x, y, c) => { const o = (((y + H2) % H2) * L2 + ((x + L2) % L2)) * 4; d[o] = c.r * 255; d[o + 1] = c.g * 255; d[o + 2] = c.b * 255; d[o + 3] = 255; };
    const franja = (x) => [0, 1, 0, 3, 0, 1, 3, 0][Math.floor(x / L2 * 8)];
    for (let y = 0; y < H2; y++) for (let x = 0; x < L2; x++) pinta(x, y, tonos[franja(x)]);
    for (let k = 0; k < 13; k++) {
      const x = Math.floor(entre(2, L2 - 2)), y = Math.floor(azar() * H2), l = entre(45, 120), w = entre(2.4, 7), c = tonos[k % 13 < 4 ? 2 : k % 3 ? 1 : 3];
      for (let i = 0; i < l; i++) { const m = w * Math.min(1, i / l * 3, (1 - i / l) * 1.4); for (let q = -Math.round(m); q <= Math.round(m); q++) pinta(x + q, y + i, c); }
    }
    const tex = new THREE.DataTexture(d, L2, H2); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    const g = new THREE.BufferGeometry(), pos = [], uv = [], ind = [], perfil = [[0, K.alto, 0.7], [0.45, K.alto + 0.03, 0.82], [0.85, K.alto - 0.3, 0.9], [1.0, K.alto * 0.62, 0.95], [1.1, K.alto * 0.3, 1.02], [1.16, 0, 1.12]], S = 5;
    let v = 0; perfil.forEach(([sale, y, w], i) => { if (i) v += Math.hypot(sale - perfil[i - 1][0], y - perfil[i - 1][1]); for (let q = 0; q <= S; q++) { const u = q / S - 0.5; pos.push(kx - K.lado * (sale - Math.abs(u) * 0.22), y, kz + u * K.ancho * w); uv.push(q / S * 0.8, -v * 0.34); if (i && q) { const c = i * (S + 1) + q; ind.push(c - S - 2, c - 1, c, c - S - 2, c, c - S - 1); } } });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
    const caida = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); caida.name = 'cascada'; grupo.add(caida);
    // Rocas que la abrazan, con musgo, y la luz del agua.
    for (const [ox, oz, r, h] of [[0.1, -K.ancho * 0.95, 0.95, K.alto + 0.35], [0.1, K.ancho * 0.9, 0.75, K.alto + 0.1], [0.75, 0, 1.0, K.alto - 0.12], [-0.55, -K.ancho * 1.15, 0.6, K.alto * 0.45], [-0.6, K.ancho * 1.1, 0.55, K.alto * 0.3]]) { bloque({ x: kx + K.lado * ox, z: kz + oz, r, h: h + 0.3, musgo: ox < 0.5 ? 1 : 0, inclina: 0.15 }); if (ox < 0) obstaculos.push({ x: kx + K.lado * ox, z: kz + oz, r: r * 0.8 }); }
    const px = kx - K.lado * 1.35; luces.push({ x: px, y: 0.9, z: kz, color: C.aguaClara, fuerza: 1.1, alcance: 4.2 }); for (const p of camino.slice(1, -1)) luces.push({ x: p.x, y: 0.5, z: p.z, color: C.agua, fuerza: 0.5, alcance: 3.2 });
    // Espuma al pie y destellos que se van con la corriente.
    const ico = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), nv = ico.attributes.position.count, blanco = new Float32Array(nv * 3), brillo = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) { blanco.set([C.espuma.r, C.espuma.g, C.espuma.b], i * 3); brillo.set([C.espuma.r * 0.4, C.espuma.g * 0.42, C.espuma.b * 0.46], i * 3); }
    ico.setAttribute('color', new THREE.BufferAttribute(blanco, 3)); ico.setAttribute('brillo', new THREE.BufferAttribute(brillo, 3));
    const espuma = new THREE.InstancedMesh(ico, materialVivo(), 16), bolas = Array.from({ length: 16 }, () => ({ x: px + entre(-0.34, 0.3), z: kz + entre(-0.62, 0.62) * K.ancho, r: entre(0.09, 0.24), f: azar() * 6.28, v: entre(2.5, 4.5) })); espuma.frustumCulled = false;
    const rombo = new THREE.PlaneGeometry(1, 1, 2, 1).rotateX(-Math.PI / 2); { const p = rombo.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 0.4) p.setZ(i, p.getZ(i) * 0.15); }
    const destellos = new THREE.InstancedMesh(rombo, new THREE.MeshBasicMaterial({ color: C.aguaClara.clone().lerp(C.espuma, 0.22) }), 18), rumbos = Array.from({ length: 18 }, () => ({ u: azar(), o: entre(-0.7, 0.7), l: entre(0.22, 0.6), v: entre(0.7, 1.2) })); destellos.frustumCulled = false;
    grupo.add(espuma, destellos);
    const largos = camino.map((p, i) => (i ? Math.hypot(p.x - camino[i - 1].x, p.z - camino[i - 1].z) : 0)), total = largos.reduce((a, b) => a + b, 0), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), pv = V(0, 0, 0), sv = V(1, 1, 1);
    agua = { grupo, z: kz, x: px, animar(t) {
      tex.offset.y = (t * 0.95) % 1;
      bolas.forEach((b, i) => { const k = 0.65 + 0.45 * Math.abs(Math.sin(t * b.v + b.f)); espuma.setMatrixAt(i, m4.compose(pv.set(b.x, NIVEL + b.r * k * 0.5, b.z), q4.setFromAxisAngle(Y, b.f + t * 0.4), sv.setScalar(b.r * k))); });
      rumbos.forEach((r, i) => {
        let d = ((r.u + t * r.v * 0.045) % 1) * total, k = 1; while (k < camino.length - 1 && d > largos[k]) { d -= largos[k]; k++; }
        const a = camino[k - 1], b = camino[k], f = d / largos[k], w = lerp(a.w, b.w, f), ux = (b.x - a.x) / largos[k], uz = (b.z - a.z) / largos[k], vida = Math.sin(((r.u + t * r.v * 0.045) % 1) * 9 + i) * 0.5 + 0.5;
        destellos.setMatrixAt(i, m4.compose(pv.set(lerp(a.x, b.x, f) - uz * r.o * w, NIVEL + 0.025, lerp(a.z, b.z, f) + ux * r.o * w), q4.setFromAxisAngle(Y, Math.atan2(-uz, ux)), sv.set(r.l * (0.4 + vida), 1, 0.09 + 0.05 * vida)));
      });
      espuma.instanceMatrix.needsUpdate = destellos.instanceMatrix.needsUpdate = true;
    } };
    agua.animar(0);
  }

  // Junta todo en mallas con la luz pintada (antorchas, rayo, agua y la penumbra azul de la imagen).
  function mallas(escena, lucesPintadas) {
    const F = datos.penumbra, tono = (v) => new THREE.Color(...v), amb = { arriba: tono(F.arriba), abajo: tono(F.abajo), clave: tono(F.clave), dir: V(...F.dir).normalize() }, todas = [...lucesPintadas, ...luces];
    const roca = acRoca.malla('vivo', todas, amb), suelo = acSuelo.malla('vivo', todas, amb), adorno = ac.malla('vivo', todas, amb);
    roca.name = 'roca'; suelo.name = 'suelo'; adorno.name = 'mina'; escena.add(roca, suelo, adorno);
    if (grupoRayo) escena.add(grupoRayo); if (agua) escena.add(agua.grupo);
    return { roca, suelo, adorno };
  }
  return { facetar, cara, bloque, punta, vestir, mallas, luces, teas, postes, distArroyo,
    get cascada() { return agua ? { x: agua.x, y: 1, z: agua.z } : null; },   // para oírla (src/oido.js)
    apoyo(p) { let y = 0; for (const a of apoyos) if (Math.hypot(p.x - a.x, p.z - a.z) < a.r) y = a.y; return y; },
    actualizar(t, dt, pos) { if (agua && pos && Math.abs(pos.z - agua.z) < 45) agua.animar(t); if (grupoRayo) grupoRayo.children[1].material.color.setScalar(0.9 + 0.1 * Math.sin(t * 0.7)); },
  };
}
