// Carga de modelos .glb/.gltf con caché. Cada pedido devuelve una copia independiente (con su propio esqueleto).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as clonarConEsqueleto } from 'three/addons/utils/SkeletonUtils.js';

const cargador = new GLTFLoader();
const cache = new Map();

export function cargar(url) {
  if (!cache.has(url)) cache.set(url, new Promise((ok, mal) => cargador.load(url, ok, undefined, (e) => mal(new Error(`No pude cargar ${url}: ${e?.message || e}`)))));
  return cache.get(url);
}

export async function cargarTodos(urls, alAvanzar) {
  let listos = 0;
  await Promise.all(urls.map((u) => cargar(u).then(() => alAvanzar?.(++listos / urls.length))));
}

export async function copia(url) {
  const g = await cargar(url);
  return { escena: clonarConEsqueleto(g.scene), animaciones: g.animations };
}

// Utilería de Sculta: sin metal (no hay mapa de entorno) y con su caja de medidas.
export async function utileria(url, { emisivo } = {}) {
  const { escena } = await copia(url);
  escena.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.metalness = 0;
      o.material.roughness = Math.max(0.6, o.material.roughness ?? 1);
      if (emisivo && emisivo.mallas.some((m) => o.name.toLowerCase().includes(m))) {
        o.material.emissive = new THREE.Color(emisivo.color);
        o.material.emissiveIntensity = emisivo.intensidad ?? 1;
        if (emisivo.tinte) o.material.color = new THREE.Color(emisivo.tinte);
      }
    }
  });
  const caja = new THREE.Box3().setFromObject(escena);
  return { escena, caja, tam: caja.getSize(new THREE.Vector3()) };
}

// Busca una animación por nombre exacto o por final del nombre (el murciélago trae «BatArmature|Bat_Flying»).
export function buscarClip(clips, nombre) {
  return clips.find((c) => c.name === nombre) || clips.find((c) => c.name.endsWith('|' + nombre) || c.name.endsWith(nombre));
}

// Reproductor de animaciones con fundido entre una y otra.
export function crearAnimador(objeto, clips) {
  const mixer = new THREE.AnimationMixer(objeto);
  const acciones = {};
  let actual = null;
  function accion(n) {
    if (!acciones[n]) { const c = buscarClip(clips, n); if (!c) { console.warn('Falta animación', n); return null; } acciones[n] = mixer.clipAction(c); }
    return acciones[n];
  }
  // tiempo: segundo del clip desde donde parte (para pasar de un clip a su par «_Andando» sin volver al inicio).
  function reproducir(nombre, { una = false, fundido = 0.15, velocidad = 1, tiempo = null } = {}) {
    const a = accion(nombre);
    if (!a) return null;
    if (actual === a && !una) { a.setEffectiveTimeScale(velocidad); return a; }
    a.reset(); a.enabled = true; a.setEffectiveTimeScale(velocidad); a.setEffectiveWeight(1);
    if (tiempo !== null) a.time = tiempo;
    a.setLoop(una ? THREE.LoopOnce : THREE.LoopRepeat, una ? 1 : Infinity);
    a.clampWhenFinished = una;
    if (actual && actual !== a) a.crossFadeFrom(actual, fundido, false);
    a.play();
    actual = a;
    return a;
  }
  const duracion = (n) => buscarClip(clips, n)?.duration ?? 1;
  const nombres = () => Object.keys(acciones);
  const pesos = () => Object.fromEntries(Object.entries(acciones).map(([k, a]) => [k, +a.getEffectiveWeight().toFixed(2)]).filter(([, w]) => w > 0.02));
  return { mixer, reproducir, duracion, nombres, pesos, actualizar: (dt) => mixer.update(dt), get actual() { return actual; } };
}
