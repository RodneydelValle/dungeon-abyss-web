// El héroe (pedido del dueño, 22-12: lo aprobó por imágenes y pidió cargarlo): es el que sale al entrar.
// Modelo propio (modelos/heroe/heroe.glb, lo arma src/heroe.js) sobre el mismo esqueleto de los demás. Es hombre; quien
// quiera otro cuerpo elige «Aventurero» en el creador (datos/protagonista.js).
// Se le cambian los colores (con las mismas listas del Aventurero), el peinado y la ropa, pieza por pieza. Nada de esto
// da stats. Los nuevos van SIEMPRE al final de cada lista: el número queda en las partidas guardadas.
// Los números de HEROE_BASE son sus colores originales: con ese número la zona queda tal cual se modeló. No agregarle
// campos: de sus 7 depende el código guardado (datos/apariencia.js).
export const HEROE_BASE = { piel: 1, ojos: 0, colorPelo: 1, tunica: 0, pano: 0, cuero: 0, metal: 0 };

// Colores de las prendas que son solo del héroe (22-12, pedido del dueño). El primero de cada lista es el original.
export const CAMISAS = [
  { nombre: 'Lino', color: '#cfc3a6' }, { nombre: 'Blanco', color: '#e8e6e0' }, { nombre: 'Gris', color: '#8b8a90' }, { nombre: 'Celeste', color: '#7f9fbd' },
  { nombre: 'Verde oliva', color: '#7a8450' }, { nombre: 'Terracota', color: '#a85a3c' }, { nombre: 'Mostaza', color: '#c2923a' }, { nombre: 'Negro', color: '#2e2b31' },
];
export const CHALECOS = [
  { nombre: 'Castaño', color: '#7a4a30' }, { nombre: 'Café oscuro', color: '#45302a' }, { nombre: 'Verde bosque', color: '#3c5638' }, { nombre: 'Azul noche', color: '#2f4368' },
  { nombre: 'Vino', color: '#5c2a38' }, { nombre: 'Gris', color: '#66646c' }, { nombre: 'Arena', color: '#a98d60' }, { nombre: 'Negro', color: '#28252b' },
];
export const BOXERS = [
  { nombre: 'Azul', color: '#33456b' }, { nombre: 'Negro', color: '#28252b' }, { nombre: 'Gris', color: '#7c7b82' }, { nombre: 'Rojo', color: '#8e2a30' },
  { nombre: 'Verde', color: '#35603f' }, { nombre: 'Blanco', color: '#dcd8cf' }, { nombre: 'Mostaza', color: '#c2923a' }, { nombre: 'Morado', color: '#5a3f86' },
];
export const ROPA_BASE = { colorCamisa: 0, colorChaleco: 0, colorBoxer: 0 };
// Colores de la paleta libre (creador): '#rrggbb', o '' si usa el de la lista. En el código van al final, 5 letras cada
// uno, y solo si hay alguno: los códigos de antes siguen sirviendo.
export const LIBRES = { pielLibre: '', ojosLibre: '' };

