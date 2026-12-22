// Visor del piso 4 (era el 3 hasta el 14-12): arma La Sima con src/abismo.js y deja recorrerla a pie (con salto, sombreros, cuerdas y caídas)
// o en vuelo. No es el juego: no toca main.js ni jugador.js. El salto es un SUPUESTO (datos.salto) hasta que
// jugador.js tenga el suyo.
import * as THREE from 'three';
import datos from '../datos/pisos/piso4.js';
import { crearAbismo } from './abismo.js';

const PRUEBA = new URLSearchParams(location.search).has('prueba');
const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: PRUEBA });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = datos.ambiente.exposicion;
const escena = new THREE.Scene();
escena.background = new THREE.Color(datos.ambiente.fondo);
escena.fog = new THREE.FogExp2(datos.ambiente.niebla, datos.ambiente.densidad);
const camara = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1000);
camara.rotation.order = 'YXZ';
// La antorcha, como en el juego (main.js: con antorcha alumbra 40 y hasta 24 m). L la apaga y la prende.
const antorcha = new THREE.PointLight(0xffc890, 40, 24, 1.35);
escena.add(antorcha);
const niebla = escena.fog;

const t0 = performance.now();
const abismo = await crearAbismo(escena, datos);
const msArmado = Math.round(performance.now() - t0);
const O = abismo.O;
const ajustarParticulas = () => { abismo.escalaParticulas.value = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2)); };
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
abismo.alBorde = (tipo) => {
  const ahora = performance.now();
  if (ahora - ultimoBorde < 1600) return;
  ultimoBorde = ahora;
  aviso(tipo === 'agua' ? 'La poza es muy honda: no se puede nadar (todavía).' : 'Muy empinado para subir por aquí.', 1.6);
};

// ---------- jugador del visor (primera persona, a 1,6 m) ----------
const VEL_CAMINAR = 2.4, VEL_CORRER = 4.8, RADIO = 0.4, OJOS = 1.6;   // mismas velocidades que jugador.js
const G = datos.salto.gravedad, V_SALTO = Math.sqrt(2 * G * datos.salto.alto), ESC = abismo.ESCALON;
const yo = { pos: new THREE.Vector3(), vy: 0, enSuelo: true, pico: 0, deslizando: false, yaw: 0, pitch: -0.12, modo: 'caminar', cuerda: null, caidas: [], aterrizajes: [], hongo: -1, saltos: 0 };
let pideSalto = false;
const yawHacia = (dx, dz) => Math.atan2(-dx, -dz);
// y (opcional, mundo): los pies; sirve para dejarlo sobre un sombrero. Sin y, en la roca de ese punto.
function pararEn(x, z, yaw, y) {
  const s = abismo.soporte(x, z, y ?? abismo.altura(x, z) + 0.01);
  yo.pos.set(x, s.y, z);
  yo.vy = 0; yo.enSuelo = true; yo.cuerda = null; yo.deslizando = false; yo.hongo = s.hongo;
  if (yaw !== undefined) yo.yaw = yaw;
  yo.modo = 'caminar';
}
{
  const p = abismo.zonas.inicio;
  pararEn(p.x, p.z, yawHacia(O.x - p.x, O.z - p.z));
}

