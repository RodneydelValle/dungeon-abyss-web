// Apariencia del personaje: cuerpo, piel, ojos, pelo y ropa. No hay clases: nada de esto cambia los stats.
// Modelos de Quaternius (CC0): Universal Base Characters + Modular Character Outfits Fantasy (versión gratis).
// Para agregar un color o una prenda basta una línea aquí; el código lee estas listas.
// Hay tres estilos: el HÉROE (22-12, el que sale al entrar; datos/heroe.js), el AVENTURERO ('protagonista' en el código;
// sus listas están en datos/protagonista.js) y el clásico (códigos «q…», el de la gente del campamento). Todos usan el
// mismo esqueleto y las mismas animaciones.
import { PIELES_P, TUNICAS, PANOS, CUEROS, METALES, PEINADOS_P, EXPRESIONES, DETALLES, PIEZAS_P, protagonistaPorDefecto } from './protagonista.js';
import { HEROE_BASE, ROPA_BASE, LIBRES, PEINADOS_H, PIEZAS_H, CAMISAS, CHALECOS, BOXERS, heroePorDefecto, limpiarPiezas, conArmaduraH } from './heroe.js';
import { armaduraPorId } from './armaduras.js';

export const CUERPOS = {
  h: { nombre: 'Hombre', archivo: 'cuerpo_hombre' },
  m: { nombre: 'Mujer', archivo: 'cuerpo_mujer' },
};

// Tonos de piel: la textura clara (u oscura) multiplicada por este tinte (r, g, b; puede pasar de 1 para aclarar).
export const PIELES = [
  { nombre: 'Muy clara', tex: 'clara', tinte: [1.12, 1.06, 1.04], muestra: '#f7dccb' },
  { nombre: 'Clara', tex: 'clara', tinte: [1.0, 0.94, 0.9], muestra: '#e9c3a6' },
  { nombre: 'Trigueña', tex: 'clara', tinte: [0.9, 0.78, 0.66], muestra: '#d0a07a' },
  { nombre: 'Morena clara', tex: 'clara', tinte: [0.78, 0.62, 0.5], muestra: '#b4825c' },
  { nombre: 'Morena', tex: 'oscura', tinte: [1.1, 1.0, 0.94], muestra: '#966545' },
  { nombre: 'Oscura', tex: 'oscura', tinte: [0.85, 0.76, 0.72], muestra: '#6e4a34' },
  { nombre: 'Muy oscura', tex: 'oscura', tinte: [0.62, 0.55, 0.52], muestra: '#4c3324' },
  { nombre: 'Ceniza', tex: 'clara', tinte: [0.78, 0.86, 0.86], muestra: '#b3b9b3' },
];

// Color del iris (se repinta solo el iris de la textura del ojo). El iris además brilla con su color (BRILLO_OJOS:
// 0 = nada, 1 = su color tal cual aunque esté a oscuras, más de 1 = resplandece), así se nota de lejos y en la cueva.
export const BRILLO_OJOS = 1.6;
export const OJOS = [
  { nombre: 'Café', color: '#8a5428' },   // más claro: el de antes se confundía con el negro
  { nombre: 'Miel', color: '#a8862e' },   // con brillo: más amarilla que el ámbar (antes salían iguales)
  { nombre: 'Verde', color: '#4f9e3e' },
  { nombre: 'Azul', color: '#3f74c4' },
  { nombre: 'Gris', color: '#97999b' },
  { nombre: 'Negro', color: '#241812' },
  { nombre: 'Ámbar', color: '#e8901a' },
  { nombre: 'Violeta', color: '#a24fd2' },   // más rojizo: con el brillo, el violeta de antes se veía azul
];

