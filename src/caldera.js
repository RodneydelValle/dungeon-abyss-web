// El piso 2 «La Caldera» dentro del juego: lo que el escenario (src/volcan.js) no hace solo.
// - Física vertical del jugador: pisa el suelo con alturas, cae con gravedad, se resbala donde es muy empinado
//   (más de ~49°) y mide cada caída para el daño (números en datos/muerte.js → CAIDA).
// - La cuerda del saliente: el recorrido para bajar o subir (el jugador lo sigue en el estado 'cuerda').
// - Qué se puede hacer con E en la caldera (volver a la cueva, la cuerda, la bajada al piso 3).
// Se portó del visor (src/vista_volcan.js: paso, usarCuerda y aterrizar), con los mismos números.
import * as THREE from 'three';
import { CAIDA } from '../datos/muerte.js';
import { CUERDA } from '../datos/cuerda.js';
import { SEPARACION } from './trepa.js';

export const GRAVEDAD = 22;        // m/s², la misma del visor
const RESBALA = 6;                 // m/s cuesta abajo donde no se puede estar parado
const PEGADO = 0.35;               // bajando una loma, hasta esta diferencia el pie sigue el suelo (más es caer)

export const nuevoEstadoVertical = () => ({ vy: 0, enSuelo: true, desde: 0, deslizando: false });
export function reiniciarVertical(e) { e.vy = 0; e.enSuelo = true; e.deslizando = false; e.desde = 0; }

const tmp = new THREE.Vector3();
// Un paso de la física vertical, después de mover al jugador en el plano (con limitarPos).
// suelo: { altura(x, z), gradiente(x, z), PIE_MAX } (el volcán). limitar(q, previo): choques del mundo.
// Devuelve los metros de una caída que acaba de terminar (0 si no aterrizó en este paso).
export function pasoVertical(suelo, pos, e, dt, limitar) {
  let h = suelo.altura(pos.x, pos.z);
  if (e.enSuelo && pos.y - h < PEGADO) {
    pos.y = h; e.vy = 0;
    const [gx, gz] = suelo.gradiente(pos.x, pos.z), pend = Math.hypot(gx, gz);
    if (pend > suelo.PIE_MAX) {
      // Muy empinado para estar parado: resbala cuesta abajo, y cuenta como caída desde donde empezó.
      if (!e.deslizando) { e.deslizando = true; e.desde = pos.y; }
      const v = RESBALA * dt;
      tmp.set(pos.x - (gx / pend) * v, 0, pos.z - (gz / pend) * v);
      limitar(tmp, { x: pos.x, y: pos.y, z: pos.z });
      pos.x = tmp.x; pos.z = tmp.z;
      h = suelo.altura(pos.x, pos.z);
      if (pos.y - h < PEGADO) { pos.y = h; return 0; }
    } else {
      return e.deslizando ? aterrizar(pos, e) : 0;
    }
  }
  if (e.enSuelo) { e.enSuelo = false; if (!e.deslizando) e.desde = pos.y; e.vy = 0; }
  e.vy -= GRAVEDAD * dt;
  pos.y += e.vy * dt;
  if (pos.y <= h) {
    pos.y = h; e.vy = 0; e.enSuelo = true;
    if (Math.hypot(...suelo.gradiente(pos.x, pos.z)) > suelo.PIE_MAX) e.deslizando = true;   // cayó en lo empinado: sigue resbalando
    else return aterrizar(pos, e);
  }
  return 0;
}
function aterrizar(pos, e) {
  const caida = e.desde - pos.y;
  e.deslizando = false;
  return caida > 0 ? caida : 0;
}

// Vida que quita una caída de `metros` (0 hasta CAIDA.segura).
export const danoPorCaida = (metros) => (metros <= CAIDA.segura ? 0 : +((metros - CAIDA.segura) * CAIDA.porMetro).toFixed(1));

// Donde termina la cuerda hay que quedar en suelo firme. Al subir, la estaca (que choca) empujaba al personaje hacia
// el borde, donde la grilla del suelo es tan empinada que se resbalaba y volvía a caer. Desde p se avanza hacia
// (dx, dz) hasta un punto lejos de la estaca y con suelo parejo alrededor (también a 0,9 m).
export function firme(volcan, p, dx, dz) {
  const O = volcan.O;
  const parejo = (x, z) => volcan.pendienteLocal(x - O.x, z - O.z) < volcan.PIE_MAX * 0.7;
  const libre = (x, z) => !volcan.obstaculos.some((o) => Math.hypot(x - O.x - o.x, z - O.z - o.z) < o.r + 0.6);
  for (let k = 0; k <= 32; k++) {
    const x = p.x + dx * k * 0.25, z = p.z + dz * k * 0.25;
    if (libre(x, z) && parejo(x, z) && [0, 1.57, 3.14, 4.71].every((a) => parejo(x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9))) {
      return new THREE.Vector3(x, volcan.altura(x, z), z);
    }
  }
  return p.clone();
}