// id = el nombre en los materiales del .glb (pelo@peinado-id).
export const PEINADOS_H = [
  { id: 'rebelde', nombre: 'Rebelde' }, { id: 'corto_puntas', nombre: 'Corto de puntas' }, { id: 'hacia_atras', nombre: 'Hacia atrás' }, { id: 'raya_lado', nombre: 'Raya al lado' },
  { id: 'rapado', nombre: 'Rapado' }, { id: 'jopo', nombre: 'Jopo con costados cortos' }, { id: 'cresta', nombre: 'Cresta' }, { id: 'melena', nombre: 'Melena' },
  { id: 'flequillo', nombre: 'Flequillo largo' }, { id: 'medio_recogido', nombre: 'Medio recogido' }, { id: 'cola_guerrero', nombre: 'Cola de guerrero' }, { id: 'rizado', nombre: 'Rizado' },
  { id: 'rastas', nombre: 'Rastas' }, { id: 'trenza', nombre: 'Trenza vikinga' },
];
// Lo que se pone y se saca (un bit cada una en el código). Sin pantalón queda en bóxer.
// armadura: no se elige en el creador; se fabrica en la mesa (datos/armaduras.js, pedido del dueño 22-12).
export const PIEZAS_H = [
  { id: 'pantalon', nombre: 'Pantalón' }, { id: 'tunica', nombre: 'Túnica' }, { id: 'camisa', nombre: 'Camisa' }, { id: 'chaleco', nombre: 'Chaleco' },
  { id: 'peto', nombre: 'Peto de metal', armadura: true }, { id: 'cinturon', nombre: 'Cinturón' }, { id: 'arnes', nombre: 'Correas' }, { id: 'botas', nombre: 'Botas' },
  { id: 'zapatos', nombre: 'Zapatos' }, { id: 'brazales', nombre: 'Brazales', armadura: true }, { id: 'guantes', nombre: 'Guantes' }, { id: 'bufanda', nombre: 'Bufanda' },
  { id: 'hombreras', nombre: 'Hombreras', armadura: true }, { id: 'rodilleras', nombre: 'Rodilleras', armadura: true },
];
// Las que no van juntas porque ocupan el mismo lugar: al poner una se saca la otra.
const CHOCAN = [['tunica', 'camisa'], ['tunica', 'chaleco'], ['chaleco', 'peto'], ['cinturon', 'peto'], ['arnes', 'peto'], ['botas', 'zapatos']];
// Las correas cuelgan del cinturón: se ponen y se sacan con él.
const SUJETA = { arnes: 'cinturon' };
const choca = (a, b) => CHOCAN.some((c) => c.includes(a) && c.includes(b) && a !== b);
const AVENTURERO = ['pantalon', 'tunica', 'cinturon', 'arnes', 'botas', 'guantes'];
// Los conjuntos que el dueño aprobó por imágenes (22-12), sin su armadura (eran 7: el Guardián era casi pura armadura).
export const CONJUNTOS_H = [
  { nombre: 'Aventurero', piezas: [...AVENTURERO, 'bufanda'] },
  { nombre: 'Aventurero sin bufanda', piezas: AVENTURERO },
  { nombre: 'Viajero', piezas: ['pantalon', 'camisa', 'cinturon', 'zapatos'] },
  { nombre: 'Explorador', piezas: ['pantalon', 'camisa', 'chaleco', 'cinturon', 'botas'] },
  { nombre: 'Luchador', piezas: ['pantalon', 'cinturon', 'botas'] },
  { nombre: 'Solo bóxer', piezas: [] },
];
export const vestir = (lista) => Object.fromEntries(PIEZAS_H.map((p) => [p.id, lista.includes(p.id)]));
// Pone o saca una pieza (y saca las que no van con ella).
export function alternarPieza(piezas, id) {
  const b = { ...piezas, [id]: !piezas[id] }, nuevas = b[id] ? [id, SUJETA[id]].filter(Boolean) : [];
  for (const n of nuevas) b[n] = true;
  for (const p of PIEZAS_H) if (nuevas.some((n) => choca(p.id, n))) b[p.id] = false;
  return limpiarPiezas(b);
}
// Le pone encima la armadura fabricada (y saca lo que no va con ella).
export function conArmaduraH(piezas, armadura) {
  const b = { ...piezas };
  for (const id of armadura) { b[id] = true; for (const p of PIEZAS_H) if (choca(p.id, id)) b[p.id] = false; }
  for (const [id, de] of Object.entries(SUJETA)) if (!b[de]) b[id] = false;
  return b;
}
// Lo que falte queda como en el Aventurero; si vienen dos que no van juntas, queda la primera. Sin armadura: un código
// guardado de antes podía traerla.
export function limpiarPiezas(piezas) {
  const b = vestir(CONJUNTOS_H[0].piezas), puestas = [];
  for (const { id, armadura } of PIEZAS_H) { b[id] = !armadura && !!(piezas?.[id] ?? b[id]) && !puestas.some((q) => choca(q, id)); if (b[id]) puestas.push(id); }
  for (const [id, de] of Object.entries(SUJETA)) if (!b[de]) b[id] = false;
  return b;
}
export function heroePorDefecto() { return { estilo: 'heroe', sexo: 'h', ...HEROE_BASE, peinado: 0, piezas: vestir(CONJUNTOS_H[0].piezas), ...ROPA_BASE, ...LIBRES }; }
