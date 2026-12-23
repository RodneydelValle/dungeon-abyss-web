// Creador de personaje: vista 3D que gira con el mouse y panel para elegir cuerpo, piel, ojos, pelo, ropa y armas.
// Cada cambio se ve al instante en el personaje. Hay tres estilos: el héroe (22-12, el que sale al entrar; se le eligen
// los colores), el Aventurero (todo lo suyo se elige libre) y el clásico. En el clásico, las prendas que todavía no tienes se pueden PROBAR (se ven puestas),
// pero al terminar vuelves con lo que tienes.
// Uso: const c = await crearCreador(contenedor, { tiene }); c.abrir(codigo, { alListo(codigo) {}, alCancelar() {} });
import * as THREE from 'three';
import { crearAvatar } from './avatar.js';
import { precargarHumanos } from './personaje_modular.js';
import { armaPorId, PUNOS } from '../datos/recetas.js';
import {
  CUERPOS, PIELES, OJOS, PEINADOS, COLORES_PELO, BARBAS, CEJAS, ROSTROS, TRAJES, RANURAS, PRENDAS, ORIGEN_TEXTO, ROPA_INICIAL,
  decodificar, codificar, limpiar, aparienciaPorDefecto,
} from '../datos/apariencia.js';
import { PIELES_P, TUNICAS, PANOS, CUEROS, METALES, PEINADOS_P, EXPRESIONES, DETALLES, PIEZAS_P, protagonistaPorDefecto } from '../datos/protagonista.js';
import { PEINADOS_H, PIEZAS_H, CONJUNTOS_H, CAMISAS, CHALECOS, BOXERS, vestir, alternarPieza, heroePorDefecto } from '../datos/heroe.js';

const ARMAS_PROBADOR = [
  { id: 'punos', nombre: 'Puños' }, { id: 'garrote', nombre: 'Garrote de raíz' }, { id: 'daga', nombre: 'Daga de colmillo' },
  { id: 'espada_madera', nombre: 'Espada de madera' }, { id: 'arco_corto', nombre: 'Arco corto' }, { id: 'baston_aprendiz', nombre: 'Bastón de aprendiz' },
];
const PESTANAS = [
  { id: 'cuerpo', nombre: 'Cuerpo' }, { id: 'cara', nombre: 'Cara' }, { id: 'pelo', nombre: 'Pelo' },
  { id: 'ropa', nombre: 'Ropa' }, { id: 'armas', nombre: 'Armas' },
];

