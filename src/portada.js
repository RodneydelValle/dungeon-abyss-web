// La portada (22-12, imagen del dueño): qué hace cada botón del menú y sus ventanas (cargar partida, ajustes, créditos).
// El dibujo está en index.html (#pantalla-inicio) y src/portada.css. Entrar al juego sigue siendo entrar() de main.js.
// Las partidas van por nombre: «Continuar» entra con la última guardada, y «Nueva Partida» pide un nombre y avisa si ya
// tiene una (solo «Empezar de cero» la reemplaza).
import { ajustes, cambiarAjuste, CALIDADES } from './ajustes.js';
import { CREDITOS } from '../datos/creditos.js';

const $ = (id) => document.getElementById(id);
const PREFIJO = 'mazmorra_partida:';   // la misma clave de claveLocal() en main.js
const EN_VENTANA = /Electron/i.test(navigator.userAgent);   // en una pestaña, el navegador no deja que la página se cierre sola
// El mismo recorte que hace servidor.mjs con el nombre del archivo: dos nombres que caen en el mismo son la misma partida.
const clave = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'aventurero';
const bonito = (n) => { const t = n.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const resumen = (p) => `Nivel ${p.nivel} · ${p.monedas} ${p.monedas === 1 ? 'moneda' : 'monedas'} · ${p.piso > 0 ? `llegó al piso ${p.piso}` : 'todavía no baja'}`;
const cuando = (t) => (t ? new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');
function el(tag, clase, texto) { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; }

// entrar(op): la de main.js. guardar: false en las pruebas que no miran partidas guardadas.
export function crearPortada({ entrar, nombre, guardar = true }) {
  const portada = $('pantalla-inicio'), boton = (id) => $(`menu-${id}`);
  const notaNombre = $('nota-nombre'), notaNormal = notaNombre.textContent;
  let partidas = [], leidas = false, nueva = false, lista = false, entrando = false, nombreAntes = '';

  // ---------- partidas guardadas: las de este navegador y las del servidor (gana la más nueva de cada nombre) ----------
  async function leerPartidas() {
    if (!guardar) return [];
    const juntas = new Map();
    const sumar = (p) => { const c = clave(p.nombre), ya = juntas.get(c); if (!ya || p.guardado > ya.guardado) juntas.set(c, p); };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k.startsWith(PREFIJO)) continue;
        try {
          const p = JSON.parse(localStorage.getItem(k));
          if (p?.version === 1) sumar({ nombre: p.nombre || bonito(k.slice(PREFIJO.length)), guardado: p.guardado || 0, nivel: p.progreso?.nivel || 1, monedas: p.monedas || 0, piso: p.pisoMax || 0 });
        } catch { /* partida dañada: no se ofrece */ }
      }
    } catch { /* sin permiso para guardar en este navegador */ }
    if (!location.hostname.endsWith('github.io')) {   // GitHub Pages: sin servidor
      try { for (const p of await (await fetch('partidas', { cache: 'no-store' })).json()) sumar({ ...p, nombre: p.nombre || bonito(p.archivo) }); } catch { /* sin servidor: quedan las del navegador */ }
    }
    return [...juntas.values()].sort((a, b) => b.guardado - a.guardado);
  }

  function pintar() {
    const ultima = partidas[0], c = boton('continuar'), n = boton('nueva');
    c.querySelector('small').textContent = ultima ? `${ultima.nombre} · nivel ${ultima.nivel}` : '';
    c.disabled = !lista || entrando || !ultima;
    boton('cargar').disabled = !lista || entrando || !ultima;
    n.disabled = !lista || entrando;
    // Encendido queda lo que conviene apretar: seguir la última partida o, si no hay, empezar una.
    c.classList.toggle('encendido', !!ultima && !nueva);
    n.classList.toggle('encendido', leidas && (!ultima || nueva));
    portada.classList.toggle('nueva', nueva);
    notaNombre.textContent = nueva ? 'Partida nueva: escribe tu nombre, arma tu personaje y desembarca.' : notaNormal;
  }

  async function ir(op) {
    if (!lista || entrando) return;
    entrando = true; cerrar(); pintar();
    try { await entrar(op); } finally { entrando = false; }
  }

  // ---------- ventanas ----------
  let ventana = null, volverA = null;
  function cerrar() { if (!ventana) return; ventana.remove(); ventana = null; volverA?.focus?.(); volverA = null; }
  // pie: [{ texto, clase, accion }]; sin accion, el botón solo cierra.
  function abrir(titulo, cuerpo, pie = [{ texto: 'Volver' }]) {
    cerrar();
    volverA = document.activeElement;
    ventana = el('div'); ventana.id = 'ventana-portada';
    const caja = el('div', 'portada-ventana'), dentro = el('div'), zona = el('div', 'cuerpo'), abajo = el('div', 'pie');
    caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-label', titulo);
    zona.append(...cuerpo);
    for (const b of pie) { const x = el('button', b.clase || '', b.texto); x.onclick = () => { cerrar(); b.accion?.(); }; abajo.append(x); }
    dentro.append(el('h2', '', titulo), zona, abajo); caja.append(dentro); ventana.append(caja);
    ventana.addEventListener('mousedown', (e) => { if (e.target === ventana) cerrar(); });
    document.body.append(ventana);
    (zona.querySelector('button, input') || abajo.querySelector('button')).focus();
  }

  async function abrirCargar() {
    partidas = await leerPartidas(); pintar();
    abrir('Cargar Partida', partidas.length ? partidas.map((p) => {
      const b = el('button', 'partida'), t = el('span', '', p.nombre);
      t.append(el('small', '', resumen(p))); b.append(t, el('time', '', cuando(p.guardado)));
      b.onclick = () => ir({ nombre: p.nombre });
      return b;
    }) : [el('p', '', 'Todavía no hay partidas guardadas en este PC.')]);
  }

  function deslizador(texto, cual, min, max) {
    const f = el('label', 'ajuste'), i = el('input'), o = el('output');
    Object.assign(i, { type: 'range', min: min * 100, max: max * 100, step: 5, value: Math.round(ajustes[cual] * 100) });
    i.name = cual;
    const ver = () => { o.textContent = `${i.value}%`; };
    i.oninput = () => { cambiarAjuste(cual, i.value / 100); ver(); }; ver();
    f.append(el('span', '', texto), i, o);
    return f;
  }
  function abrirAjustes() {
    const invertir = el('label', 'ajuste'), marca = el('input');
    Object.assign(marca, { type: 'checkbox', checked: ajustes.invertirY, name: 'invertirY' });
    marca.onchange = () => cambiarAjuste('invertirY', marca.checked);
    invertir.append(el('span', '', 'Invertir arriba y abajo'), marca);
    const imagen = el('div', 'ajuste'), opciones = el('div', 'opciones');
    const pintarCalidad = () => { for (const b of opciones.children) { const si = b.dataset.calidad === ajustes.calidad; b.classList.toggle('principal', si); b.setAttribute('aria-pressed', si); } };
    for (const c of Object.keys(CALIDADES)) { const b = el('button', '', bonito(c)); b.dataset.calidad = c; b.onclick = () => { cambiarAjuste('calidad', c); pintarCalidad(); }; opciones.append(b); }
    pintarCalidad();
    imagen.append(el('span', '', 'Calidad de imagen'), opciones);
    const nota = el('p', '', 'Pantalla completa: tecla F11.'); nota.style.margin = '14px 0 0';
    abrir('Ajustes', [deslizador('Volumen general', 'volumen', 0, 1), deslizador('Sonido de ambiente', 'ambiente', 0, 1),
      deslizador('Sensibilidad del ratón', 'sensibilidad', 0.3, 2.5), invertir, imagen, nota], [{ texto: 'Listo', clase: 'principal' }]);
  }
  function abrirCreditos() {
    const caja = el('div', 'creditos');
    for (const c of CREDITOS) { caja.append(el('h3', '', c.titulo)); for (const l of c.lineas) caja.append(el('p', '', l)); }
    abrir('Créditos', [caja]);
  }

  // ---------- menú ----------
  function ponerNueva(si) {
    if (nueva === si) return;
    nueva = si;
    if (si) { nombreAntes = $('nombre').value; $('nombre').value = ''; $('nombre').focus(); } else if (!$('nombre').value) $('nombre').value = nombreAntes;
    pintar();
  }
  // Desembarcar entra con el nombre escrito: si ya tiene partida, la sigue. Desde «Nueva Partida», antes pregunta.
  async function desembarcar() {
    if (!nueva) return ir({});
    partidas = await leerPartidas();
    const n = nombre(), ya = partidas.find((p) => clave(p.nombre) === clave(n));
    if (!ya) return ir({ nueva: true });
    abrir(`Ya hay una partida de ${ya.nombre}`, [el('p', '', `${resumen(ya)}.`), el('p', '', 'Si empiezas de cero con este nombre, ese avance se pierde.')], [
      { texto: 'Seguir esa partida', clase: 'principal', accion: () => ir({}) },
      { texto: 'Usar otro nombre', accion: () => { $('nombre').focus(); $('nombre').select(); } },
      { texto: 'Empezar de cero', clase: 'peligro', accion: () => ir({ nueva: true }) },
    ]);
  }
  $('boton-empezar').onclick = desembarcar;
  $('nombre').addEventListener('keydown', (e) => { if (e.key === 'Enter' && lista) desembarcar(); });
  boton('continuar').onclick = () => ir({ nombre: partidas[0].nombre });
  boton('nueva').onclick = () => { if (nueva) $('nombre').focus(); else ponerNueva(true); };
  boton('cargar').onclick = abrirCargar;
  boton('ajustes').onclick = abrirAjustes;
  boton('creditos').onclick = abrirCreditos;
  boton('salir').onclick = () => window.close();
  boton('salir').hidden = !EN_VENTANA;
  $('pausa-ajustes').onclick = abrirAjustes;

  addEventListener('keydown', (e) => {
    if (ventana) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); } return; }
    if (portada.classList.contains('oculto')) return;
    if (e.key === 'Escape' && nueva) return ponerNueva(false);
    // Flechas arriba y abajo recorren el menú.
    const paso = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!paso || e.target.id === 'nombre') return;
    const botones = [...portada.querySelectorAll('.portada-menu button:not(:disabled):not([hidden])')], i = botones.indexOf(document.activeElement);
    botones[i < 0 ? 0 : (i + paso + botones.length) % botones.length]?.focus();
    e.preventDefault();
  }, true);

  pintar();
  leerPartidas().then((p) => { partidas = p; leidas = true; pintar(); });
  return { listo() { lista = true; pintar(); } };   // el juego terminó de cargar: ya se puede entrar
}
