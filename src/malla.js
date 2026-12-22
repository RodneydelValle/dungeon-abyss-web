// Acumulador de geometría facetada con la luz pintada en los vértices (estilo de la imagen de referencia del dueño,
// 22-12). Sirve para el escenario que no se mueve: se juntan triángulos sueltos con su color, después se «hornean» las
// luces de color (hongos, cascadas, antorchas, cristales) y sale UNA malla. Así puede haber decenas de luces de adorno
// sin sumar ni una PointLight (cada una encarece todos los materiales y agregarla en juego lo congela).
import * as THREE from 'three';

const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vN = new THREE.Vector3(), vU = new THREE.Vector3(), vW = new THREE.Vector3();
const cT = new THREE.Color();

// Suma a out (r, g, b) lo que llega de las luces al punto (x, y, z) con normal n.
// luz: { x, y, z, color: THREE.Color, fuerza, alcance }. La normal se usa sin signo: da igual hacia qué lado mira la cara.
export function luzEn(luces, x, y, z, nx, ny, nz, out) {
  for (const l of luces) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > l.alcance * l.alcance) continue;
    const d = Math.sqrt(d2) || 1e-4, c = 1 - d / l.alcance;
    const k = l.fuerza * c * c * (0.35 + 0.65 * Math.abs((dx * nx + dy * ny + dz * nz) / d));
    out[0] += l.color.r * k; out[1] += l.color.g * k; out[2] += l.color.b * k;
  }
  return out;
}

export function crearAcumulador(rng) {
  const pos = [], col = [], bri = [];
  // color y brillo: THREE.Color, o brillo null. variar: cuánto cambia el tono de una cara a otra (0 = nada).
  function tri(a, b, c, color, brillo = null, variar = 0.16) {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const k = 1 - variar / 2 + rng() * variar;
    for (let q = 0; q < 3; q++) {
      col.push(color.r * k, color.g * k, color.b * k);
      if (brillo) bri.push(brillo.r * k, brillo.g * k, brillo.b * k); else bri.push(0, 0, 0);
    }
  }
  function cuad(a, b, c, d, color, brillo, variar) { tri(a, b, c, color, brillo, variar); tri(a, c, d, color, brillo, variar); }
  // Mete una geometría de three ya puesta en su lugar. color y brillo pueden ser función (centro, normal) → Color.
  function geo(g, matriz, color, brillo = null, variar = 0.16) {
    const p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const [ia, ib, ic] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
      vA.fromBufferAttribute(p, ia); vB.fromBufferAttribute(p, ib); vC.fromBufferAttribute(p, ic);
      if (matriz) { vA.applyMatrix4(matriz); vB.applyMatrix4(matriz); vC.applyMatrix4(matriz); }
      vN.crossVectors(vU.subVectors(vB, vA), vW.subVectors(vC, vA));
      if (vN.lengthSq() < 1e-12) continue;   // triángulos sin área (polos de conos y esferas)
      vN.normalize();
      const centro = vU.copy(vA).add(vB).add(vC).divideScalar(3);
      const cc = typeof color === 'function' ? color(centro, vN) : color;
      const bb = typeof brillo === 'function' ? brillo(centro, vN) : brillo;
      tri(vA, vB, vC, cc, bb, variar);
    }
    g.dispose();
  }
  // Arma la malla. modo 'pintado': la luz completa va en el color (MeshBasicMaterial, para el paisaje lejano); ambiente =
  //   { arriba, abajo, clave, dir }: cielo, suelo y una luz pareja desde dir. modo 'vivo': MeshStandardMaterial que además
  //   recibe las luces del juego (antorcha del jugador…) y suma lo horneado como luz propia.
  function malla(modo, luces, ambiente = null) {
    const n = pos.length / 3, out = [0, 0, 0];
    const C = new Float32Array(n * 3), B = modo === 'vivo' ? new Float32Array(n * 3) : null;
    for (let i = 0; i < n; i += 3) {
      const o = i * 3;
      vA.fromArray(pos, o); vB.fromArray(pos, o + 3); vC.fromArray(pos, o + 6);
      vN.crossVectors(vU.subVectors(vB, vA), vW.subVectors(vC, vA)).normalize();
      let ar = 0, ag = 0, ab = 0;
      if (ambiente) {
        const t = vN.y * 0.5 + 0.5, k = Math.max(0, vN.dot(ambiente.dir));
        ar = ambiente.abajo.r + (ambiente.arriba.r - ambiente.abajo.r) * t + ambiente.clave.r * k;
        ag = ambiente.abajo.g + (ambiente.arriba.g - ambiente.abajo.g) * t + ambiente.clave.g * k;
        ab = ambiente.abajo.b + (ambiente.arriba.b - ambiente.abajo.b) * t + ambiente.clave.b * k;
      }
      for (let q = 0; q < 3; q++) {
        const w = o + q * 3;
        out[0] = out[1] = out[2] = 0;
        luzEn(luces, pos[w], pos[w + 1], pos[w + 2], vN.x, vN.y, vN.z, out);
        for (let e = 0; e < 3; e++) {
          const base = col[w + e];
          if (B) { C[w + e] = base; B[w + e] = bri[w + e] + base * ((e === 0 ? ar : e === 1 ? ag : ab) + out[e]); }
          else C[w + e] = base * ((e === 0 ? ar : e === 1 ? ag : ab) + out[e]) + bri[w + e];
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    if (B) { g.setAttribute('brillo', new THREE.BufferAttribute(B, 3)); g.computeVertexNormals(); }
    g.computeBoundingSphere();
    return new THREE.Mesh(g, B ? materialVivo() : new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }
  return { pos, col, bri, tri, cuad, geo, malla, get triangulos() { return pos.length / 9; } };
}

// Roca, suelo y decorado de la cueva: material normal de three + el atributo «brillo» (lo horneado) como luz propia.
const conBrillo = (sh) => {
  sh.vertexShader = 'attribute vec3 brillo;\nvarying vec3 vBrillo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBrillo = brillo;');
  sh.fragmentShader = 'varying vec3 vBrillo;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vBrillo;');
};
let vivo = null;
export function materialVivo(extra = null) {
  if (!extra && vivo) return vivo;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, ...extra });
  mat.onBeforeCompile = conBrillo;
  if (!extra) vivo = mat;
  return mat;
}

