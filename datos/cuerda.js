// Cuerdas (pedido del dueño, 22-12): por la cuerda se baja deslizándose y se sube mano sobre mano, colgando.
export const CUERDA = {
  bajar: 6.5,             // m/s al deslizarse, ya lanzado
  partir: 0.22,           // parte del viaje en que toma velocidad…
  frenar: 0.16,           // …y en que frena antes de llegar abajo
  subir: 2.1,             // m/s al subir (parejo: el tirón de cada mano lo da la animación)
};

// La cuerda con gancho que se fabrica en la mesa y se lanza con G (src/cuerdas.js). Cuelga con física propia.
export const CUERDA_LIBRE = {
  largo: 12,              // metros (del saliente a la terraza de La Caldera hay justo eso)
  tramo: 0.3,             // metros entre un punto y otro de la cuerda
  radio: 0.045,
  alcance: 7,             // hasta dónde busca un borde por donde miras
  sinBorde: 4.5,          // sin borde, el gancho cae a esta distancia y la cuerda queda tendida
  caida: 2.5,             // metros de vacío que tiene que haber bajo el borde
  vuelo: 0.5, abre: 0.45, // segundos que vuela el gancho y que tarda la cuerda en abrirse
  gravedad: 18, freno: 0.3,
  roce: 0.5, rocePeso: 0.01, // cuánto la frena la roca: suelta y con alguien colgando
  peso: 14,               // cuánto la tensa el que cuelga (1 = un tramo de cuerda)
  mano: 1.5,              // altura de las manos sobre los pies
  acelera: 14, frena: 26, // m/s² al deslizarse y al frenar (las velocidades son las de CUERDA)
  balanceo: 8,            // m/s² con A y D
  salto: { fuera: 3.2, sube: 4 },   // m/s al soltarse con Espacio: hacia afuera de la pared y hacia arriba
  mantener: 0.55,         // segundos con E apretada para recogerla
  maximo: 6,              // cuerdas de un mismo compañero que se muestran
};
