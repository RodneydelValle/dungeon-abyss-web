// Materiales que se pueden juntar. Para agregar uno nuevo: una línea aquí y usarlo en recetas.js o en un botín.
// usar (objetos que se usan, como la poción): tecla = número con que se usa, cura = vida que devuelve,
//   en = segundos en que la devuelve (0 = de una), falta = dónde se consigue (lo dice el aviso cuando no te queda).
//   Se fabrican en la mesa (RECETAS_OBJETOS en recetas.js), van en la mochila y al desmayarte quedan en la bolsa.
// peso (kg): los que lo tienen se lanzan con G (datos/lanzar.js); pegan según el peso y los livianos llegan más lejos.
// rompe (munición): probabilidad de que se rompa al pegar o caer; si no se rompe, queda en el suelo para recogerla.
export const MATERIALES = {
  piel:     { nombre: 'Piel de rata',  icono: '🟫', color: '#8a6a4a', desc: 'Cuero áspero. Sirve para mangos y amarras.', peso: 0.4 },
  colmillo: { nombre: 'Colmillo',      icono: '🦷', color: '#efe6cf', desc: 'Afilado y duro. Buena punta para una daga.', peso: 0.2 },
  cola:     { nombre: 'Cola de rata',  icono: '〰️', color: '#d89a8a', desc: 'Larga y resistente. Sirve de cordel.' },
  raiz:     { nombre: 'Raíz',          icono: '🌿', color: '#7a5a34', desc: 'Raíces gruesas que atraviesan la roca.', peso: 0.6 },
  cuerda:   { nombre: 'Cuerda con gancho', icono: '⚓', color: '#d9ac5e', desc: 'Doce metros de cuerda con un gancho de colmillos. Se lanza con G hacia un borde de La Caldera y con E te agarras. Con E apretada la recoges.', peso: 2 },
  piedra:   { nombre: 'Piedra',        icono: '🌑', color: '#8c8780', desc: 'Piedra pesada del suelo de la cueva. Se lanza con G.', peso: 1 },
  hongo:    { nombre: 'Hongo de cueva',icono: '🍄', color: '#6fd6c8', desc: 'Brilla en la oscuridad. Servirá para pociones.', peso: 0.15 },
  flor:     { nombre: 'Flor de cueva', icono: '🌸', color: '#d8c8ff', desc: 'Pálida y fría, brilla apenas. Con un hongo se hace una poción.', peso: 0.05 },
  ala_murcielago: { nombre: 'Ala de murciélago', icono: '🦇', color: '#5a4868', desc: 'Membrana fina y elástica. Servirá para algo liviano.' },
  // Piso 2, La Caldera: ramas de los bosques del volcán y lo que sueltan las perdices y los lobos.
  madera:    { nombre: 'Madera',        icono: '🥢', color: '#9a7046', desc: 'Ramas secas de los bosques de La Caldera. Con una pluma se hacen flechas emplumadas.', peso: 0.5 },
  pluma:     { nombre: 'Pluma',         icono: '🕊️', color: '#e9e1d0', desc: 'Pluma de perdiz, larga y firme. Con una madera se hacen flechas emplumadas.' },
  piel_lobo: { nombre: 'Piel de lobo',  icono: '🐺', color: '#6d6a66', desc: 'Gruesa y tibia. Servirá para algo que abrigue o proteja.', peso: 0.8 },
  cuerno_almiraj: { nombre: 'Cuerno de almiraj', icono: '🦄', color: '#e0a83a', desc: 'Dorado, en espiral y muy duro. Servirá para algo afilado.', peso: 0.3 },
  // Piso 3, El Laberinto: lo único que sueltan los esqueletos (pedido del dueño). Las recetas de hueso (arco, espada,
  // bastón y escudo) son la etapa 3: por ahora se junta y se lanza con G.
  hueso:     { nombre: 'Hueso',         icono: '🦴', color: '#e6ddc6', desc: 'Hueso seco y duro de un esqueleto del laberinto. Con huesos se harán arcos, espadas, bastones y escudos.', peso: 0.3 },
  // Objetos que se usan (teclas 7 y 8).
  pocion_vida: { nombre: 'Poción de vida', icono: '🧪', color: '#ff7a7a', desc: 'Devuelve 6 de vida de una vez. Tecla 7.',
    usar: { tecla: '7', cura: 6, en: 0, falta: 'se hacen en la mesa con una flor de cueva y un hongo' } },
  venda: { nombre: 'Venda', icono: '🩹', color: '#e8d7b0', desc: 'Devuelve 4 de vida de a poco, en 6 segundos. Tecla 8.',
    usar: { tecla: '8', cura: 4, en: 6, falta: 'se hacen en la mesa con una piel de rata' } },
  // Munición del arco. La de piedra la vende Maira; la de madera se hace en la mesa o se encuentra (cofres y flechas
  // clavadas en la roca, datos/hallazgos.js). El arco gasta primero las de madera (datos/recetas.js).
  flecha:   { nombre: 'Flecha de piedra', icono: '➶', color: '#c8a070', desc: 'Para el arco, con punta de piedra. Una de cada 3 se rompe; las otras quedan en el suelo y se recogen.', municion: true, rompe: 1 / 3 },
  flecha_madera: { nombre: 'Flecha de madera', icono: '➹', color: '#b08850', desc: 'Para el arco, de pura madera. Pega igual que la de piedra, pero una de cada 2 se rompe. El arco las gasta primero.', municion: true, rompe: 1 / 2 },
  // La emplumada se hace en la mesa con madera y pluma del piso 2 (supuesto 13-12: 3 por receta, se rompe 1 de cada 5).
  flecha_pluma: { nombre: 'Flecha emplumada', icono: '➳', color: '#e6dcc8', desc: 'Para el arco, de madera con pluma de perdiz. Pega igual, pero solo una de cada 5 se rompe. El arco la gasta después de las de madera.', municion: true, rompe: 1 / 5 },
  // Núcleos: toda criatura suelta el suyo. valor = monedas que paga Tobías (sube con el nivel de la criatura).
  nucleo_rata: { nombre: 'Núcleo de rata', icono: '🔸', color: '#ffb347', desc: 'Piedra tibia que brilla por dentro. Tobías la compra (3 monedas).', valor: 3, nucleo: true },
  nucleo_murcielago: { nombre: 'Núcleo de murciélago', icono: '🔹', color: '#9fb8ff', desc: 'Liviano y frío, como vidrio. Tobías lo compra (2 monedas).', valor: 2, nucleo: true },
  nucleo_lobo: { nombre: 'Núcleo de lobo', icono: '💠', color: '#7fd0ff', desc: 'Pesado y tibio, late como un corazón. Tobías lo compra (8 monedas).', valor: 8, nucleo: true },
  nucleo_almiraj: { nombre: 'Núcleo de almiraj', icono: '🔮', color: '#c58af0', desc: 'Violeta y liviano, vibra como si quisiera saltar. Tobías lo compra (9 monedas).', valor: 9, nucleo: true },
  nucleo_goblin: { nombre: 'Núcleo de goblin', icono: '🟢', color: '#86d96a', desc: 'Verde y áspero, huele a humo. Tobías lo compra (11 monedas).', valor: 11, nucleo: true },
  nucleo_mimico: { nombre: 'Núcleo de mímico', icono: '🟤', color: '#c98a4a', desc: 'Duro como madera vieja; por dentro suena a monedas. Tobías lo compra (16 monedas).', valor: 16, nucleo: true },
  nucleo_perdiz: { nombre: 'Núcleo de perdiz', icono: '🟡', color: '#ffd76a', desc: 'Chico como una semilla. Tobías lo compra (1 moneda).', valor: 1, nucleo: true },
};
