// Visor del piso 2: arma La Caldera con src/volcan.js y deja recorrerla a pie (con la cuerda y las caídas) o en vuelo.
// No es el juego: no toca main.js ni jugador.js. Sirve para ver el escenario y probar sus reglas antes de conectarlo.
import * as THREE from 'three';
import datos from '../datos/pisos/piso2.js';
import { crearVolcan } from './volcan.js';

const PRUEBA = new URLSearchParams(location.search).has('prueba');
const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: PRUEBA });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = datos.ambiente.exposicion;
const escena = new THREE.Scene();
escena.fog = new THREE.FogExp2(datos.ambiente.niebla, datos.ambiente.densidad);
const camara = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);
camara.rotation.order = 'YXZ';

const t0 = performance.now();
const volcan = await crearVolcan(escena, datos);
const msArmado = Math.round(performance.now() - t0);
const O = volcan.O;
const ajustarParticulas = () => { volcan.escalaParticulas.value = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2)); };
ajustarParticulas();
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
  ajustarParticulas();
});
try { await (renderer.compileAsync ? renderer.compileAsync(escena, camara) : renderer.compile(escena, camara)); } catch { /* se compila al dibujar */ }
document.getElementById('carga').style.display = 'none';

// ---------- avisos ----------
const elAviso = document.getElementById('aviso'), elPista = document.getElementById('pista'), elEstado = document.getElementById('estado');
let avisoHasta = 0, ultimoBorde = 0;
function aviso(texto, seg = 2.2) { elAviso.textContent = texto; elAviso.style.display = 'block'; avisoHasta = performance.now() + seg * 1000; }
volcan.alBorde = (tipo) => {
  const ahora = performance.now();
  if (ahora - ultimoBorde < 1600) return;
  ultimoBorde = ahora;
  aviso(tipo === 'agua' ? 'El agua es muy honda: no se puede nadar (todavía).' : 'Muy empinado para subir por aquí.', 1.6);
};

// ---------- jugador del visor (vista en primera persona, a 1,6 m) ----------
const VEL_CAMINAR = 2.4, VEL_CORRER = 4.8, RADIO = 0.4, OJOS = 1.6, GRAVEDAD = 22;   // mismas velocidades que jugador.js
const yo = { pos: new THREE.Vector3(), vy: 0, enSuelo: true, caidaDesde: 0, deslizando: false, yaw: 0, pitch: -0.12, modo: 'caminar', cuerda: null, caidas: [] };
const yawHacia = (dx, dz) => Math.atan2(-dx, -dz);
function pararEn(x, z, yaw) {
  yo.pos.set(x, volcan.altura(x, z), z);
  yo.vy = 0; yo.enSuelo = true; yo.cuerda = null; yo.deslizando = false;
  if (yaw !== undefined) yo.yaw = yaw;
  yo.modo = 'caminar';
}
{
  // ?llegada=bajada: se vuelve del piso 3 y se aparece en la boca de la bajada, de cara al centro.
  const llegada = new URLSearchParams(location.search).get('llegada');
  const p = llegada === 'bajada' && volcan.zonas.bajada ? volcan.zonas.bajada : volcan.zonas.inicio;
  pararEn(p.x, p.z, yawHacia(O.x - p.x, O.z - p.z));
}

// ---------- vistas fijas (coordenadas locales: 0,0 = centro de la caldera) ----------
const VISTAS = [
  { n: 'Saliente', pos: [3, 31.7, 112.5], mira: [-25, 14, 10], caminar: true },
  { n: 'Cuerda', pos: [-9, 19.7, 96], mira: [3.6, 26, 104.2] },
  { n: 'Cascada', pos: [-30, 5, -40], mira: [-60, 30, -77] },
  { n: 'Lago', pos: [8, 2.5, 30], mira: [-20, 0, 8] },
  { n: 'Bosque', pos: [-40, 2.2, 0], mira: [-66, 4, -22] },
  { n: 'Desde arriba', pos: [0, 175, 165], mira: [0, 0, -15] },
  { n: 'Rampa', pos: [55, 3.5, 38], mira: [76, 10, 60] },
  { n: 'Cartel', pos: [-2.0, 31.9, 113.0], mira: [-4.48, 31.8, 111.93] },
  { n: 'Bajada', pos: [39.8, 2.8, -69.4], mira: [48.5, 5, -84.6] },
];
function vista(i) {
  const v = VISTAS[i];
  const pos = new THREE.Vector3(v.pos[0] + O.x, v.pos[1] + O.y, v.pos[2] + O.z);
  const mira = new THREE.Vector3(v.mira[0] + O.x, v.mira[1] + O.y, v.mira[2] + O.z);
  const d = mira.clone().sub(pos);
  yo.yaw = yawHacia(d.x, d.z);
  yo.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  if (v.caminar && volcan.altura(pos.x, pos.z) > pos.y - 3) { pararEn(pos.x, pos.z); }
  else { yo.modo = 'vuelo'; yo.cuerda = null; yo.pos.copy(pos).y -= OJOS; }
}
const filaVistas = document.getElementById('vistas');
VISTAS.forEach((v, i) => {
  const b = document.createElement('button');
  b.textContent = `${i + 1} ${v.n}`;
  b.onclick = (e) => { e.stopPropagation(); vista(i); };
  filaVistas.appendChild(b);
});

