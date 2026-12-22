// PISO 3 — El Laberinto (pedido del dueño, 14-12: «quiero que el 3 sea la cueva con esqueletos, goblins, etc.»; antes
// era la idea del piso 4). Pasillos de bloques de piedra gris azulada con bóvedas de arco, suelo de losas y luz de
// fuego cálida. Se llega por la bajada del fondo de La Caldera. Lo arma src/laberinto.js con el plano de
// src/laberinto_plano.js, que sale IGUAL para todos los jugadores (semilla).
// La imagen que mandó el dueño (una portada de manga) sirve solo para la piedra y la luz: nada de sus personajes,
// criaturas ni nombres.
// Etapas (alcance «1a», 14-12): 1) laberinto jugable con antorchas y cofres · 2) esqueletos (sueltan solo huesos) y
// goblins con mazo y taparrabos · 3) cofres mímicos, baldosas que disparan flechas, salas con trampas y recetas de hueso.
const MIMICOS = 2;   // de los cofres, cuántos son mímicos (SUPUESTO, etapa 3)

export default {
  id: 3,
  nombre: 'El Laberinto',
  nivel: 12,          // SUPUESTO para la etapa 2 (criaturas): entre La Caldera (10) y La Sima (15)
  semilla: 3303,      // cambiarla cambia el laberinto entero (y deja fuera de lugar las bolsas de quien murió aquí)
  celdas: { ancho: 11, largo: 9 },   // celdas en x (oeste → este) y en z (norte → sur)
  // celda: ancho de los pasillos · muro: grueso de los muros · arranque: alto donde nace la bóveda · clave: alto de
  // la bóveda al medio · alto: alto de los muros (pasan por detrás de la bóveda).
  medidas: { celda: 4, muro: 1.6, arranque: 3.9, clave: 5.3, alto: 6.2 },
  salas: 4,           // salas grandes con columnas (además de la de la entrada)
  vueltas: 0.35,      // de los callejones sin salida, cuántos se abren hacia un vecino (más caminos, menos ir y volver)
  // Antorchas de los muros: las de la sala de entrada vienen prendidas; las demás se prenden con E llevando la antorcha
  // de Tobías. luces: cuántas luces de verdad hay (se crean al cargar y pasan a las antorchas prendidas más cercanas:
  // agregar luces con el juego andando congela un momento). Las prendidas lejos solo muestran la llama y su halo.
  antorchas: { separacion: 8.5, alto: 2.55, luces: 6, intensidad: 13, alcance: 14, caida: 1.8 },
  cofres: 7,
  mimicos: MIMICOS,   // salen de entre los cofres: quedan 7 − 2 = 5 de verdad
  // luzAmbiente: cuánto de la luz de fondo de la cueva queda aquí (más oscuro: lo alumbran las antorchas).
  // farol: cuánto alumbra aquí tu antorcha (los muros de piedra clara la reflejan mucho).
  // tinte, cielo y suelo: colores de esa luz de fondo aquí. La de la cueva es lavanda y azul; sobre esta piedra gris
  // azulada dejaba azul marino las caras que tu antorcha no alumbra (los arcos vistos por detrás).
  // brillo: luz propia de los bloques (0 = nada): sin ella, la cara que da la espalda a todas las llamas queda negra.
  ambiente: { niebla: '#07080b', densidad: 0.045, exposicion: 1.0, luzAmbiente: 0.75, farol: 0.6, tinte: '#a39d93', cielo: '#a8a298', suelo: '#3a2c20', brillo: 0.15 },
  // Lo que traen sus cofres está en datos/hallazgos.js → cofre_laberinto.
  // Criaturas (etapa 2, 14-12; datos de cada una en datos/criaturas.js). tramo.laberinto: 'sala' (sala: la n.º tantos
  // contando desde la entrada; si hay menos salas, da la vuelta) o 'pasillo' (celdas sueltas a «lejos» celdas o más de
  // la entrada). Nunca en la sala de la entrada. bandada: aparecen juntas y pasean por su sala. Reaparecen como las de
  // los otros pisos (5 min, con nadie a menos de 20 m).
  criaturas: [
    { tipo: 'esqueleto', tramo: { laberinto: 'sala', sala: 0 }, cantidad: 3, bandada: true },
    { tipo: 'goblin', tramo: { laberinto: 'sala', sala: 1 }, cantidad: 3, bandada: true },
    { tipo: 'esqueleto', tramo: { laberinto: 'sala', sala: 2 }, cantidad: 3, bandada: true },
    { tipo: 'goblin', tramo: { laberinto: 'sala', sala: 3 }, cantidad: 2, bandada: true },
    { tipo: 'esqueleto', tramo: { laberinto: 'pasillo', lejos: 4 }, cantidad: 3 },
    // Etapa 3: el mímico se queda donde estaría su cofre, cerrado, hasta que alguien se le acerca (datos/criaturas.js).
    // Van al final: el lugar de un mímico no usa azar, así las de arriba aparecen donde mismo.
    ...Array.from({ length: MIMICOS }, (_, n) => ({ tipo: 'mimico', tramo: { laberinto: 'mimico', n }, cantidad: 1 })),
  ],
};
