// Qué pasa al desmayarte (regla del dueño, ver CLAUDE.md): la mochila, las armas y las monedas quedan en una
// bolsa donde caíste. Las herramientas de Tobías, el nivel y los stats se quedan contigo.
// La bolsa es solo tuya (los demás no la ven), se guarda con la partida y se recoge con E.
export const MUERTE = {
  recoger: 1.9,        // metros desde los que se recoge con E
  maxBolsas: 10,       // si hay más, la más vieja se vacía dentro de la nueva (no se pierde nada)
  luz: '#ffc95a',      // color de la columna de luz que la marca
  altoLuz: 9,          // alto de la columna: no la tapa la niebla de la cueva, así que se ve de lejos
  altoSaco: 0.55,      // alto del saco, en metros
};

// Daño por caída (pedido del 13-12; los números son un SUPUESTO para ajustar, propuesto en PISO2_CALDERA.md).
// Se mide desde donde empezó la caída (o el resbalón) hasta donde aterrizas. No lo frenan la guardia, la esquiva
// ni la Resistencia. Hoy solo se cae en el piso 2: desde el saliente sin cuerda son 12 m (= 24 de daño).
export const CAIDA = {
  segura: 4,       // metros que se caen sin daño
  porMetro: 3,     // vida que se pierde por cada metro sobre `segura`
};

// Fuego (pedido del 13-12: «si salto a una fogata o suelo incendiado debe hacer daño»). Quema meterse en las llamas;
// de pie al lado no (la fogata choca y te deja afuera), así que se llega saltando o cayendo adentro. Cada lugar da su
// lista de llamas ({ x, z, r, alto }: hoy solo la fogata de la isla, src/isla.js → fuegos); un suelo incendiado que
// se agregue después entra en esa misma lista. Como la caída, no lo frenan la guardia, la esquiva ni la Resistencia.
export const FUEGO = {
  daño: 2,         // vida por quemada (la primera, apenas entras a las llamas)
  cada: 0.5,       // segundos entre quemadas si sigues adentro
  empuje: 6,       // m/s hacia afuera de las llamas en cada quemada (te saca unos 0,75 m)
  sinDescanso: 3,  // segundos sin curarte junto a la fogata después de quemarte
};
