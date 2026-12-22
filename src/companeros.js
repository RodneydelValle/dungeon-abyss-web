// Compañeros (Arquería 3, Domar). La red de Tobías atrapa una criatura debilitada, que queda guardada en el espacio
// de cazador; con Z se llama o se guarda. Llamado, sigue a su dueño y ataca a quien lo ataque.
// Lo simula el navegador de su dueño y no está en criaturas.lista: no le pegan los golpes, ni las flechas, ni el
// tajo, y las criaturas no lo persiguen (no recibe daño). Quien decide es siempre el anfitrión:
//   - la captura: un invitado manda 'domar' y el anfitrión la saca del juego sin botín ni experiencia;
//   - su mordida: un invitado manda 'mordisco' y el anfitrión la aplica con el dueño como autor (la caza es del dueño).
// Los demás jugadores lo ven con lo que el dueño manda en su mensaje 'yo' (campo mascota).
// Los números están en datos/habilidades.js (DOMAR, COMPANEROS).
import * as THREE from 'three';
import { copia, crearAnimador } from './recursos.js';
import { CRIATURAS } from '../datos/criaturas.js';
import { DOMAR, COMPANEROS } from '../datos/habilidades.js';
import { statPorId } from '../datos/progreso.js';
import { anguloHacia } from './util.js';
import { alcanzable } from './vuelo.js';

const ANIMS = ['quieto', 'camina', 'corre', 'ataca'];
const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

