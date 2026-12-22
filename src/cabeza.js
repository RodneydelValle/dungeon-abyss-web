// Cabeza del humano: rostros (la cara deformada en código) y peinados nuevos armados con piezas de los del pack.
// Todo se calcula en el «espacio de la cabeza»: el del hueso Head (metros; y arriba, z hacia la nariz). Ahí los
// peinados de los dos atlas, los cuerpos de hombre y de mujer y la barba calzan entre sí, aunque cada archivo traiga
// su propia pose de reposo. Los números (rostros y recetas de peinado) están en datos/apariencia.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as clonarConEsqueleto } from 'three/addons/utils/SkeletonUtils.js';

// Puntos de la cara del hombre, en el espacio de la cabeza (medidos en cuerpo_hombre). La mujer tiene la misma
// forma, 9 mm más arriba y 9 mm más atrás.
const CARA = { nariz: [0.061, 0.131], boca: [0.026, 0.107], menton: [-0.008, 0.096], ojos: [0.101, 0.08], cejas: [0.115, 0.1] };
const DESPLAZA_MUJER = [0, 0.009, -0.009];

const indiceHead = (malla) => malla.skeleton.bones.findIndex((b) => b.name === 'Head');
// De la pose de reposo de la malla al espacio de la cabeza.
export function matrizCabeza(malla) {
  return new THREE.Matrix4().multiplyMatrices(malla.skeleton.boneInverses[indiceHead(malla)], malla.bindMatrix);
}

// ---------- rostros ----------
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const campana = (d2, r) => Math.exp(-d2 / (r * r));

// Desplazamiento (en metros) de un punto q de la cabeza, para la forma f (cada rasgo en «unidades»: 1 = se nota).
function desplazar(q, f, out) {
  const [x, y, z] = q, ax = Math.abs(x), sx = Math.sign(x) || 1;
  const [ny, nz] = CARA.nariz, [by] = CARA.boca, [my] = CARA.menton, [cy] = CARA.cejas;
  let dx = 0, dy = 0, dz = 0;
  const delante = suave(-0.05, 0.01, z);               // solo la mitad de adelante de la cabeza
  const caraBaja = 1 - suave(by - 0.022, ny - 0.004, y);  // 1 bajo la boca, 0 desde la nariz hacia arriba
  if (f.mandibula) dx += x * 0.2 * f.mandibula * caraBaja * delante * suave(0.012, 0.045, ax);
  if (f.menton || f.mentonLargo) {
    const g = campana(x * x, 0.032) * (1 - suave(my + 0.004, by - 0.004, y)) * delante;
    dz += 0.011 * (f.menton || 0) * g;
    dy -= 0.01 * (f.mentonLargo || 0) * g;
  }
  if (f.largo) dy -= 0.011 * f.largo * (1 - suave(by - 0.004, CARA.ojos[0] - 0.012, y)) * delante;
  if (f.pomulos) { const g = campana((ax - 0.058) ** 2 + (y - ny - 0.022) ** 2 + (z - 0.085) ** 2, 0.024); dx += sx * 0.008 * f.pomulos * g; dz += 0.004 * f.pomulos * g; dy += 0.002 * f.pomulos * g; }
  if (f.mejillas) { const g = campana((ax - 0.055) ** 2 + (y - by - 0.012) ** 2 + (z - 0.078) ** 2, 0.026); dx += sx * 0.009 * f.mejillas * g; dz += 0.003 * f.mejillas * g; }
  if (f.nariz || f.narizAncha) {
    const g = campana(x * x + (y - ny - 0.004) ** 2 + (z - nz + 0.012) ** 2, 0.022) * suave(0.07, 0.1, z);
    dx += x * 0.35 * (f.narizAncha || 0) * g;
    if (f.nariz) { dy += (y - ny + 0.004) * 0.3 * f.nariz * g; dz += (z - nz + 0.03) * 0.4 * f.nariz * g; }
  }
  if (f.puente) dz += 0.0055 * f.puente * campana(x * x * 4 + (y - ny - 0.022) ** 2, 0.011) * suave(0.09, 0.115, z);
  if (f.cejas) dz += 0.005 * f.cejas * campana((ax - 0.034) ** 2 + (y - cy) ** 2, 0.024) * suave(0.06, 0.09, z);
  if (f.labios) dz += 0.0045 * f.labios * campana(x * x * 0.6 + (y - by) ** 2 * 6, 0.016) * suave(0.085, 0.1, z) * (1 - suave(by + 0.012, by + 0.02, y));
  out[0] = dx; out[1] = dy; out[2] = dz;
  return out;
}