// ---------- vistas (coordenadas locales: 0,0 = centro de la sima; salen de lo que armó abismo.js) ----------
const L = (p) => [p.x - O.x, p.y - O.y, p.z - O.z];
const R1 = abismo.rutas[0], R2 = abismo.rutas[1], CU1 = abismo.cuerdas[0];
const hacia = (a, b, d) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [a[0] + (dx / l) * d, a[1], a[2] + (dz / l) * d]; };
const VISTAS = [
  { n: 'Llegada', f: () => { const p = L(abismo.zonas.inicio); return { pos: [p[0], p[1] + OJOS, p[2]], mira: [0, -4, 0], caminar: true }; } },
  { n: 'Orilla', f: () => { const p = L(R1.salida); return { pos: [p[0], p[1] + OJOS, p[2]], mira: [-6, -60, -8], caminar: true }; } },
  { n: 'Hongos', f: () => { const m = L(R1.hongos[Math.floor(R1.hongos.length / 2)]); const p = hacia(m, [0, 0, 0], 26); return { pos: [p[0], m[1] + 6, p[2]], mira: [m[0], m[1] - 2, m[2]] }; } },
  { n: 'Saltando', f: () => { const a = L(R1.hongos[2]), b = L(R1.hongos[3]); return { pos: [a[0], a[1] + OJOS, a[2]], mira: [b[0], b[1] + 0.5, b[2]], caminar: true, sobre: a[1] }; } },
  { n: 'Cuerda', f: () => { const ab = L(CU1.abajo), ar = L(CU1.arriba), p = hacia(ab, [-6, 0, -8], 9); return { pos: [p[0], ab[1] + OJOS, p[2]], mira: [ar[0], ar[1] - 6, ar[2]], caminar: true }; } },
  { n: 'Cornisa', f: () => { const p = L(R2.salida); return { pos: [p[0], p[1] + OJOS, p[2]], mira: [-6, -62, -8], caminar: true }; } },
  { n: 'Lecho', f: () => { const p = L(abismo.zonas.poza.orilla); return { pos: [p[0] - 6, p[1] + OJOS + 1, p[2]], mira: [p[0] + 30, p[1] + 4, p[2]] }; } },
  { n: 'Techo', f: () => { const p = L(abismo.zonas.poza.orilla); return { pos: [p[0], p[1] + OJOS, p[2]], mira: [p[0] + 10, p[1] + 60, p[2] + 25], caminar: true }; } },
  { n: 'Desde arriba', f: () => ({ pos: [0, 250, 150], mira: [0, -40, 0], sinTecho: true }) },
];
let vistaActual = -1;
function vista(i) {
  const v = VISTAS[i].f();
  vistaActual = i;
  abismo.techo.visible = !v.sinTecho;
  escena.fog = v.sinTecho ? null : niebla;   // desde arriba, sin niebla, para ver la forma entera
  const pos = new THREE.Vector3(v.pos[0] + O.x, v.pos[1] + O.y, v.pos[2] + O.z);
  const mira = new THREE.Vector3(v.mira[0] + O.x, v.mira[1] + O.y, v.mira[2] + O.z);
  const d = mira.clone().sub(pos);
  yo.yaw = yawHacia(d.x, d.z);
  yo.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  if (v.caminar) pararEn(pos.x, pos.z, undefined, v.sobre !== undefined ? v.sobre + O.y + 0.05 : undefined);
  else { yo.modo = 'vuelo'; yo.cuerda = null; yo.pos.copy(pos).y -= OJOS; }
}
const filaVistas = document.getElementById('vistas');
VISTAS.forEach((v, i) => {
  const b = document.createElement('button');
  b.textContent = `${i + 1} ${v.n}`;
  b.onclick = (e) => { e.stopPropagation(); vista(i); b.blur(); };
  filaVistas.appendChild(b);
});