// El modelo de una criatura (como en src/criaturas.js, pero fuera de la lista de criaturas), con un aro verde en el
// suelo para que se distinga de las salvajes.
async function armarModelo(escena, tipo) {
  const d = CRIATURAS[tipo];
  const { escena: m, animaciones } = await copia(d.modelo);
  m.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(m, true);
  const tam = caja.getSize(new THREE.Vector3());
  const escala = d.largo / Math.max(tam.x, tam.z);
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material = o.material.clone();
    if (o.material.name === 'Grey') o.material.color = new THREE.Color('#6b5b50');
    o.material.roughness = 0.85; o.material.metalness = 0;
  });
  m.scale.multiplyScalar(escala);
  const c0 = caja.getCenter(new THREE.Vector3());
  m.position.set(-c0.x * escala, -caja.min.y * escala, -c0.z * escala);
  const cuerpo = new THREE.Group(); cuerpo.add(m);
  cuerpo.rotation.y = (tam.x > tam.z ? Math.PI / 2 : 0) + (d.giro || 0);
  const g = new THREE.Group(); g.add(cuerpo);
  const aro = new THREE.Mesh(new THREE.RingGeometry(d.largo * 0.34, d.largo * 0.42, 28),
    new THREE.MeshBasicMaterial({ color: 0x8dff9a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  aro.rotation.x = -Math.PI / 2; aro.position.y = 0.03;
  g.add(aro);
  g.visible = false;
  escena.add(g);
  return { g, anim: crearAnimador(m, animaciones), d };
}

// El modelo propio de cada tipo se arma mientras carga el juego y entra en la compilación de materiales (así no se
// traba la primera vez que lo llamas). prepararModelos(modelos, true) los deja visibles bajo el suelo para compilar.
export async function cargarModelos(escena) {
  const modelos = {};
  for (const tipo of Object.keys(COMPANEROS)) modelos[tipo] = await armarModelo(escena, tipo);
  return modelos;
}
export function prepararModelos(modelos, si) {
  for (const m of Object.values(modelos)) { m.g.visible = si; m.g.position.set(0, si ? -40 : 0, 0); }
}

// modelos: los de cargarModelos. jugador, miId: getters. red: el de main.js (soyAnfitrion, enviar).
// limitarPos(p, r): con qué choca según la zona. retirar(c): saca una criatura del juego sin botín.
// alCambio(): algo que hay que guardar con la partida.
export function crearCompaneros({ escena, modelos, progreso, jugador, miId, criaturas, red, hud, sfx, bolsa, limitarPos, retirar, alCambio }) {
  const est = progreso.estado;
  const tieneDomar = () => (est.stats[DOMAR.stat] || 0) >= DOMAR.nivel;
  const tieneRed = () => bolsa.herramientas.has(DOMAR.herramienta);
  const nombreDe = (tipo) => COMPANEROS[tipo]?.nombre.toLowerCase() ?? tipo;

  const ultimoAviso = {};
  function avisar(texto) {
    const t = performance.now();
    if (t < (ultimoAviso[texto] || 0)) return;
    ultimoAviso[texto] = t + 2500;
    hud.toast(texto, '#bff0c0');
  }

  // ---------- la red ----------
  let recargaRed = 0;
  const redes = [];
  const geoRed = new THREE.SphereGeometry(0.55, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  // La criatura más al centro de lo que miras, a tiro de red.
  function blancoAlFrente(j) {
    const fx = -Math.sin(j.cam.yaw), fz = -Math.cos(j.cam.yaw);
    let mejor = null, pm = Infinity;
    for (const c of criaturas.lista) {
      if (!c.viva() || !alcanzable(c) || c.disfrazada?.()) continue;   // un murciélago en lo alto no le quita la red a la rata del suelo (ni un mímico dormido)
      const dx = c.pos.x - j.pos.x, dz = c.pos.z - j.pos.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > DOMAR.alcanceRed + c.d.radio) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      const puntaje = ang + (d / DOMAR.alcanceRed) * 0.35;
      if ((ang < 0.6 || d < 1.2) && puntaje < pm) { pm = puntaje; mejor = c; }
    }
    return mejor;
  }
  function lanzarRed() {
    const j = jugador();
    if (!j?.vivo()) return false;
    if (!tieneDomar()) { avisar(`Domar pide ${statPorId(DOMAR.stat).nombre} ${DOMAR.nivel} (tecla C)`); return false; }
    if (!tieneRed()) { avisar('Necesitas la red de caza: Tobías la vende en el campamento'); return false; }
    if (recargaRed > 0) return false;
    const c = blancoAlFrente(j);
    if (!c) { avisar('No hay ninguna criatura al frente para la red'); return false; }
    if (!COMPANEROS[c.tipo]) { avisar(`${CRIATURAS[c.tipo]?.nombre ?? 'Esa criatura'}: no se puede domar`); return false; }
    if (est.companeros.includes(c.tipo)) { avisar(`Ya tienes una ${nombreDe(c.tipo)} en tu espacio de cazador`); return false; }
    recargaRed = DOMAR.recargaRed;
    const m = new THREE.Mesh(geoRed, new THREE.MeshBasicMaterial({ color: 0xe0cf9c, wireframe: true, transparent: true, opacity: 0.95, depthWrite: false }));
    m.position.set(j.pos.x, 1.2, j.pos.z);
    escena.add(m);
    redes.push({ m, desde: { x: j.pos.x, z: j.pos.z }, c, t: 0, llego: false });
    sfx.blandir?.();
    return true;
  }
  // La red llegó: el anfitrión decide si la atrapa.
  function pedirCaptura(c) {
    if (red.soyAnfitrion) resultado(capturar(c), c.tipo);
    else red.enviar({ t: 'domar', para: 'anfitrion', cid: c.id, x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2) });
  }
  // (anfitrión) Intenta capturar: 'ok', 'fuerte' (tiene más de la mitad de la vida) o 'ya' (murió o ya la atraparon).
  function capturar(c) {
    if (!c?.viva()) return 'ya';
    if (!COMPANEROS[c.tipo] || c.vida > c.d.vida * DOMAR.vidaMax) return 'fuerte';
    retirar(c);
    return 'ok';
  }
  // (anfitrión) Un invitado lanzó la red.
  function alPedirCaptura(m) {
    const c = criaturas.buscar(m.cid);
    let r = 'ya';
    if (c?.viva() && Math.hypot(c.pos.x - (+m.x || 0), c.pos.z - (+m.z || 0)) <= 3) r = capturar(c);
    red.enviar({ t: 'domado', para: m.de, r, tipo: c?.tipo ?? null });
  }
  function resultado(r, tipo) {
    if (r === 'ok' && COMPANEROS[tipo]) {
      if (!est.companeros.includes(tipo)) est.companeros.push(tipo);
      hud.toast(`¡Atrapaste una ${nombreDe(tipo)}! Queda en tu espacio de cazador: Z la llama`, '#bff0c0');
      sfx.monedas?.();
      alCambio?.();
    } else if (r === 'fuerte') hud.toast('Se soltó de la red: bájale la vida a la mitad o menos', '#ffc27a');
    else hud.toast('Se escapó', '#ffc27a');
  }

  // ---------- el compañero propio ----------
  let mio = null;   // { tipo, m, pos, yaw, fuera, estado, t, golpeHecho, objetivo }
  const agresores = new Map();   // id de criatura → segundos que se recuerda que mordió al dueño
  function invocar(tipo) {
    const j = jugador(), m = modelos[tipo];
    if (!j || !m) return;
    mio = { tipo, m, pos: new THREE.Vector3(), yaw: 0, fuera: true, estado: 'quieto', t: 0, golpeHecho: true, objetivo: null };
    colocarJunto(j);
    m.g.visible = true;
    hud.toast(`${COMPANEROS[tipo].icono} Tu ${nombreDe(tipo)} está contigo: Z la guarda`, '#bff0c0');
  }
  function guardar(aviso = true) {
    if (!mio?.fuera) return;
    mio.fuera = false; mio.m.g.visible = false; mio.objetivo = null;
    if (aviso) hud.toast(`Tu ${nombreDe(mio.tipo)} volvió a tu espacio de cazador`, '#bff0c0');
  }
  function alternar() {
    if (!tieneDomar()) { avisar(`Domar pide ${statPorId(DOMAR.stat).nombre} ${DOMAR.nivel} (tecla C)`); return false; }
    const tipo = est.companeros[0];
    if (!tipo) { avisar('Tu espacio de cazador está vacío: atrapa una criatura débil con la red (F)'); return false; }
    if (mio?.fuera) guardar(); else invocar(tipo);
    return true;
  }
  // Detrás del dueño, un poco al costado.
  function colocarJunto(j) {
    const fx = -Math.sin(j.cam.yaw), fz = -Math.cos(j.cam.yaw);
    mio.pos.set(j.pos.x - fx * 1.3 + fz * 0.7, 0, j.pos.z - fz * 1.3 - fx * 0.7);
    limitarPos(mio.pos, mio.m.d.radio);
    mio.yaw = Math.atan2(fx, fz);
  }
  // Al dueño lo mordió una criatura: el anfitrión sabe cuál; a un invitado le llega dónde estaba.
  function mordido(cid = null, x = 0, z = 0) {
    if (cid == null) {
      let dm = 2.5;
      for (const c of criaturas.lista) { const d = Math.hypot(c.pos.x - x, c.pos.z - z); if (c.viva() && d < dm) { dm = d; cid = c.id; } }
    }
    if (cid != null) agresores.set(cid, 8);
  }
  // A quién atacar: una criatura cerca del dueño que lo mordió, o que lo está persiguiendo o atacando.
  function buscarAgresor(j, C) {
    let mejor = null, dm = Infinity;
    for (const c of criaturas.lista) {
      if (!c.viva()) continue;
      const dJ = dist(c, j);
      if (dJ > C.defiende) continue;
      const ataca = agresores.has(c.id) || ((c.estado === 'ataca' || c.estado === 'persigue') && dJ < 2.5);
      if (ataca && dJ < dm) { dm = dJ; mejor = c; }
    }
    return mejor;
  }
  function mover(destX, destZ, vel, dt) {
    const dx = destX - mio.pos.x, dz = destZ - mio.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    mio.yaw += anguloHacia(mio.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    const paso = Math.min(d, vel * dt);
    mio.pos.x += (dx / d) * paso; mio.pos.z += (dz / d) * paso;
  }
  function morder(o, C) {
    const daño = +(C.daño * progreso.efectos().dañoArco).toFixed(2);
    const dx = o.pos.x - mio.pos.x, dz = o.pos.z - mio.pos.z, l = Math.hypot(dx, dz) || 1;
    if (red.soyAnfitrion) criaturas.dañar(o, { daño, empuje: 0.4, dx: dx / l, dz: dz / l }, miId());
    else red.enviar({ t: 'mordisco', para: 'anfitrion', cid: o.id, x: +mio.pos.x.toFixed(2), z: +mio.pos.z.toFixed(2), daño });
    sfx.golpe?.();
  }
  // (anfitrión) La mordida del compañero de un invitado: el daño sale de los datos, no del mensaje.
  function alMordisco(m) {
    const c = criaturas.buscar(m.cid);
    if (!c?.viva() || !alcanzable(c) || Math.hypot(c.pos.x - (+m.x || 0), c.pos.z - (+m.z || 0)) > 3) return;
    const tope = Math.max(...Object.values(COMPANEROS).map((x) => x.daño)) * 2.5;   // con Arquería alta
    const daño = Math.min(tope, Math.max(0, +m.daño || 0));
    const dx = c.pos.x - m.x, dz = c.pos.z - m.z, l = Math.hypot(dx, dz) || 1;
    criaturas.dañar(c, { daño, empuje: 0.4, dx: dx / l, dz: dz / l }, m.de);
  }

  function simular(dt) {
    const j = jugador(), m = mio, d = m.m.d, C = COMPANEROS[m.tipo];
    if (!j?.vivo()) { guardar(false); return; }
    if (dist(m, j) > 14) colocarJunto(j);   // se quedó muy atrás, o el dueño entró o salió de la mazmorra
    if (m.objetivo && (!m.objetivo.viva() || dist(m.objetivo, j) > C.defiende * 1.6)) m.objetivo = null;
    if (!m.objetivo || m.estado !== 'ataca') m.objetivo = buscarAgresor(j, C) || (m.objetivo?.viva() ? m.objetivo : null);
    const o = m.objetivo;
    m.t += dt;
    if (m.estado === 'ataca') {
      const dur = m.m.anim.duracion(d.anim.ataca);
      if (o) m.yaw += anguloHacia(m.yaw, Math.atan2(o.pos.x - m.pos.x, o.pos.z - m.pos.z)) * Math.min(1, dt * 10);
      if (!m.golpeHecho && m.t >= dur * d.golpeEn) {
        m.golpeHecho = true;
        if (o?.viva() && alcanzable(o) && dist(o, m) <= d.alcance + o.d.radio + 0.3) morder(o, C);
      }
      if (m.t >= Math.max(dur, C.cadencia)) { m.estado = 'quieto'; m.t = 0; }
    } else if (o) {
      if (dist(o, m) <= d.alcance * 0.85 && !alcanzable(o)) m.estado = 'quieto';   // vuela alto: espera debajo a que baje
      else if (dist(o, m) <= d.alcance * 0.85) {
        m.estado = 'ataca'; m.t = 0; m.golpeHecho = false;
        m.m.anim.reproducir(d.anim.ataca, { una: true, fundido: 0.06 });
      } else { m.estado = 'corre'; mover(o.pos.x, o.pos.z, C.correr, dt); }
    } else {
      const dj = dist(m, j);
      if (dj > C.sigue) { m.estado = dj > 4 ? 'corre' : 'camina'; mover(j.pos.x, j.pos.z, dj > 4 ? C.correr : d.velocidad.camina * 2, dt); }
      else if (m.estado !== 'quieto' && dj < C.sigue * 0.8) m.estado = 'quieto';
      else if (dj > C.sigue * 0.8 && m.estado !== 'quieto') mover(j.pos.x, j.pos.z, d.velocidad.camina * 2, dt);
    }
    // No se le sube encima al dueño.
    const pj = dist(m, j), minimo = d.radio + j.RADIO;
    if (pj < minimo && pj > 1e-4) { m.pos.x += ((m.pos.x - j.pos.x) / pj) * (minimo - pj); m.pos.z += ((m.pos.z - j.pos.z) / pj) * (minimo - pj); }
    limitarPos(m.pos, d.radio);
    if (m.estado === 'corre') m.m.anim.reproducir(d.anim.corre, { velocidad: 1.1 });
    else if (m.estado === 'camina') m.m.anim.reproducir(d.anim.camina, { velocidad: 1.6 });
    else if (m.estado === 'quieto') m.m.anim.reproducir(d.anim.quieto, { fundido: 0.15 });
    m.m.g.position.set(m.pos.x, 0, m.pos.z);
    m.m.g.rotation.y = m.yaw;
    m.m.anim.actualizar(dt);
  }

  // Lo que va en el mensaje 'yo' para que los demás lo vean: [tipo, x, z, yaw, animación] o null.
  function estadoRed() {
    if (!mio?.fuera) return null;
    return [mio.tipo, +mio.pos.x.toFixed(2), +mio.pos.z.toFixed(2), +mio.yaw.toFixed(2), Math.max(0, ANIMS.indexOf(mio.estado))];
  }

  // ---------- compañeros de los demás jugadores (solo se ven) ----------
  const remotas = new Map();   // id del jugador → { tipo, m, pos, yaw, meta, anim, listo }
  function remota(id, e) {
    let r = remotas.get(id);
    if (!Array.isArray(e) || !COMPANEROS[e[0]]) { if (r?.m) r.m.g.visible = false; if (r) r.fuera = false; return; }
    const [tipo, x, z, yaw, a] = e;
    if (r && r.tipo !== tipo) { quitarRemota(id); r = null; }
    if (!r) {
      r = { tipo, m: null, pos: new THREE.Vector3(x, 0, z), yaw, meta: { x, z, yaw }, anim: -1, fuera: true };
      remotas.set(id, r);
      armarModelo(escena, tipo).then((m) => { if (remotas.get(id) === r) r.m = m; else escena.remove(m.g); });
    }
    r.meta.x = +x || 0; r.meta.z = +z || 0; r.meta.yaw = +yaw || 0; r.fuera = true;
    if (r.m && a !== r.anim) {
      r.anim = a;
      const d = r.m.d, nombre = ANIMS[a] || 'quieto';
      if (nombre === 'ataca') r.m.anim.reproducir(d.anim.ataca, { una: true, fundido: 0.06 });
      else r.m.anim.reproducir(d.anim[nombre], { fundido: 0.15, velocidad: nombre === 'camina' ? 1.6 : 1.1 });
    }
  }
  function quitarRemota(id) {
    const r = remotas.get(id);
    if (r?.m) escena.remove(r.m.g);
    remotas.delete(id);
  }
  function actualizarRemotas(dt, visible) {
    const k = 1 - Math.exp(-dt * 12);
    for (const r of remotas.values()) {
      if (!r.m) continue;
      if (Math.hypot(r.meta.x - r.pos.x, r.meta.z - r.pos.z) > 5) { r.pos.x = r.meta.x; r.pos.z = r.meta.z; }
      r.pos.x += (r.meta.x - r.pos.x) * k; r.pos.z += (r.meta.z - r.pos.z) * k;
      r.yaw += anguloHacia(r.yaw, r.meta.yaw) * k;
      r.m.g.position.set(r.pos.x, 0, r.pos.z); r.m.g.rotation.y = r.yaw;
      r.m.g.visible = r.fuera && visible(r.pos);
      r.m.anim.actualizar(dt);
    }
  }

  // ---------- panel C, letrero y bucle ----------
  // Lo que va en la tarjeta de Arquería del panel del personaje.
  function panelStat(statId) {
    if (statId !== DOMAR.stat || !tieneDomar()) return '';
    const tipo = est.companeros[0];
    const linea = tipo
      ? `Espacio de cazador: ${COMPANEROS[tipo].icono} ${COMPANEROS[tipo].nombre} (Z la llama o la guarda)`
      : 'Espacio de cazador vacío: atrapa con la red (F) una criatura con la mitad de su vida o menos';
    const red_ = tieneRed() ? '' : '<div style="color:#ffd98a">La red de caza la vende Tobías en el campamento.</div>';
    return `<div class="cazador" style="margin-top:6px;font-size:12px;color:#bff0c0">${linea}${red_}</div>`;
  }
  const el = document.createElement('div');
  el.id = 'companero';
  el.style.cssText = 'position:absolute;bottom:126px;left:50%;transform:translateX(-50%);padding:3px 11px;border-radius:9px;'
    + 'background:rgba(0,0,0,0.55);border:1px solid rgba(141,255,154,0.5);color:#d6ffd9;font:600 12.5px system-ui,sans-serif;'
    + 'text-shadow:0 1px 2px #000;pointer-events:none;display:none;white-space:nowrap;';
  document.body.appendChild(el);
  let textoPintado = '';
  function pintar() {
    let texto = '';
    if (jugador() && tieneDomar()) {
      const tipo = est.companeros[0];
      if (tipo) texto = `Z · ${COMPANEROS[tipo].icono} ${COMPANEROS[tipo].nombre} · ${mio?.fuera ? 'contigo' : 'guardada'}`;
      else if (tieneRed()) texto = 'F · red de caza (criatura con la mitad de su vida o menos)';
    }
    if (texto === textoPintado) return;
    textoPintado = texto; el.textContent = texto; el.style.display = texto ? 'block' : 'none';
  }

  function actualizar(dt, visible = () => true) {
    recargaRed = Math.max(0, recargaRed - dt);
    for (const [cid, t] of agresores) { if (t <= dt) agresores.delete(cid); else agresores.set(cid, t - dt); }
    for (let i = redes.length - 1; i >= 0; i--) {
      const r = redes[i];
      r.t += dt;
      if (!r.llego) {
        const k = Math.min(1, r.t / 0.28), h = Math.sin(k * Math.PI) * 0.9;   // vuela en arco
        r.m.position.set(r.desde.x + (r.c.pos.x - r.desde.x) * k, 1.2 + (0.5 - 1.2) * k + h, r.desde.z + (r.c.pos.z - r.desde.z) * k);
        r.m.rotation.y += dt * 6;
        if (k >= 1) { r.llego = true; r.t = 0; pedirCaptura(r.c); }
      } else {   // se cierra sobre la criatura y se apaga
        const k = Math.min(1, r.t / 0.45);
        r.m.position.set(r.c.pos.x, 0.25, r.c.pos.z);
        r.m.scale.setScalar(1 - 0.35 * k);
        r.m.material.opacity = 0.95 * (1 - k);
        if (k >= 1) { escena.remove(r.m); r.m.material.dispose(); redes.splice(i, 1); }
      }
    }
    if (mio?.fuera) simular(dt);
    actualizarRemotas(dt, visible);
    pintar();
  }

  return {
    lanzarRed, alternar, guardar, mordido, actualizar, estadoRed, panelStat,
    remota, quitarRemota, alPedirCaptura, alMordisco, resultado,
    get mio() { return mio; }, remotas,
    comoUsar: () => '(F lanza la red, Z llama al compañero)',
  };
}
