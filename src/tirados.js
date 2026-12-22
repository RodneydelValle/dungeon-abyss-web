// Lo que tiras de la mochila (números en datos/mochila.js). Queda en el suelo como un montón (una sola pieza con su
// cantidad) hasta que lo recoges con E: no vuelve solo a la mochila, como sí lo hace el botín de las criaturas.
// Con amigos, todos ven los mismos montones y cualquiera los recoge. Manda el anfitrión (main.js): él los pone, los
// junta y decide quién se lleva cada uno; los demás copian lo que él dice con poner() y sacar(). Cada montón tiene su
// `tid`, igual en todos los navegadores. No se guarda con la partida: se borra al salir o cuando pasa MOCHILA.duraEnSuelo.
import { MOCHILA } from '../datos/mochila.js';

const VUELO = 0.35;   // segundos que tarda en caer desde la mano

// mallaDe(id): la pieza de botín de ese material (objetos.js). grupoDe(x, z): el grupo del mundo donde cae (cueva o
// isla), para que se esconda con él. grupos: todos esos grupos (solo para compilar el material al cargar).
// alturaDe(x, z) (opcional): la altura del suelo ahí (el piso 2 tiene lomas y peldaños); sin ella, 0.
export function crearTirados({ mallaDe, grupoDe, grupos, alturaDe = null }) {
  const lista = [];
  let cuenta = 0;

  // Cae desde (x0, z0) a la altura de la mano hasta (x, z) en el suelo. El mismo material cerca se suma al montón.
  // tid: el nombre del montón nuevo (lo pone el anfitrión); sin él, uno local.
  function soltar(id, n, x0, z0, x, z, tid) {
    const junto = lista.find((t) => t.id === id && Math.hypot(t.x - x, t.z - z) < MOCHILA.juntar);
    if (junto) { junto.n += n; junto.vida = MOCHILA.duraEnSuelo; escalar(junto); return junto; }
    return crear(id, n, x0, z0, x, z, tid ?? `l-${++cuenta}`);
  }
  // Copia lo que dice el anfitrión: si el montón ya está, solo cambia su cantidad; si no, lo crea (sin juntarlo).
  function poner(e) {
    const t = porTid(e.tid);
    if (t) { t.n = e.n; t.vida = MOCHILA.duraEnSuelo; escalar(t); return t; }
    return crear(e.id, e.n, e.x0 ?? e.x, e.z0 ?? e.z, e.x, e.z, e.tid);
  }
  const porTid = (tid) => lista.find((t) => t.tid === tid) || null;
  // Para el que llega tarde (y para las pruebas).
  const exportar = () => lista.map((t) => ({ tid: t.tid, id: t.id, n: t.n, x: +t.x.toFixed(2), z: +t.z.toFixed(2) }));

  function crear(id, n, x0, z0, x, z, tid) {
    const g = mallaDe(id);
    const grupo = grupoDe(x, z);
    grupo.add(g);
    // x, z van en coordenadas del mundo (como el jugador); la pieza, en las de su grupo, que puede estar corrido
    // (la isla está en z ≈ +300).
    const t = { tid, id, n, x, z, x0, z0, g, ox: grupo.position.x, oz: grupo.position.z, t: 0, vida: MOCHILA.duraEnSuelo, giro: Math.random() * 6.28,
      y: (alturaDe?.(x, z) ?? 0) - grupo.position.y };
    escalar(t);
    g.position.set(x0 - t.ox, t.y + 1.0, z0 - t.oz);
    lista.push(t);
    return t;
  }
  // Un montón grande se ve un poco más grande (sin pasarse).
  function escalar(t) { t.g.scale.setScalar(1 + Math.min(0.6, Math.log10(t.n) * 0.35)); }

  function sacar(t) {
    const i = lista.indexOf(t);
    if (i < 0) return null;
    lista.splice(i, 1);
    t.g.parent?.remove(t.g);
    return t;
  }

  function cercano(x, z, r = MOCHILA.recoger) {
    let mejor = null, dm = r;
    for (const t of lista) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < dm) { dm = d; mejor = t; }
    }
    return mejor;
  }

  function actualizar(dt, tiempo) {
    for (let i = lista.length - 1; i >= 0; i--) {
      const t = lista[i];
      t.vida -= dt;
      if (t.vida <= 0) { sacar(t); continue; }
      t.t += dt;
      const g = t.g;
      if (t.t < VUELO) {   // arco corto desde la mano hasta el suelo, girando
        const k = t.t / VUELO;
        g.position.set(t.x0 + (t.x - t.x0) * k - t.ox, t.y + 1.0 * (1 - k) + Math.sin(k * Math.PI) * 0.35, t.z0 + (t.z - t.z0) * k - t.oz);
        g.children[0].rotation.y += dt * 9;
      } else g.position.set(t.x - t.ox, t.y, t.z - t.oz);   // apoyado en el suelo, quieto, con la forma del objeto (src/formas_objetos.js)
    }
  }

  // Al cargar, un montón de muestra en cada mundo deja el material compilado (como en bolsas.js).
  let muestras = [];
  function preparar(si) {
    for (const m of muestras) m.parent?.remove(m);
    // La flecha y la poción traen entre las dos todas las variantes de material de las formas (una cara, dos caras,
    // vidrio): así el primer objeto que cae no tironea compilando (src/formas_objetos.js).
    muestras = si ? grupos.flatMap((gr) => ['flecha', 'pocion_vida'].map((id) => { const m = mallaDe(id); gr.add(m); return m; })) : [];
  }

  return { lista, soltar, poner, porTid, exportar, sacar, cercano, actualizar, preparar };
}
