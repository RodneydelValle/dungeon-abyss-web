// Mochila en espacios (Tab), números en datos/mochila.js.
// La cantidad de cada material sigue en `inventario` ({ id: n }): eso usan la mesa, las tiendas, la bolsa al
// desmayarte y la partida. Aquí solo vive el ORDEN, es decir, qué material va en qué espacio. Cada vez que se pinta,
// el orden se pone al día con el inventario: lo nuevo entra en el primer espacio libre y lo que se acaba deja su
// espacio vacío. Así nadie más tiene que avisar cuando cambia algo.
// Son MOCHILA.ranuras espacios (20), uno por tipo de objeto, con cualquier cantidad en cada uno. Si llega un tipo nuevo
// y no queda espacio, no entra: alSobra(id) lo deja en el suelo (main.js), y cabe(id) sirve para no recogerlo.
// Con el ratón: arrastrar a otro espacio mueve o intercambia; arrastrar fuera de la ventana tira todo el montón al
// suelo; clic derecho tira 1; un clic elige el espacio y muestra abajo «Tirar 1» y «Tirar todo».
import { MATERIALES } from '../datos/materiales.js';
import { MOCHILA } from '../datos/mochila.js';

const $ = (id) => document.getElementById(id);
const ARRASTRE = 5;   // píxeles que hay que mover el ratón para que un clic pase a ser arrastre