// ---------- piezas que se repiten ----------
const Y = new THREE.Vector3(0, 1, 0);
const M = (x, y, z, sx = 1, sy = sx, sz = sx, giro = 0, inclinaX = 0, inclinaZ = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(inclinaX, giro, inclinaZ)), new THREE.Vector3(sx, sy, sz));
export { M as matriz };

// Hongo gigante. (x, y, z) = el pie; alto hasta la punta; r = radio del sombrero; (dx, dz) = cuánto se corre el sombrero
// respecto del pie. Devuelve la luz que da (para hornear). tono: { sombrero, claro, tallo, laminas } (THREE.Color).
export function hongo(ac, rng, { x, y, z, alto, r, dx = 0, dz = 0, tono, detalle = 11, fuerza = 1 }) {
  const g = r * 0.62, yb = y + alto - g;   // donde nace el sombrero
  // Tallo curvo de 6 tramos, más ancho abajo.
  const R = r * 0.17 + alto * 0.012, lados = Math.max(6, Math.round(detalle * 0.7)), filas = [];
  for (let k = 0; k <= 6; k++) {
    const u = k / 6, s = u * u * (3 - 2 * u), rr = R * (1.75 - 1.05 * Math.min(1, u * 1.7) + 0.45 * Math.max(0, u - 0.75) * 4);
    const fila = [];
    for (let j = 0; j < lados; j++) {
      const a = (j / lados) * Math.PI * 2;
      fila.push(new THREE.Vector3(x + dx * s + Math.cos(a) * rr, y - 0.3 + (yb - y + 0.45) * u, z + dz * s + Math.sin(a) * rr));
    }
    filas.push(fila);
  }
  const brTallo = new THREE.Color();
  for (let k = 0; k < 6; k++) for (let j = 0; j < lados; j++) {
    const j2 = (j + 1) % lados, u = k / 6;
    brTallo.copy(tono.laminas).multiplyScalar(0.02 + 0.2 * u * u);
    ac.cuad(filas[k][j], filas[k + 1][j], filas[k + 1][j2], filas[k][j2], tono.tallo, brTallo, 0.18);
  }
  // Sombrero: domo de revolución con borde que se enrosca, y por debajo las láminas que brillan.
  const cx = x + dx, cz = z + dz, giro = rng() * 6, incl = (rng() - 0.5) * 0.22, incl2 = (rng() - 0.5) * 0.22;
  const pm = M(cx, yb, cz, 1, 1, 1, giro, incl, incl2);
  const arriba = [[0.001, 1], [0.3, 0.94], [0.58, 0.77], [0.82, 0.49], [0.97, 0.16], [1, -0.02], [0.93, -0.13]].map(([a, b]) => new THREE.Vector2(a * r, b * g));
  const cBorde = tono.sombrero.clone().lerp(tono.claro, 0.55), cc = new THREE.Color(), bb = new THREE.Color();
  ac.geo(new THREE.LatheGeometry(arriba, detalle), pm,
    (c) => cc.copy(tono.sombrero).lerp(cBorde, Math.max(0, 1 - (c.y - yb) / g) ** 2),
    (c) => bb.copy(tono.sombrero).multiplyScalar(0.1 + 0.42 * Math.max(0, 1 - (c.y - yb) / g) ** 2), 0.2);
  const abajo = [[0.93, -0.13], [0.55, 0.06], [0.16, 0.14]].map(([a, b]) => new THREE.Vector2(a * r, b * g));
  ac.geo(new THREE.LatheGeometry(abajo, detalle), pm, tono.laminas, bb.copy(tono.laminas).multiplyScalar(0.6).clone(), 0.3);
  // Manchas claras sobre el domo.
  const nM = 5 + Math.floor(rng() * 5), q = new THREE.Quaternion(), n = new THREE.Vector3(), p = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let k = 0; k < nM; k++) {
    const a = rng() * 6.28, f = 0.15 + rng() * 0.68, h = Math.sqrt(1 - f * f), t = r * (0.06 + rng() * 0.09);
    p.set(Math.cos(a) * f * r, h * g * 0.985, Math.sin(a) * f * r);
    n.set(Math.cos(a) * f / r, h / g, Math.sin(a) * f / r).normalize();
    m.compose(p, q.setFromUnitVectors(Y, n), new THREE.Vector3(t, t * 0.22, t)).premultiply(pm);
    ac.geo(new THREE.IcosahedronGeometry(1, 0), m, tono.claro, bb.copy(tono.claro).multiplyScalar(0.3).clone(), 0.1);
  }
  return { x: cx, y: yb - r * 0.25, z: cz, color: tono.laminas, fuerza: 0.95 * fuerza, alcance: r * 3.4 + alto * 0.5 };
}

