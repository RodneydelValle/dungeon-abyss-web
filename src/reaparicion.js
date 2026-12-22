// Reaparición (solo el anfitrión). Cada criatura del piso tiene su lugar; cuando muere, vuelve a ese lugar a los
// piso.reaparicion.segundos (≈ 5 min), pero solo si no hay ningún jugador a menos de piso.reaparicion.lejos metros:
// así se puede recolectar tranquilo en una zona ya limpia.
// Las bandadas (bandada: true en datos/pisos) aparecen juntas, alrededor de un centro, y pasean alrededor de ese mismo
// centro (su «casa» es la de todas): así se mueven en grupo.
// Un grupo con semilla propia saca sus lugares con su azar, sin correr el de los demás (el almiraj del piso 2).
// Un lugar con yaw (el de un cofre mímico) fija también hacia dónde mira la criatura en su casa (casaYaw).
import { azarConSemilla } from './util.js';

export function crearReaparicion({ piso, cueva, rng, crear }) {
  const r = piso.reaparicion || {};
  const espera = r.segundos ?? 300, lejos = r.lejos ?? 20;
  const lugares = [];   // { tipo, tramo, pasillo, x, z, yaw, centro, c, listo }
  let reloj = 0, revision = 0;

  function cercaDe(p, rng) {
    const a = rng() * Math.PI * 2, d = 0.8 + rng() * 1.6;
    const q = { x: p.x + Math.cos(a) * d, y: 0, z: p.z + Math.sin(a) * d };
    cueva.limitarPos(q, 0.4);
    return q;
  }
  function armarLugares() {
    lugares.length = 0;
    for (const g of piso.criaturas) {
      const azar = g.semilla ? azarConSemilla(g.semilla) : rng;
      const centro = g.bandada ? cueva.puntoParaCriatura(g.tramo, azar, g.pasillo) : null;
      for (let q = 0; q < g.cantidad; q++) {
        const p = centro ? cercaDe(centro, azar) : cueva.puntoParaCriatura(g.tramo, azar, g.pasillo);
        lugares.push({ tipo: g.tipo, tramo: g.tramo, pasillo: g.pasillo ?? null, x: p.x, z: p.z, yaw: p.yaw, centro: centro && { x: centro.x, z: centro.z }, c: null, listo: 0 });
      }
    }
  }
  async function llenar(l) {
    l.creando = true;
    const c = await crear(l.tipo, l.x, l.z);
    c.lugar = l; l.c = c; l.creando = false;
    if (l.centro) c.casa = { ...l.centro };
    if (l.yaw !== undefined) { c.yaw = l.yaw; c.casaYaw = l.yaw; }
    return c;
  }

  async function poblar() {
    armarLugares();
    for (const l of lugares) await llenar(l);
  }
  // Se fue la criatura de un lugar (murió y se retiró su cuerpo, o la atraparon): el lugar empieza a esperar.
  function seFue(c) {
    const l = c.lugar;
    if (l && l.c === c) { l.c = null; l.listo = reloj + espera; }
  }
  function actualizar(dt, jugadores) {
    reloj += dt;
    if (reloj < revision) return;
    revision = reloj + 1;   // se revisa una vez por segundo
    for (const l of lugares) {
      if (l.c || l.creando || reloj < l.listo) continue;
      if (jugadores.some((j) => Math.hypot(j.pos.x - l.x, j.pos.z - l.z) < lejos)) continue;   // alguien cerca: espera
      llenar(l);
    }
  }
  // Un anfitrión nuevo hereda las criaturas que ya había: cada una toma un lugar de su tipo (el más cercano), y los
  // lugares que quedan vacíos esperan su tiempo como si su criatura acabara de morir.
  // Prefiere una del mismo pasillo que el lugar: si no, una bandada podría quedar con su casa detrás de un muro.
  const otroPasillo = (c, l) => {
    if (l.pasillo === null) return false;
    const pc = cueva.pasilloEn?.(c.pos.x, -c.pos.z) ?? null;
    return pc !== null && pc !== l.pasillo;
  };
  function cambio(soyAnfitrion, lista) {
    if (!soyAnfitrion) { lugares.length = 0; return; }
    if (lugares.length) return;
    armarLugares();
    const libres = lista.filter((c) => c.viva());
    for (const l of lugares) {
      let mejor = null, dm = Infinity;
      for (const c of libres) {
        if (c.tipo !== l.tipo) continue;
        const d = Math.hypot(c.pos.x - l.x, c.pos.z - l.z) + (otroPasillo(c, l) ? 1000 : 0);
        if (d < dm) { dm = d; mejor = c; }
      }
      if (mejor) {
        libres.splice(libres.indexOf(mejor), 1); l.c = mejor; mejor.lugar = l;
        if (l.centro) mejor.casa = { ...l.centro };
        if (l.yaw !== undefined) { mejor.casa = { x: l.x, z: l.z }; mejor.casaYaw = l.yaw; }
      }
      else l.listo = reloj + espera;
    }
  }

  return { poblar, seFue, actualizar, cambio, lugares, get reloj() { return reloj; } };
}