const CSS = `
#creador { position: fixed; inset: 0; z-index: 8; display: flex; background: radial-gradient(ellipse at 32% 55%, #3a2c22 0%, #17110e 58%, #0b0908 100%); color: var(--tinta, #efe3cc); font-family: 'Segoe UI', system-ui, sans-serif; }
#creador.oculto { display: none; }
#creador .vista { position: relative; flex: 1 1 55%; min-width: 0; cursor: grab; }
#creador .vista:active { cursor: grabbing; }
#creador .vista canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
#creador .vista .ayuda { position: absolute; left: 0; right: 0; bottom: 16px; text-align: center; font-size: 13px; color: #a99c86; pointer-events: none; }
#creador .vista .poses { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; }
#creador .vista .poses button { font-size: 13px; padding: 6px 14px; opacity: 0.75; }
#creador .vista .poses button.activo { opacity: 1; box-shadow: 0 0 10px rgba(255,210,120,0.45); }
#creador .vista .probando { position: absolute; left: 50%; bottom: 44px; transform: translateX(-50%); max-width: 90%; font-size: 13px; padding: 7px 14px; border-radius: 8px; background: rgba(60,40,10,0.85); border: 1px solid rgba(233,182,92,0.5); color: #ffe2a8; text-align: center; }
#creador .vista .probando:empty { display: none; }
#creador .lado { flex: 0 0 min(470px, 46vw); display: flex; flex-direction: column; background: rgba(14,11,10,0.9); border-left: 1px solid rgba(233,182,92,0.3); }
#creador .cabeza { padding: 18px 22px 0; }
#creador .cabeza h2 { margin: 0; font-family: 'Palatino Linotype', Georgia, serif; font-weight: normal; font-size: 26px; color: #ffd98a; letter-spacing: 0.06em; }
#creador .cabeza p { margin: 2px 0 12px; font-size: 12.5px; color: #a99c86; }
#creador .pestanas { display: flex; gap: 4px; padding: 0 22px; border-bottom: 1px solid rgba(233,182,92,0.25); }
#creador .pestanas button { font-size: 14px; padding: 8px 12px; border-radius: 8px 8px 0 0; border-bottom: none; background: transparent; opacity: 0.6; }
#creador .pestanas button.activo { opacity: 1; background: linear-gradient(#3a2a18, #22180e); }
#creador .cuerpo-panel { flex: 1; overflow-y: auto; padding: 14px 22px 18px; }
#creador .grupo { margin-bottom: 16px; }
#creador .grupo h3 { margin: 0 0 8px; font-size: 13px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #cdb89a; }
#creador .grupo h3 small { text-transform: none; letter-spacing: 0; font-weight: normal; color: #9d917c; margin-left: 6px; }
#creador .muestras { display: flex; flex-wrap: wrap; gap: 9px; }
#creador .muestra { width: 38px; height: 38px; padding: 0; border-radius: 50%; border: 2px solid rgba(0,0,0,0.5); box-shadow: inset 0 -4px 8px rgba(0,0,0,0.25); }
#creador .muestra.activo { outline: 3px solid #ffd98a; outline-offset: 2px; }
#creador .selector { margin-top: 12px; max-width: 360px; touch-action: none; }
#creador .selector > div { position: relative; border-radius: 8px; border: 1px solid rgba(0,0,0,0.6); box-shadow: 0 0 0 1px rgba(233,182,92,0.3); cursor: crosshair; }
#creador .selector .campo { height: 128px; }
#creador .selector .tono { height: 18px; margin-top: 10px; background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
#creador .selector i { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 4px #000; pointer-events: none; }
#creador .selector .tono i { top: 50%; }
#creador .fichas { display: flex; flex-wrap: wrap; gap: 7px; }
#creador .ficha { font-size: 13.5px; padding: 7px 12px; opacity: 0.7; text-align: left; line-height: 1.25; }
#creador .ficha.activo { opacity: 1; box-shadow: 0 0 10px rgba(255,210,120,0.45); }
#creador .ficha small { display: block; font-size: 11px; color: #b8a88e; letter-spacing: 0; }
#creador .ficha.ajena small { color: #e8b86a; }
#creador .estilos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
#creador .estilos .ficha { padding: 11px 14px; font-size: 15px; }
#creador .nombre-sel { font-size: 12.5px; color: #e9dcc4; margin-top: 6px; min-height: 16px; }
#creador .pie { display: flex; gap: 8px; align-items: center; padding: 12px 22px 16px; border-top: 1px solid rgba(233,182,92,0.25); }
#creador .pie .espacio { flex: 1; }
#creador .pie button { font-size: 15px; padding: 10px 18px; }
#creador .pie .principal { font-size: 16px; padding: 10px 26px; }
@media (max-width: 860px) { #creador { flex-direction: column; } #creador .vista { flex: 0 0 46vh; } #creador .lado { flex: 1; } }
`;

function el(tag, clase, html) { const e = document.createElement(tag); if (clase) e.className = clase; if (html != null) e.innerHTML = html; return e; }