// Racimo de cristales de punta. Devuelve su luz.
export function cristales(ac, rng, { x, y, z, alto, tono, cuantos = 5, fuerza = 1 }) {
  const oscuro = tono.clone().multiplyScalar(0.5), bb = new THREE.Color(), claro = tono.clone().lerp(new THREE.Color(1, 1, 1), 0.45);
  for (let k = 0; k < cuantos; k++) {
    const h = alto * (k ? 0.35 + rng() * 0.45 : 1), an = h * (0.13 + rng() * 0.05), a = rng() * 6.28, d = k ? alto * (0.1 + rng() * 0.22) : 0, inc = k ? 0.2 + rng() * 0.45 : 0.05;
    const m = M(x + Math.cos(a) * d, y - 0.1, z + Math.sin(a) * d, 1, 1, 1, 0, Math.sin(a) * inc, -Math.cos(a) * inc);
    const perfil = [[0.55, 0], [1, 0.62], [0.001, 1]].map(([p, q]) => new THREE.Vector2(p * an, q * h));
    ac.geo(new THREE.LatheGeometry(perfil, 5), m, (c, n) => (n.y > 0.25 ? claro : oscuro), (c, n) => bb.copy(n.y > 0.25 ? claro : tono).multiplyScalar(n.x > 0 ? 0.62 : 0.38), 0.35);
  }
  return { x, y: y + alto * 0.5, z, color: tono, fuerza: 1.1 * fuerza, alcance: alto * 3 + 2.5 };
}
