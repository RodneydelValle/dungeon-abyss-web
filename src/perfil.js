// Perfil del jugador en este navegador: nombre y apariencia (código de datos/apariencia.js). Lo usan la pantalla de
// inicio (hud.js) y el probador suelto (creador.html).
// estilo 2 (22-12) = ya eligió con el protagonista disponible. Un perfil de antes trae el aspecto clásico ('q…'): la
// primera vez pasa al protagonista (pedido del dueño: «que al entrar esté él»), del mismo cuerpo, y el clásico queda
// guardado en `anterior`. Si después elige «Clásico» en el creador, se respeta.
// estilo 3 (22-12) = ya eligió con el héroe disponible. El Aventurero hombre pasa una vez al héroe (pedido del dueño: que al
// entrar esté él) con los mismos colores, y queda en `anterior`. La Aventurera y el «Clásico» ya elegido no cambian.
import { codificar, decodificar } from '../datos/apariencia.js';
import { protagonistaPorDefecto } from '../datos/protagonista.js';
import { heroePorDefecto } from '../datos/heroe.js';

const CLAVE = 'mazmorra_perfil';
export function leerPerfil() {
  let p = {}; try { p = JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { p = {}; }
  if (!p.personaje || (!p.estilo && p.personaje[0] === 'q')) {
    if (p.personaje) p.anterior = p.personaje;
    p.personaje = codificar(p.personaje?.[1] === 'm' ? protagonistaPorDefecto('m') : heroePorDefecto());
  } else if ((p.estilo || 0) < 3 && /^ah/.test(p.personaje)) {
    p.anterior = p.personaje;
    const { peinado, piezas, ...colores } = decodificar(p.personaje);   // sus peinados y piezas son otros: parte con los del héroe
    p.personaje = codificar({ ...colores, estilo: 'heroe' });
  }
  return p;
}
export function guardarPerfil(cambio) {
  const p = { ...leerPerfil(), ...cambio, estilo: 3 };
  localStorage.setItem(CLAVE, JSON.stringify(p));
  return p;
}
