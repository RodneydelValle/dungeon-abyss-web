// Los efectos de datos/sonidos/juego/, hechos con herramientas/sonidos/receta.py (Earshot). Cada nombre tiene `tomas`
// archivos (nombre_1.ogg, nombre_2.ogg…): se van cambiando para que no se repita igual. vol = 0 a 1.
export const EFECTOS = {
  lobo_voz: { tomas: 2, vol: 0.55 }, lobo_muere: { tomas: 1, vol: 0.5 },
  almiraj_voz: { tomas: 2, vol: 0.4 }, almiraj_rasca: { tomas: 2, vol: 0.5 }, almiraj_embiste: { tomas: 2, vol: 0.55 }, almiraj_muere: { tomas: 1, vol: 0.45 },
  perdiz_voz: { tomas: 2, vol: 0.4 }, perdiz_muere: { tomas: 1, vol: 0.4 },
  esqueleto_voz: { tomas: 2, vol: 0.5 }, esqueleto_muere: { tomas: 1, vol: 0.6 },
  goblin_voz: { tomas: 2, vol: 0.45 }, goblin_muere: { tomas: 1, vol: 0.5 },
  mimico_voz: { tomas: 1, vol: 0.7 }, mimico_muere: { tomas: 1, vol: 0.6 }, mordida_mimico: { tomas: 2, vol: 0.6 },
  golpe_carne: { tomas: 3, vol: 0.5 }, golpe_hueso: { tomas: 3, vol: 0.65 }, golpe_madera: { tomas: 3, vol: 0.65 }, golpe_escudo: { tomas: 2, vol: 0.45 },
  paso_tierra: { tomas: 4, vol: 0.16 }, paso_piedra: { tomas: 4, vol: 0.18 }, paso_pasto: { tomas: 4, vol: 0.15 }, paso_arena: { tomas: 4, vol: 0.14 }, paso_agua: { tomas: 4, vol: 0.2 },
  salto: { tomas: 2, vol: 0.16 }, caida: { tomas: 2, vol: 0.3 },
  saca_piedra: { tomas: 2, vol: 0.45 }, saca_raiz: { tomas: 2, vol: 0.45 }, saca_planta: { tomas: 2, vol: 0.35 },
  cofre: { tomas: 1, vol: 0.55 }, beber: { tomas: 1, vol: 0.5 }, vendar: { tomas: 1, vol: 0.45 }, mochila: { tomas: 2, vol: 0.25 }, gancho: { tomas: 2, vol: 0.5 },
  gota: { tomas: 4, vol: 0.12 },
};

// Qué suena por criatura: al verte (voz), al morir (muere), de qué es al pegarle (golpe) y, si tiene, al entrar en un
// estado (los de src/criaturas.js y src/ataques_criaturas.js). La rata y el murciélago usan sus grabaciones de siempre.
export const SONIDOS_CRIATURA = {
  rata: { golpe: 'carne' }, murcielago: { golpe: 'carne' },
  lobo: { voz: 'lobo_voz', muere: 'lobo_muere', golpe: 'carne' },
  almiraj: { voz: 'almiraj_voz', muere: 'almiraj_muere', golpe: 'carne', estados: { carga: 'almiraj_rasca', embiste: 'almiraj_embiste' } },
  perdiz: { voz: 'perdiz_voz', muere: 'perdiz_muere', golpe: 'carne', estados: { huye: 'perdiz_voz' } },
  esqueleto: { voz: 'esqueleto_voz', muere: 'esqueleto_muere', golpe: 'hueso' },
  goblin: { voz: 'goblin_voz', muere: 'goblin_muere', golpe: 'carne' },
  mimico: { voz: 'mimico_voz', muere: 'mimico_muere', golpe: 'madera', mordida: 'mordida_mimico' },
};
// Al recolectar cada cosa (además del aviso de siempre).
export const AL_SACAR = { piedra: 'saca_piedra', raiz: 'saca_raiz', hongo: 'saca_planta', flor: 'saca_planta' };

// Pasos: en qué momento del clip (0 a 1) toca el suelo cada pie. Medido en los huesos de los pies.
export const PASOS = { Walking_A: [0.44, 0.95], Running_A: [0.02, 0.52] };
export const FUERZA_CORRER = 1.5;      // corriendo suenan más fuerte que caminando
export const SUELO = { isla: 'arena', cueva: 'tierra', volcan: 'pasto', laberinto: 'piedra' };   // si no pisa otra cosa
export const OIR = 24;                 // metros: más lejos no se oye una criatura

// Sonidos que no paran. fondo: parejos en toda la zona. Los demás bajan con la distancia (cerca = metros a los que se
// oyen a la mitad; hasta = metros a los que dejan de oírse) y se apagan solos en las otras zonas (src/oido.js).
export const BUCLES = {
  bucle_arroyo: { vol: 0.5, cerca: 4, hasta: 20 },
  bucle_cascada: { vol: 0.55, cerca: 5, hasta: 34 },
  bucle_fuego: { vol: 0.5, cerca: 2.2, hasta: 11 },
  bucle_bosque: { vol: 0.32 },
  bucle_viento: { vol: 0.22 },
  bucle_corriente: { vol: 0.2 },
};
export const FONDO = { volcan: ['bucle_bosque', 'bucle_viento'], laberinto: ['bucle_corriente'] };
