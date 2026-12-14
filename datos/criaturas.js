// Criaturas. Para una nueva: modelo .glb animado en modelos/personajes y una entrada aquí.
// largo = metros de punta a cola (el modelo se escala a eso). giro = corrección si el modelo mira hacia otro lado.
// botin: cada material sale con probabilidad prob, entre min y max unidades. Toda criatura suelta su núcleo (prob 1).
// nivel: el de la criatura (decide cuánto vale su núcleo). xp: experiencia que da. nivelTope (opcional): nivel del jugador
// desde el que deja de dar experiencia; si no lo trae, vale el nivel del piso (datos/pisos/*.js).
export const CRIATURAS = {
  rata: {
    nombre: 'Rata gigante',
    nivel: 1,
    xp: 4,      // experiencia que da al cazarla (hasta el nivel del piso, o nivelTope si la criatura lo trae)
    modelo: 'modelos/personajes/rata.glb',
    largo: 1.5, giro: 0, radio: 0.45,
    vida: 4, daño: 1,
    velocidad: { camina: 1.1, corre: 3.7 },
    vision: 9, alcance: 1.35, espera: 1.9, golpeEn: 0.45,
    botin: [
      { material: 'piel', prob: 0.85, min: 1, max: 1 },
      { material: 'colmillo', prob: 0.65, min: 1, max: 2 },
      { material: 'cola', prob: 0.5, min: 1, max: 1 },
      { material: 'nucleo_rata', prob: 1, min: 1, max: 1 },
    ],
    anim: { quieto: 'Rat_Idle', camina: 'Rat_Walk', corre: 'Rat_Run', ataca: 'Rat_Attack', muere: 'Rat_Death' },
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
