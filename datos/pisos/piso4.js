// PISO 4 — La Sima (14-12: era el piso 3; el piso 3 pasó a ser El Laberinto, datos/pisos/piso3.js): una cueva enorme y alta, mucho más grande que la del piso 1, que baja en 3 niveles.
// Lo arma src/abismo.js. Todo va en metros, en coordenadas locales: (0, 0) es el centro de la sima y el nivel 1 está
// en y = 0. Los ángulos («theta») se miden como en el piso 2: 0 = sur (+z, por donde se llega), 1,57 = este.
//
// Pedido del usuario (13-12): se llega por la bajada del fondo del volcán. Hay 3 niveles hacia abajo, y para bajar
// hay que buscar la forma: con cuerdas o saltando entre hongos gigantes. Todo brilla (bioluminiscente).
// «Estilo made in abyss» se toma solo como estructura: un abismo vertical en capas. Nada del manga.
//
// La forma: el nivel 1 es un anillo junto a la pared; un acantilado baja al nivel 2 (otro anillo, más adentro), y
// otro acantilado baja al nivel 3, el fondo, con una poza que brilla. El techo es una bóveda a ~80 m del nivel 1.
// Los hongos gigantes son plataformas: se puede estar parado en su sombrero. Las rutas de hongos solo sirven para
// BAJAR (cada salto baja más de lo que se sube saltando): para volver arriba están las cuerdas.
export default {
  id: 4,
  nombre: 'La Sima',
  nivel: 15,   // SUPUESTO, como el 10 del piso 2: ajustar cuando haya criaturas
  descripcion: 'Una cueva inmensa que baja en tres niveles. Todo brilla: hongos, musgo, hilos del techo.',
  semilla: 3317,

  colores: {
    roca: '#3a4252', rocaClara: '#525c70', rocaHonda: '#283040', tierra: '#34343f', musgo: '#21393c',
    liquen: '#2a2340', agua: '#0f3550', madera: '#4a3a2a', cuerda: '#b89a66',
  },
  // Brillos (se suman como luz propia; con valores bajos para que no se lave todo).
  brillos: {
    musgo: '#1ec8b0', veta: '#6f54ff', orilla: '#3fd8ff', lecho: '#2a8cff',
    hongoA: '#38dfff', hongoB: '#b06cff', hongoC: '#5cffb0', agua: '#1fa8ff', techo: '#a8ecff',
    espora: '#a6f4ff', luciernaga: '#d8ff6a',
  },
  ambiente: { niebla: '#08111c', densidad: 0.0052, exposicion: 1.3, fondo: '#03060a' },

  // SUPUESTO del salto (el juego todavía no salta; lo hará jugador.js con Espacio): con gravedad 22, un salto de
  // 1,2 m dura ~0,66 s en el plano (≈3,2 m corriendo, 1,6 caminando; desde el 22-12 el salto llega más lejos, ~5 y 2,5 m: SALTO.impulso en datos/combate.js). Los números de «rutas» (más abajo) se
  // eligieron a mano para este salto: NO se recalculan solos. Si el salto cambia, ajustar «rutas» y los rangos de
  // herramientas/probar_abismo.mjs juntos. Subir del suelo al último sombrero pide ~1,31 m: con más salto que eso,
  // las rutas también se suben.
  salto: { alto: 1.2, gravedad: 22, caidaSegura: 4 },

  sima: {
    radioPared: 128,   // donde termina el nivel 1 y empieza la pared
    techoBorde: 40,    // alto de la bóveda junto a la pared
    techoCentro: 80,   // alto de la bóveda en el centro
  },
  talud: 6,            // ancho de cada acantilado entre niveles (30 m de caída en 6 m: no se baja caminando)
  niveles: [
    { id: 1, nombre: 'La Orilla', y: 0, radio: 92, ruido: 6 },                        // radio: borde hacia el nivel 2
    { id: 2, nombre: 'La Cornisa', y: -30, radio: 50, ruido: 5, centro: [-6, -8] },     // borde hacia el nivel 3
    { id: 3, nombre: 'El Lecho', y: -60 },
  ],

  llegada: { theta: 0 },                 // la boca del túnel que viene del volcán, en la pared sur
  boca: { ancho: 6, alto: 7 },
  cartel: {
    titulo: 'LA SIMA',
    lineas: ['Tres niveles hacia abajo.', 'Hay cuerdas viejas en los bordes.', 'Los hongos grandes aguantan tu peso.'],
    theta: 0.07, r: 120,
  },

  // Cuerdas viejas, ya puestas, en el borde de un nivel (desde) hacia el de abajo. theta: medido desde el centro de
  // ese borde. Son más largas que la del piso 2 (30 m contra 12 m).
  cuerdas: [
    { id: 'cuerda1', desde: 1, theta: 2.35 },
    { id: 'cuerda2', desde: 2, theta: -2.1 },
  ],
  // Escaleras de hongos gigantes pegadas al acantilado. sentido: hacia dónde avanzan (+1 = sentido de theta).
  // Cada salto baja entre «bajaMin» y «bajaMax» y cruza un hueco de «huecoMin» a «huecoMax» (borde a borde).
  // Las alturas son del centro del sombrero (un domo que en el borde baja 0,4 × su grosor, ~0,45 m).
  // bajaMin 2,05 m: saltando se suben 1,2 m + 0,35 de escalón, y el borde del de arriba queda ~0,45 m bajo su centro:
  // de un hongo no se vuelve al de arriba. bajaMax 2,4 m: saltando, la caída queda bajo los 4 m (caidaSegura).
  // El último sombrero queda entre «ultimoMin» y bajaMax sobre el suelo de abajo (tampoco se sube a él saltando).
  rutasHongos: [
    { id: 'hongos1', desde: 1, theta: -1.15, sentido: -1, tinte: 'hongoA' },
    { id: 'hongos2', desde: 2, theta: 0.85, sentido: 1, tinte: 'hongoB' },
  ],
  rutas: { bajaMin: 2.05, bajaMax: 2.4, ultimoMin: 2.15, huecoMin: 1.3, huecoMax: 2.4, radioMin: 2.5, radioMax: 3.5, primeraBaja: 1.1 },

  poza: { x: 4, z: -12, r: 12, hondo: 2.2 },
  columnas: [
    { x: -62, z: 38, r: 6 },      // en el nivel 2
    { x: 58, z: -40, r: 5 },      // en el nivel 2
    { x: -20, z: 12, r: 4.5 },    // en el nivel 3
  ],

  decorado: {
    hongosGigantes: 26,   // además de las rutas: más chicos o muy altos para alcanzarlos
    hongosChicos: 900,
    estalactitas: 240,
    hilos: 520,           // hilos de luz que cuelgan del techo
    lucesTecho: 4000,     // puntitos que brillan en la bóveda
    telas: 8,             // telarañas en el nivel 2 (las arañas llegan en la etapa siguiente)
    esporas: 180,
    luciernagas: 150,     // de adorno; las que sueltan material llegan con las criaturas
  },

  // Siguiente etapa (pedido del usuario, 13-12):
  //   - Slimes azules que brillan: sueltan agua, su núcleo y bola de slime. Con Arquería 4 se pueden atrapar.
  //   - Hongos con piernas que se lanzan de cabeza para atacar y sueltan esporas de veneno si te acercas mucho.
  //   - Arañas que solo muerden y escupen veneno. Escarabajos gigantes.
  //   - Luciérnagas: sueltan un material para lámparas de mano que se pueden dejar en el suelo para iluminar.
  criaturas: [],
  recursos: [],
};
