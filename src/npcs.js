// Gente del campamento: se dan vuelta a mirarte, saludan solos cuando pasas cerca y conversan con E.
// Lo que dicen sale en un globo de texto (HTML encima del 3D, así se lee nítido).
import * as THREE from 'three';
import { crearAvatar } from './avatar.js';
import { anguloHacia } from './util.js';

const ALTO_GLOBO = 2.3;

export async function crearNpcs(padre, camara, defs, origen) {
  let capa = document.getElementById('globos');
  if (!capa) { capa = document.createElement('div'); capa.id = 'globos'; document.body.appendChild(capa); }
  const lista = [];
  const estado = document.getElementById('arriba-izq');
  let borde = estado.getBoundingClientRect();
  new ResizeObserver(() => { borde = estado.getBoundingClientRect(); }).observe(estado);
  for (const d of defs) {
    const av = await crearAvatar(padre, d.personaje, { armasPropias: true });
    const pos = new THREE.Vector3(d.x, 0, d.z);            // local, dentro del grupo de la isla
    const yaw = d.mira ?? 0;
    av.reproducir(d.anim || 'Idle');
    av.colocar(pos, yaw);
    const globo = document.createElement('div');
    globo.className = 'globo';
    globo.style.display = 'none';
    capa.appendChild(globo);
    lista.push({ d, av, pos, yaw, yawBase: yaw, globo, texto: '', hasta: 0, proxSaludo: 1.5 + Math.random() * 4, linea: -1, volverIdle: 0, ultimoSaludo: -1 });
  }

  function pintar(n) {
    const pie = n.linea >= 0 ? `<i>${n.linea < n.d.charla.length - 1 ? 'E: seguir' : 'E: terminar'}</i>` : '';
    n.globo.innerHTML = `<b>${n.d.nombre}</b><span>${n.texto}</span>${pie}`;
  }
  function decir(n, texto, segundos, t) {
    n.texto = texto;
    n.hasta = t + segundos;
    pintar(n);
  }

  // Conversación: cada E avanza una línea. Devuelve false cuando terminó.
  function hablar(n, t) {
    n.linea++;
    if (n.linea === 0) { n.av.reproducir('Interact', { una: true }); n.volverIdle = n.av.duracion('Interact') || 1.2; }
    if (n.linea >= n.d.charla.length) { terminar(n); return false; }
    decir(n, n.d.charla[n.linea], 9999, t);
    return true;
  }
  function terminar(n) { n.linea = -1; n.texto = ''; n.hasta = 0; n.proxSaludo = 15; }

  function cercano(x, z, r = 2.8) {
    let mejor = null, dm = r;
    for (const n of lista) {
      const d = Math.hypot(n.pos.x + origen.x - x, n.pos.z + origen.z - z);
      if (d < dm) { dm = d; mejor = n; }
    }
    return mejor;
  }

  const v = new THREE.Vector3();
  // jugador: posición del jugador local (mundo) o null; activa: el jugador está en la isla.
  function actualizar(dt, t, jugador, activa) {
    for (const n of lista) {
      const wx = n.pos.x + origen.x, wz = n.pos.z + origen.z;
      const dx = jugador ? jugador.x - wx : 0, dz = jugador ? jugador.z - wz : 0, dist = jugador ? Math.hypot(dx, dz) : Infinity;
      if (n.linea >= 0 && dist > 4.5) terminar(n);          // se fue a mitad de la charla
      const mira = (n.linea >= 0 || dist < 4) && jugador ? Math.atan2(dx, dz) : n.yawBase;
      n.yaw += anguloHacia(n.yaw, mira) * (1 - Math.exp(-dt * 5));
      n.av.colocar(n.pos, n.yaw);
      if (n.volverIdle > 0) { n.volverIdle -= dt; if (n.volverIdle <= 0) n.av.reproducir(n.d.anim || 'Idle'); }
      n.av.actualizar(dt);

      if (activa && n.linea < 0 && jugador) {
        n.proxSaludo -= dt;
        if (dist < 9 && n.proxSaludo <= 0) {
          let k = Math.floor(Math.random() * n.d.saludos.length);
          if (k === n.ultimoSaludo) k = (k + 1) % n.d.saludos.length;
          n.ultimoSaludo = k;
          decir(n, n.d.saludos[k], 4.5, t);
          n.proxSaludo = 11 + Math.random() * 9;
        }
      }
      const verlo = activa && n.texto && (n.linea >= 0 || t < n.hasta) && dist < 18;
      if (!verlo) { n.globo.style.display = 'none'; continue; }
      v.set(wx, ALTO_GLOBO, wz).project(camara);
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { n.globo.style.display = 'none'; continue; }
      n.globo.style.display = 'block';
      const margen = Math.min(150, innerWidth * 0.45) + 8;
      const x = Math.max(margen, Math.min(innerWidth - margen, (v.x * 0.5 + 0.5) * innerWidth));
      const y = (-v.y * 0.5 + 0.5) * innerHeight;
      const techo = x - margen < borde.right ? borde.bottom + 8 : 8;
      n.globo.style.left = `${x}px`;
      n.globo.style.top = `${Math.max(y, techo + n.globo.offsetHeight + 14)}px`;
      n.globo.style.opacity = n.linea >= 0 ? '1' : String(Math.min(1, (n.hasta - t) * 2, 1.4 - dist / 18));
    }
  }
  function ocultarTodo() { for (const n of lista) n.globo.style.display = 'none'; }

  return { lista, hablar, terminar, cercano, actualizar, ocultarTodo, enCharla: () => lista.find((n) => n.linea >= 0) || null };
}