// Peinados (archivo null y sin receta = sin pelo). Los nuevos van SIEMPRE al final: el número de cada uno queda en las
// partidas guardadas y en los códigos de la gente del campamento. para: a quién le sale con «Al azar» (todos se pueden
// elegir: no hay clases). receta = peinado armado con piezas de los del pack (src/cabeza.js explica las operaciones).
// Moño del pack: los mechones de hair_buns que caen enteros en la esfera MONO_DER (14 piezas, medidas el 13-12), en
// metros del espacio de la cabeza (y arriba, z hacia la nariz).
const CENTRO_MONO = [0.105, 0.16, -0.077];
const MONO_DER = { centro: [0.12, 0.16, -0.078], radio: 0.07 };
const MONO_IZQ = { centro: [-0.12, 0.16, -0.078], radio: 0.07 };
// El moño derecho llevado a otro lugar: girado para que su lado de adentro mire a la cabeza y movido al punto `a`.
const mono = (a, inclina = 0.4) => ({ archivo: 'hair_buns', ops: [{ piezas: MONO_DER }, { girar: [inclina, Math.PI / 2, 0], centro: CENTRO_MONO }, { mover: [a[0] - CENTRO_MONO[0], a[1] - CENTRO_MONO[1], a[2] - CENTRO_MONO[2]] }] });
// Lo mismo, pero achicado a k (moñitos) y girado en y (giroY) para ponerlo a cualquier lado de la cabeza.
const monito = (a, k = 1, inclina = 0.4, giroY = Math.PI / 2) => ({ archivo: 'hair_buns', ops: [{ piezas: MONO_DER }, { escalar: [k, k, k], centro: CENTRO_MONO }, { girar: [inclina, giroY, 0], centro: CENTRO_MONO }, { mover: [a[0] - CENTRO_MONO[0], a[1] - CENTRO_MONO[1], a[2] - CENTRO_MONO[2]] }] });
// Coleta: la cortina de atrás de hair_long recogida en una mecha angosta (ancho, largo) que cuelga desde arriba = [y, z].
// Su borde de arriba queda tapado por la base y por el moñito que la amarra.
const cola = (arriba, ancho = 0.32, largo = 1) => ({ archivo: 'hair_long', ops: [
  { solo: { z: [-0.2, -0.05], y: [-0.08, 0.1] } },
  { escalar: [ancho, largo, 0.75], centro: [0, 0.1, -0.12] },
  { mover: [0, arriba[0] - 0.1, arriba[1] + 0.12] },
] });
// Base corta para peinados recogidos: el rapado suave, un poco más grande hacia atrás. En la mujer el cráneo queda
// ~1 cm más atrás que el pelo del pack y asomaba la piel en la nuca (también pasa con «Rapado suave» y «Moño alto»).
const BASE_CORTA = { archivo: 'hair_buzzedfemale', ops: [{ escalar: [1.03, 1.02, 1.07], centro: [0, 0.1, 0.09] }] };
const JOPO = { levantar: { k: 0.012, caja: { y: [0.16, 0.3], z: [0, 0.2] } }, centro: [0, 0.1, -0.03] };   // el pelo de arriba y adelante, hacia arriba
export const PEINADOS = [
  { nombre: 'Corto con raya', archivo: 'hair_simpleparted', para: 'h' },
  { nombre: 'Rapado', archivo: 'hair_buzzed', para: 'h' },
  { nombre: 'Rapado suave', para: 'hm', receta: { partes: [BASE_CORTA] } },   // el del pack dejaba ver la nuca en la mujer
  { nombre: 'Largo', archivo: 'hair_long', para: 'm' },
  { nombre: 'Dos moños', archivo: 'hair_buns', para: 'm' },
  { nombre: 'Calvo', archivo: null, para: 'h' },
  // ---- 13-12: armados con piezas del pack ----
  { nombre: 'Melena corta', para: 'm', receta: { partes: [{ archivo: 'hair_long', ops: [{ acortar: { y: 0.062, k: 0.3 } }] }] } },
  { nombre: 'Moño alto', para: 'm', receta: { partes: [BASE_CORTA, mono([0, 0.205, -0.085])] } },
  { nombre: 'Dos moños bajos', para: 'm', receta: { partes: [
    BASE_CORTA,
    { archivo: 'hair_buns', ops: [{ piezas: MONO_DER }, { mover: [-0.03, -0.085, -0.03] }] },
    { archivo: 'hair_buns', ops: [{ piezas: MONO_IZQ }, { mover: [0.03, -0.085, -0.03] }] },
  ] } },
  { nombre: 'Largo con moño', para: 'm', receta: { partes: [{ archivo: 'hair_long' }, mono([0, 0.212, -0.075], 0.7)] } },
  { nombre: 'Raya al otro lado', para: 'h', receta: { partes: [{ archivo: 'hair_simpleparted', ops: [{ espejar: true }] }] } },
  { nombre: 'Moño de guerrero', para: 'h', receta: { partes: [{ archivo: 'hair_buzzed' }, mono([0, 0.19, -0.1], 0.2)] } },
  // (Una cresta sacada del corto con raya se veía rota: esa pieza tiene caras por dentro que quedan negras al cortarla.)
  { nombre: 'Corto con moño', para: 'h', receta: { partes: [{ archivo: 'hair_simpleparted' }, mono([0, 0.135, -0.112], -0.5)] } },
  { nombre: 'Melena al hombro', para: 'hm', receta: { partes: [{ archivo: 'hair_long', ops: [{ acortar: { y: 0.03, k: 0.6 } }] }] } },
  // ---- 13-12 (pedido «más peinados de distintos géneros»): coletas, moñitos, jopo y corte taza ----
  { nombre: 'Coleta alta', para: 'm', receta: { partes: [BASE_CORTA, cola([0.19, -0.12], 0.38, 1.15), monito([0, 0.19, -0.11], 0.55, 0.9)] } },
  { nombre: 'Coleta baja', para: 'hm', receta: { partes: [BASE_CORTA, cola([0.08, -0.124], 0.32, 1.05), monito([0, 0.085, -0.116], 0.45, -0.2)] } },
  { nombre: 'Corona de moñitos', para: 'm', receta: { partes: [BASE_CORTA,
    monito([0.055, 0.2, 0], 0.5, 0.2), monito([-0.055, 0.2, 0], 0.5, 0.2, -Math.PI / 2),
    monito([0.05, 0.19, -0.075], 0.5, 0.6), monito([-0.05, 0.19, -0.075], 0.5, 0.6, -Math.PI / 2)] } },
  { nombre: 'Largo con dos moñitos', para: 'm', receta: { partes: [{ archivo: 'hair_long' }, monito([0.06, 0.215, -0.035], 0.6, 0.1), monito([-0.06, 0.215, -0.035], 0.6, 0.1, -Math.PI / 2)] } },
  { nombre: 'Jopo', para: 'h', receta: { partes: [{ archivo: 'hair_simpleparted', ops: [JOPO] }] } },
  { nombre: 'Jopo con colita', para: 'h', receta: { partes: [{ archivo: 'hair_simpleparted', ops: [JOPO] }, cola([0.085, -0.112], 0.24, 0.85), monito([0, 0.088, -0.108], 0.4, -0.2)] } },
  { nombre: 'Melena con coleta', para: 'h', receta: { partes: [{ archivo: 'hair_long', ops: [{ acortar: { y: 0.075, k: 0.25 } }] }, cola([0.1, -0.125], 0.28, 1)] } },
  // Corte taza: el rapado suave inflado sobre el rapado (que tapa la cabeza por dentro).
  { nombre: 'Corte taza', para: 'hm', receta: { partes: [{ archivo: 'hair_buzzed' }, { archivo: 'hair_buzzedfemale', ops: [{ escalar: [1.18, 1.14, 1.15], centro: [0, 0.1, -0.005] }, { mover: [0, 0.004, 0] }] }] } },
];

