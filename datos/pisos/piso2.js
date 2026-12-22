// PISO 2 — La Caldera: el interior de la boca de un volcán dormido, con cielo, nubes y luz de día.
// Lo arma src/volcan.js. Todo va en metros, en coordenadas locales: (0, 0) es el centro del fondo de la caldera,
// +z es el sur (donde sale la cueva del piso 1) y −z el norte. Los ángulos («theta») se miden desde +z hacia +x:
// theta 0 = sur, 1,57 = este, ±3,14 = norte, −1,57 = oeste.
//
// Cómo se llega (pedido del usuario, 13-12): la cueva del piso 1 sale a un SALIENTE muy alto en la pared de la
// caldera. El primer peldaño (del saliente a la terraza) solo se baja con CUERDA: no hay otra bajada. Desde la
// terraza, una rampa tallada en la pared baja hasta el fondo. Un cartel avisa que es más fácil entrar por la cueva,
// porque bajar desde el cráter es muy difícil.
export default {
  id: 2,
  nombre: 'La Caldera',
  nivel: 10,   // SUPUESTO: las criaturas de aquí dejan de dar experiencia en el nivel 10 (ajustar cuando haya criaturas)
  descripcion: 'La boca de un volcán dormido, abierta al cielo. Abajo hay bosque, lagos y una cascada.',
  semilla: 2213,

  colores: {
    cielo: '#5d9ad8', horizonte: '#cfe2ee', sol: '#fff1d8',
    pasto: '#5f8a3a', pastoClaro: '#8aa94a', bosque: '#3f6a2c', tierra: '#6d5a40', sendero: '#8a7656',
    roca: '#504c4c', rocaClara: '#847665', vetaRoja: '#6e3b2a', musgo: '#4f6b34', azufre: '#c7b04a',
    arenaLago: '#8c7d5e', agua: '#2f6f86', aguaHonda: '#1d4a5e', cascada: '#dff2fa',
  },
  ambiente: { niebla: '#b3ccc9', densidad: 0.0037, exposicion: 1.0 },

  pasto: {
    resolucion: 1,
    colores: { verdes: ['#618342','#9cae54','#bca860','#426b3b'], flores: ['#e47841','#fff1cf','#ffc944','#d68ab0','#8b99ed'] },
    capas: [
      { hojas: 42000, cuadro: 24, tramos: 3, desvanece: [7,10,4,-100], tam: [.022,.36,.012] },
      { hojas: 32000, cuadro: 76, tramos: 2, desvanece: [23,32,9,7], tam: [.038,.4,.022] },
    ],
    flores: { cantidad: 6800, cuadro: 60, desvanece: [20,26,6,-100] },
    viento: { x: .8, z: .5, fuerza: .65 }, pisada: { radio: .75, fuerza: 1 }, luz: { sol: .65, cielo: .95 },
  },

  // Forma de la caldera.
  caldera: {
    radioFondo: 96,      // hasta aquí el fondo es caminable; desde aquí la pared sube
    radioBorde: 150,     // la cresta del cráter
    alturaBorde: 86,     // alto de la cresta sobre el fondo (con ruido de ±12 m)
    relieveFondo: 1.6,   // lomas suaves del fondo, en metros
  },

  // El saliente donde desemboca la cueva del piso 1. Es una repisa plana en la pared.
  saliente: { theta: 0, r0: 104.2, r1: 117, ancho: 15, alto: 30 },
  // El primer peldaño: la terraza que queda justo debajo del saliente (12 m más abajo). Solo se llega por la cuerda.
  terraza: { theta: 0, r0: 95.5, r1: 104.2, ancho: 17, alto: 18 },
  // Desde la terraza, una rampa tallada en la pared baja hacia el este hasta el fondo.
  rampa: { largo: 82, r0: 95.5, r1: 104.5, haciaEste: true },
  // La cuerda cuelga del borde del saliente hasta la terraza.
  cuerda: { theta: 0.035, estaca: 105.6, cae: 103.6 },
  // Boca de la cueva (el túnel que viene del piso 1), en la pared detrás del saliente.
  boca: { theta: 0, ancho: 5.2, alto: 5.6 },

  cartel: {
    titulo: 'LA CALDERA',
    lineas: ['Bajar desde el cráter es muy difícil:', 'es más fácil entrar por la cueva.', 'La primera bajada, solo con cuerda.'],
    theta: -0.04, r: 112, giro: 0.35,
  },

  // La cascada cae por la pared norponiente a la poza (el primer lago).
  cascada: { theta: -2.48, alto: 42, ancho: 7.5, base: 100 },   // base: radio donde está la caída vertical
  // La bajada al piso 3 (pedido 13-12): una boca grande al pie de la pared nororiente. Desde el 14-12 lleva a El Laberinto
  // y se ve como él: bloques de piedra, arco y antorchas (src/volcan.js). Antes era una boca
  // con luz azul y hongos que brillaban.
  bajada: { theta: 2.62, base: 97.5, alto: 16, ancho: 9, boca: { ancho: 8, alto: 9 } },
  // Agua para tomar y llenar la cantimplora (llega después); los peces van en los lagos.
  nivelAgua: -0.55,
  lagos: [
    { id: 'poza', nombre: 'Poza de la cascada', x: -55, z: -70, r: 19, hondo: 3.2 },
    { id: 'medio', nombre: 'Lago del medio', x: -20, z: 10, r: 15, hondo: 2.6 },
    { id: 'chica', nombre: 'Laguna chica', x: 50, z: -26, r: 10, hondo: 2.0 },
  ],
  // Senderos que se ven gastados en el pasto (solo color; los árboles no crecen encima).
  senderos: [
    [[70, 60], [52, 46], [30, 32], [4, 22], [-3, 16]],
    [[-3, 16], [4, -6], [-20, -40], [-42, -52]],
    [[30, 32], [46, -6], [50, -14]],
    [[4, -6], [28, -40], [45.5, -80]],   // hacia la bajada al piso 3
  ],

  // Bosques: dónde se juntan los árboles y qué especies hay (árboles pintados de src/arboles.js, estilo Small Magic).
  bosques: [
    { x: -62, z: -18, r: 32, cantidad: 46, especies: ['roble', 'arrayan', 'abedul', 'abeto'] },
    { x: -10, z: -62, r: 30, cantidad: 38, especies: ['abeto', 'abedul', 'cipres', 'roble'] },
    { x: 58, z: -60, r: 26, cantidad: 30, especies: ['abeto', 'cipres', 'arrayan'] },
    { x: -66, z: 50, r: 22, cantidad: 22, especies: ['roble', 'arrayan', 'abedul'] },
    { x: 20, z: 62, r: 16, cantidad: 12, especies: ['abedul', 'roble'] },
  ],
  orillas: { especie: 'sauce', porLago: 3 },   // sauces llorones a la orilla de cada lago
  // Cada especie (13-12, pedido «más bonitos, menos low poly, más grandes y gruesos»; antes 5–11 m, de Sculta):
  //  alto [mín, máx] en metros · forma: 'redondo', 'pino' o 'sauce' · copa: ancho de la copa / alto · grosor: × el
  //  tronco · paleta: verdes de src/arboles.js → PALETAS · corteza: su color · musgo 0–1 · rayas: las negras del abedul ·
  //  hoja: tamaño de cada pincelada (m) · horquilla: a qué fracción del alto se abre el tronco · alcance/pisos: ramas
  //  del pino · tinte: cuánto cambia el verde entre las 3 variantes de cada especie.
  especies: {
    abeto: { alto: [12, 17], tinte: 0.16, forma: 'pino', grosor: 1.25 },
    roble: { alto: [9, 13], tinte: 0.2, forma: 'redondo', copa: 0.46, grosor: 1.35, paleta: 'verde', corteza: '#6e4a33' },
    abedul: { alto: [10, 14], tinte: 0.15, forma: 'redondo', copa: 0.3, grosor: 0.8, paleta: 'abedul', corteza: '#e8e3d6', musgo: 0.1, rayas: 1, horquilla: 0.55, hoja: 0.24 },
    arrayan: { alto: [8, 11], tinte: 0.18, forma: 'redondo', copa: 0.42, grosor: 1.15, paleta: 'arrayan', corteza: '#c46c36', musgo: 0, hoja: 0.22, dens: 75 },
    cipres: { alto: [11, 15], tinte: 0.1, forma: 'pino', alcance: 0.12, pisos: 1.3, grosor: 1.15, paleta: 'cipres', corteza: '#5a3a2a' },
    sauce: { alto: [8, 10], tinte: 0.1, forma: 'sauce', copa: 0.5, grosor: 1.3, paleta: 'sauce', corteza: '#5e4a36', hoja: 0.24, horquilla: 0.36 },
  },
  plantas: { helechos: 36, pastizal: 60, tocones: 8, troncosCaidos: 9, rocas: 30 },

  // Fumarolas: grietas que echan vapor, con el suelo amarillo de azufre alrededor.
  fumarolas: [
    { x: 34, z: 78 }, { x: 82, z: 22 }, { x: -86, z: 28 }, { x: 12, z: -88 },
  ],
  nubes: 16,

  // Criaturas (13-12, opción 1a): lobos en manada en los bosques del poniente y del nororiente, lejos de la rampa por
  // donde se llega; perdices que pican en el pasto abierto. tramo.caldera = centro (x, z locales) y r = radio donde
  // aparecen (src/caldera.js, puntoCaldera: solo en el fondo seco, sin pendiente fuerte ni árboles encima).
  criaturas: [
    { tipo: 'lobo', tramo: { caldera: [-58, -12], r: 14 }, cantidad: 3, bandada: true },
    { tipo: 'lobo', tramo: { caldera: [52, -52], r: 12 }, cantidad: 3, bandada: true },
    { tipo: 'perdiz', tramo: { caldera: [-12, 32], r: 9 }, cantidad: 4, bandada: true },
    { tipo: 'perdiz', tramo: { caldera: [32, 26], r: 9 }, cantidad: 4, bandada: true },
    { tipo: 'perdiz', tramo: { caldera: [14, -30], r: 9 }, cantidad: 3, bandada: true },
  ],   // reaparecen como las del piso 1 (su campo reaparicion: 5 min, con nadie a menos de 20 m)
  // Almirajes (22-12, pedido del dueño): en los dos bosques sin lobos, el del norte y el del surponiente. main.js los
  // pone después de las criaturas de todos los pisos y cada grupo trae su semilla: así las demás nacen donde siempre.
  criaturasNuevas: [
    { tipo: 'almiraj', tramo: { caldera: [-10, -62], r: 17 }, cantidad: 3, semilla: 2231 },
    { tipo: 'almiraj', tramo: { caldera: [-66, 50], r: 13 }, cantidad: 2, semilla: 2232 },
  ],
  // Ramas de madera: porBosque montones en cada bosque (en un claro entre los árboles). Se recogen con E.
  recursos: [{ tipo: 'madera', porBosque: 3 }],
  // Lo que falta del pedido (13-12), para la etapa siguiente:
  //   serpientes; peces para pescar en los lagos; plantas carnívoras que sueltan fibra (cuerdas más largas) y hojas
  //   (armadura que esconde mientras no ataques); cantimplora que se llena en los lagos.
};