export async function crearCreador(padre = document.body, { tiene = (id) => PRENDAS[id]?.origen === 'inicio' } = {}) {
  if (!document.getElementById('estilo-creador')) { const s = el('style'); s.id = 'estilo-creador'; s.textContent = CSS; document.head.appendChild(s); }
  const raiz = el('div', 'oculto'); raiz.id = 'creador';
  raiz.innerHTML = `
    <div class="vista"><canvas></canvas>
      <div class="poses"><button data-pose="quieto" class="activo">Quieto</button><button data-pose="caminar">Caminar</button><button data-pose="correr">Correr</button><button data-pose="atacar">Atacar</button></div>
      <div class="probando"></div>
      <div class="ayuda">Arrastra para girar · rueda para acercar</div>
    </div>
    <div class="lado">
      <div class="cabeza"><h2>Tu personaje</h2><p>Solo cambia cómo te ves: no hay clases y la ropa no da stats. La armadura se fabrica en la mesa de trabajo.</p></div>
      <div class="pestanas">${PESTANAS.map((p) => `<button data-p="${p.id}">${p.nombre}</button>`).join('')}</div>
      <div class="cuerpo-panel"></div>
      <div class="pie"><button class="azar">🎲 Al azar</button><span class="espacio"></span><button class="cancelar">Cancelar</button><button class="principal listo">Listo</button></div>
    </div>`;
  padre.appendChild(raiz);
  const $ = (s) => raiz.querySelector(s);
  const panel = $('.cuerpo-panel');

  // ---------- escena de la vista ----------
  const lienzo = $('.vista canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
  escena.add(new THREE.HemisphereLight(0xf2ecff, 0x3a2a30, 1.4));
  const sol = new THREE.DirectionalLight(0xfff4e0, 2.3); sol.position.set(1.8, 3.5, 2.6); escena.add(sol);
  // Borde cálido a los lados por atrás, como en la imagen del protagonista.
  for (const [x, i] of [[-2.6, 1.7], [2.6, 0.9]]) { const contra = new THREE.DirectionalLight(0xff9a5c, i); contra.position.set(x, 1.9, -2.2); escena.add(contra); }
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.9 }));
  disco.position.y = -0.03; escena.add(disco);
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.012, 6, 60), new THREE.MeshBasicMaterial({ color: 0xe9b65c }));
  anillo.rotation.x = Math.PI / 2; anillo.position.y = 0.002; escena.add(anillo);

  await precargarHumanos();
  let av = await crearAvatar(escena, '', {});
  av.colocar(new THREE.Vector3(0, 0, 0), 0);
  av.reproducir('Unarmed_Idle');

  // Cámara: gira alrededor del personaje; en Cara y Pelo se acerca a la cabeza.
  // El protagonista va un poco más lejos y más arriba: lleva el pelo alto y se cortaba.
  const LEJOS = { dist: 3.4, alto: 0.95 }, CERCA = { dist: 1.15, alto: 1.55 }, LEJOS_P = { dist: 4.7, alto: 0.97 }, CERCA_P = { dist: 1.5, alto: 1.63 };
  const cam = { giro: 0.35, ...LEJOS_P, meta: { ...LEJOS_P } };
  function encuadre(cerca) { cam.meta = { ...(ap.estilo ? (cerca ? CERCA_P : LEJOS_P) : cerca ? CERCA : LEJOS) }; }
  let arrastre = null;
  lienzo.addEventListener('pointerdown', (e) => { arrastre = { x: e.clientX, g: cam.giro }; lienzo.setPointerCapture(e.pointerId); });
  lienzo.addEventListener('pointermove', (e) => { if (arrastre) cam.giro = arrastre.g - (e.clientX - arrastre.x) * 0.01; });
  lienzo.addEventListener('pointerup', () => { arrastre = null; });
  lienzo.addEventListener('wheel', (e) => { e.preventDefault(); cam.meta.dist = Math.max(0.9, Math.min(5.5, cam.meta.dist * (e.deltaY > 0 ? 1.1 : 0.9))); cam.meta.alto = (cam.meta.dist < 1.8 ? (ap.estilo ? CERCA_P : CERCA) : ap.estilo ? LEJOS_P : LEJOS).alto; }, { passive: false });
  function tam() {
    const r = lienzo.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camara.aspect = r.width / r.height; camara.updateProjectionMatrix();
  }
  new ResizeObserver(tam).observe(lienzo.parentElement);

  // ---------- estado ----------
  let ap = decodificar(''), pestana = 'cuerpo', pose = 'quieto', arma = 'punos', abierto = false, cb = {};
  let tAtaque = 0, cambiando = Promise.resolve(), congelado = false;
  const ajenas = () => Object.values(ap.ropa || {}).filter((id) => id && !tiene(id));

  function animar() {
    const armado = arma !== 'punos';
    if (pose === 'caminar') av.reproducir('Walking_A', { velocidad: 1.25 });
    else if (pose === 'correr') av.reproducir('Running_A', { velocidad: 1.05 });
    else if (pose === 'atacar') {
      const datos = (armaPorId(arma) || PUNOS).arma;
      const nombre = [].concat(datos.anim)[0];
      av.reproducir(nombre, { una: true, fundido: 0.1 });
      tAtaque = av.duracion(nombre) + 0.35;
    } else av.reproducir(armado ? 'Idle' : 'Unarmed_Idle', { fundido: 0.25 });
  }

  // Aplica la apariencia al personaje (en orden: si se hacen clics seguidos, cada cambio espera al anterior).
  function aplicar(conPanel = true) {
    const copia = JSON.parse(JSON.stringify(ap));
    cambiando = cambiando.then(() => av.cambiarApariencia(copia)).then(() => { av.equipar(arma); }).catch((e) => console.warn(e));
    const p = ajenas();
    $('.probando').textContent = p.length
      ? `Probando: ${p.map((id) => PRENDAS[id].nombre.toLowerCase()).join(', ')}. ${p.length > 1 ? 'Se consiguen' : 'Se consigue'} más adelante; llegas con lo que tienes.`
      : '';
    if (conPanel) pintar();
  }
  // Mientras se arrastra en la paleta libre: un cambio a la vez y sin rehacer el panel.
  let enCola = false;
  function aplicarSeguido() { if (enCola) return; enCola = true; requestAnimationFrame(async () => { await cambiando; enCola = false; aplicar(false); }); }

  // ---------- panel ----------
  const muestras = (lista, actual, colorDe, alElegir) => {
    const g = el('div', 'muestras');
    lista.forEach((x, i) => {
      const b = el('button', `muestra${i === actual ? ' activo' : ''}`);
      b.style.background = colorDe(x); b.title = x.nombre;
      b.onclick = () => alElegir(i);
      g.appendChild(b);
    });
    return g;
  };
  // Paleta libre: el cuadro da lo vivo (izquierda a derecha) y lo claro (abajo a arriba); la barra, el color. Se arrastra.
  function selectorColor(actual, alMover) {
    const g = el('div', 'selector', '<div class="campo"><i></i></div><div class="tono"><i></i></div>'), [campo, tono] = g.children, c = new THREE.Color(actual), hsl = c.getHSL({}, THREE.SRGBColorSpace);
    let h = hsl.h, v = hsl.l + hsl.s * Math.min(hsl.l, 1 - hsl.l), s = v ? 2 * (1 - hsl.l / v) : 0;
    const hex = () => { const l = v * (1 - s / 2), m = Math.min(l, 1 - l); return `#${c.setHSL(h, m ? (v - l) / m : 0, l, THREE.SRGBColorSpace).getHexString()}`; };
    const pinta = () => {
      campo.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${h * 360}, 100%, 50%)`;
      Object.assign(campo.firstChild.style, { left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: hex() });
      Object.assign(tono.firstChild.style, { left: `${h * 100}%`, background: `hsl(${h * 360}, 100%, 50%)` });
    };
    const arrastrable = (caja, pon) => {
      const mover = (e) => { const r = caja.getBoundingClientRect(), k = (n) => Math.max(0, Math.min(1, n)); pon(k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height)); pinta(); alMover(hex()); };
      caja.onpointerdown = (e) => { caja.setPointerCapture(e.pointerId); mover(e); caja.onpointermove = mover; };
      caja.onpointerup = caja.onpointercancel = () => { caja.onpointermove = null; };
    };
    arrastrable(campo, (x, y) => { s = x; v = 1 - y; }); arrastrable(tono, (x) => { h = Math.min(x, 0.999); });
    pinta();
    return g;
  }
  const fichas = (lista, esActivo, alElegir, extra) => {
    const g = el('div', 'fichas');
    for (const x of lista) {
      const b = el('button', `ficha${esActivo(x) ? ' activo' : ''}${extra?.(x)?.clase ? ' ' + extra(x).clase : ''}`, `${x.nombre}${extra?.(x)?.nota ? `<small>${extra(x).nota}</small>` : ''}`);
      b.onclick = () => alElegir(x);
      g.appendChild(b);
    }
    return g;
  };
  const grupo = (titulo, ...hijos) => { const g = el('div', 'grupo'); g.appendChild(el('h3', null, titulo)); hijos.forEach((h) => h && g.appendChild(h)); return g; };
  const nombreSel = (t) => el('div', 'nombre-sel', t);

  // Cada estilo recuerda lo último que llevaba, para ir y volver sin perderlo.
  const guardado = {}, estiloDe = (a) => a.estilo || 'clasico';
  function cambiarEstilo(id) {
    guardado[estiloDe(ap)] = ap;
    const b = guardado[id];
    ap = b && (id === 'heroe' || b.sexo === ap.sexo) ? b : id === 'heroe' ? heroePorDefecto() : id === 'protagonista' ? protagonistaPorDefecto(ap.sexo) : aparienciaPorDefecto(ap.sexo);
    encuadre(false); aplicar();
  }
  // Panel del protagonista (las listas están en datos/protagonista.js).
  function pintarProtagonista(pon) {
    const con = (l) => l.map((x, i) => ({ ...x, i })), color = (x) => x.color;
    const lista = (titulo, l, campo) => panel.appendChild(grupo(titulo, fichas(con(l), (x) => x.i === ap[campo], (x) => pon({ [campo]: x.i }))));
    const paleta = (titulo, l, campo, de = color) => panel.appendChild(grupo(titulo, muestras(l, ap[campo], de, (i) => pon({ [campo]: i })), nombreSel(l[ap[campo]].nombre)));
    // Piel y ojos: los colores de la lista y, debajo, la paleta para elegir cualquier otro (pedido del dueño, 22-12).
    const paletaLibre = (titulo, l, campo, libre, de = color) => {
      const m = muestras(l, ap[libre] ? -1 : ap[campo], de, (i) => pon({ [campo]: i, [libre]: '' })), nombre = nombreSel(ap[libre] ? 'Tu color' : l[ap[campo]].nombre);
      panel.appendChild(grupo(titulo, m, nombre, selectorColor(ap[libre] || l[ap[campo]].color, (hex) => { ap = limpiar({ ...ap, [libre]: hex }); m.querySelector('.activo')?.classList.remove('activo'); nombre.textContent = 'Tu color'; aplicarSeguido(); })));
    };
    const irisDe = (x) => `radial-gradient(circle at 50% 50%, #111 0 22%, ${x.color} 24% 62%, #f3ece2 64%)`;
    const ropa = (l) => l.filter((p) => !p.armadura);   // la armadura no se elige: se fabrica en la mesa
    if (ap.estilo === 'heroe') {   // el héroe tiene su cara y su cuerpo; se le cambian colores, peinado y ropa (datos/heroe.js)
      if (pestana === 'cuerpo') paletaLibre('Color de piel', PIELES_P, 'piel', 'pielLibre');
      else if (pestana === 'cara') paletaLibre('Color de ojos', OJOS, 'ojos', 'ojosLibre', irisDe);
      else if (pestana === 'pelo') { lista('Peinado', PEINADOS_H, 'peinado'); paleta('Color de pelo', COLORES_PELO, 'colorPelo'); }
      else if (pestana === 'ropa') {
        const q = ap.piezas, alguna = (...l) => l.some((id) => q[id]);
        panel.appendChild(grupo('Conjunto', fichas(CONJUNTOS_H, (x) => PIEZAS_H.every((p) => q[p.id] === x.piezas.includes(p.id)), (x) => pon({ piezas: vestir(x.piezas) }))));
        panel.appendChild(grupo('Lo que llevas puesto <small>(toca para poner o sacar)</small>', fichas(ropa(PIEZAS_H), (x) => q[x.id], (x) => pon({ piezas: alternarPieza(q, x.id) }))));
        // Solo los colores de lo que lleva puesto.
        if (alguna('tunica', 'pantalon')) paleta(q.tunica ? (q.pantalon ? 'Túnica y pantalón' : 'Túnica') : 'Pantalón', TUNICAS, 'tunica', (x) => (q.tunica ? x.color : x.pantalon));
        if (q.camisa) paleta('Camisa', CAMISAS, 'colorCamisa');
        if (q.chaleco) paleta('Chaleco', CHALECOS, 'colorChaleco');
        if (!q.pantalon) paleta('Bóxer', BOXERS, 'colorBoxer');
        if (q.bufanda) paleta('Bufanda', PANOS, 'pano');
        if (alguna('botas', 'zapatos', 'cinturon', 'arnes', 'guantes', 'chaleco')) paleta('Cuero <small>(calzado, correas, guantes)</small>', CUEROS, 'cuero');
        paleta('Metal <small>(hebillas y, cuando la fabriques, tu armadura)</small>', METALES, 'metal');
      }
      return;
    }
    if (pestana === 'cuerpo') {
      // Al cambiar de cuerpo, si llevaba el peinado de partida pasa al del otro (si eligió uno, se queda con ese).
      panel.appendChild(grupo('Cuerpo', fichas(Object.entries(CUERPOS).map(([id, c]) => ({ id, nombre: c.nombre })), (x) => x.id === ap.sexo,
        (x) => pon({ sexo: x.id, peinado: ap.peinado === protagonistaPorDefecto(ap.sexo).peinado ? protagonistaPorDefecto(x.id).peinado : ap.peinado }))));
      paletaLibre('Color de piel', PIELES_P, 'piel', 'pielLibre');
    } else if (pestana === 'cara') {
      lista('Expresión <small>(en el juego cambia sola al pelear)</small>', EXPRESIONES, 'expresion');
      paletaLibre('Color de ojos', OJOS, 'ojos', 'ojosLibre', irisDe);
      lista('Detalle', DETALLES, 'detalle');
    } else if (pestana === 'pelo') {
      lista('Peinado', PEINADOS_P, 'peinado');
      paleta('Color de pelo <small>(también cejas)</small>', COLORES_PELO, 'colorPelo');
    } else if (pestana === 'ropa') {
      panel.appendChild(grupo('Lo que llevas puesto <small>(toca para poner o sacar)</small>', fichas(ropa(PIEZAS_P), (x) => ap.piezas[x.id], (x) => pon({ piezas: { ...ap.piezas, [x.id]: !ap.piezas[x.id] } }))));
      paleta('Túnica', TUNICAS, 'tunica'); paleta('Bufanda y capa', PANOS, 'pano'); paleta('Cuero <small>(botas y correas)</small>', CUEROS, 'cuero'); paleta('Metal <small>(hebillas y, cuando la fabriques, tu armadura)</small>', METALES, 'metal');
    }
  }

  function pintar() {
    raiz.querySelectorAll('.pestanas button').forEach((b) => b.classList.toggle('activo', b.dataset.p === pestana));
    raiz.querySelectorAll('.poses button').forEach((b) => b.classList.toggle('activo', b.dataset.pose === pose));
    panel.innerHTML = '';
    const pon = (cambio) => { Object.assign(ap, cambio); ap = limpiar(ap); aplicar(); };
    if (pestana === 'cuerpo') {
      const g = fichas([{ id: 'heroe', nombre: 'Héroe', nota: 'El protagonista del juego' }, { id: 'protagonista', nombre: 'Aventurero', nota: 'Hombre o mujer, a tu gusto' }, { id: 'clasico', nombre: 'Clásico', nota: 'Con ropa de campesino' }], (x) => x.id === estiloDe(ap), (x) => { if (x.id !== estiloDe(ap)) cambiarEstilo(x.id); }, (x) => ({ nota: x.nota }));
      g.className = 'estilos'; panel.appendChild(grupo('Estilo', g));
    }
    if (ap.estilo) { pintarProtagonista(pon); if (pestana !== 'armas') return; }
    if (pestana === 'cuerpo') {
      // Al cambiar de cuerpo, las cejas pasan a las de ese cuerpo (se pueden cambiar en Cara).
      panel.appendChild(grupo('Cuerpo', fichas(Object.entries(CUERPOS).map(([id, c]) => ({ id, nombre: c.nombre })), (x) => x.id === ap.sexo, (x) => pon({ sexo: x.id, cejas: x.id === ap.sexo ? ap.cejas : (x.id === 'm' ? 1 : 0) }))));
      panel.appendChild(grupo('Color de piel', muestras(PIELES, ap.piel, (x) => x.muestra, (i) => pon({ piel: i })), nombreSel(PIELES[ap.piel].nombre)));
    } else if (pestana === 'cara') {
      panel.appendChild(grupo('Rostro', fichas(ROSTROS.map((r, i) => ({ ...r, i })), (x) => x.i === ap.rostro, (x) => pon({ rostro: x.i }))));
      panel.appendChild(grupo('Cejas', fichas(CEJAS.map((c, i) => ({ ...c, i })), (x) => x.i === ap.cejas, (x) => pon({ cejas: x.i }))));
      panel.appendChild(grupo('Color de ojos <small>(brillan con su color)</small>', muestras(OJOS, ap.ojos, (x) => `radial-gradient(circle at 50% 50%, #111 0 22%, ${x.color} 24% 62%, #f3ece2 64%)`, (i) => pon({ ojos: i })), nombreSel(OJOS[ap.ojos].nombre)));
      panel.appendChild(grupo('Barba', fichas(BARBAS.map((b, i) => ({ ...b, i })), (x) => x.i === ap.barba, (x) => pon({ barba: x.i }))));
      panel.appendChild(grupo('Piel', muestras(PIELES, ap.piel, (x) => x.muestra, (i) => pon({ piel: i })), nombreSel(PIELES[ap.piel].nombre)));
    } else if (pestana === 'pelo') {
      // En pantalla: primero los de tu cuerpo, después el resto y «Calvo» al final (el número de cada uno no cambia).
      const conPelo = (p) => p.archivo || p.receta;
      const orden = PEINADOS.map((p, i) => ({ ...p, i })).sort((a, b) => (!conPelo(a) - !conPelo(b)) || (!(a.para || '').includes(ap.sexo) - !(b.para || '').includes(ap.sexo)) || a.i - b.i);
      panel.appendChild(grupo('Peinado', fichas(orden, (x) => x.i === ap.peinado, (x) => pon({ peinado: x.i }))));
      panel.appendChild(grupo('Color de pelo <small>(también cejas y barba)</small>', muestras(COLORES_PELO, ap.colorPelo, (x) => x.color, (i) => pon({ colorPelo: i })), nombreSel(COLORES_PELO[ap.colorPelo].nombre)));
    } else if (pestana === 'ropa') {
      for (const r of RANURAS) {
        const opciones = [{ id: null, nombre: 'Nada' }, ...Object.entries(PRENDAS).filter(([, p]) => p.ranura === r.id && !p.armadura).map(([id, p]) => ({ id, ...p }))];
        if (opciones.length < 2) continue;   // solo armadura: se fabrica en la mesa
        panel.appendChild(grupo(r.nombre, fichas(opciones, (x) => (ap.ropa[r.id] || null) === x.id, (x) => { const ropa = { ...ap.ropa }; if (x.id) ropa[r.id] = x.id; else delete ropa[r.id]; pon({ ropa }); },
          (x) => (x.id ? (tiene(x.id) ? { nota: 'La tienes' } : { clase: 'ajena', nota: `Probar · ${ORIGEN_TEXTO[x.origen]}` }) : null))));
      }
      for (const [id, t] of Object.entries(TRAJES)) {
        panel.appendChild(grupo(`Color: ${t.nombre.toLowerCase()}`, fichas(t.variantes.map((n, i) => ({ nombre: n, i })), (x) => x.i === ap.variantes[id], (x) => pon({ variantes: { ...ap.variantes, [id]: x.i } }))));
      }
    } else if (pestana === 'armas') {
      panel.appendChild(grupo('Probar un arma en la mano <small>(las armas se compran o fabrican en el juego)</small>',
        fichas(ARMAS_PROBADOR, (x) => x.id === arma, (x) => { arma = x.id; av.equipar(arma); pose = 'atacar'; animar(); pintar(); })));
      panel.appendChild(grupo('Antorcha', fichas([{ id: 1, nombre: 'Con antorcha' }, { id: 0, nombre: 'Sin antorcha' }], (x) => !!x.id === !!av.tea.visible, (x) => { av.antorcha(!!x.id); pintar(); })));
    }
  }
  raiz.querySelectorAll('.pestanas button').forEach((b) => { b.onclick = () => { pestana = b.dataset.p; encuadre(pestana === 'cara' || pestana === 'pelo'); pintar(); }; });
  raiz.querySelectorAll('.poses button').forEach((b) => { b.onclick = () => { pose = b.dataset.pose; animar(); pintar(); }; });
  const azar = (n) => Math.floor(Math.random() * n);
  $('.azar').onclick = () => {
    if (ap.estilo === 'heroe') { const al = (l) => azar(l.length); ap = limpiar({ ...ap, pielLibre: '', ojosLibre: '', piel: azar(PIELES_P.length - 1), ojos: al(OJOS), colorPelo: al(COLORES_PELO), tunica: al(TUNICAS), pano: al(PANOS), cuero: al(CUEROS), metal: al(METALES), peinado: al(PEINADOS_H), piezas: vestir(CONJUNTOS_H[al(CONJUNTOS_H.slice(0, -1))].piezas), colorCamisa: al(CAMISAS), colorChaleco: al(CHALECOS), colorBoxer: al(BOXERS) }); aplicar(); return; }
    if (ap.estilo) {
      const al = (l) => azar(l.length);
      ap = limpiar({ ...ap, pielLibre: '', ojosLibre: '', sexo: Math.random() < 0.5 ? 'h' : 'm', piel: azar(PIELES_P.length - 1), ojos: al(OJOS), peinado: azar(PEINADOS_P.length - (Math.random() < 0.85 ? 2 : 0)), colorPelo: al(COLORES_PELO), expresion: [0, 5, 5, 3][azar(4)],
        detalle: Math.random() < 0.55 ? 0 : al(DETALLES), tunica: al(TUNICAS), pano: al(PANOS), cuero: al(CUEROS), metal: al(METALES), piezas: Object.fromEntries(PIEZAS_P.map((p) => [p.id, Math.random() < 0.85])) });
      aplicar(); return;
    }
    const sexo = Math.random() < 0.5 ? 'h' : 'm';
    // Peinados para ese cuerpo según `para` (datos/apariencia.js); la mujer a veces sale con uno corto de hombre.
    const peinados = PEINADOS.map((p, i) => ({ p, i })).filter(({ p }) => (p.para || 'hm').includes(sexo) || (sexo === 'm' && Math.random() < 0.15 && p.archivo)).map(({ i }) => i);
    ap = limpiar({ ...ap, sexo, piel: azar(PIELES.length - 1), ojos: azar(OJOS.length - 2), peinado: peinados[azar(peinados.length)], colorPelo: azar(6), barba: sexo === 'h' && Math.random() < 0.4 ? 1 : 0,
      rostro: azar(ROSTROS.length), cejas: Math.random() < 0.8 ? (sexo === 'm' ? 1 : 0) : azar(CEJAS.length), variantes: { campesino: azar(3), explorador: azar(3) } });
    aplicar();
  };
  // Al terminar: lo que se estaba probando y no tienes vuelve a la prenda de partida de esa ranura.
  function final() {
    if (ap.estilo) return codificar(ap);
    const ropa = {};
    for (const r of RANURAS) { const id = ap.ropa[r.id]; if (id && tiene(id)) ropa[r.id] = id; else if (id && ROPA_INICIAL[r.id] && tiene(ROPA_INICIAL[r.id])) ropa[r.id] = ROPA_INICIAL[r.id]; }
    return codificar(limpiar({ ...ap, ropa }));
  }
  $('.listo').onclick = () => { const c = final(); cerrar(); cb.alListo?.(c); };
  $('.cancelar').onclick = () => { cerrar(); cb.alCancelar?.(); };

  // ---------- bucle (solo mientras está abierto) ----------
  const reloj = new THREE.Timer();
  function cuadro() {
    reloj.update();
    const dt = Math.min(0.05, reloj.getDelta());
    if (tAtaque > 0 && (tAtaque -= dt) <= 0) { if (pose === 'atacar') animar(); }
    av.actualizar(dt);
    cam.dist += (cam.meta.dist - cam.dist) * Math.min(1, dt * 6);
    cam.alto += (cam.meta.alto - cam.alto) * Math.min(1, dt * 6);
    if (!arrastre && !congelado) cam.giro += dt * 0.12;
    camara.position.set(Math.sin(cam.giro) * cam.dist, cam.alto + 0.12, Math.cos(cam.giro) * cam.dist);
    camara.lookAt(0, cam.alto, 0);
    renderer.render(escena, camara);
  }

  async function abrir(codigo, callbacks = {}) {
    cb = callbacks; ap = decodificar(codigo); arma = 'punos'; pose = 'quieto'; pestana = 'cuerpo';
    raiz.classList.remove('oculto'); abierto = true;
    tam(); encuadre(false);
    av.equipar('punos'); av.antorcha(false);
    aplicar(); animar();
    renderer.setAnimationLoop(cuadro);
    await cambiando;
  }
  function cerrar() { raiz.classList.add('oculto'); abierto = false; renderer.setAnimationLoop(null); }

  return {
    abrir, cerrar, raiz,
    get abierto() { return abierto; },
    get avatar() { return av; }, camara: (giro, dist, alto) => { cam.giro = giro; cam.meta = { dist, alto }; cam.dist = dist; cam.alto = alto; },
    get apariencia() { return ap; },
    elegir: (cambio) => { if (typeof cambio === 'string') ap = decodificar(cambio); else Object.assign(ap, cambio); ap = limpiar(ap); aplicar(); return cambiando; },   // para pruebas (cambios o un código)
    pestana: (p) => { pestana = p; encuadre(p === 'cara' || p === 'pelo'); pintar(); },
    pose: (p, a) => { if (a) { arma = a; av.equipar(a); } pose = p; animar(); pintar(); },
    listo: () => $('.listo').click(),
    esperar: () => cambiando,
    congelar: (si) => { congelado = si; },
  };
}