// ---------- teclado y ratón ----------
const teclas = new Set();
addEventListener('keydown', (e) => {
  teclas.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); if (yo.modo !== 'vuelo' && !e.repeat) pideSalto = true; }
  if (e.code === 'KeyL') { antorcha.visible = !antorcha.visible; aviso(antorcha.visible ? 'Antorcha prendida' : 'Antorcha apagada: así se ve lo que brilla solo', 1.6); }
  if (e.code === 'KeyV') {
    if (yo.modo === 'vuelo') { abismo.techo.visible = true; escena.fog = niebla; pararEn(yo.pos.x, yo.pos.z); }
    else { yo.modo = 'vuelo'; yo.cuerda = null; }
  }
  if (e.code === 'KeyE') {
    if (cercaDeBoca()) {
      if (PRUEBA) aviso('Aquí se vuelve al volcán.', 2);
      else location.href = 'src/volcan.html?llegada=bajada';
    } else usarCuerda();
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

// ---------- cuerdas y boca ----------
const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function cercaDeCuerda() {
  if (yo.modo !== 'caminar' || yo.cuerda || !yo.enSuelo) return null;
  for (const c of abismo.cuerdas) {
    if (distXZ(yo.pos, c.arriba) < 1.9 && Math.abs(yo.pos.y - c.arriba.y) < 0.8) return { c, que: 'bajar' };
    if (distXZ(yo.pos, c.abajo) < 2.2 && Math.abs(yo.pos.y - c.abajo.y) < 0.8) return { c, que: 'subir' };
  }
  return null;
}
function cercaDeBoca() {
  const b = abismo.zonas.boca;
  return yo.modo === 'caminar' && !yo.cuerda && distXZ(yo.pos, b) < 3.2 && Math.abs(yo.pos.y - b.y) < 1.5;
}
function usarCuerda() {
  const cerca = cercaDeCuerda();
  if (!cerca) return;
  const { c, que } = cerca;
  const pts = c.camino.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  if (que === 'subir') pts.reverse();
  const vel = que === 'bajar' ? 3.2 : 2.2;
  const tramos = [];
  for (let k = 1; k < pts.length; k++) tramos.push([pts[k - 1], pts[k], Math.max(0.15, pts[k - 1].distanceTo(pts[k]) / vel)]);
  yo.cuerda = { tramos, k: 0, t: 0, que, c };
  const a = c.camino[0], b = c.camino[c.camino.length - 1];
  yo.yaw = yawHacia(a.x - b.x, a.z - b.z);   // de cara a la roca mientras cuelga
  yo.pitch = que === 'bajar' ? -0.45 : 0.35;
  aviso(que === 'bajar' ? `Bajando por la cuerda (${Math.round(c.largo)} m)…` : 'Subiendo por la cuerda…', 1.6);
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
    pideSalto = false;
    const c = yo.cuerda, [a, b, dur] = c.tramos[c.k];
    c.t += dt / dur;
    yo.pos.lerpVectors(a, b, Math.min(1, c.t));
    if (c.t >= 1) { c.k++; c.t = 0; }
    if (c.k >= c.tramos.length) {
      yo.cuerda = null; yo.enSuelo = true; yo.vy = 0; yo.hongo = -1;
      const nv = abismo.lugar(yo.pos);
      aviso(`${c.que === 'bajar' ? 'Abajo' : 'Arriba'}: ${({ nivel1: 'La Orilla (nivel 1)', nivel2: 'La Cornisa (nivel 2)', nivel3: 'El Lecho (nivel 3)' })[nv] || nv}.`, 2.4);
    }
    return;
  }
  if (yo.modo === 'vuelo') {
    pideSalto = false;
    const v = (corre ? 40 : 12) * dt;
    const dirVista = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(yo.pitch, yo.yaw, 0, 'YXZ'));
    yo.pos.addScaledVector(dirVista, f * v).addScaledVector(derecha, l * v);
    if (teclas.has('Space')) yo.pos.y += v;
    if (teclas.has('KeyQ')) yo.pos.y -= v;
    yo.pos.y = Math.max(yo.pos.y, abismo.altura(yo.pos.x, yo.pos.z) - OJOS + 0.5);
    return;
  }
  // Saltar: solo desde el suelo (o un sombrero) y sin estar resbalando.
  if (pideSalto && yo.enSuelo && !yo.deslizando) { yo.enSuelo = false; yo.vy = V_SALTO; yo.pico = yo.pos.y; yo.saltos++; }
  pideSalto = false;
  // A pie (y en el aire, que también se puede corregir): limitarPos con «previo», como lo haría jugador.js.
  mov.set(0, 0, 0).addScaledVector(adelante, f).addScaledVector(derecha, l);
  if (mov.lengthSq() > 0) {
    mov.normalize().multiplyScalar((corre ? VEL_CORRER : VEL_CAMINAR) * dt);
    nuevo.copy(yo.pos).add(mov);
    abismo.limitarPos(nuevo, RADIO, { x: yo.pos.x, y: yo.pos.y, z: yo.pos.z });
    yo.pos.x = nuevo.x; yo.pos.z = nuevo.z;
  }
  let s = abismo.soporte(yo.pos.x, yo.pos.z, yo.pos.y);
  if (yo.enSuelo) {
    if (yo.pos.y - s.y < ESC) {
      yo.pos.y = s.y; yo.vy = 0; yo.hongo = s.hongo;
      const [gx, gz] = abismo.gradiente(yo.pos.x, yo.pos.z), pend = Math.hypot(gx, gz);
      if (s.hongo < 0 && pend > abismo.PIE_MAX) {
        // Demasiado empinado para estar parado: se resbala cuesta abajo (y cuenta como caída).
        if (!yo.deslizando) { yo.deslizando = true; yo.pico = yo.pos.y; }
        const v = 6 * dt;
        nuevo.set(yo.pos.x - (gx / pend) * v, 0, yo.pos.z - (gz / pend) * v);
        abismo.limitarPos(nuevo, RADIO, { x: yo.pos.x, y: yo.pos.y, z: yo.pos.z });
        yo.pos.x = nuevo.x; yo.pos.z = nuevo.z;
        s = abismo.soporte(yo.pos.x, yo.pos.z, yo.pos.y);
        if (yo.pos.y - s.y < ESC) { yo.pos.y = s.y; yo.hongo = s.hongo; return; }
      } else {
        if (yo.deslizando) aterrizar();
        return;
      }
    }
    // Se acabó el suelo (borde de un sombrero o de un nivel): empieza a caer.
    yo.enSuelo = false; yo.vy = 0;
    if (!yo.deslizando) yo.pico = yo.pos.y;
  }
  yo.vy -= G * dt;
  const yAntes = yo.pos.y;
  yo.pos.y += yo.vy * dt;
  if (yo.pos.y > yo.pico) yo.pico = yo.pos.y;
  if (yo.vy <= 0) {
    s = abismo.soporte(yo.pos.x, yo.pos.z, yAntes);
    if (yo.pos.y <= s.y) {
      yo.pos.y = s.y; yo.vy = 0; yo.enSuelo = true; yo.hongo = s.hongo;
      if (s.hongo < 0 && Math.hypot(...abismo.gradiente(yo.pos.x, yo.pos.z)) > abismo.PIE_MAX) yo.deslizando = true;   // cayó en lo empinado
      else aterrizar();
    }
  }
}
function aterrizar() {
  const caida = yo.pico - yo.pos.y;
  yo.deslizando = false;
  yo.aterrizajes.push(+caida.toFixed(2));
  if (caida > datos.salto.caidaSegura) aviso(`Caída de ${caida.toFixed(1)} m (más de ${datos.salto.caidaSegura} m: dolería al conectarlo al juego)`, 2.6);
  if (caida > 2.5) yo.caidas.push(+caida.toFixed(1));
}

