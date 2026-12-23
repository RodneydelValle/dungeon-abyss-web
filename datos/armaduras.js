// Armadura (pedido del dueño, 22-12): el personaje parte solo con ropa y la armadura se fabrica en la mesa durante el
// juego. Cada pieza se ve puesta y frena una parte del daño; se puede sacar y volver a poner en la mesa. No se gasta.
// protege: parte del daño que frena (0,05 = 5 %). Se suman entre ellas y después se aplica el stat Resistencia.
// Los materiales van de menos a más: las dos primeras salen con lo de La Cueva, las hombreras piden cosas de La Caldera y
// el peto, huesos de El Laberinto. Para agregar una pieza: una línea al FINAL (el orden es el del código que va por la red).
export const ARMADURAS = [
  { id: 'brazales', nombre: 'Brazales', ingredientes: { piel: 3, cola: 1 }, protege: 0.03,
    desc: 'Cuero grueso alrededor del antebrazo, amarrado con cola de rata.' },
  { id: 'rodilleras', nombre: 'Rodilleras', ingredientes: { piel: 2, piedra: 2, cola: 1 }, protege: 0.03,
    desc: 'Una placa delante de cada rodilla. Se agradecen cuando las ratas muerden bajo.' },
  { id: 'hombreras', nombre: 'Hombreras', ingredientes: { piel_lobo: 2, colmillo: 2, madera: 1 }, protege: 0.06,
    desc: 'Piel de lobo endurecida sobre los hombros, sujeta con colmillos.' },
  { id: 'peto', nombre: 'Peto', ingredientes: { piel_lobo: 3, hueso: 6, cuerno_almiraj: 1 }, protege: 0.13,
    desc: 'La pieza que más protege: cubre todo el pecho. Reemplaza al chaleco y a las correas.' },
];
export const armaduraPorId = (id) => ARMADURAS.find((a) => a.id === id);
export const proteccionDe = (puestas) => ARMADURAS.reduce((n, a) => n + (puestas.includes(a.id) ? a.protege : 0), 0);
// La lista de piezas en un número (un bit cada una), para mandarla por la red.
export const bitsArmadura = (puestas) => ARMADURAS.reduce((n, a, i) => n + (puestas.includes(a.id) ? 1 << i : 0), 0);
export const armaduraDeBits = (n) => ARMADURAS.filter((a, i) => n & (1 << i)).map((a) => a.id);
