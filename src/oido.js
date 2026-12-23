// Lo que suena sin que nadie apriete nada: tus pasos según el suelo, el salto y la caída, las criaturas según lo que hacen
// (también para los invitados, que solo reciben fotos) y los sonidos del lugar: arroyo, cascada, fuego, bosque y viento.
// Los datos van en datos/sonidos.js.
import { SONIDOS_CRIATURA, PASOS, FUERZA_CORRER, SUELO, BUCLES, FONDO } from '../datos/sonidos.js';

// Cruzó f el tiempo del clip entre a y b (que da la vuelta de 1 a 0).
const cruza = (a, b, f) => (b >= a ? a < f && b >= f : a < f || b >= f);

export function crearOido({ sfx, oyente, bucle, cueva, isla, volcan, laberinto, criaturas }) {
  const vistos = new WeakMap(), metas = {};
  let clip = '', fase = 0, enSuelo = true, saltando = false, reloj = 0;
  const cerca = (nombre, d) => { const B = BUCLES[nombre]; if (d >= B.hasta) return; const v = B.cerca / (B.cerca + Math.max(0, d)) * (1 - d / B.hasta); metas[nombre] = Math.max(metas[nombre] || 0, v); };
  const a = (p, q) => Math.hypot(p.x - q.x, (p.y ?? 0) - (q.y ?? p.y ?? 0), p.z - q.z);

  function suelo(zona, p) {
    if (zona === 'cueva') return cueva.mina && p.y < 0.1 && cueva.mina.distArroyo(p.x, p.z).d < 0 ? 'agua' : SUELO.cueva;
    if (zona === 'volcan') return volcan.lugar(p) === 'agua' ? 'agua' : volcan.lugar(p) === 'fondo' ? 'pasto' : 'tierra';
    return SUELO[zona];
  }

  function pasos(zona, jugador) {
    const ac = jugador.av.accion, nombre = ac?.getClip().name, tierra = jugador.caida.enSuelo, est = jugador.est;
    if (est.saltando && !saltando) sfx.pisar('salto');
    if (tierra && !enSuelo) { sfx.pisar('caida'); sfx.pisar('paso_' + suelo(zona, jugador.pos), 1.6); }
    saltando = est.saltando; enSuelo = tierra;
    const P = PASOS[nombre], t = ac ? ac.time / ac.getClip().duration : 0;
    if (P && tierra && nombre === clip && !jugador.colgado) for (const f of P) if (t !== fase && cruza(fase, t, f)) sfx.pisar('paso_' + suelo(zona, jugador.pos), nombre === 'Running_A' ? FUERZA_CORRER : 1);
    clip = nombre; fase = t;
  }

  // Cada criatura suena al entrar en ciertos estados. La voz al verte la avisa el anfitrión; el invitado la saca de la foto.
  function bichos() {
    for (const c of criaturas.lista) {
      const antes = vistos.get(c); if (antes === c.estado) continue;
      vistos.set(c, c.estado); if (antes === undefined) continue;
      const S = SONIDOS_CRIATURA[c.tipo], n = S?.estados?.[c.estado];
      if (n) sfx.en(n, c.pos);
      else if (!criaturas.esAnfitrion && c.estado === 'persigue' && (antes === 'quieto' || antes === 'deambula')) sfx.chillido(c.tipo, c.pos);
    }
  }

  function lugar(zona, p) {
    for (const k of Object.keys(BUCLES)) metas[k] = 0;
    for (const k of FONDO[zona] || []) metas[k] = 1;
    if (zona === 'cueva') {
      const M = cueva.mina;
      if (M) { cerca('bucle_arroyo', Math.max(0, M.distArroyo(p.x, p.z).d)); if (M.cascada) cerca('bucle_cascada', a(p, M.cascada)); }
      for (const t of cueva.teas || []) cerca('bucle_fuego', a(p, t));
    } else if (zona === 'isla') for (const f of isla.fuegos) cerca('bucle_fuego', Math.hypot(p.x - f.x, p.z - f.z));
    else if (zona === 'volcan') cerca('bucle_cascada', a(p, volcan.cascada));
    else if (zona === 'laberinto') for (const t of laberinto.antorchas) if (t.prendida) cerca('bucle_fuego', a(p, t));
    for (const k of Object.keys(BUCLES)) bucle(k, metas[k] * BUCLES[k].vol);
  }

  return {
    metas,   // qué tan fuerte va cada bucle ahora, de 0 a 1 (herramientas/probar_sonidos.mjs)
    suelo,
    actualizar(dt, zona, jugador, activo) {
      const p = jugador.pos; oyente.x = p.x; oyente.z = p.z; oyente.yaw = jugador.cam.yaw;
      if (activo) { pasos(zona, jugador); bichos(); }
      reloj -= dt; if (reloj <= 0) { reloj = 0.15; lugar(zona, p); }
    },
  };
}
