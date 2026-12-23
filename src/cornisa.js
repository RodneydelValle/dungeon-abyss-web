// Lo que viste la cornisa del piso 1, donde la cueva se abre hacia la gran caverna (src/caverna.js): baranda de postes y
// cuerda, antorchas, estandartes, enredaderas que cuelgan del saliente, pasto y hongos que brillan. Nada de esto choca: va
// pegado a la roca o detrás del borde. Tiene su propio azar, así no mueve los recursos ni el decorado de siempre.
import * as THREE from 'three';
import { ruido3 } from './util.js';
import { hongo, matriz as M } from './malla.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function decorarCornisa(ac, rng, { datos, tonos: T, cx, hw, L, apertura, bordeTecho, libre, soloAbierto = false }) {
  const entre = (a, b) => a + (b - a) * rng();
  const C = Object.fromEntries(Object.entries(datos.colores).map(([k, v]) => [k, new THREE.Color(v)]));
  const cc = new THREE.Color(), fuegos = [], luces = [], antorchas = [], copas = [];   // copas: sombreros que la cámara tiene que esquivar
  const qV = new THREE.Quaternion(), dV = V(0, 0, 0), ejeY = V(0, 1, 0);
  function viga(a, b, g, color) {
    dV.subVectors(b, a); const l = dV.length();
    ac.geo(new THREE.BoxGeometry(g, l, g), new THREE.Matrix4().compose(V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), qV.setFromUnitVectors(ejeY, dV.normalize()), V(1, 1, 1)), color, null, 0.3);
  }
  const borde = (s) => cx(s) + hw(s) + 0.5;

  // ---------- baranda y antorchas ----------
  for (const [a, b] of datos.ventanas) {
    let antes = null, k = 0;
    for (let s = a + 1.6; s < b - 1; s += 2.1, k++) {
      const x = borde(s) + entre(-0.08, 0.08), z = -s, tea = k % 4 === 1, h = tea ? 2.25 : entre(1.1, 1.3);
      viga(V(x, -0.2, z), V(x + entre(-0.06, 0.06), h, z + entre(-0.05, 0.05)), tea ? 0.17 : 0.15, C.madera);
      if (tea) {
        ac.geo(new THREE.CylinderGeometry(0.17, 0.09, 0.26, 6), M(x, h + 0.08, z), C.maderaOscura);
        fuegos.push([x, h + 0.36, z, 0.55]);
        const l = { x, y: h + 0.4, z, color: T.fuego, fuerza: 1.5, alcance: 8 };
        luces.push(l); antorchas.push(l);
      }
      if (antes) for (const hh of [0.5, 0.98]) for (let q = 0; q < 4; q++) {
        const p = (u) => V(antes.x + (x - antes.x) * u, hh - Math.sin(u * Math.PI) * 0.16, antes.z + (z - antes.z) * u);
        viga(p(q / 4), p((q + 1) / 4), 0.05, C.cuerda);
      }
      antes = { x, z };
    }
  }

  // ---------- estandartes: paño rojo con el emblema de la Compañía (rombo y dos puntas que bajan) ----------
  for (const { s, lado = 1 } of datos.estandartes || []) {
    const x = lado > 0 ? borde(s) + 0.35 : cx(s) - hw(s) - 0.05, z = -s, h = 3.5, w = 0.95, l = 2.1, giro = lado > 0 ? -0.35 : 0.5;
    const m0 = M(x, 0, z, 1, 1, 1, giro), en = (lx, ly, lz = 0) => V(lx, ly, lz).applyMatrix4(m0);
    viga(en(0, -0.3), en(0, h + 0.25), 0.13, C.madera);
    viga(en(-0.1, h), en(w + 0.2, h), 0.09, C.maderaOscura);
    const N = 7, fila = (k) => { const y = h - 0.05 - (l * k) / N, o = Math.sin(k * 0.9) * 0.07; return [en(0.12, y, o), en(0.12 + w / 2, y - (k === N ? -0.32 : 0), o + 0.05), en(0.12 + w, y, o)]; };
    for (let k = 0; k < N; k++) {
      const a = fila(k), b = fila(k + 1), roja = cc.copy(C.telaRoja).multiplyScalar(k % 2 ? 0.9 : 1.05), br = roja.clone().multiplyScalar(0.16);
      ac.cuad(a[0], b[0], b[1], a[1], roja, br, 0.12); ac.cuad(a[1], b[1], b[2], a[2], roja, br, 0.12);
    }
    const oro = C.oro, brO = oro.clone().multiplyScalar(0.35), e = (px, py) => [en(0.12 + w / 2 + px, h - 0.85 + py, 0.17), en(0.12 + w / 2 + px, h - 0.85 + py, -0.1)];
    for (const cara of [0, 1]) {
      const p = (px, py) => e(px, py)[cara];
      ac.cuad(p(0, 0.3), p(0.17, 0.08), p(0, -0.14), p(-0.17, 0.08), oro, brO, 0.05);
      for (const yy of [-0.12, -0.34]) for (const q of [-1, 1]) ac.cuad(p(0, yy - 0.22), p(q * 0.28, yy + 0.02), p(q * 0.28, yy + 0.12), p(0, yy - 0.1), oro, brO, 0.05);
    }
  }

  // ---------- enredaderas de hojas doradas en el borde del saliente ----------
  for (let s = 1; s < L; s += entre(0.16, 0.34)) {
    if (apertura(s) < 0.45) continue;
    const p = bordeTecho(s), piso = 2.75 + (ruido3(s * 0.5, 4, 1) + 1) * 0.5, largo = Math.min(p.y - piso, 0.35 + rng() ** 1.6 * 2.6);
    if (largo < 0.2) continue;
    let x = p.x + entre(-0.5, 0.35), z = p.z + entre(-0.15, 0.15), y = p.y + 0.25;
    const fin = p.y - largo, base = rng();
    while (y > fin) {
      const t = entre(0.09, 0.17), a = rng() * 6.28, dx = Math.cos(a) * t, dz = Math.sin(a) * t;
      cc.copy(base < 0.62 ? C.enredadera : C.musgoClaro).lerp(C.hoja, rng() * 0.45);
      ac.cuad(V(x, y + t * 0.3, z), V(x + dx - dz * 0.5, y - t * 0.4, z + dz + dx * 0.5), V(x + dx * 1.5, y - t * 1.3, z + dz * 1.5), V(x + dx + dz * 0.5, y - t * 0.4, z + dz - dx * 0.5), cc, cc.clone().multiplyScalar(0.12), 0.35);
      y -= entre(0.06, 0.12); x += entre(-0.025, 0.025); z += entre(-0.025, 0.025);
    }
  }

  // ---------- pasto en matas ----------
  for (let k = 0; k < datos.pasto; k++) {
    const s = entre(0.8, L - 1), ap = apertura(s);
    if (rng() > 0.25 + ap * 0.75 || (soloAbierto && ap < 0.05)) continue;
    const lado = rng() < (ap > 0.5 ? 0.62 : 0.5) ? 1 : -1, u = 1 - rng() ** 2 * 0.75;   // más contra las orillas que al medio
    const x = cx(s) + lado * (hw(s) * u + (lado > 0 ? ap * entre(0, 1.5) : -0.15)), z = -s, t = entre(0.13, 0.36) * (0.7 + ap * 0.4);
    if (ruido3(x * 0.5, 2, z * 0.5) < -0.25) continue;
    for (let q = 0; q < 5; q++) {
      const a = rng() * 6.28, g = 0.028 + t * 0.07, ix = Math.cos(a) * t * entre(0.15, 0.7), iz = Math.sin(a) * t * entre(0.15, 0.7), bx = x + entre(-0.1, 0.1), bz = z + entre(-0.1, 0.1);
      cc.copy(C.musgo).lerp(C.musgoClaro, rng()).lerp(C.enredadera, rng() * 0.3);
      ac.tri(V(bx - Math.sin(a) * g, 0, bz + Math.cos(a) * g), V(bx + Math.sin(a) * g, 0, bz - Math.cos(a) * g), V(bx + ix, t * entre(0.8, 1.25), bz + iz), cc, null, 0.3);
    }
  }

  // ---------- hongos que brillan, pegados a la roca o detrás del borde ----------
  const nombres = ['violeta', 'magenta', 'azul'];
  for (let s = 5, lado = -1; s < L - 4; s += entre(1.6, 3.2), lado = -lado) {
    const ap = apertura(s), afuera = lado > 0 && ap > 0.4, ancho = hw(s);
    const x = cx(s) + lado * (ancho + (afuera ? entre(1.0, 1.5) : -0.05)), z = -s;
    if ((soloAbierto && ap < 0.05) || (!afuera && !libre(x, z, 0.9))) continue;
    const alto = afuera ? entre(0.7, 1.7) : ancho > 5 ? entre(1.8, 3.9) : entre(0.7, 1.15), r = alto * entre(0.3, 0.42), tono = T[nombres[Math.floor(rng() * 2.6)]];
    const dx = -lado * r * (afuera ? -0.2 : 0.55);
    if (!afuera && ancho > 5) copas.push({ x: x + dx, z, r: r * 1.1 + 0.35, y0: alto - r * 0.9, y1: alto + 0.3 });
    luces.push(hongo(ac, rng, { x, y: afuera ? -0.1 : 0, z, alto, r, dx, dz: entre(-0.3, 0.3) * r, tono, detalle: 10, fuerza: 0.62 }));
    for (let q = 0; q < 2 + Math.floor(rng() * 3); q++) {   // hijos chicos al pie
      const a2 = entre(0.2, 0.55), xx = x - lado * entre(0, 0.35), zz = z + entre(-0.9, 0.9);
      hongo(ac, rng, { x: xx, y: 0, z: zz, alto: a2, r: a2 * entre(0.35, 0.5), tono, detalle: 7 });
    }
  }
  return { fuegos, luces, antorchas, copas };
}
