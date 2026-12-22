// Ajustes del jugador en este navegador (volumen, ratón e imagen). Los cambia la ventana «Ajustes» (src/portada.js), que
// se abre desde la portada y desde la pausa. Quien los usa se anota con alCambiar(fn): fn corre al tiro y en cada cambio.
const CLAVE = 'mazmorra_ajustes';
const NORMAL = { volumen: 1, ambiente: 1, sensibilidad: 1, invertirY: false, calidad: 'alta' };
// Puntos dibujados por punto de pantalla: menos = más rápido y menos nítido. «alta» es lo de siempre.
export const CALIDADES = { baja: 0.75, media: 1, alta: 1.5 };

const entre = (v, min, max, normal) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : normal);
function limpiar(a) {
  return {
    volumen: entre(a.volumen, 0, 1, 1), ambiente: entre(a.ambiente, 0, 1, 1), sensibilidad: entre(a.sensibilidad, 0.3, 2.5, 1),
    invertirY: !!a.invertirY, calidad: CALIDADES[a.calidad] ? a.calidad : NORMAL.calidad,
  };
}
let guardado = {}; try { guardado = JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { /* sin permiso o dañado: los normales */ }
export const ajustes = limpiar({ ...NORMAL, ...guardado });

const oyentes = [];
export function alCambiar(fn) { oyentes.push(fn); fn(ajustes); }
export function cambiarAjuste(cual, valor) {
  Object.assign(ajustes, limpiar({ ...ajustes, [cual]: valor }));
  try { localStorage.setItem(CLAVE, JSON.stringify(ajustes)); } catch { /* sin espacio: vale hasta cerrar */ }
  oyentes.forEach((fn) => fn(ajustes));
}
