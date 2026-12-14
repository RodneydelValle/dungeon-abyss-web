// Tiendas del campamento. Precios en monedas; las monedas salen de venderle núcleos a Tobías.
// Íconos: solo emojis que existen en Windows 10 (los de 2020 en adelante, como la moneda o la roca, salen como un cuadrito).

// Herramientas de Tobías: se compran una vez, duran para siempre y no pesan en la mochila.
export const HERRAMIENTAS = {
  antorcha: { nombre: 'Antorcha', icono: '🔥', precio: 8, desc: 'Alumbra el doble de lejos dentro de la Hondura.' },
  martillo: { nombre: 'Martillo', icono: '🔨', precio: 10, desc: 'Sin martillo no se puede fabricar ni afilar en la mesa.' },
  picota:   { nombre: 'Picota',   icono: '⛏️', precio: 12, desc: 'Para sacar piedra de la roca. Sin ella, la piedra no se suelta.' },
  red:      { nombre: 'Red de caza', icono: '🕸️', precio: 15, desc: 'Atrapa una criatura debilitada (con la mitad de su vida o menos). Pide Arquería 3 (Domar). No se gasta.' },
};

// Armería de Maira. piso = hasta qué piso tiene que haber llegado alguien de tu grupo… por ahora, tú mismo.
// pronto: todavía no existe en el juego (se muestra «llega en el próximo barco»).
// Las armas que sí existen están en datos/recetas.js (ARMAS_TIENDA) con el mismo id.
// municion + cantidad: se compra de a paquetes y va a la mochila (no es un arma).
export const ARMERIA = [
  { id: 'espada_madera', precio: 14, piso: 1 },
  { id: 'arco_corto', icono: '🏹', precio: 20, piso: 1 },
  { id: 'flechas',         nombre: 'Flechas (10)',        icono: '➶',  precio: 4,  piso: 1, municion: 'flecha', cantidad: 10, desc: 'Puntas de piedra para el arco. Una de cada 3 se rompe; las otras quedan en el suelo y se recogen.' },
  { id: 'baston_aprendiz', icono: '🔮', precio: 22, piso: 1 },
  { id: 'escudo_tablas',   nombre: 'Escudo de tablas',    icono: '🛡️', precio: 16, piso: 2, pronto: true, desc: 'Para bloquear mordiscos.' },
  { id: 'espada_hierro',   nombre: 'Espada de hierro',    icono: '🗡️', precio: 45, piso: 3, pronto: true, desc: 'Aguanta seis veces más que la de madera.' },
];

export const PRECIO_AFILAR = 2;   // lo que cobra Maira por afilar un arma
