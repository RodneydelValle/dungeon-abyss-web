// Criaturas. Para una nueva: modelo .glb animado en modelos/personajes y una entrada aquí.
// largo = metros de punta a cola (el modelo se escala a eso). giro = corrección si el modelo mira hacia otro lado.
// botin: cada material sale con probabilidad prob, entre min y max unidades. Toda criatura suelta su núcleo (prob 1),
// menos el esqueleto, que por pedido del dueño suelta solo huesos.
// alto (en vez de largo): para las que caminan paradas. armas: [{ modelo, hueso }] cuelga un arma del hueso de la mano.
// nivel: el de la criatura (decide cuánto vale su núcleo). xp: experiencia que da. nivelTope (opcional): nivel del jugador
// desde el que deja de dar experiencia; si no lo trae, vale el nivel del piso (datos/pisos/*.js).
export const CRIATURAS = {
  rata: {
    nombre: 'Rata gigante',
    nivel: 1,
    xp: 4,      // experiencia que da al cazarla (hasta el nivel del piso, o nivelTope si la criatura lo trae)
    modelo: 'modelos/personajes/rata.glb',   // modelo propio (22-12): cola en rulo, parada en cuatro patas
    largo: 1.35, giro: 0, radio: 0.45,
    vida: 4, daño: 1,
    velocidad: { camina: 1.1, corre: 3.7 },
    vision: 9, alcance: 1.35, espera: 1.9, golpeEn: 0.41,
    // Pedido del dueño: «solo muerde de frente y puede esquivar» (src/ataques_criaturas.js). Si te corres a su costado
    // mientras se lanza, no te alcanza. Esquiva un golpe cuerpo a cuerpo saltando dist metros de costado, solo si ya te
    // vio y te tiene de frente: prob = qué tan seguido, cada = segundos entre una y otra, sinGolpe = segundos desde el
    // último golpe recibido (pegarle seguido siempre entra).
    soloFrente: true,
    esquiva: { prob: 0.4, cada: 4, dist: 1.4, sinGolpe: 1.2 },
    botin: [
      { material: 'piel', prob: 0.85, min: 1, max: 1 },
      { material: 'colmillo', prob: 0.65, min: 1, max: 2 },
      { material: 'cola', prob: 0.5, min: 1, max: 1 },
      { material: 'nucleo_rata', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Reposo', camina: 'Caminar', corre: 'Correr', ataca: 'Morder', muere: 'Morir', esquivaD: 'EsquivarDerecha', esquivaI: 'EsquivarIzquierda' },
  },
  // Vuela en bandadas (bandada: true en datos/pisos). Va alto, baja en picada a morder y vuelve a subir: después de
  // morder queda un momento a tu altura y ahí se le alcanza con la espada. Las flechas y los hechizos le llegan siempre.
  murcielago: {
    nombre: 'Murciélago',
    nivel: 1,
    xp: 3,
    modelo: 'modelos/personajes/murcielago.glb',
    largo: 1.1, giro: 0, radio: 0.35,   // largo = de punta a punta de las alas
    colores: { Main: '#40362f', Belly: '#8c6c48' },   // el modelo trae un morado casi negro (con la antorcha se veía rosado)
    vida: 2.5, daño: 1,
    velocidad: { camina: 2.0, corre: 4.6 },
    vision: 11, angulo: 300, oido: 3, alcance: 1.3, espera: 1.6, golpeEn: 0.5,
    // alturas en metros (del suelo a la panza): paseando, persiguiendo, al morder (picada) y justo después (acecho).
    // alcanzable: más abajo que esto, el golpe cuerpo a cuerpo le llega.
    vuela: { alto: 2.7, persigue: 2.3, picada: 0.95, acecho: 1.3, alcanzable: 1.75 },
    botin: [
      { material: 'ala_murcielago', prob: 0.7, min: 1, max: 2 },
      { material: 'nucleo_murcielago', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Bat_Flying', camina: 'Bat_Flying', corre: 'Bat_Flying', ataca: 'Bat_Attack', muere: 'Bat_Death', golpeado: 'Bat_Hit' },
  },

  // ---- Piso 2, La Caldera (números SUPUESTOS 13-12, para ajustar jugando) ----
  // Lobo (Quaternius, CC0, terceros/quaternius_lobo): andan en manada por los bosques. Muerden fuerte y corren
  // casi como tú: conviene pelearlos de a uno o con el arco desde un peldaño más alto (no suben a morderte).
  lobo: {
    nombre: 'Lobo',
    nivel: 5,
    xp: 12,
    nivelTope: 10,   // = nivel de datos/pisos/piso2.js (sin esto valdría el del piso 1, 5)
    modelo: 'modelos/personajes/lobo.glb',
    largo: 1.7, giro: 0, radio: 0.55,
    vida: 10, daño: 2,
    velocidad: { camina: 1.4, corre: 5.2 },
    vision: 13, alcance: 1.6, espera: 1.6, golpeEn: 0.4,
    botin: [
      { material: 'piel_lobo', prob: 0.8, min: 1, max: 1 },
      { material: 'colmillo', prob: 0.6, min: 1, max: 2 },
      { material: 'nucleo_lobo', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Idle', camina: 'Walk', corre: 'Gallop', ataca: 'Attack', muere: 'Death', golpeado: 'Idle_HitReact_Left' },
  },
  // Almiraj (modelo propio, 22-12): conejo blanco con un cuerno. No muerde: toma distancia, se planta a rascar el suelo
  // (carga) y se tira de frente con el cuerno, derecho o en un zigzag de tres tramos que atraviesa a quien pille
  // (src/ataques_criaturas.js). Pegarle mientras carga lo corta, y si choca con un tronco queda atontado: es el momento
  // de pegarle. Vive en los bosques sin lobos de La Caldera. Números: SUPUESTOS.
  almiraj: {
    nombre: 'Almiraj',
    nivel: 6,
    xp: 13,
    nivelTope: 10,
    modelo: 'modelos/personajes/almiraj.glb',
    largo: 1.2, giro: 0, radio: 0.42,
    vida: 8, daño: 3,
    velocidad: { camina: 1.3, corre: 4.6 },
    vision: 12, alcance: 1.4, espera: 2.4, golpeEn: 0.5,
    embiste: {
      desde: 6.5, hasta: 2.6,        // metros: carga desde esta distancia; si estás más cerca que hasta, primero retrocede…
      retrocede: 1.2,                // …a lo más estos segundos
      carga: 0.85, fija: 0.2,        // segundos que rasca el suelo; en los últimos fija ya no te sigue con la vista
      vel: 10, pasa: 2.4,            // m/s de la embestida y cuántos metros sigue de largo después de ti
      margen: 0.1,                   // metros que se suman a los dos cuerpos para que el cuerno alcance
      zigzag: 0.5, tramos: 3, dañoZigzag: 2,   // qué tan seguido hace el zigzag, cuántos tramos y el daño de cada uno
      gira: 0.2, lado: 1.7,          // el quiebre entre un tramo y otro: segundos y metros que se corre de costado
      atontado: 1.8,                 // segundos quieto si choca con un tronco o una roca
    },
    botin: [
      { material: 'cuerno_almiraj', prob: 0.5, min: 1, max: 1 },
      { material: 'nucleo_almiraj', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Reposo', camina: 'Saltito', corre: 'Salto', ataca: 'Embestida', muere: 'Morir', carga: 'Carga', embiste: 'Embestida', derrapa: 'Derrape' },
  },
  // Perdiz (hecha en código, src/formas_criaturas.js): pica en el pasto en bandadas. No ataca: si te ve o te oye,
  // sale volando lejos de ti y se vuelve a posar más allá. Muere de un golpe y suelta plumas para las flechas.
  // huye: nunca persigue. vuela: alturas por estado (en el suelo mientras pica; a 3 m al huir: más alto, la flecha no llega).
  perdiz: {
    nombre: 'Perdiz',
    nivel: 2,
    xp: 2,
    nivelTope: 10,
    forma: 'perdiz',
    largo: 0.6, giro: 0, radio: 0.3,
    vida: 1, daño: 0,
    huye: true,
    velocidad: { camina: 0.7, corre: 7 },
    vision: 9, angulo: 300, oido: 2.5, alcance: 1, espera: 2, golpeEn: 0.5,
    vuela: { alto: 0, quieto: 0, deambula: 0, huye: 3, herida: 0.3, persigue: 0, picada: 0, acecho: 0, alcanzable: 1.75 },
    botin: [
      { material: 'pluma', prob: 1, min: 6, max: 6 },
      { material: 'nucleo_perdiz', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Perdiz_Quieta', camina: 'Perdiz_Camina', corre: 'Perdiz_Vuela', ataca: 'Perdiz_Quieta', muere: 'Perdiz_Muere' },
  },

  // ---- Piso 3, El Laberinto (números SUPUESTOS 14-12, para ajustar jugando; el piso es nivel 12) ----
  // Los que caminan parados llevan alto (metros de pies a cabeza) en vez de largo. En el laberinto los muros les tapan
  // la vista (no el oído) y te siguen por los pasillos hasta sigue celdas de camino (src/laberinto.js → rumbo).
  // Esqueleto (KayKit Skeletons, CC0, terceros/kaykit_esqueletos) con su espada curva en la mano. Pedido del dueño:
  // suelta SOLO huesos (es la excepción a «toda criatura suelta su núcleo»). Lento pero aguanta: conviene el arco.
  esqueleto: {
    nombre: 'Esqueleto',
    nivel: 9,
    xp: 15,
    nivelTope: 12,   // = nivel de datos/pisos/piso3.js
    modelo: 'modelos/personajes/esqueleto.glb',
    armas: [{ modelo: 'modelos/personajes/esqueleto_armas/Skeleton_Blade.gltf', hueso: 'handslot.r' }],
    alto: 1.55, giro: 0, radio: 0.42,
    vida: 16, daño: 2,
    velocidad: { camina: 1.0, corre: 3.4 },
    vision: 10, alcance: 1.55, espera: 1.7, golpeEn: 0.45, sigue: 6,
    botin: [
      { material: 'hueso', prob: 1, min: 1, max: 3 },
    ],
    anim: { quieto: 'Idle', camina: 'Walking_D_Skeletons', corre: 'Running_A', ataca: '1H_Melee_Attack_Chop', muere: 'Death_C_Skeletons', golpeado: 'Hit_A' },
  },
  // Goblin: el «Orc» de Quaternius (CC0, terceros/quaternius_orco), chico, con su mazo de púas y su taparrabo. Más
  // rápido y más bravo que el esqueleto, pero con menos vida; te persigue más lejos por los pasillos.
  goblin: {
    nombre: 'Goblin',
    nivel: 10,
    xp: 18,
    nivelTope: 12,
    modelo: 'modelos/personajes/goblin.glb',
    alto: 1.2, giro: 0, radio: 0.4,
    colores: { Orc_Hair: '#3b2a1c', Orc_Main: '#86a043', Orc_Secondary: '#4b8a4f' },   // el modelo trae una cresta azul brillante; aquí, pelo oscuro
    vida: 11, daño: 3,
    velocidad: { camina: 1.5, corre: 4.8 },
    vision: 12, alcance: 1.45, espera: 1.3, golpeEn: 0.5, sigue: 8,
    botin: [
      { material: 'colmillo', prob: 0.5, min: 1, max: 1 },
      { material: 'nucleo_goblin', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Idle', camina: 'Walk', corre: 'Run', ataca: 'Weapon', muere: 'Death', golpeado: 'HitReact' },
  },
  // Mímico (etapa 3 del piso 3): un cofre del laberinto que muerde, hecho en código sobre el modelo del cofre
  // (src/formas_criaturas.js → mimico). Queda donde estaría su cofre (datos/pisos/piso3.js → mimicos), cerrado y
  // quieto, hasta que alguien llega a un par de pasos; entonces salta y muerde fuerte, te sigue poco y vuelve a su
  // sitio. fijo: no pasea. disfraz: dormido no lo marca la mira ni la red, ni tiene sombra. Números: SUPUESTOS.
  mimico: {
    nombre: 'Mímico',
    nivel: 11,
    xp: 22,
    nivelTope: 12,
    forma: 'mimico', escala: 1, radio: 0.5, fijo: true, disfraz: 'cofre',
    vida: 14, daño: 4,
    velocidad: { camina: 1.2, corre: 2.6 },
    // Oye a 2,2 m y ve a 2,6 m hacia todos lados (no tiene espalda); te sigue a 2 celdas de camino como mucho.
    vision: 2.6, angulo: 360, oido: 2.2, alcance: 1.3, espera: 1.6, golpeEn: 0.55, sigue: 2,
    botin: [
      { material: 'nucleo_mimico', prob: 1, min: 1, max: 1 },
      { material: 'flecha_pluma', prob: 0.7, min: 2, max: 4 },
      { material: 'pocion_vida', prob: 0.35, min: 1, max: 1 },
    ],
    anim: { quieto: 'Mimico_Quieto', camina: 'Mimico_Salta', corre: 'Mimico_Salta', ataca: 'Mimico_Muerde', muere: 'Mimico_Muere', golpeado: 'Mimico_Golpeado' },
  },
};

// Lo que hace un golpe a una criatura (pedido 13-12: «los enemigos no dejan de atacar si los atacas»; antes quedaba
// 0,4 s quieta y volvía a morder al tiro, incluso antes que si no le pegabas). Vale para la espada, los puños, las
// flechas, los hechizos y las mordidas de los compañeros (la quemadura no aturde). anim.golpeado (opcional): su
// animación de golpe; si no trae, se echa para atrás.
export const ATURDIDO = {
  herida: 0.55,     // segundos que queda tambaleando: la mordida que venía se corta (si todavía no mordía)
  sinMorder: 1.1,   // segundos desde el golpe en que no muerde: se aparta y te rodea. Pegarle tampoco le acorta la
                    // pausa que toma después de morder («espera», arriba)
  seguidos: 3,      // aguante: al tercer golpe encadenado…
  ventana: 2.5,     // (encadenado = menos de estos segundos entre un golpe y el siguiente)
  firme: 1.8,       // …se planta estos segundos: los golpes le quitan vida pero no la frenan, y muerde de vuelta
};