// ---------- bucle ----------
const reloj = new THREE.Clock();
let tiempo = 0, cuadros = 0, fps = 0, ultFps = performance.now();
function estado() {
  return {
    modo: yo.cuerda ? 'cuerda' : yo.modo, lugar: abismo.lugar(yo.pos), hongo: yo.hongo,
    x: +(yo.pos.x - O.x).toFixed(2), y: +(yo.pos.y - O.y).toFixed(2), z: +(yo.pos.z - O.z).toFixed(2),
    roca: +(abismo.altura(yo.pos.x, yo.pos.z) - O.y).toFixed(2), enSuelo: yo.enSuelo, saltos: yo.saltos,
    caidas: yo.caidas.slice(), aterrizajes: yo.aterrizajes.slice(), fps,
  };
}
function avanzar(dt) {
  paso(dt);
  tiempo += dt;
  abismo.actualizar(tiempo, dt);
  camara.position.set(yo.pos.x, yo.pos.y + OJOS, yo.pos.z);
  camara.rotation.set(yo.pitch, yo.yaw, 0);
  antorcha.position.set(yo.pos.x - Math.sin(yo.yaw) * 0.4 + Math.cos(yo.yaw) * 0.35, yo.pos.y + OJOS - 0.15, yo.pos.z - Math.cos(yo.yaw) * 0.4 - Math.sin(yo.yaw) * 0.35);
}
const esperas = [];   // para las pruebas: se revisan en cada cuadro
const NOMBRES = { nivel1: 'La Orilla', nivel2: 'La Cornisa', nivel3: 'El Lecho', hongo: 'sobre un hongo', agua: 'poza', pared: 'pared' };
function bucle() {
  requestAnimationFrame(bucle);
  const dt = Math.min(0.05, reloj.getDelta());
  avanzar(dt);
  renderer.render(escena, camara);
  for (let i = esperas.length - 1; i >= 0; i--) if (esperas[i].cond()) { esperas[i].listo(estado()); esperas.splice(i, 1); }
  cuadros++;
  const ahora = performance.now();
  if (ahora - ultFps > 1000) {
    fps = Math.round((cuadros * 1000) / (ahora - ultFps)); cuadros = 0; ultFps = ahora;
    const e = estado();
    elEstado.textContent = `${e.modo} · ${NOMBRES[e.lugar] || e.lugar} · alto ${e.y.toFixed(1)} m · ${fps} fps`;
  }
  if (avisoHasta && ahora > avisoHasta) { elAviso.style.display = 'none'; avisoHasta = 0; }
  const c = cercaDeCuerda(), b = !c && cercaDeBoca();
  elPista.style.display = c || b ? 'block' : 'none';
  if (c) elPista.textContent = c.que === 'bajar' ? `E: bajar por la cuerda (${Math.round(c.c.largo)} m)` : 'E: subir por la cuerda';
  else if (b) elPista.textContent = 'E: volver al volcán';
}
bucle();