const vacia = (f) => !f || !Object.values(f).some((v) => v);
const cacheRostro = new WeakMap();   // atributo de posición original → Map(clave → { pos, nor })

// Deja la malla con la forma de cara f (o la original si f está vacía). La geometría que comparten varios personajes
// no se toca: la malla pasa a tener la suya, con los mismos atributos salvo posición y normal.
export function ponerRostro(malla, f, sexo) {
  if (!malla?.skeleton) return;
  const hi = indiceHead(malla);
  if (hi < 0) return;
  if (!malla.userData.cabezaBase) {
    const g0 = malla.geometry;
    let g = g0;
    if (!malla.userData.geometriaPropia) {
      g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a);
      g.setIndex(g0.index); g.groups = g0.groups; g.boundingSphere = g0.boundingSphere; g.userData = g0.userData;
      malla.geometry = g;
    }
    malla.userData.cabezaBase = { pos: g0.attributes.position, nor: g0.attributes.normal };
  }
  const base = malla.userData.cabezaBase, geo = malla.geometry;
  if (vacia(f)) { geo.setAttribute('position', base.pos); geo.setAttribute('normal', base.nor); return; }
  const clave = `${sexo}:${JSON.stringify(f)}`;
  let porForma = cacheRostro.get(base.pos);
  if (!porForma) cacheRostro.set(base.pos, porForma = new Map());
  let r = porForma.get(clave);
  if (!r) {
    const M = matrizCabeza(malla), Mi = M.clone().invert();
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = base.pos.count;
    const pos = new Float32Array(n * 3), q = new THREE.Vector3(), d = [0, 0, 0], arr = [0, 0, 0];
    const off = sexo === 'm' ? DESPLAZA_MUJER : [0, 0, 0];
    let tocados = 0;
    for (let i = 0; i < n; i++) {
      q.fromBufferAttribute(base.pos, i);
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
      if (w > 0.01) {
        q.applyMatrix4(M);
        arr[0] = q.x - off[0]; arr[1] = q.y - off[1]; arr[2] = q.z - off[2];
        desplazar(arr, f, d);
        if (d[0] || d[1] || d[2]) { q.x += d[0] * w; q.y += d[1] * w; q.z += d[2] * w; tocados++; }
        q.applyMatrix4(Mi);
      }
      pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z;
    }
    const nuevaPos = new THREE.BufferAttribute(pos, 3);
    // Normales: las originales más el cambio que produce la deformación (así las costuras del modelo no se notan).
    let nor = base.nor;
    if (tocados) {
      const todo = geo.userData.indice || geo.index;   // el cuerpo esconde lo tapado por la ropa: aquí va entero
      // Los vértices repetidos de las costuras de UV (hay en el cuello) se sueldan: si no, cada lado recibe una
      // corrección distinta y queda una línea clara bajo la oreja.
      const { indice, canon } = soldar(base.pos, todo);
      const viejas = normalesDe(base.pos, indice), nuevas = normalesDe(nuevaPos, indice), a = new Float32Array(n * 3), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const c = canon[i] * 3;
        v.set(base.nor.getX(i) + nuevas[c] - viejas[c], base.nor.getY(i) + nuevas[c + 1] - viejas[c + 1], base.nor.getZ(i) + nuevas[c + 2] - viejas[c + 2]).normalize();
        a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z;
      }
      nor = new THREE.BufferAttribute(a, 3);
    }
    porForma.set(clave, r = { pos: tocados ? nuevaPos : base.pos, nor });
  }
  geo.setAttribute('position', r.pos); geo.setAttribute('normal', r.nor);
}
// Índice con los vértices de igual posición juntados en uno (canon[i] = el que lo representa). Se guarda por atributo.
const cacheSoldado = new WeakMap();
function soldar(pos, indice) {
  let r = cacheSoldado.get(pos);
  if (r && r.de === indice) return r;
  const n = pos.count, canon = new Uint32Array(n), visto = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const c = visto.get(k);
    if (c === undefined) { visto.set(k, i); canon[i] = i; } else canon[i] = c;
  }
  let ix;
  if (indice) { const src = indice.array; ix = new Uint32Array(src.length); for (let t = 0; t < src.length; t++) ix[t] = canon[src[t]]; }
  else { ix = new Uint32Array(n); for (let t = 0; t < n; t++) ix[t] = canon[t]; }
  r = { de: indice, indice: new THREE.BufferAttribute(ix, 1), canon };
  cacheSoldado.set(pos, r);
  return r;
}
function normalesDe(pos, indice) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  if (indice) g.setIndex(indice);
  g.computeVertexNormals();
  return g.attributes.normal.array;
}