// ---------- teclado y ratón ----------
const teclas = new Set();
addEventListener('keydown', (e) => {
  teclas.add(e.code);
  if (e.code === 'KeyV') {
    if (yo.modo === 'vuelo') pararEn(yo.pos.x, yo.pos.z);
    else { yo.modo = 'vuelo'; yo.cuerda = null; }
  }
  if (e.code === 'KeyE') {
    if (!cercaDeBajada()) usarCuerda();
    else if (PRUEBA) aviso('Aquí se baja al piso 3, La Sima.', 2);
    else location.href = 'src/abismo.html';   // con <base href="/">
  }
  const n = Number(e.key);
  if (n >= 1 && n <= VISTAS.length) vista(n - 1);
});
addEventListener('keyup', (e) => teclas.delete(e.code));
addEventListener('blur', () => teclas.clear());
lienzo.addEventListener('click', () => lienzo.requestPointerLock?.());
document.addEventListener('pointerlockchange', () => { document.getElementById('mira').style.display = document.pointerLockElement ? 'block' : 'none'; });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== lienzo) return;
  yo.yaw -= e.movementX * 0.0022;
  yo.pitch = THREE.MathUtils.clamp(yo.pitch - e.movementY * 0.0022, -1.45, 1.45);
});

// ---------- la cuerda ----------
const CU = volcan.cuerda;
const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function cercaDeCuerda() {
  if (yo.modo !== 'caminar' || yo.cuerda || !yo.enSuelo) return null;
  if (distXZ(yo.pos, CU.arriba) < 1.9 && Math.abs(yo.pos.y - CU.arriba.y) < 0.8) return 'bajar';
  if (distXZ(yo.pos, CU.abajo) < 2.2 && Math.abs(yo.pos.y - CU.abajo.y) < 0.8) return 'subir';
  return null;
}
function cercaDeBajada() {
  const b = volcan.zonas.bajada;
  return !!b && yo.modo === 'caminar' && !yo.cuerda && distXZ(yo.pos, b) < 4.5;
}
function usarCuerda() {
  const que = cercaDeCuerda();
  if (!que) return;
  // Recorrido: hasta el borde, colgado a lo largo de la cuerda y un paso para soltarse.
  const haciaCentro = new THREE.Vector3(CU.borde.x - CU.arriba.x, 0, CU.borde.z - CU.arriba.z).normalize();
  const colgado = new THREE.Vector3(CU.borde.x, 0, CU.borde.z).addScaledVector(haciaCentro, 0.45);
  const A = new THREE.Vector3(CU.arriba.x, CU.arriba.y, CU.arriba.z);
  const B = colgado.clone().setY(CU.arriba.y);
  const Cc = colgado.clone().setY(CU.abajo.y);
  const D = new THREE.Vector3(CU.abajo.x, CU.abajo.y, CU.abajo.z);
  const tramos = que === 'bajar'
    ? [[A, B, 0.7], [B, Cc, CU.largo / 2.6], [Cc, D, 0.6]]
    : [[D, Cc, 0.6], [Cc, B, CU.largo / 1.8], [B, A, 0.7]];
  yo.cuerda = { tramos, k: 0, t: 0, que };
  yo.yaw = yawHacia(-haciaCentro.x, -haciaCentro.z);   // de cara a la pared mientras cuelga
  yo.pitch = que === 'bajar' ? -0.5 : 0.35;
  aviso(que === 'bajar' ? 'Bajando por la cuerda…' : 'Subiendo por la cuerda…', 1.5);
}

