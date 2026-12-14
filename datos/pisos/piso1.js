// PISO 1 — Cuevas rectas. Cada piso es solo datos: el generador (src/cueva.js) arma la cueva con esto.
// tramos: se recorren en orden hacia adelante. ancho y alto en metros.
//   campamento = zona segura del inicio (con piso.campamento se elige si lleva fogata, mesa o salida a la isla)
//   tunel = pasillo angosto · sala = ensanchamiento · escalera = final con la bajada al piso siguiente
//   pasillos = muros de roca a lo largo dividen el tramo en `pasillos` pasillos paralelos (de `muro` m de grosor) que
//              se separan al entrar y se vuelven a juntar al salir. Se cuentan de izquierda a derecha mirando hacia
//              la escalera: 0 = el de la izquierda.
// criaturas / recursos: en qué tramo aparecen y cuántos; en un tramo de pasillos, `pasillo` dice en cuál (sin él, al
// azar). bandada: true = aparecen juntas (los murciélagos vuelan en grupo).
// reaparicion: cada criatura vuelve a su lugar `segundos` después de morir, si no hay nadie a menos de `lejos` m.
export default {
  id: 1,
  nombre: 'Cuevas rectas',
  nivel: 5,   // las criaturas de este piso dejan de dar experiencia cuando llegas a este nivel
  descripcion: 'Túneles de roca que se abren en tres pasillos. Huele a humedad, a ratas y a murciélago.',
  semilla: 1207,
  colores: { roca: '#5a4c42', rocaOscura: '#2a2420', suelo: '#4e4034', niebla: '#0b0a10', ambiente: '#8a8aa8' },
  tramos: [
    { tipo: 'campamento', largo: 9, ancho: 7, alto: 5 },   // la boca: zona segura, se sale a la playa
    { tipo: 'tunel', largo: 14, ancho: 5, alto: 4.2 },
    { tipo: 'sala', largo: 12, ancho: 16, alto: 7 },          // el cruce: de aquí salen los tres pasillos
    { tipo: 'pasillos', largo: 40, ancho: 20, alto: 6.5, pasillos: 3, muro: 1.8 },
    { tipo: 'sala', largo: 12, ancho: 16, alto: 7.5 },        // donde se vuelven a juntar
    { tipo: 'tunel', largo: 10, ancho: 5, alto: 4.4 },
    { tipo: 'escalera', largo: 10, ancho: 7, alto: 6 },
  ],
  // Los tres pasillos: izquierda (0) mezclado, centro (1) ratas, derecha (2) murciélagos.
  criaturas: [
    { tipo: 'rata', tramo: 1, cantidad: 1 },
    { tipo: 'rata', tramo: 2, cantidad: 1 },
    { tipo: 'rata', tramo: 3, pasillo: 0, cantidad: 2 },
    { tipo: 'murcielago', tramo: 3, pasillo: 0, cantidad: 3, bandada: true },
    { tipo: 'rata', tramo: 3, pasillo: 1, cantidad: 4 },
    { tipo: 'murcielago', tramo: 3, pasillo: 2, cantidad: 4, bandada: true },
    { tipo: 'rata', tramo: 4, cantidad: 2 },
  ],
  campamento: { fogata: false, mesa: false, salida: true },   // la fogata y la mesa están en la isla
  reaparicion: { segundos: 300, lejos: 20 },
  recursos: [
    { tipo: 'raiz', tramo: 0, cantidad: 1 },
    { tipo: 'piedra', tramo: 0, cantidad: 1 },
    { tipo: 'raiz', tramo: 1, cantidad: 2 },
    { tipo: 'piedra', tramo: 2, cantidad: 2 },
    { tipo: 'hongo', tramo: 2, cantidad: 2 },
    { tipo: 'flor', tramo: 2, cantidad: 2 },
    { tipo: 'hongo', tramo: 3, pasillo: 0, cantidad: 2 },
    { tipo: 'flor', tramo: 3, pasillo: 0, cantidad: 1 },
    { tipo: 'raiz', tramo: 3, pasillo: 0, cantidad: 1 },
    { tipo: 'piedra', tramo: 3, pasillo: 1, cantidad: 2 },
    { tipo: 'hongo', tramo: 3, pasillo: 2, cantidad: 2 },
    { tipo: 'raiz', tramo: 3, pasillo: 2, cantidad: 1 },
    { tipo: 'flor', tramo: 3, pasillo: 2, cantidad: 2 },   // el pasillo de los murciélagos tiene más flores
    { tipo: 'hongo', tramo: 4, cantidad: 2 },
    { tipo: 'flor', tramo: 4, cantidad: 2 },
    { tipo: 'piedra', tramo: 4, cantidad: 1 },
    { tipo: 'raiz', tramo: 5, cantidad: 1 },
  ],
  // Cofres y flechas de madera clavadas en la roca (datos/hallazgos.js): se ubican después del decorado, con su propio azar.
  hallazgos: [
    { tipo: 'cofre', tramo: 2, cantidad: 1 },                // en el cruce
    { tipo: 'cofre', tramo: 3, pasillo: 0, cantidad: 1 },    // en el pasillo mezclado
    { tipo: 'cofre', tramo: 4, cantidad: 1 },                // donde se juntan
    { tipo: 'flechas_muro', tramo: 1, cantidad: 1 },
    { tipo: 'flechas_muro', tramo: 3, pasillo: 1, cantidad: 2 },   // el pasillo de las ratas: aquí pelearon otros
    { tipo: 'flechas_muro', tramo: 3, pasillo: 2, cantidad: 1 },
    { tipo: 'flechas_muro', tramo: 5, cantidad: 1 },
  ],
  decorado: {
    estalagmitas: 20, estalactitas: 18, rocas: 12, cristales: 6, calaveras: 4,
  },
  // La escalera lleva al piso 2 «La Caldera» (main.js → viajar('volcan')). El aviso ya no se muestra.
  siguiente: { nombre: 'piso 2 · La Caldera', aviso: 'Abajo se abre La Caldera: la boca de un volcán dormido, con cielo, lagos y bosque.' },
};