export const COLORES_PELO = [
  { nombre: 'Negro', color: '#2a2220' },
  { nombre: 'Castaño oscuro', color: '#4e3424' },
  { nombre: 'Castaño', color: '#7a5234' },
  { nombre: 'Rubio', color: '#e0bd78' },
  { nombre: 'Pelirrojo', color: '#b4552a' },
  { nombre: 'Canoso', color: '#c9c4bc' },
  { nombre: 'Azul marino', color: '#34507e' },
  { nombre: 'Verde musgo', color: '#5d7a3a' },
];

// Cejas: el cuerpo trae las suyas, pero se pueden cambiar (la mujer trae las finas y el hombre las gruesas).
// `de` = el cuerpo para el que están hechas: en el otro se corren 9 mm (la cara de la mujer queda más arriba y más
// atrás en el espacio de la cabeza); sin eso, las finas se hundían en la frente del hombre.
export const CEJAS = [
  { nombre: 'Gruesas', archivo: 'eyebrows_regular', de: 'h' },
  { nombre: 'Finas', archivo: 'eyebrows_female', de: 'm' },
];
export const DESFASE_CARA_MUJER = [0, 0.009, -0.009];
// Las cejas tal como van en un cuerpo: las mismas, o corridas si son del otro.
export function cejasPara(i, sexo) {
  const c = CEJAS[i];
  if (!c || c.de === sexo) return c;
  const k = sexo === 'm' ? 1 : -1, [dx, dy, dz] = DESFASE_CARA_MUJER;
  return { nombre: `${c.nombre} (${sexo})`, receta: { partes: [{ archivo: c.archivo, ops: [{ mover: [dx * k, dy * k, dz * k] }] }] } };
}
const cejasDe = (sexo) => (sexo === 'm' ? 1 : 0);