// ---------- movimiento ----------
const adelante = new THREE.Vector3(), derecha = new THREE.Vector3(), mov = new THREE.Vector3(), nuevo = new THREE.Vector3();
function paso(dt) {
  adelante.set(-Math.sin(yo.yaw), 0, -Math.cos(yo.yaw));
  derecha.set(Math.cos(yo.yaw), 0, -Math.sin(yo.yaw));
  const f = (teclas.has('KeyW') || teclas.has('ArrowUp') ? 1 : 0) - (teclas.has('KeyS') || teclas.has('ArrowDown') ? 1 : 0);
  const l = (teclas.has('KeyD') || teclas.has('ArrowRight') ? 1 : 0) - (teclas.has('KeyA') || teclas.has('ArrowLeft') ? 1 : 0);
  const corre = teclas.has('ShiftLeft') || teclas.has('ShiftRight');

  if (yo.cuerda) {
    const c = yo.cuerda, [a, b, dur] = c.tramos[c.k];
    c.t += dt / dur;
    yo.pos.lerpVectors(a, b, Math.min(1, c.t));
    if (c.t >= 1) { c.k++; c.t = 0; }
    if (c.k >= c.tramos.length) { yo.cuerda = null; yo.enSuelo = true; yo.vy = 0; aviso(c.que === 'bajar' ? 'Estás en la terraza: la rampa baja hacia el este.' : 'De vuelta en el saliente.', 2.4); }
    return;
  }
  if (yo.modo === 'vuelo') {
    const v = (corre ? 40 : 12) * dt;
    const dirVista = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(yo.pitch, yo.yaw, 0, 'YXZ'));
    yo.pos.addScaledVector(dirVista, f * v).addScaledVector(derecha, l * v);
    if (teclas.has('Space')) yo.pos.y += v;
    if (teclas.has('KeyQ')) yo.pos.y -= v;
    yo.pos.y = Math.max(yo.pos.y, volcan.altura(yo.pos.x, yo.pos.z) - OJOS + 0.5);
    return;
  }
  // A pie: el visor usa limitarPos con «previo», que es como lo usaría jugador.js al conectarlo.
  mov.set(0, 0, 0).addScaledVector(adelante, f).addScaledVector(derecha, l);
  if (mov.lengthSq() > 0) {
    mov.normalize().multiplyScalar((corre ? VEL_CORRER : VEL_CAMINAR) * dt);
    nuevo.copy(yo.pos).add(mov);
    volcan.limitarPos(nuevo, RADIO, { x: yo.pos.x, y: yo.pos.y, z: yo.pos.z });
    yo.pos.x = nuevo.x; yo.pos.z = nuevo.z;
  }
  let suelo = volcan.altura(yo.pos.x, yo.pos.z);
  if (yo.enSuelo && yo.pos.y - suelo < 0.35) {
    yo.pos.y = suelo; yo.vy = 0;
    // Donde es demasiado empinado para estar parado, se resbala cuesta abajo (y cuenta como caída).
    const [gx, gz] = volcan.gradiente(yo.pos.x, yo.pos.z), pend = Math.hypot(gx, gz);
    if (pend > volcan.PIE_MAX) {
      if (!yo.deslizando) { yo.deslizando = true; yo.caidaDesde = yo.pos.y; }
      const v = 6 * dt;
      nuevo.set(yo.pos.x - (gx / pend) * v, 0, yo.pos.z - (gz / pend) * v);
      volcan.limitarPos(nuevo, RADIO, { x: yo.pos.x, y: yo.pos.y, z: yo.pos.z });
      yo.pos.x = nuevo.x; yo.pos.z = nuevo.z;
      suelo = volcan.altura(yo.pos.x, yo.pos.z);
      if (yo.pos.y - suelo < 0.35) { yo.pos.y = suelo; return; }
    } else {
      if (yo.deslizando) aterrizar();
      return;
    }
  }
  if (yo.enSuelo) { yo.enSuelo = false; if (!yo.deslizando) yo.caidaDesde = yo.pos.y; yo.vy = 0; }
  yo.vy -= GRAVEDAD * dt;
  yo.pos.y += yo.vy * dt;
  if (yo.pos.y <= suelo) {
    yo.pos.y = suelo; yo.vy = 0; yo.enSuelo = true;
    if (Math.hypot(...volcan.gradiente(yo.pos.x, yo.pos.z)) > volcan.PIE_MAX) yo.deslizando = true;   // cayó en lo empinado: sigue resbalando
    else aterrizar();
  }
}
function aterrizar() {
  const caida = yo.caidaDesde - yo.pos.y;
  yo.deslizando = false;
  if (caida > 2.5) { yo.caidas.push(+caida.toFixed(1)); aviso(`Caída de ${caida.toFixed(1)} m (el daño por caída llega al conectarlo al juego)`, 2.6); }
}

