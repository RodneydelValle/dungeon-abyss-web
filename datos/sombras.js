// Sombras reales del sol (src/sombras.js). Pedido 13-12: «¿no podemos tener sombras reales?».
// Solo en la isla y en la caldera, que tienen sol. En la cueva la luz es la antorcha (una PointLight): su sombra
// pintaría la escena 6 veces por cuadro, así que ahí sigue la sombra redonda bajo los pies.
export const SOMBRAS = {
  activas: true,
  area: 80,           // metros por lado del cuadrado con sombra; sigue al jugador (más grande = más borrosa)
  adelante: 0.3,      // corre el cuadrado hacia donde mira la cámara (fracción del área): lo de atrás no se ve
  mapa: 2048,         // resolución de la sombra (píxeles por lado)
  sesgo: -0.0005,     // shadow.bias: quita el «acné» (rayas oscuras en las caras que miran al sol)
  sesgoNormal: 0.04,  // shadow.normalBias, en metros
  suavidad: 2,        // shadow.radius: borde más blando
  fuerza: 0.85,       // shadow.intensity: 1 = donde no llega el sol solo alumbra el cielo
  grande: 15,         // radio (m) desde el que una malla (arena, ladera, mar) solo RECIBE sombra: la suya se cortaría en el borde del cuadrado
  cadaSeg: 0.5,       // cada cuánto se revisan las mallas nuevas (personajes, criaturas, botín)
};
