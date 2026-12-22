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
  colores: { roca: '#6a5f78', rocaOscura: '#342f58', suelo: '#73664a', niebla: '#14142e', ambiente: '#8f8cc4' },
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
  // Donde la cueva se abre hacia la gran caverna (pedido 22-12). Es solo vista: no cambia por dónde se camina.
  // ventanas: [desde, hasta] en metros de recorrido; ahí falta la pared derecha y medio techo.
  // pilares: rocas que suben desde el fondo (x, z del mundo; y = alto de su meseta, el suelo de la cueva es 0) y lo que
  // llevan encima. puentes: de un pilar a otro (por su número de orden). cascadas: angulo = dónde caen en la pared del
  // fondo (0 = derecha, 1,57 = al fondo del todo), desde y hasta = alturas.
  caverna: {
    semilla: 2212,
    ventanas: [[0.2, 32], [77, 86.5]],
    abierto: { niebla: '#4c68c4', densidad: 0.0085, ambiente: 1.3 },
    cerrado: { niebla: '#14142e', densidad: 0.034, ambiente: 1 },
    centro: { x: 10, z: -48 }, radio: { x: 95, z: 105 }, techo: 48, fondo: -42,
    colores: {
      roca: '#6b5a92', rocaAzul: '#3f5c9c', musgo: '#6f7a3a', musgoClaro: '#b0a848', piedra: '#7d7a9a',
      madera: '#7a5236', maderaOscura: '#4a3226', cuerda: '#a08a5c', tela: '#d99a4a', telaRoja: '#b3262c', oro: '#f0c060',
      hoja: '#7c8a3c', enredadera: '#d8a838', hongoVioleta: '#6a2cc8', hongoMagenta: '#b42a9c', hongoAzul: '#3560d8',
      cristalCian: '#5ad8ff', cristalRosa: '#d07aff', agua: '#2f9df5', espuma: '#c8f0ff', lago: '#3a78d8', bruma: '#7ea8ff',
    },
    luz: { arriba: [0.7, 0.74, 1.15], abajo: [0.48, 0.4, 0.9], clave: [0.4, 0.48, 0.7], dir: [-0.45, 0.75, 0.5] },
    pilares: [
      { x: 18, z: -14, r: 4, y: -6, hongos: [{ x: 0.5, z: 0, alto: 9.5, r: 4.4, tono: 'violeta' }, { x: -2.2, z: 1.4, alto: 4.6, r: 2.1, tono: 'magenta' }] },
      { x: 21, z: -34, r: 5, y: -4, hongos: [{ x: 1.4, z: -1.5, alto: 13, r: 5.8, tono: 'magenta' }, { x: -2.6, z: 1, alto: 6, r: 2.6, tono: 'violeta' }], cristales: 3 },
      { x: 42, z: -42, r: 7, y: -5, hongos: [{ x: 4, z: 2, alto: 8, r: 3.4, tono: 'violeta' }], toldo: { x: -1.5, z: 1, giro: 0.6 }, arbustos: 3 },
      { x: 56, z: -66, r: 7.5, y: 0, torre: { x: 1.5, z: -1, r: 3.2, alto: 15 }, hongos: [{ x: -4, z: 3, alto: 7, r: 3, tono: 'azul' }], arbustos: 3 },
      { x: 40, z: -10, r: 6, y: -10, hongos: [{ x: 0, z: 0, alto: 16, r: 7, tono: 'violeta' }, { x: 3.6, z: 2, alto: 8, r: 3.2, tono: 'magenta' }] },
      { x: 64, z: -28, r: 7.5, y: -3, torre: { x: 2, z: 0, r: 2.6, alto: 11 }, toldo: { x: -3, z: 2, giro: 1, tela: 'telaRoja' }, arbustos: 2 },
      { x: 35, z: -72, r: 6, y: -2, tarima: { x: 0, z: 4, w: 7, d: 4, giro: 0.3 }, hongos: [{ x: -1.5, z: -2, alto: 9, r: 4, tono: 'magenta' }] },
      { x: 82, z: -50, r: 9, y: 5, torre: { x: 1, z: 0, r: 4, alto: 20 }, hongos: [{ x: -5, z: 4, alto: 8, r: 3.6, tono: 'violeta' }], arbustos: 3 },
      { x: 30, z: -54, r: 3.6, y: -8, hongos: [{ x: 0, z: 0, alto: 7, r: 3.4, tono: 'azul' }], cristales: 3 },
      { x: 24, z: -88, r: 5, y: -5, hongos: [{ x: 0, z: 1, alto: 12, r: 5, tono: 'violeta' }], cristales: 3 },
    ],
    puentes: [{ de: 1, a: 2, comba: 2 }, { de: 2, a: 3, comba: 2.4 }, { de: 6, a: 3, comba: 1.8 }, { de: 2, a: 5, comba: 2.6 }, { de: 5, a: 7, comba: 2.4 }],
    acueductos: [{ a: [18, -108], b: [94, -74], y: 13, arcos: 8, alto: 11 }],
    cascadas: [
      { angulo: 1.02, ancho: 11, desde: 38, hasta: -38 }, { angulo: 1.22, ancho: 5, desde: 30, hasta: -38 },
      { angulo: 0.62, ancho: 14, desde: 44, hasta: -38 }, { angulo: 0.42, ancho: 5, desde: 26, hasta: -38 },
      { angulo: 0.08, ancho: 10, desde: 40, hasta: -38 }, { angulo: -0.35, ancho: 8, desde: 36, hasta: -38 },
    ],
    relleno: 16, estalactitas: 90, bruma: 70, motas: 420, pasto: 1500,
    estandartes: [{ s: 9.5 }, { s: 21 }, { s: 82 }],
    luzAntorcha: { color: '#ff9a48', fuerza: 20, alcance: 11, cuantas: 3 },
  },
};