// ---------- para las pruebas (herramientas/probar_abismo.mjs) ----------
// Hasta dónde se llega caminando (solo la roca, sin sombreros), con las mismas reglas de limitarPos.
function alcanzables(desde, { conCaidas = false, radio = 136, celda = 0.5 } = {}) {
  const n = Math.ceil((2 * radio) / celda) + 1;
  const visto = new Uint8Array(n * n);
  const aCelda = (x, z) => [Math.round((x + radio) / celda), Math.round((z + radio) / celda)];
  const cola = [];
  const [i0, j0] = aCelda(desde[0], desde[1]);
  visto[j0 * n + i0] = 1; cola.push(j0 * n + i0);
  const vec = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (cola.length) {
    const k = cola.pop(), i = k % n, j = (k - i) / n;
    const x0 = -radio + i * celda, z0 = -radio + j * celda, h0 = abismo.alturaLocal(x0, z0);
    for (const [di, dj] of vec) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n || visto[jj * n + ii]) continue;
      const x1 = -radio + ii * celda, z1 = -radio + jj * celda;
      if (Math.hypot(x1, z1) > radio) continue;
      if (abismo.transitableLocal(x0, z0, h0, x1, z1)) continue;
      const h1 = abismo.alturaLocal(x1, z1);
      if (!conCaidas && (h0 - h1 > Math.max(0.08, Math.hypot(x1 - x0, z1 - z0)) || abismo.pendienteLocal(x1, z1) > abismo.PIE_MAX)) continue;
      visto[jj * n + ii] = 1; cola.push(jj * n + ii);
    }
  }
  return (x, z) => { const [i, j] = aCelda(x, z); return i >= 0 && j >= 0 && i < n && j < n && visto[j * n + i] === 1; };
}
const aLocal = (p) => [p.x - O.x, p.z - O.z];
window.__abismo = {
  listo: true, msArmado, abismo, camara, renderer, escena, vista, estado, avanzar, alcanzables, aLocal, antorcha,
  pararEn: (x, z, yaw, y) => pararEn(x + O.x, z + O.z, yaw, y === undefined ? undefined : y + O.y),
  mirarA: (x, z) => { yo.yaw = yawHacia(x + O.x - yo.pos.x, z + O.z - yo.pos.z); yo.pitch = -0.2; },
  // Resuelve cuando se cumple, revisado en el cuadro mismo (sin la demora de preguntar desde afuera).
  esperar(que, arg, maxMs = 6000) {
    const conds = {
      bordeDe: () => Math.hypot(yo.pos.x - (arg.x + O.x), yo.pos.z - (arg.z + O.z)) > arg.r - 0.8 || !yo.enSuelo,
      enElAire: () => !yo.enSuelo,
      aterrizado: () => yo.enSuelo && yo.vy === 0 && !yo.deslizando,
    };
    return new Promise((ok) => {
      const fin = performance.now() + maxMs;
      esperas.push({ cond: () => conds[que]() || performance.now() > fin, listo: ok });
    });
  },
  contar() {
    let mallas = 0, instancias = 0, triangulos = 0;
    escena.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      mallas++;
      const tri = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      const c = o.isInstancedMesh ? o.count : 1;
      instancias += c; triangulos += tri * c;
    });
    return { mallas, instancias, triangulos: Math.round(triangulos), llamadas: renderer.info.render.calls, luces: contarLuces(), ...abismo.cuenta };
  },
};
function contarLuces() { let n = 0; escena.traverse((o) => { if (o.isPointLight) n++; }); return n; }