// La cuerda del saliente: hasta el borde, colgado a lo largo de la cuerda y unos pasos para soltarse en suelo firme.
// que: 'bajar' (desde el saliente) o 'subir' (desde la terraza). Devuelve los tramos [desde, hasta, segundos] y
// hacia dónde mira el personaje mientras cuelga (de cara a la pared, como yaw del modelo: atan2(x, z)).
export function recorridoCuerda(volcan, que) {
  const cuerda = volcan.cuerda;
  const hx = cuerda.borde.x - cuerda.arriba.x, hz = cuerda.borde.z - cuerda.arriba.z, hl = Math.hypot(hx, hz) || 1;
  const ux = hx / hl, uz = hz / hl;   // del saliente hacia el centro de la caldera
  const separacion = cuerda.desvio + SEPARACION;
  const A = firme(volcan, new THREE.Vector3(cuerda.arriba.x, cuerda.arriba.y, cuerda.arriba.z), -ux, -uz);   // arriba: hacia la pared
  const B = new THREE.Vector3(cuerda.borde.x + ux*SEPARACION, cuerda.arriba.y, cuerda.borde.z + uz*SEPARACION);
  const C = new THREE.Vector3(cuerda.borde.x + ux*separacion, cuerda.abajo.y, cuerda.borde.z + uz*separacion);
  const D = firme(volcan, new THREE.Vector3(cuerda.abajo.x, cuerda.abajo.y, cuerda.abajo.z), ux, uz);         // abajo: hacia el centro
  const tramos = que === 'bajar'
    ? [[A, B, 0.7], [B, C, cuerda.largo / CUERDA.bajar / (1 - (CUERDA.partir + CUERDA.frenar) / 2)], [C, D, 0.6]]
    : [[D, C, 0.6], [C, B, cuerda.largo / CUERDA.subir], [B, A, 0.7]];
  return { tramos, yaw: Math.atan2(-hx, -hz) };
}

// Dónde deja la cuerda arriba y abajo (los puntos firmes), calculado una vez por volcán.
const puntas = new WeakMap();
function puntasCuerda(volcan) {
  if (!puntas.has(volcan)) {
    const t = recorridoCuerda(volcan, 'bajar').tramos;
    puntas.set(volcan, [t[0][0], t[t.length - 1][1]]);
  }
  return puntas.get(volcan);
}

// Qué se hace con E aquí (o null). p: posición del jugador en el mundo, con la altura de sus pies.
export function interaccionCaldera(volcan, p, nombrePiso1) {
  const Z = volcan.zonas, CU = volcan.cuerda;
  const cerca = (q, r, dy = 1.2) => q && Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - q.y) < dy;
  if (cerca(Z.boca, 3.4, 2)) return { tipo: 'subir_piso1', texto: `Volver a la cueva (${nombrePiso1})` };
  // También desde el punto firme donde deja la cuerda (así no hay que arrimarse al borde para usarla).
  const [A, D] = puntasCuerda(volcan);
  if (cerca(CU.arriba, 1.9) || cerca(A, 2.0)) return { tipo: 'cuerda', que: 'bajar', texto: 'Bajar por la cuerda' };
  if (cerca(CU.abajo, 2.2) || cerca(D, 2.0)) return { tipo: 'cuerda', que: 'subir', texto: 'Subir por la cuerda' };
  if (cerca(Z.bajada, 4.5, 3)) return { tipo: 'bajada_piso3', texto: 'Bajar al piso 3 · El Laberinto' };
  return null;
}

// Para soltar algo en el suelo de la caldera (mochila): ni en el agua, ni en lo empinado, ni en otro peldaño.
export function sueloLibreCaldera(volcan, x, z, yPies) {
  if (volcan.lugar({ x, z }) === 'agua') return false;
  if (volcan.pendienteLocal(x - volcan.O.x, z - volcan.O.z) > 0.6) return false;
  return Math.abs(volcan.altura(x, z) - yPies) < 0.8;
}

// ---------- criaturas y botín en la caldera (src/criaturas.js y src/objetos.js, vía el «terreno» de main.js) ----------
// Paso de una criatura o del botín que rebota: esquiva troncos y rocas, no sube lo que el jugador no sube y no se mete
// al agua honda. A diferencia del jugador, tampoco baja un barranco: no tiene gravedad y aparecería abajo de golpe.
// No avisa nada (volcan.limitarPos le avisa «pared» o «agua» al jugador). previo: { x, z } de dónde venía (o null).
const BARRANCO = 1.1;   // bajar más que esto por metro avanzado (≈48°) ya es un barranco
export function pasoCriatura(volcan, p, r = 0.4, previo = null) {
  const O = volcan.O;
  let x = p.x - O.x, z = p.z - O.z;
  for (const o of volcan.obstaculos) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
    if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
  }
  if (previo) {
    const x0 = previo.x - O.x, z0 = previo.z - O.z, h0 = volcan.alturaLocal(x0, z0);
    const malo = (x1, z1) => !!volcan.transitableLocal(x0, z0, h0, x1, z1)
      || h0 - volcan.alturaLocal(x1, z1) > Math.max(0.3, Math.hypot(x1 - x0, z1 - z0) * BARRANCO);
    if (malo(x, z)) {
      if (!malo(x, z0)) z = z0;
      else if (!malo(x0, z)) x = x0;
      else { x = x0; z = z0; }
    }
  }
  p.x = x + O.x; p.z = z + O.z;
}

// Un lugar en el fondo de la caldera, parejo, seco y lejos de troncos y rocas: donde nace una criatura o una rama.
// zona = { caldera: [x, z] (locales, como en datos/pisos/piso2.js), r }. Devuelve { x, y, z } en el mundo.
export function puntoCaldera(volcan, rng, zona) {
  const O = volcan.O, [cx, cz] = zona.caldera, R = zona.r ?? 10, hueco = zona.hueco ?? 0.8;
  for (let k = 0; k < 80; k++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (volcan.lugar({ x: x + O.x, z: z + O.z }) !== 'fondo') continue;
    if (volcan.pendienteLocal(x, z) > 0.45) continue;
    if (volcan.obstaculos.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + hueco)) continue;
    return { x: x + O.x, y: volcan.altura(x + O.x, z + O.z), z: z + O.z };
  }
  return { x: cx + O.x, y: volcan.altura(cx + O.x, cz + O.z), z: cz + O.z };
}
