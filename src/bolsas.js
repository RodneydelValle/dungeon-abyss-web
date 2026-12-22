// Bolsas que quedan donde te desmayaste (números en datos/muerte.js). Guardan monedas, mochila y armas, con su
// desgaste, hasta que las recoges con E. Son de cada jugador, como el botín: los demás no las ven.
// Se guardan con la partida como datos simples y se vuelven a armar al cargar.
import * as THREE from 'three';
import { utileria } from './recursos.js';
import { MUERTE } from '../datos/muerte.js';
import { MATERIALES } from '../datos/materiales.js';
import { armaPorId, durabilidadDe } from '../datos/recetas.js';

const entero = (v, min, max) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)));

// Deja solo lo que existe en los datos del juego, con cantidades dentro de rango (al soltar y al cargar).
export function limpiarContenido(c) {
  const inventario = {}, armas = {};
  for (const [id, n] of Object.entries(c?.inventario || {})) if (MATERIALES[id]) { const k = entero(n, 0, 9999); if (k) inventario[id] = k; }
  for (const [id, e] of Object.entries(c?.armas || {})) {
    const a = armaPorId(id);
    if (!a || id === 'punos' || !e) continue;
    armas[id] = { dur: entero(e.dur, 1, durabilidadDe(a)), filo: entero(e.filo, 0, a.filo || 0) };
  }
  return { monedas: entero(c?.monedas, 0, 999999), inventario, armas, arma: armas[c?.arma] ? c.arma : null };
}
const vacia = (c) => !c.monedas && !Object.keys(c.inventario).length && !Object.keys(c.armas).length;
// Dos copias de la misma arma (una recomprada, o dos bolsas que la traen): te quedas con la más entera.
export const masEntera = (a, b) => (!a ? b : !b ? a : b.dur > a.dur ? b : a);

