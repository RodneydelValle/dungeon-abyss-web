// Lanzar con G (pedido 13-12): el material marcado en la mochila (botón «Lanzar con G»), o una piedra si no hay marca.
// Usa el mismo gesto de ataque que el arco (jugador.atacar con un «especial»): apunta solo a la criatura que miras,
// la animación se ve en los demás y a mitad del gesto sale de la mano (soltar). Vuela en arco; si pega, quita vida
// según el peso. Pegue o no, queda en el suelo y se recoge solo al pasar (main.js, caeAlSuelo).
// La cuerda con gancho también sale con G, pero no pega: se clava (alLanzarCuerda → src/cuerdas.js).
import { MATERIALES } from '../datos/materiales.js';
import { LANZAR_OBJETO as L } from '../datos/lanzar.js';
import { limitar } from './util.js';

export const lanzable = (id) => (MATERIALES[id]?.peso ?? 0) > 0;
export const alcanceDe = (id) => +limitar(L.alcanceBase / Math.sqrt(MATERIALES[id].peso), L.alcanceMin, L.alcanceMax).toFixed(1);

// jugador: () => el jugador local. alCambio: el inventario cambió (repintar la mochila y guardar).
// dondeNo(pos, id): el aviso si ahí no se puede lanzar (la isla; lo lanzado tiene que poder caer en la roca de la cueva), o null.
export function crearLanzar({ jugador, inventario, criaturas, proyectiles, red, hud, sfx, dondeNo, alCambio, alLanzarCuerda }) {
  let marcado = null;   // null = la piedra de siempre
  const quedan = (id) => (inventario[id] || 0) > 0;
  const nombre = (id) => MATERIALES[id].nombre.toLowerCase();

  // Lo que sale con G ahora: lo marcado si te queda, si no una piedra (o nada).
  function queLanza() {
    if (marcado && quedan(marcado)) return marcado;
    return quedan(L.porDefecto) ? L.porDefecto : null;
  }

  function marcar(id) {
    if (!lanzable(id)) { hud.toast(`${MATERIALES[id]?.nombre ?? 'Eso'} no se puede lanzar: solo materiales como la piedra, la raíz o un hongo`, '#e5a33a'); return false; }
    marcado = id === L.porDefecto ? null : id;
    hud.toast(`Con G lanzas: ${nombre(id)}`, MATERIALES[id].color);
    alCambio();
    return true;
  }

  function especialDe(id) {
    const m = MATERIALES[id];
    return {
      id: 'lanzar', lanzar: id, estamina: L.estamina,
      arma: { anim: L.anim, cadencia: L.cadencia, golpeEn: L.golpeEn, alcance: alcanceDe(id), daño: +(m.peso * L.dañoPorKg).toFixed(2), empuje: +(m.peso * L.empujePorKg).toFixed(2), proyectil: { tipo: 'objeto', vel: L.vel } },
    };
  }

  // Tecla G. Revisa antes de empezar el gesto (atacar cobra la estamina al tiro).
  function lanzar() {
    const j = jugador();
    if (!j?.vivo()) return false;
    const id = queLanza();
    const no = dondeNo(j.pos, id);
    if (no) { hud.toast(no, '#e5a33a'); return false; }
    if (!id) { hud.toast('No tienes nada para lanzar: junta piedras o marca un material en la mochila (Tab)', '#e5a33a'); return false; }
    return j.atacar(id === 'cuerda' ? [] : criaturas.lista, especialDe(id));   // la cuerda no apunta a nadie: va derecho a donde miras
  }

  // A mitad del gesto (jugador.callbacks.alGolpear con especial.lanzar): sale de la mano.
  function soltar(pos, yaw, arma, objetivo, especial) {
    const id = especial.lanzar;
    if (!quedan(id)) return;   // lo tiraste al suelo o lo usaste mientras hacías el gesto
    inventario[id]--;
    if (id === marcado && !quedan(id)) { marcado = null; hud.toast(`Se acabó: ${nombre(id)}. G vuelve a lanzar piedras`, '#d8c6a4'); }
    alCambio();
    if (id === 'cuerda') { sfx.lanzar?.(); alLanzarCuerda?.(pos, yaw); return; }
    // Sin blanco cae al suelo a su alcance: se le restan los 40 cm de la mano y los ~30 cm que avanza al bajar a ras.
    let dx = Math.sin(yaw), dz = Math.cos(yaw), dist = Math.max(1, arma.alcance - 0.7), yBlanco = 0.2;
    if (objetivo?.viva()) {
      ({ dx, dz } = proyectiles.apuntar(pos.x, pos.z, objetivo, L.vel));   // se adelanta si la criatura se mueve
      dist = Math.max(1, Math.hypot(dx, dz) - 0.4);   // desde la mano, que sale 40 cm al frente
      yBlanco = objetivo.d.vuela ? +(objetivo.altura + 0.25).toFixed(2) : undefined;   // un murciélago: sube hacia él
    }
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // y del mundo (la mano sobre tus pies): en La Caldera el suelo no está en 0 (proyectiles.js la mide desde el suelo).
    const d = { tipo: 'objeto', mat: id, x: pos.x + dx * 0.4, z: pos.z + dz * 0.4, y: +((Number.isFinite(pos.y) ? pos.y : 0) + L.altoMano).toFixed(2), dx, dz, vel: L.vel,
      alcance: +(dist * 1.6 + 1).toFixed(2), distBlanco: +dist.toFixed(2), yBlanco, arco: +(L.altoArco * dist).toFixed(2) };
    proyectiles.disparar({ ...d, mio: true, daño: arma.daño, empuje: arma.empuje });
    sfx.lanzar?.();
    if (red.conectado) red.enviar({ t: 'disparo', ...d, x: +d.x.toFixed(2), z: +d.z.toFixed(2), dx: +dx.toFixed(3), dz: +dz.toFixed(3) });
  }

  return {
    lanzar, soltar, marcar, queLanza,
    marcado: () => marcado,
    exportar: () => marcado,
    importar: (id) => { marcado = lanzable(id) && id !== L.porDefecto ? id : null; },
  };
}