// Rostros: la cara se deforma en código (src/cabeza.js). Cada rasgo va en «unidades» (1 = se nota; negativo = al revés):
// mandibula (ancho), menton (adelante), mentonLargo (hacia abajo), largo (cara más larga), pomulos, mejillas (llenas),
// nariz (tamaño), narizAncha, puente (nariz con caballete), cejas (arco de las cejas que sobresale), labios (gruesos).
// El primero es la cara del modelo tal cual. Los nuevos van al final (el número queda en las partidas).
export const ROSTROS = [
  { nombre: 'Clásico', forma: {} },
  { nombre: 'Mandíbula cuadrada', forma: { mandibula: 1.7, menton: 0.9, cejas: 0.8, mejillas: 0.3 } },
  { nombre: 'Fino', forma: { mandibula: -0.8, mejillas: -0.7, menton: 0.4, mentonLargo: 0.5, nariz: -0.2 } },
  { nombre: 'Redondo', forma: { mejillas: 1.2, mandibula: 0.5, largo: -0.6, nariz: -0.3, menton: -0.4 } },
  { nombre: 'Aguileño', forma: { nariz: 1.3, puente: 1.8, cejas: 1, pomulos: 0.5, mejillas: -0.4 } },
  { nombre: 'Pómulos altos', forma: { pomulos: 1.6, mejillas: -0.8, menton: 0.4, labios: 0.7 } },
  { nombre: 'Nariz chata', forma: { nariz: -0.6, narizAncha: 0.9, labios: 0.8, mejillas: 0.4 } },
  { nombre: 'Rudo', forma: { cejas: 1.8, mandibula: 1.2, menton: 1.3, nariz: 0.4, narizAncha: 0.8, largo: 0.5 } },
];

export const BARBAS = [
  { nombre: 'Sin barba', archivo: null },
  { nombre: 'Barba', archivo: 'hair_beard' },
];

// Trajes: cada archivo trae sus piezas como mallas separadas. Las variantes son las 3 texturas de color del pack.
export const TRAJES = {
  campesino: { nombre: 'Campesino', variantes: ['Café', 'Oliva', 'Azul'] },
  explorador: { nombre: 'Explorador', variantes: ['Verde', 'Negro', 'Arena'] },
};

// Ranuras de ropa, en el orden en que se dibujan en el creador y se codifican.
export const RANURAS = [
  { id: 'torso', nombre: 'Torso' },
  { id: 'brazos', nombre: 'Brazos' },
  { id: 'piernas', nombre: 'Piernas' },
  { id: 'pies', nombre: 'Pies' },
  { id: 'cabeza', nombre: 'Cabeza' },
  { id: 'hombros', nombre: 'Hombros' },
  { id: 'munecas', nombre: 'Muñecas' },
  { id: 'cintura', nombre: 'Cintura' },
  { id: 'rodillas', nombre: 'Rodillas' },
];