// ---------- peinados armados ----------
// Una receta junta partes de los peinados del pack. Cada parte: { archivo, y operaciones en orden }:
//   solo / quitar: caja  → deja / saca los triángulos con los 3 vértices dentro de la caja
//   piezas: { centro, radio } → deja solo las piezas (mechones sueltos) que caen enteras (90 %) dentro de la esfera;
//     así un moño sale completo, sin huecos, aunque se meta entre el pelo de la base
//   mover: [dx, dy, dz], escalar: [kx, ky, kz] (desde `centro`), girar: [rx, ry, rz] (en `centro`); con `caja`, solo a eso
//   acortar: { y, k } → lo que cuelga bajo y se recoge (k = cuánto queda: 0,3 = 30 %)
//   espejar: true → la raya al otro lado
//   levantar: { k, centro, caja } → empuja hacia afuera desde el centro de la cabeza (una cresta)
// caja = { x: [min, max], ax: [min, max] (|x|), y: [...], z: [...] }, en metros del espacio de la cabeza.
// La primera parte es la base: su esqueleto y su pose de reposo quedan en el peinado armado.
const dentro = (c, x, y, z) => (!c.x || (x >= c.x[0] && x <= c.x[1])) && (!c.ax || (Math.abs(x) >= c.ax[0] && Math.abs(x) <= c.ax[1]))
  && (!c.y || (y >= c.y[0] && y <= c.y[1])) && (!c.z || (z >= c.z[0] && z <= c.z[1]));

