// Progreso del personaje: experiencia, niveles y stats. No hay clases: cada nivel da puntos y el jugador los reparte.
// Cada 3 niveles de un mismo stat se gana una habilidad (habilidades: { nivel: texto }).
// Los números de cada stat están en `por` (lo que suma cada nivel) y `max` (tope del efecto), para ajustar el balance aquí.

// Experiencia para pasar del nivel i al i+1 (posición i). Después del último sigue subiendo de a 55.
// Una rata da 4: nivel 2 a las 3 ratas, 3 a las 9, 4 a las ~19 y 5 a las ~33.
export const XP_POR_NIVEL = [0, 12, 24, 38, 56, 80, 110, 145, 185, 230];
export const xpParaSubir = (n) => XP_POR_NIVEL[n] ?? 230 + (n - 9) * 55;
export const PUNTOS_POR_NIVEL = 3;
export const VIDA_BASE = 12;
export const STAT_MAX = 20;
// Estamina: la gastan correr y esquivar, y se recarga sola al dejar de gastarla. Sube con cada nivel del personaje
// y bastante más con el stat Asesino.
export const ESTAMINA = {
  base: 40, porNivel: 4,          // máxima = base + porNivel × (nivel − 1) + Asesino × 10
  correr: 8,                      // por segundo corriendo
  esquivar: 15,                   // por cada esquiva
  atacar: 4,                      // por golpe o disparo, si el arma no dice otra cosa (campo `estamina` en datos/recetas.js)
  recarga: 18, pausa: 0.6,        // por segundo, después de `pausa` segundos sin gastar
  salirAgotado: 0.3,              // agotado (vaciarla corriendo): no corre hasta recuperar este tanto de la máxima.
                                  // Atacar sin estamina suficiente no sale, pero nunca te deja agotado.
};

const pct = (x) => `${Math.round(x * 100)}%`;
export const STATS = [
  { id: 'fuerza', nombre: 'Fuerza', icono: '💪', por: 0.10,
    efecto: (n, s) => `+${pct(n * s.por)} de daño cuerpo a cuerpo` },
  { id: 'vida', nombre: 'Vida', icono: '❤️', por: 2,
    efecto: (n, s) => `${VIDA_BASE + n * s.por} de vida máxima` },
  { id: 'velocidad', nombre: 'Velocidad', icono: '👟', por: 0.04,
    efecto: (n, s) => `+${pct(n * s.por)} al caminar y correr` },
  { id: 'esquive', nombre: 'Esquive', icono: '💨', por: 0.04, max: 0.4,
    efecto: (n, s) => `${pct(Math.min(s.max, n * s.por))} de esquivar un golpe (máx. ${pct(s.max)})` },
  { id: 'resistencia', nombre: 'Resistencia', icono: '🛡️', por: 0.06, max: 0.5,
    efecto: (n, s) => `${pct(Math.min(s.max, n * s.por))} menos daño recibido (máx. ${pct(s.max)})` },
  { id: 'curacion', nombre: 'Curación', icono: '✚', por: 0.2,
    efecto: (n, s) => `la fogata te cura ${pct(n * s.por)} más rápido` },
  { id: 'magia', nombre: 'Magia', icono: '✨', por: 0.10,
    efecto: (n, s) => `+${pct(n * s.por)} de daño con el bastón`,
    habilidades: { 3: 'Eliges un hechizo: fuego, hielo o aire (tecla Q con el bastón)', 6: 'Un segundo hechizo (R lo cambia)', 9: 'El tercer hechizo' } },
  { id: 'espada', nombre: 'Espada', icono: '⚔️', por: 0.08,
    efecto: (n, s) => `+${pct(n * s.por)} de daño con dagas y espadas`,
    habilidades: { 3: 'Tajo giratorio: golpea todo a tu alrededor (tecla Q con daga o espada)' } },
  { id: 'arqueria', nombre: 'Arquería', icono: '🏹', por: 0.10,
    efecto: (n, s) => `+${pct(n * s.por)} de daño con arco`,
    habilidades: { 3: 'Domar (cazador): atrapa con la red (F) una criatura débil y llámala con Z' } },
  { id: 'asesino', nombre: 'Asesino', icono: '🗡️', por: 10,
    efecto: (n, s) => `+${n * s.por} de estamina máxima`,
    habilidades: { 3: 'Golpe por la espalda: doble daño si la criatura no te ha visto' } },
  { id: 'cocina', nombre: 'Cocina', icono: '🍲', pronto: true,
    efecto: () => 'Sirve cuando llegue la cocina' },
];
export const statPorId = (id) => STATS.find((s) => s.id === id);
