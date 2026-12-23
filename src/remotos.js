// Los otros jugadores: avatar, nombre flotante con su vida, y movimiento suavizado entre mensajes.
import * as THREE from 'three';
import { crearAvatar } from './avatar.js';
import { armaduraDeBits } from '../datos/armaduras.js';
import { anguloHacia } from './util.js';

// alMorder(id, daño, x, z): el anfitrión avisa a ese jugador que una rata lo mordió.
// sueloEn(pos): altura del suelo bajo sus pies, para que su sombra no suba cuando salta.
export function crearRemotos(escena, { alMorder, sueloEn } = {}) {
  const mapa = new Map();   // id → remoto
  const info = new Map();   // id → { nombre, personaje }

  function etiqueta(nombre) {
    const lienzo = document.createElement('canvas'); lienzo.width = 256; lienzo.height = 64;
    const tex = new THREE.CanvasTexture(lienzo);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    spr.scale.set(1.6, 0.4, 1); spr.renderOrder = 20;
    const pintar = (vida, max) => {
      const c = lienzo.getContext('2d');
      c.clearRect(0, 0, 256, 64);
      c.font = 'bold 26px Segoe UI, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(nombre, 128, 28);
      c.fillStyle = '#ffe2a8'; c.fillText(nombre, 128, 28);
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(48, 40, 160, 12);
      c.fillStyle = vida / max > 0.3 ? '#e2533f' : '#ff2a2a'; c.fillRect(50, 42, 156 * Math.max(0, vida / max), 8);
      tex.needsUpdate = true;
    };
    return { spr, pintar };
  }

  function conocer(id, datos) { info.set(id, datos); }

  async function crear(id) {
    const d = info.get(id);
    if (!d || mapa.has(id)) return;
    const r = { id, cargando: true, pos: new THREE.Vector3(), yaw: 0, meta: { x: 0, z: 0, yaw: 0 }, vida: 12, max: 12, muerto: false, n: -1, arma: 'punos', listo: false, RADIO: 0.4, nombre: d.nombre };
    r.vivo = () => !r.muerto;
    r.recibirDano = (n, x, z) => { if (r.muerto) return false; alMorder?.(id, n, x, z); return true; };
    mapa.set(id, r);
    r.av = await crearAvatar(escena, d.personaje);
    if (!mapa.has(id)) { r.av.eliminar(); return; }      // se fue mientras cargaba
    r.etq = etiqueta(d.nombre);
    r.av.raiz.add(r.etq.spr);
    r.etq.spr.position.y = 2.25 / r.av.raiz.scale.y;
    r.etq.pintar(r.vida, r.max);
    r.av.reproducir('Unarmed_Idle');
    r.cargando = false;
  }

  function recibir(id, m) {
    if (!info.has(id)) return;
    let r = mapa.get(id);
    if (!r) { crear(id); r = mapa.get(id); }
    const y = Number.isFinite(m.y) ? m.y : 0;   // la altura de los pies (piso 2; un jugador viejo no la manda)
    if (!r.listo) { r.pos.set(m.x, y, m.z); r.yaw = m.yaw; r.listo = true; }
    r.meta.x = m.x; r.meta.y = y; r.meta.z = m.z; r.meta.yaw = m.yaw;
    if (r.vida !== m.vida || r.max !== m.max) { r.vida = m.vida; r.max = m.max; r.etq?.pintar(r.vida, r.max); }
    r.muerto = m.muerto;
    r.cuerda = m.cuerda;
    if (r.av && !r.cargando) {
      if (m.arma !== r.arma) { r.arma = m.arma; r.av.equipar(m.arma); }
      if ((m.armadura | 0) !== (r.armadura | 0)) { r.armadura = m.armadura | 0; r.av.vestirArmadura(armaduraDeBits(r.armadura)); }
      if (!!m.luz !== !!r.luz) { r.luz = !!m.luz; r.av.antorcha(r.luz); }
      if (m.anim && m.n !== r.n) { r.n = m.n; r.av.reproducir(m.anim, { una: m.una, velocidad: m.vel, fundido: m.una ? 0.08 : 0.18 }); }
    }
  }

  function quitar(id) {
    const r = mapa.get(id);
    if (r?.av) r.av.eliminar();
    mapa.delete(id); info.delete(id);
  }

  // visible(pos): si el avatar está en la misma zona que yo (isla o cueva).
  function actualizar(dt, visible = () => true) {
    const k = 1 - Math.exp(-dt * 12);
    for (const r of mapa.values()) {
      if (!r.listo || !r.av || r.cargando) continue;
      // Un salto largo es un teletransporte (entró o salió de la mazmorra): se coloca de una, sin cruzar volando.
      const my = r.meta.y ?? 0;
      if (Math.hypot(r.meta.x - r.pos.x, r.meta.z - r.pos.z) > 5 || Math.abs(my - r.pos.y) > 8) { r.pos.x = r.meta.x; r.pos.y = my; r.pos.z = r.meta.z; }
      r.pos.x += (r.meta.x - r.pos.x) * k;
      r.pos.y += (my - r.pos.y) * k;
      r.pos.z += (r.meta.z - r.pos.z) * k;
      r.yaw += anguloHacia(r.yaw, r.meta.yaw) * k;
      r.av.colocar(r.pos, r.yaw, true, sueloEn ? Math.min(r.pos.y, sueloEn(r.pos)) : r.pos.y);
      r.av.mostrar(visible(r.pos));
      r.av.actualizar(dt, r.cuerda && { ...r.cuerda, resto: r.cuerda.resto + my - r.pos.y });
    }
  }

  // Para que las ratas del anfitrión los persigan y les muerdan.
  const vivos = () => [...mapa.values()].filter((r) => r.listo);

  return { mapa, info, conocer, recibir, quitar, actualizar, vivos, cantidad: () => mapa.size };
}
