// El héroe (pedido del dueño, 22-12: lo aprobó por imágenes y pidió cargarlo): es el que sale al entrar.
// Modelo propio (modelos/heroe/heroe.glb, lo arma src/heroe.js) sobre el mismo esqueleto de los demás. Es hombre; quien
// quiera otro cuerpo, peinado o piezas elige «Aventurero» en el creador (datos/protagonista.js).
// Se le cambian los colores, con las mismas listas del Aventurero. Los números de HEROE_BASE son sus colores
// originales: con ese número la zona queda tal cual se modeló.
export const HEROE_BASE = { piel: 1, ojos: 0, colorPelo: 1, tunica: 0, pano: 0, cuero: 0, metal: 0 };
export function heroePorDefecto() { return { estilo: 'heroe', sexo: 'h', ...HEROE_BASE }; }