// alTirar(id, n): saca n de la mochila y los deja en el suelo (main.js). alCambio(): el orden cambió (para guardar).
// alSobra(id): un tipo de objeto que no cupo en los espacios (main.js lo deja en el suelo).
// Lanzar con G (lo hace src/lanzar.js, de otra sesión): alLanzar(id) marca ese material para la G y
// marcadoLanzar() dice cuál está marcado, para dibujarle una «G» chica. Si no se pasan, no aparece nada de esto.
export function crearMochila({ inv, alTirar, alCambio, alSobra, alLanzar, marcadoLanzar }) {
  let orden = [];
  let elegido = null;   // material elegido con un clic (se muestra abajo con sus botones)
  let arrastre = null;  // { i, id, x, y, activo, fantasma }

  const tiene = (id) => !!MATERIALES[id] && (inv[id] || 0) > 0;

  // Pone el orden al día con el inventario. Lo que ya tenía espacio lo conserva; lo nuevo entra en el primer espacio
  // libre. Devuelve los tipos que no cupieron (el más nuevo es el que queda fuera).
  function acomodar() {
    const total = MOCHILA.ranuras;
    const nuevo = new Array(total).fill(null), vistos = new Set(), pendientes = [];
    orden.forEach((id, i) => {
      if (!id || !tiene(id) || vistos.has(id)) return;
      vistos.add(id);
      if (i < total) nuevo[i] = id; else pendientes.push(id);
    });
    for (const id of Object.keys(MATERIALES)) if (tiene(id) && !vistos.has(id)) { vistos.add(id); pendientes.push(id); }
    const sobran = [];
    for (const id of pendientes) {
      const i = nuevo.indexOf(null);
      if (i >= 0) nuevo[i] = id; else sobran.push(id);
    }
    orden = nuevo;
    return sobran;
  }
  const ocupados = () => Object.keys(MATERIALES).filter(tiene).length;
  // ¿Entra este objeto? Siempre, si ya llevas de ese tipo; si es un tipo nuevo, solo con un espacio libre.
  const cabe = (id) => tiene(id) || ocupados() < MOCHILA.ranuras;

  function pintar() {
    for (const id of acomodar()) alSobra?.(id);
    const el = $('mochila-lista');
    el.style.setProperty('--columnas', MOCHILA.columnas);
    const marcado = marcadoLanzar?.() ?? null;
    el.innerHTML = orden.map((id, i) => {
      if (!id) return `<div class="espacio vacio" data-i="${i}"></div>`;
      const m = MATERIALES[id];
      const g = id === marcado ? '<span class="marca-g" title="Se lanza con G">G</span>' : '';
      return `<div class="espacio${id === elegido ? ' elegido' : ''}" data-i="${i}" title="${m.nombre}: ${m.desc}">`
        + `<span class="ico">${m.icono}</span><b class="cant">${inv[id]}</b><span class="nom">${m.nombre}</span>${g}</div>`;
    }).join('');
    const n = orden.filter(Boolean).length;
    $('mochila-cupo').textContent = `${n} / ${MOCHILA.ranuras}`;
    $('mochila-cupo').classList.toggle('llena', n >= MOCHILA.ranuras);
    detalle();
  }

  function detalle() {
    const d = $('mochila-detalle');
    if (elegido && !tiene(elegido)) elegido = null;
    if (!elegido) {
      const n = orden.filter(Boolean).length;
      d.innerHTML = !n ? '<span class="pista">Vacía. Caza ratas y recoge lo que brille.</span>'
        : (n >= MOCHILA.ranuras ? `<span class="pista llena">Llena: los ${MOCHILA.ranuras} espacios están ocupados y un objeto de otro tipo no entra. Tira algo para hacer espacio.</span> ` : '')
          + '<span class="pista">Arrastra para ordenar. Arrastra fuera de la ventana para tirar al suelo, o clic derecho para tirar 1.</span>';
      return;
    }
    const m = MATERIALES[elegido];
    d.innerHTML = `<div class="det-nom"><span class="ico">${m.icono}</span>${m.nombre} <b>× ${inv[elegido]}</b></div>`
      + `<div class="det-desc">${m.desc}</div>`
      + '<div class="det-botones"><button class="chico" data-tirar="1">Tirar 1</button><button class="chico" data-tirar="todo">Tirar todo</button>'
      + (alLanzar ? '<button class="chico" data-lanzar>Lanzar con G</button>' : '') + '</div>';
    d.querySelectorAll('button[data-tirar]').forEach((b) => {
      b.onclick = () => { if (elegido) tirar(elegido, b.dataset.tirar === 'todo' ? inv[elegido] : 1); };
    });
    const bl = d.querySelector('button[data-lanzar]');
    if (bl) bl.onclick = () => { if (elegido) { alLanzar(elegido); pintar(); } };
  }

  function mover(de, a) {
    if (de === a || !orden[de] || a < 0 || a >= orden.length) return false;
    [orden[de], orden[a]] = [orden[a], orden[de]];
    alCambio?.();
    pintar();
    return true;
  }

  function tirar(id, n) {
    if (!tiene(id) || !(n > 0)) return 0;
    return alTirar(id, Math.min(n, inv[id]));   // main.js vuelve a pintar
  }

  // ---- ratón ----
  const espacioEn = (x, y) => document.elementFromPoint(x, y)?.closest?.('#mochila-lista .espacio') || null;
  const dentroDeLaVentana = (x, y) => !!document.elementFromPoint(x, y)?.closest?.('#mochila');

  function moverFantasma(e) {
    const a = arrastre;
    a.fantasma.style.left = `${e.clientX}px`;
    a.fantasma.style.top = `${e.clientY}px`;
    const destino = espacioEn(e.clientX, e.clientY);
    document.querySelectorAll('#mochila-lista .espacio.destino').forEach((x) => x.classList.remove('destino'));
    if (destino) destino.classList.add('destino');
    const fuera = !dentroDeLaVentana(e.clientX, e.clientY);
    $('mochila').classList.toggle('soltar-fuera', fuera);
    a.fantasma.classList.toggle('fuera', fuera);
  }

  function alMover(e) {
    const a = arrastre;
    if (!a) return;
    if (!a.activo) {
      if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < ARRASTRE) return;
      a.activo = true;
      const m = MATERIALES[a.id];
      a.fantasma = document.createElement('div');
      a.fantasma.className = 'mochila-fantasma';
      a.fantasma.innerHTML = `<span class="ico">${m.icono}</span><b class="cant">${inv[a.id]}</b><span class="tirar-aqui">Suelta para tirar</span>`;
      document.body.appendChild(a.fantasma);
      document.querySelector(`#mochila-lista .espacio[data-i="${a.i}"]`)?.classList.add('arrastrando');
    }
    moverFantasma(e);
  }

  function terminar() {
    removeEventListener('pointermove', alMover);
    removeEventListener('pointerup', alSoltar);
    removeEventListener('pointercancel', cancelar);
    removeEventListener('blur', cancelar);
    arrastre?.fantasma?.remove();
    $('mochila').classList.remove('soltar-fuera');
    document.querySelectorAll('#mochila-lista .destino, #mochila-lista .arrastrando').forEach((x) => x.classList.remove('destino', 'arrastrando'));
    arrastre = null;
  }
  function cancelar() { terminar(); }

  function alSoltar(e) {
    const a = arrastre;
    terminar();
    if (!a || orden[a.i] !== a.id) return;   // la mochila cambió mientras tanto
    if (!a.activo) {   // fue un clic: elige ese espacio (otro clic lo suelta)
      elegido = elegido === a.id ? null : a.id;
      pintar();
      return;
    }
    const destino = espacioEn(e.clientX, e.clientY);
    if (destino) mover(a.i, Number(destino.dataset.i));
    else if (!dentroDeLaVentana(e.clientX, e.clientY)) tirar(a.id, inv[a.id]);
  }

  const lista = $('mochila-lista');
  lista.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || arrastre) return;
    const el = e.target.closest('.espacio');
    const i = el ? Number(el.dataset.i) : -1;
    if (!el || !orden[i]) { if (elegido) { elegido = null; pintar(); } return; }
    e.preventDefault();
    arrastre = { i, id: orden[i], x: e.clientX, y: e.clientY, activo: false, fantasma: null };
    addEventListener('pointermove', alMover);
    addEventListener('pointerup', alSoltar);
    addEventListener('pointercancel', cancelar);
    addEventListener('blur', cancelar);
  });
  // Clic derecho: tira 1 (y nunca abre el menú del navegador sobre la mochila).
  $('mochila').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const el = e.target.closest('#mochila-lista .espacio');
    const id = el ? orden[Number(el.dataset.i)] : null;
    if (id) tirar(id, 1);
  });

  // La partida guarda el orden como una lista de ids (null = espacio vacío), sin los vacíos del final.
  function exportar() {
    acomodar();   // (lo que no cupo sigue en inventario y se guarda igual)
    const r = [...orden];
    while (r.length && !r.at(-1)) r.pop();
    return r;
  }
  function importar(datos) {
    orden = Array.isArray(datos) ? datos.slice(0, 200).map((x) => (typeof x === 'string' && MATERIALES[x] ? x : null)) : [];
    acomodar();
  }

  return {
    pintar, acomodar, mover, tirar, exportar, importar, cancelar, cabe, ocupados,
    get orden() { return orden; },
    get elegido() { return elegido; },
  };
}
