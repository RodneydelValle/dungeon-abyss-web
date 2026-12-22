// Movimientos propios de algunas criaturas (pedido del dueño, 22-12). Los usa src/criaturas.js y solo corren en el
// anfitrión; los números están en datos/criaturas.js:
//  - d.esquiva (la rata): cuando ya te vio y le vas a pegar de frente, a veces salta de costado y el golpe no la toca.
//  - d.embiste (el almiraj): se planta y rasca el suelo (carga), y después se tira de frente con el cuerno (embiste):
//    una línea recta o un zigzag de varios tramos. Atraviesa a los jugadores y los hiere una vez por tramo. Se corta
//    pegándole mientras carga, y se esquiva o se cubre como una mordida. Si choca con un tronco, queda atontado un rato.
import { anguloHacia } from './util.js';

// Van al final de ESTADOS (criaturas.js): la foto de red manda el número del estado. Cada uno usa la animación del
// mismo nombre en d.anim.
export const ESTADOS_PROPIOS = ['esquivaD', 'esquivaI', 'carga', 'embiste', 'derrapa'];
const PROPIOS = new Set(ESTADOS_PROPIOS);
export const esPropio = (e) => PROPIOS.has(e);
// Los estados que ocupan un turno de ataque sobre un jugador (MAX_ATACANTES).
export const atacando = (e) => e === 'ataca' || e === 'carga' || e === 'embiste';

export function animarPropio(c, estado, velocidad = 1) {
  const n = c.d.anim[estado];
  if (n) c.anim.reproducir(n, { una: estado !== 'embiste', fundido: 0.07, velocidad });
}