// Prendas. pieza = final del nombre de la malla en el archivo del traje (Male_Ranger_Head_Hood → head_hood).
// origen: 'inicio' (con lo que llegas a la isla), 'fabricar' (en la mesa, cuando exista la receta) o 'tienda'.
// Las de 'inicio' se pueden poner desde ya; las otras se pueden PROBAR en el creador para ver cómo quedan.
// armadura: true = no sale en el creador; se ve al fabricarla en la mesa (datos/armaduras.js).
// tapaPiel: false = accesorio que va ENCIMA (hombrera, cinturón, muñequera…): no esconde la piel de abajo.
// Solo tapa a medias, así que esconder la piel dejaba hoyos alrededor (hombro abierto, guata que desaparecía).
export const PRENDAS = {
  camisa_remendada:  { nombre: 'Camisa remendada', ranura: 'torso', traje: 'campesino', pieza: 'body', origen: 'inicio' },
  mangas_remendadas: { nombre: 'Mangas remendadas', ranura: 'brazos', traje: 'campesino', pieza: 'arms', origen: 'inicio' },
  pantalon_gastado:  { nombre: 'Pantalón gastado', ranura: 'piernas', traje: 'campesino', pieza: 'legs', origen: 'inicio' },
  zapatos_viejos:    { nombre: 'Zapatos viejos', ranura: 'pies', traje: 'campesino', pieza: 'feet', origen: 'inicio' },
  jubon_cuero:       { nombre: 'Jubón de cuero', ranura: 'torso', traje: 'explorador', pieza: 'body', origen: 'fabricar' },
  mangas_cuero:      { nombre: 'Mangas de cuero', ranura: 'brazos', traje: 'explorador', pieza: 'arms', origen: 'fabricar' },
  calzas_explorador: { nombre: 'Calzas de explorador', ranura: 'piernas', traje: 'explorador', pieza: 'legs', origen: 'fabricar' },
  botas_altas:       { nombre: 'Botas altas', ranura: 'pies', traje: 'explorador', pieza: 'feet_boots', origen: 'fabricar' },
  capucha:           { nombre: 'Capucha', ranura: 'cabeza', traje: 'explorador', pieza: 'head_hood', origen: 'tienda', tapaPiel: false },
  hombreras:         { armadura: true, nombre: 'Hombreras', ranura: 'hombros', traje: 'explorador', pieza: 'acc_pauldron', origen: 'fabricar', tapaPiel: false },
  munequeras:        { armadura: true, nombre: 'Muñequeras', ranura: 'munecas', traje: 'explorador', pieza: 'arms_bracer', origen: 'tienda', tapaPiel: false },
  cinturones:        { nombre: 'Cinturones', ranura: 'cintura', traje: 'explorador', pieza: 'body_belts', origen: 'tienda', tapaPiel: false },
  rodilleras:        { armadura: true, nombre: 'Rodilleras', ranura: 'rodillas', traje: 'explorador', pieza: 'feet_kneepads', origen: 'fabricar', tapaPiel: false },
};
export const ORIGEN_TEXTO = { inicio: 'La tienes', fabricar: 'Se fabricará en la mesa', tienda: 'Tienda de cosméticos (sin stats)' };

// Con lo que llega todo vagabundo a la isla: harapos de campesino.
export const ROPA_INICIAL = { torso: 'camisa_remendada', brazos: 'mangas_remendadas', piernas: 'pantalon_gastado', pies: 'zapatos_viejos' };

export function aparienciaPorDefecto(sexo = 'h') {
  return { sexo, piel: 1, ojos: 0, peinado: sexo === 'm' ? 3 : 0, colorPelo: 2, barba: 0, rostro: 0, cejas: cejasDe(sexo), ropa: { ...ROPA_INICIAL }, variantes: { campesino: 0, explorador: 0 } };
}

