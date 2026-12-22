// LA ISLA — el campamento de afuera, donde parte el juego. Solo datos: src/isla.js arma la playa y src/npcs.js
// da vida a la gente. Las posiciones son en metros sobre la arena: x a lo ancho de la playa, z hacia el mar (+).
export default {
  nombre: 'Isla Marejada',
  lugar: 'Campamento',
  mazmorra: 'la Hondura',
  semilla: 3110,
  colores: { arena: '#dcc48e', arenaMojada: '#a89068', pasto: '#7c9444', roca: '#7a6a5c', mar: '#2f8f9c', cielo: '#5fa6e2', horizonte: '#f2dcbc' },

  // Pasto y flores hechos en código (src/pasto.js, adaptado de Small Magic v2.2.1, MIT). Crece donde el suelo ya es
  // verde (la franja del fondo, junto al acantilado), se mueve con el viento y se aparta al pisarlo.
  pasto: {
    // verdes: fresco (el mismo de colores.pasto, para que se funda con el suelo a lo lejos), amarillo, pajizo, tupido.
    colores: { verdes: ['#7c9444', '#97a84c', '#bdb466', '#5a7b38'], flores: ['#e8452f', '#f4efe2', '#f7cf2a', '#d58ad0', '#5b7fe0'] },
    // dos capas: la de cerca (tupida, hasta ~10 m) y la de lejos (rala y más ancha, de ~7 a ~34 m).
    // hojas: cuántas · cuadro: lado del cuadro que se repite (m) · tramos: dobleces de cada hoja ·
    // desvanece: [desde, hasta, irregular, borde de adentro] (m) · tam: [medio ancho, alto, ensanche con la distancia] (m)
    // OJO: hasta + irregular / 2 no debe pasar de cuadro / 2; si no, se ve el borde recto del cuadro moviéndose con la cámara.
    capas: [
      { hojas: 80000, cuadro: 24, tramos: 4, desvanece: [7, 10, 4, -100], tam: [0.018, 0.42, 0.012] },
      { hojas: 70000, cuadro: 80, tramos: 2, desvanece: [24, 34, 10, 7], tam: [0.032, 0.46, 0.022] },
    ],
    flores: { cantidad: 24000, cuadro: 60, desvanece: [20, 26, 6, -100] },
    viento: { x: 0.86, z: 0.5, fuerza: 0.55 },   // de dónde sopla (x, z) y cuánto dobla el pasto
    pisada: { radio: 0.75, fuerza: 1.0 },         // cuánto se aparta alrededor de cada jugador
    luz: { sol: 0.6, cielo: 1.0 },                // cuánto lo alumbran el sol y el cielo de la isla (1 = como el suelo)
  },

  // Dónde aparece quien desembarca (junto al muelle) y hacia dónde mira (hacia la mazmorra).
  llegada: { x: -9, z: 7.5 },
  // La boca de la mazmorra, en el acantilado del fondo.
  entrada: { x: 0, z: -13.2 },
  fogata: { x: 1, z: 1.5 },
  mesa: { x: -6.5, z: -3 },

  // Gente del campamento. personaje = código de apariencia (datos/apariencia.js; se arma en el creador).
  // Los dos últimos caracteres son rostro y cejas: Odila con pómulos altos, Tobías redondo y Maira de cara ruda.
  // anim 'Unarmed_Idle': de pie y tranquilos ('Idle' es la guardia con arma).
  // saludos: lo que dicen solos cuando pasas cerca. charla: lo que cuentan al hablarles (E).
  // tienda: después de oír la charla una vez, E abre su tienda (datos/tienda.js).
  npcs: [
    {
      id: 'cartografa', nombre: 'Odila, la cartógrafa', personaje: 'qm21440025678000c051', x: -12.5, z: 4.2, mira: 0.6, anim: 'Unarmed_Idle',
      saludos: [
        '¡Eh, recién llegados! Vengan, les cuento dónde se metieron.',
        'La marea trae gente nueva todos los días.',
        'Mi mapa de la Hondura sigue casi en blanco. Todavía.',
      ],
      charla: [
        'Bienvenidos a la Isla Marejada. Soy Odila, cartógrafa de la Compañía de la Marea: dibujo los mapas de lo que nadie ha visto.',
        'Hace tres semanas, una marea bajísima destapó una boca de piedra en el acantilado. No sale en ningún mapa.',
        'Le pusimos la Hondura. Somos los primeros en bajar, y mi mapa todavía está casi en blanco.',
        'Adentro hay bichos que cargan núcleos, unas piedras tibias que brillan. Los barcos de allá afuera pagan bien por ellos.',
        'Llegaron sin nada, como todos. Cacen, véndanle los núcleos a Tobías y equípense con Maira.',
        'Si se desmayan allá abajo, los traemos de vuelta a la fogata. Lo que cargaban queda en una bolsa donde cayeron: bajen a buscarla.',
      ],
    },
    {
      id: 'mercader', nombre: 'Tobías, el mercader', personaje: 'qh40151221238000c030', x: 9.5, z: -6.4, mira: 0.15, anim: 'Unarmed_Idle', tienda: 'herramientas',
      saludos: [
        '¡Núcleos! Compro núcleos, pago al contado.',
        '¿Sin antorcha? Allá abajo no se ve ni la nariz.',
        'Picotas, martillos, antorchas. Lo básico para no volver con las manos vacías.',
      ],
      charla: [
        'Tobías, para servirles. Compro núcleos y vendo herramientas.',
        'Los núcleos se van al continente. Dicen que encienden faroles que no se apagan nunca.',
        'Una picota para la piedra, un martillo para la mesa y una antorcha para no perderse. Duran toda la vida y no pesan en la mochila.',
        'Tráiganme núcleos y hablamos de precios.',
      ],
    },
    {
      id: 'armera', nombre: 'Maira, la armera', personaje: 'qm142000156780abcd71', x: -12.5, z: -6.6, mira: 0.35, anim: 'Unarmed_Idle', tienda: 'armas',
      saludos: [
        'Un arma de madera no aguanta mucho. Pero algo es algo.',
        'Mientras más hondo bajen, mejores metales me traen los barcos.',
        'Todo filo se gasta. Afilen seguido.',
      ],
      charla: [
        'Soy Maira. Vendo armas y sé afilarlas.',
        'Por ahora tengo lo básico. Cuando la Compañía llegue más hondo, los barcos me traerán acero y cosas más raras.',
        'Una espada de madera se rompe rápido. No se encariñen con ella.',
        'Si el filo se les gasta, tráiganmela: la afilo por 2 monedas. O háganlo ustedes en la mesa, con una piedra y un martillo.',
      ],
    },
  ],
};