// herramientas: { lista, moverHacia, ir, seVe, desnivel, maxDesnivel, enCampamento, morder(c, j, daño) }
export function crearAtaques(h) {
  const ajustes = { esquivan: true };   // main.js lo apaga en las pruebas automáticas, salvo que pidan ?esquiva=1
  const pasar = (c, estado, velocidad) => { c.estado = estado; c.t = 0; animarPropio(c, estado, velocidad); };

  // ---- rata: esquivar un golpe ----
  // Devuelve true si se corrió (el golpe no la toca). Solo si está alerta, te tiene de frente, no está mordiendo ni
  // tambaleando, y no esquivó hace poco: pegarle por la espalda, sorprenderla o golpearla seguido siempre funciona.
  function esquivar(c, desde, azar = Math.random) {
    const E = c.d.esquiva;
    if (!E || !ajustes.esquivan || (c.estado !== 'persigue' && c.estado !== 'acecha')) return false;
    if (c.congelada > 0 || c.desdeGolpe < E.sinGolpe || c.sinEsquivar > 0) return false;
    const dx = desde.x - c.pos.x, dz = desde.z - c.pos.z, dist = Math.hypot(dx, dz) || 1;
    if ((dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) / dist < 0.3 || azar() >= E.prob) return false;
    c.sinEsquivar = E.cada;
    c.yaw = Math.atan2(dx, dz);
    pasar(c, azar() < 0.5 ? 'esquivaD' : 'esquivaI');
    return true;
  }
  function pasoEsquiva(c, dt) {
    const E = c.d.esquiva, dur = c.anim.duracion(c.d.anim[c.estado]);
    if (!E || c.t >= dur) { c.estado = 'persigue'; c.t = 0; return; }
    // Avanza mientras está en el aire (entre el 12 % y el 72 % de la animación). Su derecha, mirando hacia yaw.
    const f = c.t / dur;
    if (f < 0.12 || f > 0.72) return;
    const v = (E.dist / (0.6 * dur)) * dt * (c.estado === 'esquivaD' ? 1 : -1);
    c.pos.x -= Math.cos(c.yaw) * v; c.pos.z += Math.sin(c.yaw) * v;
  }

  // ---- almiraj: tirarse con el cuerno ----
  // En 'persigue', en vez de acercarse a morder: busca la distancia para tomar vuelo y se planta a cargar.
  function acosar(c, dt, { j, dx, dz, dist, espera }) {
    const E = c.d.embiste, mirar = (k) => { c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * k); };
    const corre = () => c.anim.reproducir(c.d.anim.corre, { velocidad: 1.1 });
    if (espera) {   // no es su turno, o le acaban de pegar: te rodea de lejos
      if (dist < E.desde * 0.7) { corre(); alejarse(c, dx, dz, dist, c.d.velocidad.corre * 0.8, dt); } else {
        c.anim.reproducir(c.d.anim.camina, { velocidad: 1.1 });
        const a = Math.atan2(-dx, -dz) + (c.id % 2 ? 1 : -1) * 0.25;
        h.ir(c, j.pos.x + Math.sin(a) * E.desde * 0.8, j.pos.z + Math.cos(a) * E.desde * 0.8, c.d.velocidad.camina * 1.4, dt);
      }
      return;
    }
    if (dist <= E.desde && h.desnivel(c, j) < h.maxDesnivel && h.seVe(c, j)) {
      if (dist < E.hasta && c.t < E.retrocede) { corre(); alejarse(c, dx, dz, dist, c.d.velocidad.corre, dt); return; }
      mirar(10);
      c.embestida = null;
      pasar(c, 'carga', c.anim.duracion(c.d.anim.carga) / E.carga);
      return;
    }
    corre();
    h.ir(c, j.pos.x, j.pos.z, c.d.velocidad.corre, dt);
  }
  function alejarse(c, dx, dz, dist, vel, dt) {
    h.moverHacia(c, c.pos.x - (dx / (dist || 1)) * 4, c.pos.z - (dz / (dist || 1)) * 4, vel, dt);
  }

  // Un tramo: derecho hacia el jugador y E.pasa metros más allá.
  function apuntar(c, j) {
    const E = c.d.embiste, m = c.embestida, dx = j.pos.x - c.pos.x, dz = j.pos.z - c.pos.z, dist = Math.hypot(dx, dz) || 1;
    m.dx = dx / dist; m.dz = dz / dist; m.falta = Math.min(dist + E.pasa, E.desde + E.pasa); m.heridos.clear(); m.trabado = 0; m.antes = null;
  }
  // En el zigzag, el tramo siguiente va a otro jugador si hay alguno a mano (los atraviesa por turno); si no, al mismo.
  function siguiente(c, jugadores) {
    const E = c.d.embiste, m = c.embestida;
    const cerca = jugadores.filter((p) => p.vivo() && !h.enCampamento(p.pos) && h.desnivel(c, p) < h.maxDesnivel && h.seVe(c, p) && Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < E.desde + 1.5);
    return cerca.find((p) => p !== m.ultimo) || cerca[0] || null;
  }
  function pasoCarga(c, dt, { j, dx, dz }) {
    const E = c.d.embiste;
    if (!E || !j) { c.estado = 'quieto'; c.t = 0; c.espera = 1; return; }
    // Te sigue con la vista hasta el último momento; ahí ya eligió hacia dónde va y te puedes correr.
    if (c.t < E.carga - E.fija) c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 9);
    if (c.t < E.carga) return;
    const zigzag = Math.random() < E.zigzag;
    c.embestida = { tramo: 1, tramos: zigzag ? E.tramos : 1, daño: zigzag ? E.dañoZigzag : c.d.daño, heridos: new Set(), gira: 0, ultimo: j };
    apuntar(c, j);
    c.embestida.dx = Math.sin(c.yaw); c.embestida.dz = Math.cos(c.yaw);
    pasar(c, 'embiste');
  }
  function pasoEmbiste(c, dt, jugadores) {
    const E = c.d.embiste, m = c.embestida;
    if (!E || !m) { c.estado = 'acecha'; c.t = 0; return; }
    c.yaw += anguloHacia(c.yaw, Math.atan2(m.dx, m.dz)) * Math.min(1, dt * 22);
    if (m.gira > 0) {   // el quiebre entre un tramo y otro: se corre de costado mirando al siguiente y vuelve a salir
      const v = (E.lado / E.gira) * Math.min(dt, m.gira), dx = m.otro.pos.x - c.pos.x, dz = m.otro.pos.z - c.pos.z, dist = Math.hypot(dx, dz) || 1;
      c.pos.x += m.lx * v; c.pos.z += m.lz * v; m.dx = dx / dist; m.dz = dz / dist;
      m.gira -= dt;
      if (m.gira <= 0) apuntar(c, m.otro);
      return;
    }
    // ¿Avanzó lo que quería en el paso anterior? Si no, algo lo frena (un tronco, una roca, la pared).
    if (m.antes) {
      const hecho = (c.pos.x - m.antes.x) * m.dx + (c.pos.z - m.antes.z) * m.dz;
      m.trabado = hecho < m.antes.paso * 0.4 ? m.trabado + dt : 0;
      if (m.trabado > 0.07) { c.atontado = E.atontado; c.embestida = null; pasar(c, 'derrapa'); return; }
    }
    const paso = Math.min(E.vel * dt, m.falta);
    const x0 = c.pos.x, z0 = c.pos.z;
    c.pos.x += m.dx * paso; c.pos.z += m.dz * paso; m.falta -= paso;
    m.antes = { x: x0, z: z0, paso };
    for (const p of jugadores) {
      if (m.heridos.has(p) || !p.vivo() || h.enCampamento(p.pos) || h.desnivel(c, p) > h.maxDesnivel) continue;
      // Distancia del jugador al pedacito de camino de este paso (así no lo salta aunque el cuadro sea largo).
      const px = p.pos.x - x0, pz = p.pos.z - z0, a = Math.max(0, Math.min(paso, px * m.dx + pz * m.dz));
      if (Math.hypot(px - m.dx * a, pz - m.dz * a) > c.d.radio + (p.RADIO ?? 0.4) + E.margen) continue;
      m.heridos.add(p); m.ultimo = p;
      h.morder(c, p, m.daño);
    }
    if (m.falta > 1e-3) return;
    const otro = m.tramo < m.tramos ? siguiente(c, jugadores) : null;
    if (otro) { const s = m.tramo % 2 ? 1 : -1; m.tramo++; m.otro = otro; m.gira = E.gira; m.lx = m.dz * s; m.lz = -m.dx * s; } else { c.embestida = null; pasar(c, 'derrapa'); }
  }
  function pasoDerrapa(c, dt) {
    const E = c.d.embiste, dur = c.anim.duracion(c.d.anim.derrapa);
    if (!c.atontado) {   // frena resbalando; si chocó, se queda donde pegó
      const v = 4.2 * Math.max(0, 1 - c.t / (dur * 0.6));
      c.pos.x += Math.sin(c.yaw) * v * dt; c.pos.z += Math.cos(c.yaw) * v * dt;
    }
    if (c.t >= Math.max(dur, c.atontado || 0)) { c.atontado = 0; c.estado = 'acecha'; c.t = 0; }
    else if (c.atontado && c.t > dur) c.anim.reproducir(c.d.anim.quieto, { fundido: 0.25 });
    if (!E) c.estado = 'acecha';
  }

  // Un paso de los estados propios. s: { j, dx, dz, dist, jugadores }.
  function paso(c, dt, s) {
    if (c.estado === 'carga') pasoCarga(c, dt, s);
    else if (c.estado === 'embiste') pasoEmbiste(c, dt, s.jugadores);
    else if (c.estado === 'derrapa') pasoDerrapa(c, dt);
    else pasoEsquiva(c, dt);
  }
  return { ajustes, esquivar, acosar, paso };
}
