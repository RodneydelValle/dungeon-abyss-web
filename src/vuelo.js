// Criaturas que vuelan (campo `vuela` en datos/criaturas.js): a qué altura van según lo que están haciendo.
// Arriba mientras pasean o persiguen; en picada al morder; un momento a tu altura después de morder (ahí se les
// alcanza cuerpo a cuerpo); al morir caen. Es solo dibujo: la posición en el suelo (x, z) no cambia.
// Cada PC lo calcula con el estado de la criatura, así que el anfitrión y los invitados ven lo mismo.
import { lerp, suave } from './util.js';

// ¿Se le alcanza con un golpe cuerpo a cuerpo? (las flechas y los hechizos le llegan siempre)
export const alcanzable = (c) => !c.d.vuela || c.altura <= c.d.vuela.alcanzable;

// quieta: congelada (no sube, no baja ni aletea, como su animación).
export function volar(c, dt, quieta = false) {
  const v = c.d.vuela;
  if (!v) return;
  if (c.estadoVuelo !== c.estado) { c.estadoVuelo = c.estado; c.alturaInicio = c.altura; }
  if (!quieta) {
    if (c.estado === 'ataca') {
      // Baja hasta la picada justo cuando muerde (golpeEn) y queda a la altura de acecho al terminar.
      const dur = Math.max(0.05, c.anim.duracion(c.d.anim.ataca)), f = Math.min(1, c.t / dur), g = c.d.golpeEn;
      c.altura = f < g ? lerp(c.alturaInicio, v.picada, suave(f / g)) : lerp(v.picada, v.acecho, suave((f - g) / (1 - g)));
    } else {
      // Una altura con el nombre del estado manda (la perdiz: 0 en el suelo picoteando, alto al huir).
      const meta = c.estado === 'muerta' ? 0
        : Number.isFinite(v[c.estado]) ? v[c.estado]
        : c.estado === 'acecha' || c.estado === 'herida' ? v.acecho
        : c.estado === 'persigue' ? v.persigue : v.alto;
      c.altura += (meta - c.altura) * (1 - Math.exp(-dt * (c.estado === 'muerta' ? 5 : 2.2)));
    }
    c.aleteo += dt;
  }
  const vivo = c.estado !== 'muerta';
  const vaiven = vivo ? Math.min(1, c.altura / 0.6) : 0;   // en el suelo no se mece (el murciélago siempre va más alto)
  c.cuerpo.position.y = Math.max(0, c.altura + Math.sin(c.aleteo * 5.3 + c.id) * 0.1 * vaiven);
  c.cuerpo.position.x = Math.sin(c.aleteo * 2.1 + c.id * 1.7) * 0.12 * vaiven;   // un leve vaivén de lado
  c.barra.position.y = c.barraY + c.altura;
  // La sombra se achica y se aclara mientras más alto vuela.
  const k = 1 / (1 + c.altura * 0.45);
  c.sombra.scale.set(0.7 * k, 1.3 * k, 1);
  c.sombra.material.opacity = 0.35 * k;
}