// ---- código compacto (va por la red y en el perfil): «q» + un carácter base 36 por campo ----
// q · sexo · piel · ojos · peinado · colorPelo · barba · variante campesino · variante explorador · una por ranura
// · rostro · cejas (13-12: estos dos van al final; un código viejo de 18 caracteres queda con la cara clásica y las
// cejas de su cuerpo).
const LISTA_PRENDAS = Object.keys(PRENDAS);
const c36 = (n) => Math.max(0, Math.min(35, n | 0)).toString(36);
// Protagonista: a · sexo · piel · ojos · peinado · colorPelo · expresión · detalle · túnica · paño · cuero · metal · piezas (2).
// Héroe: h · sexo (siempre h) · piel · ojos · colorPelo · túnica · paño · cuero · metal · peinado · piezas (3) · camisa ·
// chaleco · bóxer. Los de 9 caracteres son de antes de que tuviera peinados y ropa: quedan con el Rebelde y la ropa de
// Aventurero, como se veían. Los de 13 son de antes de que esas tres prendas tuvieran colores: quedan con el original.
// Al final de los dos, solo si eligió un color propio en la paleta libre: piel (5) · ojos (5), '00000' = el de la lista.
// La armadura (campo `armadura`, lista de ids) nunca va en el código: es de la partida, no de la apariencia.
const libres36 = (a) => (Object.keys(LIBRES).some((k) => a[k]) ? Object.keys(LIBRES).map((k) => (a[k] ? parseInt(a[k].slice(1), 16) + 1 : 0).toString(36).padStart(5, '0')).join('') : '');
const libresDe = (s) => (s.length === 10 ? Object.fromEntries(Object.keys(LIBRES).map((k, i) => { const n = parseInt(s.slice(i * 5, i * 5 + 5), 36); return [k, n ? `#${(n - 1).toString(16).padStart(6, '0')}` : '']; })) : {});
const limpiarLibres = (a) => Object.fromEntries(Object.keys(LIBRES).map((k) => [k, /^#[0-9a-f]{6}$/i.test(a[k] || '') ? a[k].toLowerCase() : '']));
export const colorPiel = (a) => a.pielLibre || PIELES_P[a.piel].color, colorOjos = (a) => a.ojosLibre || OJOS[a.ojos].color;   // héroe y Aventurero
const bitsDe = (lista, piezas) => lista.reduce((n, x, i) => n + (piezas[x.id] ? 1 << i : 0), 0);
const piezasDe = (lista, bits) => Object.fromEntries(lista.map((p, i) => [p.id, !!(bits & (1 << i))]));
export function codificar(a) {
  if (a.estilo === 'heroe') { const p = limpiar(a); return 'hh' + Object.keys(HEROE_BASE).map((k) => c36(p[k])).join('') + c36(p.peinado) + bitsDe(PIEZAS_H, p.piezas).toString(36).padStart(3, '0') + Object.keys(ROPA_BASE).map((k) => c36(p[k])).join('') + libres36(p); }
  if (a.estilo === 'protagonista') {
    const p = limpiar(a), bits = bitsDe(PIEZAS_P, p.piezas);
    return 'a' + p.sexo + [p.piel, p.ojos, p.peinado, p.colorPelo, p.expresion, p.detalle, p.tunica, p.pano, p.cuero, p.metal].map(c36).join('') + bits.toString(36).padStart(2, '0') + libres36(p);
  }
  const ropa = RANURAS.map((r) => (a.ropa?.[r.id] ? c36(LISTA_PRENDAS.indexOf(a.ropa[r.id]) + 1) : '0')).join('');
  return 'q' + (a.sexo === 'm' ? 'm' : 'h') + c36(a.piel) + c36(a.ojos) + c36(a.peinado) + c36(a.colorPelo) + c36(a.barba)
    + c36(a.variantes?.campesino ?? 0) + c36(a.variantes?.explorador ?? 0) + ropa + c36(a.rostro ?? 0) + c36(a.cejas ?? cejasDe(a.sexo));
}
// Acepta un código, un objeto o los nombres viejos ('picaro', 'maga'…) de cuando los personajes eran KayKit: esos, y
// quien entra sin haber elegido nada, son el héroe ('maga', la Aventurera).
export function decodificar(x) {
  if (x && typeof x === 'object') return limpiar(x);
  const s = String(x || '');
  if (/^hh[0-9a-z]{7}([0-9a-z]{4}([0-9a-z]{3}([0-9a-z]{10})?)?)?$/.test(s)) {
    const colores = (base, desde) => Object.fromEntries(Object.keys(base).map((k, i) => [k, parseInt(s[desde + i], 36)]));
    return limpiar({ estilo: 'heroe', ...colores(HEROE_BASE, 2), ...(s.length > 9 && { peinado: parseInt(s[9], 36), piezas: piezasDe(PIEZAS_H, parseInt(s.slice(10, 13), 36)) }), ...(s.length > 13 && colores(ROPA_BASE, 13)), ...libresDe(s.slice(16)) });
  }
  if (/^a[hm][0-9a-z]{12}([0-9a-z]{10})?$/.test(s)) {
    const [piel, ojos, peinado, colorPelo, expresion, detalle, tunica, pano, cuero, metal] = [...s.slice(2, 12)].map((c) => parseInt(c, 36)), bits = parseInt(s.slice(12, 14), 36);
    return limpiar({ estilo: 'protagonista', sexo: s[1], piel, ojos, peinado, colorPelo, expresion, detalle, tunica, pano, cuero, metal, piezas: piezasDe(PIEZAS_P, bits), ...libresDe(s.slice(14)) });
  }
  if (!s.startsWith('q') || s.length < 9) return s === 'maga' ? protagonistaPorDefecto('m') : heroePorDefecto();
  const n = (i) => parseInt(s[i] || '0', 36) || 0;
  const a = { sexo: s[1] === 'm' ? 'm' : 'h', piel: n(2), ojos: n(3), peinado: n(4), colorPelo: n(5), barba: n(6), variantes: { campesino: n(7), explorador: n(8) }, ropa: {} };
  RANURAS.forEach((r, i) => { const k = n(9 + i); if (k > 0 && LISTA_PRENDAS[k - 1]) a.ropa[r.id] = LISTA_PRENDAS[k - 1]; });
  const fin = 9 + RANURAS.length;
  a.rostro = n(fin);
  if (s.length > fin + 1) a.cejas = n(fin + 1);
  return limpiar(a);
}
const entre = (v, n) => Math.max(0, Math.min(n - 1, v | 0));
const LISTAS_HEROE = { piel: PIELES_P, ojos: OJOS, colorPelo: COLORES_PELO, tunica: TUNICAS, pano: PANOS, cuero: CUEROS, metal: METALES, peinado: PEINADOS_H, colorCamisa: CAMISAS, colorChaleco: CHALECOS, colorBoxer: BOXERS };
// La armadura fabricada, puesta sobre lo que lleva: lo usa quien dibuja el personaje (src/personaje_modular.js).
const ARMADURA_CLASICA = { hombreras: ['hombros', 'hombreras'], brazales: ['munecas', 'munequeras'], rodilleras: ['rodillas', 'rodilleras'], peto: ['torso', 'jubon_cuero'] };
export function conArmadura(a) {
  const puesta = a.armadura || [];
  if (!puesta.length) return a;
  if (a.estilo === 'heroe') return { ...a, piezas: conArmaduraH(a.piezas, puesta) };
  if (a.estilo === 'protagonista') return { ...a, piezas: { ...a.piezas, ...Object.fromEntries(PIEZAS_P.filter((p) => puesta.includes(p.id)).map((p) => [p.id, true])) } };   // no tiene peto propio
  return { ...a, ropa: { ...a.ropa, ...Object.fromEntries(puesta.map((id) => ARMADURA_CLASICA[id]).filter(Boolean)) } };
}
export function limpiar(a) { return { ...limpiarAspecto(a), armadura: [].concat(a.armadura ?? []).filter(armaduraPorId) }; }
function limpiarAspecto(a) {
  if (a.estilo === 'heroe') { const d = heroePorDefecto(); return { ...d, ...Object.fromEntries(Object.entries(LISTAS_HEROE).map(([k, l]) => [k, entre(a[k] ?? d[k], l.length)])), piezas: limpiarPiezas(a.piezas), ...limpiarLibres(a) }; }
  if (a.estilo === 'protagonista') {
    const d = protagonistaPorDefecto(a.sexo === 'm' ? 'm' : 'h'), b = { ...d };
    for (const [k, l] of [['piel', PIELES_P], ['ojos', OJOS], ['peinado', PEINADOS_P], ['colorPelo', COLORES_PELO], ['expresion', EXPRESIONES], ['detalle', DETALLES], ['tunica', TUNICAS], ['pano', PANOS], ['cuero', CUEROS], ['metal', METALES]]) b[k] = entre(a[k] ?? d[k], l.length);
    b.piezas = Object.fromEntries(PIEZAS_P.map((p) => [p.id, !p.armadura && (a.piezas?.[p.id] ?? true)]));
    Object.assign(b, limpiarLibres(a));
    return b;
  }
  const b = { ...aparienciaPorDefecto(a.sexo === 'm' ? 'm' : 'h'), ...a };
  b.piel = entre(b.piel, PIELES.length); b.ojos = entre(b.ojos, OJOS.length); b.peinado = entre(b.peinado, PEINADOS.length);
  b.colorPelo = entre(b.colorPelo, COLORES_PELO.length); b.barba = entre(b.barba, BARBAS.length);
  b.rostro = entre(b.rostro, ROSTROS.length); b.cejas = entre(a.cejas ?? cejasDe(b.sexo), CEJAS.length);
  b.variantes = { campesino: entre(a.variantes?.campesino ?? 0, 3), explorador: entre(a.variantes?.explorador ?? 0, 3) };
  const ropa = {};
  for (const r of RANURAS) { const p = a.ropa?.[r.id]; if (p && PRENDAS[p]?.ranura === r.id) ropa[r.id] = p; }
  b.ropa = a.ropa ? ropa : { ...ROPA_INICIAL };
  return b;
}