// ---------- bucle ----------
const reloj = new THREE.Clock();
let tiempo = 0, cuadros = 0, fps = 0, ultFps = performance.now();
function estado() {
  const lugar = volcan.lugar(yo.pos);
  return {
    modo: yo.cuerda ? 'cuerda' : yo.modo, lugar,
    x: +(yo.pos.x - O.x).toFixed(2), y: +(yo.pos.y - O.y).toFixed(2), z: +(yo.pos.z - O.z).toFixed(2),
    suelo: +(volcan.altura(yo.pos.x, yo.pos.z) - O.y).toFixed(2), enSuelo: yo.enSuelo, caidas: yo.caidas.slice(), fps,
  };
}
function avanzar(dt) {
  paso(dt);
  tiempo += dt;
  volcan.actualizar(tiempo, dt);
  camara.position.set(yo.pos.x, yo.pos.y + OJOS, yo.pos.z);
  camara.rotation.set(yo.pitch, yo.yaw, 0);
}
function bucle() {
  requestAnimationFrame(bucle);
  const dt = Math.min(0.05, reloj.getDelta());
  avanzar(dt);
  renderer.render(escena, camara);
  cuadros++;
  const ahora = performance.now();
  if (ahora - ultFps > 1000) {
    fps = Math.round((cuadros * 1000) / (ahora - ultFps)); cuadros = 0; ultFps = ahora;
    const e = estado();
    elEstado.textContent = `${e.modo} · ${e.lugar} · alto ${e.y.toFixed(1)} m · ${fps} fps · ${volcan.cuenta.arboles} árboles`;
  }
  if (avisoHasta && ahora > avisoHasta) { elAviso.style.display = 'none'; avisoHasta = 0; }
  const c = cercaDeCuerda(), b = !c && cercaDeBajada();
  elPista.style.display = c || b ? 'block' : 'none';
  if (c) elPista.textContent = c === 'bajar' ? 'E: bajar por la cuerda (la única bajada)' : 'E: subir por la cuerda al saliente';
  else if (b) elPista.textContent = 'E: bajar al piso 3';
}
bucle();

// ---------- para las pruebas (herramientas/probar_volcan.mjs) ----------
// Busca hasta dónde se llega caminando desde un punto, con las mismas reglas de limitarPos (paso de 0,5 m).
// conCaidas: también vale dejarse caer por un borde (si no, solo bajadas suaves).
function alcanzables(desde, { conCaidas = false, radio = 122, celda = 0.5 } = {}) {
  const n = Math.ceil((2 * radio) / celda) + 1;
  const visto = new Uint8Array(n * n);
  const aCelda = (x, z) => [Math.round((x + radio) / celda), Math.round((z + radio) / celda)];
  const cola = [];
  const [i0, j0] = aCelda(desde[0], desde[1]);
  visto[j0 * n + i0] = 1; cola.push(j0 * n + i0);
  const vec = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (cola.length) {
    const k = cola.pop(), i = k % n, j = (k - i) / n;
    const x0 = -radio + i * celda, z0 = -radio + j * celda, h0 = volcan.alturaLocal(x0, z0);
    for (const [di, dj] of vec) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n || visto[jj * n + ii]) continue;
      const x1 = -radio + ii * celda, z1 = -radio + jj * celda;
      if (Math.hypot(x1, z1) > radio) continue;
      if (volcan.transitableLocal(x0, z0, h0, x1, z1)) continue;
      const h1 = volcan.alturaLocal(x1, z1);
      // Sin caídas: ni bajar más de 45° de golpe ni pisar donde se resbala.
      if (!conCaidas && (h0 - h1 > Math.max(0.08, Math.hypot(x1 - x0, z1 - z0)) || volcan.pendienteLocal(x1, z1) > volcan.PIE_MAX)) continue;
      visto[jj * n + ii] = 1; cola.push(jj * n + ii);
    }
  }
  return (x, z) => { const [i, j] = aCelda(x, z); return i >= 0 && j >= 0 && i < n && j < n && visto[j * n + i] === 1; };
}
const aLocal = (p) => [p.x - O.x, p.z - O.z];
window.__volcan = {
  listo: true, msArmado, volcan, camara, renderer, escena, vista, estado, avanzar,
  pararEn: (x, z, yaw) => pararEn(x + O.x, z + O.z, yaw),
  usarCuerda, alcanzables, aLocal,
  contar() {
    let mallas = 0, instancias = 0, triangulos = 0;
    escena.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      mallas++;
      const tri = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      const c = o.isInstancedMesh ? o.count : 1;
      instancias += c; triangulos += tri * c;
    });
    return { mallas, instancias, triangulos: Math.round(triangulos), llamadas: renderer.info.render.calls, ...volcan.cuenta };
  },
};
