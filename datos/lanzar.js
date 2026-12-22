// Lanzar con G (pedido 13-12): el material que marcas en la mochila («Lanzar con G»), o una piedra si no marcaste nada.
// Solo se lanzan los materiales con `peso` (datos/materiales.js). Pega según el peso y llega más lejos mientras más
// liviano: alcance = alcanceBase / √peso, entre alcanceMin y alcanceMax (la piedra, 1 kg, unos 8 m; la flor, 18 m).
// Después queda en el suelo y se recoge solo al pasar, como las flechas.
export const LANZAR_OBJETO = {
  tecla: 'KeyG',
  porDefecto: 'piedra',      // lo que va si no marcaste nada
  estamina: 4,               // lo mismo que un flechazo
  anim: ['Throw'],
  cadencia: 0.7,             // segundos entre un lanzamiento y otro
  golpeEn: 0.4,              // en qué parte del gesto sale de la mano (0 a 1)
  alcanceBase: 8,            // metros con 1 kg
  alcanceMin: 4,
  alcanceMax: 18,
  dañoPorKg: 1,              // la piedra le quita 1 de vida
  empujePorKg: 0.8,
  vel: 14,                   // m/s
  altoMano: 1.4,             // de dónde sale
  altoArco: 0.1,             // altura del arco: 10 % de la distancia (a 8 m sube unos 80 cm sobre la recta)
};