function filtrar(geo, caja, dejar) {
  const p = geo.attributes.position, ix = geo.index.array, queda = [];
  const en = (i) => dentro(caja, p.getX(i), p.getY(i), p.getZ(i));
  for (let t = 0; t < ix.length; t += 3) {
    const todos = en(ix[t]) && en(ix[t + 1]) && en(ix[t + 2]);
    if (todos === dejar) queda.push(ix[t], ix[t + 1], ix[t + 2]);
  }
  geo.setIndex(queda);
}
// Piezas sueltas de la malla (grupos de triángulos unidos): cada vértice → número de pieza.
function piezas(geo) {
  const n = geo.attributes.position.count, padre = new Int32Array(n).map((_, i) => i), ix = geo.index.array;
  const raiz = (a) => { while (padre[a] !== a) a = padre[a] = padre[padre[a]]; return a; };
  for (let t = 0; t < ix.length; t += 3) { const a = raiz(ix[t]); padre[raiz(ix[t + 1])] = a; padre[raiz(ix[t + 2])] = a; }
  return Array.from(padre, (_, i) => raiz(i));
}
function soloPiezas(geo, { centro, radio, min = 0.9 }) {
  const p = geo.attributes.position, pieza = piezas(geo), cuenta = new Map(), c = new THREE.Vector3(...centro), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = cuenta.get(pieza[i]) || [0, 0];
    k[0]++; if (v.fromBufferAttribute(p, i).distanceTo(c) < radio) k[1]++;
    cuenta.set(pieza[i], k);
  }
  const ix = geo.index.array, queda = [];
  for (let t = 0; t < ix.length; t += 3) { const [n, d] = cuenta.get(pieza[ix[t]]); if (d / n >= min) queda.push(ix[t], ix[t + 1], ix[t + 2]); }
  geo.setIndex(queda);
}
function transformar(geo, caja, fn) {
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (caja && !dentro(caja, v.x, v.y, v.z)) continue;
    w.fromBufferAttribute(n, i);
    fn(v, w);
    p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, w.x, w.y, w.z);
  }
}
function operar(geo, op) {
  if (op.piezas) soloPiezas(geo, op.piezas);
  if (op.solo) filtrar(geo, op.solo, true);
  if (op.quitar) filtrar(geo, op.quitar, false);
  const c = new THREE.Vector3(...(op.centro || [0, 0.11, -0.01]));
  if (op.escalar) { const k = new THREE.Vector3(...op.escalar); transformar(geo, op.caja, (v, n) => { v.sub(c).multiply(k).add(c); n.divide(k).normalize(); }); }
  if (op.girar) { const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(...op.girar)); transformar(geo, op.caja, (v, n) => { v.sub(c).applyQuaternion(qr).add(c); n.applyQuaternion(qr); }); }
  if (op.mover) { const d = new THREE.Vector3(...op.mover); transformar(geo, op.caja, (v) => v.add(d)); }
  if (op.acortar) {
    const { y: Y, k } = op.acortar;
    // Lo que cuelga bajo Y sube y se recoge hacia la cabeza (como una melena cortada), sin dejar puntas flotando.
    transformar(geo, null, (v) => { if (v.y < Y) { const t = Y - v.y; v.y = Y - t * k; const atras = Math.min(1, t / 0.08); v.x *= 1 - 0.18 * atras; if (v.z < -0.02) v.z = -0.02 + (v.z + 0.02) * (1 - 0.25 * atras); } });
  }
  if (op.levantar) {
    const { k, caja } = op.levantar;
    transformar(geo, caja, (v) => { const d = v.clone().sub(c); const sube = Math.max(0, d.y) / 0.1; v.addScaledVector(d.normalize(), k * (0.4 + sube)); });
  }
  if (op.espejar) {
    transformar(geo, null, (v, n) => { v.x = -v.x; n.x = -n.x; });
    const ix = geo.index.array.slice();
    for (let t = 0; t < ix.length; t += 3) { const a = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = a; }
    geo.setIndex(Array.from(ix));
  }
}

const mallaDe = (g) => { let m = null; g.scene.traverse((o) => { if (o.isSkinnedMesh && !m) m = o; }); return m; };

// Arma el peinado de una receta. cargar(archivo) devuelve el gltf de un peinado del pack. Devuelve { scene } como un
// gltf más: personaje_modular.js lo clona y lo enlaza igual que a los peinados del pack.
export async function armarPeinado(receta, cargar) {
  const gltfs = await Promise.all(receta.partes.map((p) => cargar(p.archivo)));
  const base = mallaDe(gltfs[0]);
  const Mi = matrizCabeza(base).invert(), hi = indiceHead(base);
  const geos = [], mats = [];
  receta.partes.forEach((parte, i) => {
    const m = mallaDe(gltfs[i]);
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, m.geometry.attributes[k].clone());
    g.setIndex(m.geometry.index.clone());
    g.applyMatrix4(matrizCabeza(m));                     // al espacio de la cabeza
    for (const op of parte.ops || []) operar(g, op);
    g.applyMatrix4(Mi);                                  // a la pose de reposo de la base
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, j) => (j % 4 === 0 ? hi : 0)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, j) => (j % 4 === 0 ? 1 : 0)), 4));
    let mi = mats.findIndex((x) => x.name === m.material.name);
    if (mi < 0) { mi = mats.length; mats.push(m.material); }
    g.userData.mat = mi;
    geos.push(g);
  });
  const geo = mergeGeometries(geos, true);
  geo.groups.forEach((gr, i) => { gr.materialIndex = geos[i].userData.mat; });
  geos.forEach((g) => g.dispose());
  const scene = clonarConEsqueleto(gltfs[0].scene);
  const malla = mallaDe({ scene });
  malla.geometry = geo;
  malla.material = mats.length > 1 ? mats : mats[0];
  malla.name = receta.nombre || 'peinado';
  return { scene };
}
