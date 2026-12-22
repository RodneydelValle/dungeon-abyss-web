// El héroe (pedido del dueño, 22-12: lo aprobó por imágenes y pidió cargarlo): es el que sale al entrar.
// Modelo propio (modelos/heroe/heroe.glb, lo arma src/heroe.js) sobre el mismo esqueleto de los demás. Es hombre; quien
// quiera otro cuerpo elige «Aventurero» en el creador (datos/protagonista.js).
// Se le cambian los colores (con las mismas listas del Aventurero), el peinado y la ropa, pieza por pieza. Nada de esto
// da stats. Los nuevos van SIEMPRE al final de cada lista: el número queda en las partidas guardadas.
// Los números de HEROE_BASE son sus colores originales: con ese número la zona queda tal cual se modeló. No agregarle
// campos: de sus 7 depende el código guardado (datos/apariencia.js).
export const HEROE_BASE = { piel: 1, ojos: 0, colorPelo: 1, tunica: 0, pano: 0, cuero: 0, metal: 0 };

// id = el nombre en los materiales del .glb (pelo@peinado-id).
export const PEINADOS_H = [
  { id: 'rebelde', nombre: 'Rebelde' }, { id: 'corto_puntas', nombre: 'Corto de puntas' }, { id: 'hacia_atras', nombre: 'Hacia atrás' }, { id: 'raya_lado', nombre: 'Raya al lado' },
  { id: 'rapado', nombre: 'Rapado' }, { id: 'jopo', nombre: 'Jopo con costados cortos' }, { id: 'cresta', nombre: 'Cresta' }, { id: 'melena', nombre: 'Melena' },
  { id: 'flequillo', nombre: 'Flequillo largo' }, { id: 'medio_recogido', nombre: 'Medio recogido' }, { id: 'cola_guerrero', nombre: 'Cola de guerrero' }, { id: 'rizado', nombre: 'Rizado' },
  { id: 'rastas', nombre: 'Rastas' }, { id: 'trenza', nombre: 'Trenza vikinga' },
];
// Lo que se pone y se saca (un bit cada una en el código). Sin pantalón queda en bóxer.
export const PIEZAS_H = [
  { id: 'pantalon', nombre: 'Pantalón' }, { id: 'tunica', nombre: 'Túnica' }, { id: 'camisa', nombre: 'Camisa' }, { id: 'chaleco', nombre: 'Chaleco' },
  { id: 'peto', nombre: 'Peto de metal' }, { id: 'cinturon', nombre: 'Cinturón' }, { id: 'arnes', nombre: 'Correas' }, { id: 'botas', nombre: 'Botas' },
  { id: 'zapatos', nombre: 'Zapatos' }, { id: 'brazales', nombre: 'Brazales' }, { id: 'guantes', nombre: 'Guantes' }, { id: 'bufanda', nombre: 'Bufanda' },
  { id: 'hombreras', nombre: 'Hombreras' }, { id: 'rodilleras', nombre: 'Rodilleras' },
];
// Las que no van juntas porque ocupan el mismo lugar: al poner una se saca la otra.
const CHOCAN = [['tunica', 'camisa'], ['tunica', 'chaleco'], ['chaleco', 'peto'], ['cinturon', 'peto'], ['arnes', 'peto'], ['botas', 'zapatos']];
// Las correas cuelgan del cinturón: se ponen y se sacan con él.
const SUJETA = { arnes: 'cinturon' };
const choca = (a, b) => CHOCAN.some((c) => c.includes(a) && c.includes(b) && a !== b);
const AVENTURERO = ['pantalon', 'tunica', 'cinturon', 'arnes', 'botas', 'brazales', 'guantes', 'hombreras', 'rodilleras'];
// Los conjuntos que el dueño aprobó por imágenes (22-12).
export const CONJUNTOS_H = [
  { nombre: 'Aventurero', piezas: [...AVENTURERO, 'bufanda'] },
  { nombre: 'Aventurero sin bufanda', piezas: AVENTURERO },
  { nombre: 'Viajero', piezas: ['pantalon', 'camisa', 'cinturon', 'zapatos'] },
  { nombre: 'Explorador', piezas: ['pantalon', 'camisa', 'chaleco', 'cinturon', 'botas', 'brazales'] },
  { nombre: 'Guardián', piezas: ['pantalon', 'tunica', 'peto', 'hombreras', 'botas', 'brazales', 'guantes', 'rodilleras'] },
  { nombre: 'Luchador', piezas: ['pantalon', 'cinturon', 'botas', 'brazales'] },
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
// Lo que falte queda como en el Aventurero; si vienen dos que no van juntas, queda la primera.
export function limpiarPiezas(piezas) {
  const b = vestir(CONJUNTOS_H[0].piezas), puestas = [];
  for (const { id } of PIEZAS_H) { b[id] = !!(piezas?.[id] ?? b[id]) && !puestas.some((q) => choca(q, id)); if (b[id]) puestas.push(id); }
  for (const [id, de] of Object.entries(SUJETA)) if (!b[de]) b[id] = false;
  return b;
}
export function heroePorDefecto() { return { estilo: 'heroe', sexo: 'h', ...HEROE_BASE, peinado: 0, piezas: vestir(CONJUNTOS_H[0].piezas) }; }