// grupoDe(x, z): el grupo del mundo donde va la bolsa (la cueva o la isla), para que se esconda con él.
// grupos: todos esos grupos (solo para compilar el material al cargar). piso: el piso que se está jugando.
// alturaDe(x, z) (opcional): la altura del suelo ahí (el piso 2 tiene lomas, terrazas y un saliente); sin ella, 0.
// x, z van en coordenadas del mundo; la bolsa se pone en las de su grupo (que puede estar corrido, como la isla).
export async function crearBolsas({ grupoDe, grupos, piso, alturaDe = null }) {
  const molde = await utileria('modelos/entorno/saco.glb');
  molde.escena.traverse((o) => { if (o.isMesh && o.name.toLowerCase().includes('hueso')) o.visible = false; });
  const caja = molde.caja;
  molde.escena.position.set(-(caja.min.x + caja.max.x) / 2, -caja.min.y, -(caja.min.z + caja.max.z) / 2);
  const escalaSaco = MUERTE.altoSaco / molde.tam.y;
  const color = new THREE.Color(MUERTE.luz);
  // La columna no usa niebla: en la cueva todo se apaga a los ~20 m y la bolsa tiene que verse desde más lejos.
  // Un núcleo angosto y brillante, y un halo ancho y suave alrededor.
  const matLuz = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const matHalo = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const geoLuz = new THREE.CylinderGeometry(0.05, 0.13, MUERTE.altoLuz, 10, 1, true);
  const geoHalo = new THREE.CylinderGeometry(0.22, 0.45, MUERTE.altoLuz, 14, 1, true);
  geoLuz.translate(0, MUERTE.altoLuz / 2, 0);
  geoHalo.translate(0, MUERTE.altoLuz / 2, 0);
  const matAro = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const geoAro = new THREE.RingGeometry(0.42, 0.56, 24);
  const lista = [];

  function malla() {
    const g = new THREE.Group();
    const saco = new THREE.Group();
    saco.add(molde.escena.clone());
    saco.scale.setScalar(escalaSaco);
    const luz = new THREE.Mesh(geoLuz, matLuz), halo = new THREE.Mesh(geoHalo, matHalo);
    const aro = new THREE.Mesh(geoAro, matAro);
    aro.rotation.x = -Math.PI / 2; aro.position.y = 0.03;
    g.add(saco, luz, halo, aro);
    g.userData.aro = aro;
    return g;
  }
  // Solo se dibujan las bolsas del piso que se está jugando; las de otros pisos esperan en la partida.
  function poner(c, x, z, p = piso, cuando = Date.now()) {
    const b = { ...c, x, z, piso: p, cuando, g: null };
    if (p === piso) {
      b.g = malla();
      const gr = grupoDe(x, z);   // la isla está corrida a z ≈ +300: se resta la posición del grupo
      b.g.position.set(x - gr.position.x, (alturaDe?.(x, z) ?? 0) - gr.position.y, z - gr.position.z);
      b.g.rotation.y = (cuando % 628) / 100;
      gr.add(b.g);
    }
    lista.push(b);
    return b;
  }
  function sacar(b) {
    const i = lista.indexOf(b);
    if (i < 0) return null;
    lista.splice(i, 1);
    b.g?.parent?.remove(b.g);
    return b;
  }
  function juntar(c, otra) {
    c.monedas += otra.monedas;
    for (const [id, n] of Object.entries(otra.inventario)) c.inventario[id] = (c.inventario[id] || 0) + n;
    for (const [id, e] of Object.entries(otra.armas)) c.armas[id] = masEntera(c.armas[id], e);
  }
  // Deja una bolsa en (x, z) con lo que llevabas. Devuelve null si no llevabas nada.
  function soltar(contenido, x, z) {
    const c = limpiarContenido(contenido);
    if (vacia(c)) return null;
    while (lista.length >= MUERTE.maxBolsas) juntar(c, sacar(lista[0]));   // la más vieja se vacía en la nueva
    return poner(c, x, z);
  }
  function cercana(x, z, r = MUERTE.recoger) {
    let mejor = null, dm = r;
    for (const b of lista) {
      if (!b.g) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < dm) { dm = d; mejor = b; }
    }
    return mejor;
  }
  function actualizar(dt, t) {
    if (!lista.length) return;
    const s = Math.sin(t * 2.4);
    matLuz.opacity = 0.5 + 0.15 * s;
    matHalo.opacity = 0.13 + 0.05 * s;
    const k = 1 + 0.08 * Math.sin(t * 3.1);
    for (const b of lista) b.g?.userData.aro.scale.setScalar(k);
  }
  const exportar = () => lista.map((b) => ({
    x: +b.x.toFixed(2), z: +b.z.toFixed(2), piso: b.piso, cuando: b.cuando,
    monedas: b.monedas, inventario: { ...b.inventario }, armas: JSON.parse(JSON.stringify(b.armas)), arma: b.arma,
  }));
  function importar(datos) {
    while (lista.length) sacar(lista[0]);
    for (const d of Array.isArray(datos) ? datos.slice(-MUERTE.maxBolsas) : []) {
      const c = limpiarContenido(d), x = Number(d?.x), z = Number(d?.z);
      if (vacia(c) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      poner(c, x, z, entero(d.piso, 0, 99) || piso, entero(d.cuando, 0, 1e15));
    }
  }
  // «12 monedas, 2 armas y 9 objetos»
  function resumen(b) {
    const partes = [], n = Object.keys(b.armas).length, k = Object.values(b.inventario).reduce((s, v) => s + v, 0);
    if (b.monedas) partes.push(`${b.monedas} moneda${b.monedas === 1 ? '' : 's'}`);
    if (n) partes.push(`${n} arma${n === 1 ? '' : 's'}`);
    if (k) partes.push(`${k} objeto${k === 1 ? '' : 's'}`);
    return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] || 'vacía';
  }
  // Al cargar, una bolsa de muestra en cada mundo deja el material compilado (como en proyectiles.js).
  let muestras = [];
  function preparar(si) {
    for (const m of muestras) m.parent?.remove(m);
    muestras = si ? grupos.map((gr) => { const m = malla(); gr.add(m); return m; }) : [];
  }

  return { lista, soltar, sacar, cercana, actualizar, exportar, importar, resumen, preparar };
}
