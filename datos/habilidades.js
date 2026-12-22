// Habilidades que se ganan con 3 niveles de un stat (los stats están en datos/progreso.js).
// Todos los números para ajustar están aquí. La lógica está en src/habilidades.js.

// Cómo perciben las criaturas: ven hacia adelante, en un cono de `angulo` grados, hasta su `vision`
// (datos/criaturas.js), y oyen a cualquiera que esté a menos de `oido` metros. Por detrás, y a más de `oido`,
// uno se puede acercar sin que lo vean. Una criatura puede traer su propio `angulo` y `oido` en datos/criaturas.js.
// `oido` tiene que ser menor que el alcance de las armas de mano (daga 1,45 m + el radio de la criatura): si no, nunca
// se llega por la espalda. Un golpe siempre la alerta: después persigue al jugador más cercano que tenga a la vista.
export const VISTA = { angulo: 140, oido: 1.2 };

// Asesino 3, Golpe por la espalda. Es pasiva: los golpes cuerpo a cuerpo (también el Tajo giratorio) hacen `mult`
// veces el daño a una criatura que todavía no se fijó en nadie (quieta o paseando). Lo decide el anfitrión.
// Las flechas y los hechizos no cuentan.
export const ESPALDA = { stat: 'asesino', nivel: 3, mult: 2 };

// Tecla de la habilidad del arma que tienes en la mano.
export const TECLA_HABILIDAD = 'KeyQ';

// Habilidades activas (tecla Q).
//   familias: con qué armas en la mano sale (familia de datos/recetas.js). stat y nivel: lo que pide.
//   estamina: lo que gasta. recarga: segundos hasta poder usarla otra vez.
//   desgaste: golpes que le cuesta al arma cada uso que acierta.
//   arma: como en datos/recetas.js (anim de KayKit, cadencia, golpeEn), más:
//     dañoMult = veces el daño del arma en la mano (con su filo y sus stats),
//     alcanceExtra = metros que suma al alcance del arma, empuje, y giro = golpea en círculo, no solo al frente.
export const HABILIDADES = [
  {
    id: 'tajo', nombre: 'Tajo giratorio', stat: 'espada', nivel: 3, familias: ['espada'],
    estamina: 12, recarga: 4, desgaste: 2, como: 'tecla Q con daga o espada',
    arma: { anim: '2H_Melee_Attack_Spin', cadencia: 0.75, golpeEn: 0.45, dañoMult: 1, alcanceExtra: 0.5, empuje: 1.8, giro: true },
  },
];
export const habilidadPorId = (id) => HABILIDADES.find((h) => h.id === id);

// Magia: con Magia 3 se elige un hechizo en el panel del personaje (tecla C); Magia 6 y Magia 9 dan el segundo y el
// tercero. Sale con la tecla Q con el bastón en la mano, y R cambia de hechizo si tienes más de uno.
export const MAGIA = { stat: 'magia', niveles: [3, 6, 9] };
export const TECLA_CAMBIAR_HECHIZO = 'KeyR';

// Hechizos. Además de lo de HABILIDADES:
//   arma.dañoMult = veces el daño del bastón (con Magia); arma.proyectil como en datos/recetas.js (tipo = su dibujo).
//   quema: { daño, cada, veces } = después del impacto pierde `daño` cada `cada` segundos, `veces` veces.
//   congela: segundos que la criatura queda quieta (no se mueve ni muerde).
//   arma.empuje: lo fuerte que empuja (1 ≈ 0,4 m).
// El anfitrión aplica la quemadura, el congelado y el empuje con estos números, aunque el hechizo sea de un invitado.
// La magia no gasta estamina (pedido del dueño, 13-12): su límite es la recarga.
export const HECHIZOS = [
  {
    id: 'fuego', nombre: 'Bola de fuego', icono: '🔥', desc: 'pega y deja una quemadura',
    estamina: 0, recarga: 4,
    arma: { anim: 'Spellcast_Shoot', cadencia: 0.9, golpeEn: 0.45, dañoMult: 1, empuje: 0.6, proyectil: { tipo: 'fuego', vel: 12 } },
    quema: { daño: 0.5, cada: 0.6, veces: 4 },
  },
  {
    id: 'hielo', nombre: 'Misil de hielo', icono: '❄️', desc: 'la congela 1 s: no se mueve ni muerde',
    estamina: 0, recarga: 4,
    arma: { anim: 'Spellcast_Shoot', cadencia: 0.9, golpeEn: 0.45, dañoMult: 1, empuje: 0.3, proyectil: { tipo: 'hielo', vel: 18 } },
    congela: 1,
  },
  {
    id: 'aire', nombre: 'Impulso de aire', icono: '🌬️', desc: 'la empuja lejos',
    estamina: 0, recarga: 3,
    arma: { anim: 'Spellcast_Shoot', cadencia: 0.8, golpeEn: 0.45, dañoMult: 0.6, empuje: 6, proyectil: { tipo: 'aire', vel: 20 } },
  },
];
export const hechizoPorId = (id) => HECHIZOS.find((h) => h.id === id);
// Lo que el hechizo le hace a la criatura al acertar (lo usa el anfitrión, también con los hechizos de un invitado).
export function efectoDeHechizo(id) {
  const h = hechizoPorId(id);
  if (!h) return {};
  return { empuje: h.arma.empuje, quema: h.quema ?? null, congela: h.congela ?? 0 };
}

// Arquería 3, Domar (habilidad de cazador). Con la red de Tobías (herramienta: no se gasta) se atrapa una criatura que
// tenga `vidaMax` de su vida o menos; queda guardada en el espacio de cazador y se llama o se guarda con Z.
// Invocada, sigue siempre a su dueño y ataca a quien lo ataque. No recibe daño: las criaturas no la persiguen.
//   alcanceRed: metros a los que llega la red (apunta sola a la criatura más al frente).
//   recargaRed: segundos entre un lanzamiento y otro.
export const DOMAR = { stat: 'arqueria', nivel: 3, herramienta: 'red', vidaMax: 0.5, alcanceRed: 6, recargaRed: 1.5 };
export const TECLA_RED = 'KeyF';
export const TECLA_COMPANERO = 'KeyZ';

// Compañeros que se pueden domar, por tipo de criatura (datos/criaturas.js). Lo que hace cuando es tuyo:
//   daño: lo que quita cada mordida (sube con Arquería, como el arco); cadencia: segundos entre mordidas.
//   sigue: a cuántos metros de su dueño se queda; correr: su velocidad cuando se queda atrás;
//   defiende: metros alrededor del dueño en que busca a quien lo esté atacando.
export const COMPANEROS = {
  rata: { icono: '🐀', nombre: 'Rata', daño: 1, cadencia: 1.3, sigue: 1.8, correr: 5.5, defiende: 6 },
};
