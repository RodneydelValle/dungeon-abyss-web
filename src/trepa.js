import * as THREE from 'three';

// El recorrido y la postura usan la misma separación respecto del cabo tensado.
export const SEPARACION = 0.34;
const V = THREE.Vector3, Q = THREE.Quaternion;
const posicion = o => o.getWorldPosition(new V());
const rotacion = o => o.getWorldQuaternion(new Q());

// Resolver los dos segmentos sin cambiar su longitud. El polo elige hacia
// dónde sale el codo o la rodilla cuando hay más de una solución.
function doblar(extremo, destino, polo, orientacion) {
  const medio = extremo.parent, inicio = medio.parent;
  const a = posicion(inicio), b = posicion(medio), c = posicion(extremo);
  const l = a.distanceTo(b), r = b.distanceTo(c);
  const eje = destino.clone().sub(a);
  const d = THREE.MathUtils.clamp(eje.length(), Math.abs(l-r)+0.001, l+r-0.001);
  eje.normalize();
  const avance = (l*l + d*d - r*r)/(2*d);
  const lateral = polo.addScaledVector(eje, -polo.dot(eje)).normalize();
  const pliegue = a.clone().addScaledVector(eje, avance)
    .addScaledVector(lateral, Math.sqrt(Math.max(0, l*l-avance*avance)));
  function apuntar(hueso, hijo, punto) {
    const origen = posicion(hueso);
    const giro = new Q().setFromUnitVectors(posicion(hijo).sub(origen).normalize(), punto.sub(origen).normalize());
    hueso.quaternion.copy(rotacion(hueso.parent).invert().multiply(giro).multiply(rotacion(hueso)));
  }
  apuntar(inicio, medio, pliegue);
  apuntar(medio, extremo, a.addScaledVector(eje, d));
  extremo.quaternion.copy(rotacion(medio).invert().multiply(orientacion));
}

export function crearTrepa(raiz, humano) {
  const base = new Map();
  function restaurar() {
    for (const [h,q] of base) h.quaternion.copy(q);
    base.clear();
  }
  // desliza: baja apretando la cuerda con las dos manos y los pies. Si no, sube mano sobre mano con el cuerpo colgando:
  // cada tirón lo ladea y las piernas sueltas se balancean con retraso (pedido del dueño, 22-12).
  // lado: cuánto se inclina la cuerda hacia la derecha del que cuelga (la que se balancea, src/cuerdas.js).
  function aplicar({ peso, resto, pendiente, desliza, lado: ladea = 0 }) {
    if (!peso) return;
    const giro = rotacion(raiz);
    const mundo = (x,y,z) => raiz.localToWorld(new V(x,y,z));
    const vector = (x,y,z) => new V(x,y,z).applyQuaternion(giro);
    const zona = THREE.MathUtils.smoothstep(resto, 0.1, 1.8);
    const salida = 1-THREE.MathUtils.smoothstep(resto,0,1.15);
    const espalda = humano.hueso('spine_01');
    if (espalda && salida>0) {
      base.set(espalda,espalda.quaternion.clone());
      const inclinar = new Q().setFromAxisAngle(vector(1,0,0),salida*0.67);
      espalda.quaternion.copy(rotacion(espalda.parent).invert().multiply(inclinar).multiply(rotacion(espalda)));
    }
    const vaiven = Math.sin(resto*Math.PI*2), ladeo = (desliza ? 0 : vaiven*zona*(1-salida)) - ladea*3;
    if (espalda && ladeo) {
      if (!base.has(espalda)) base.set(espalda,espalda.quaternion.clone());
      const inclinar = new Q().setFromAxisAngle(vector(0,0,1),ladeo*0.13);
      espalda.quaternion.copy(rotacion(espalda.parent).invert().multiply(inclinar).multiply(rotacion(espalda)));
    }
    // Cada medio metro cambia la mano de apoyo. En la mitad de apoyo la
    // altura mundial del agarre queda fija, también al bajar en reversa.
    for (const s of [-1,1]) {
      const lado = s < 0 ? 'r' : 'l';
      const mano = humano.hueso('hand_'+lado), pie = humano.hueso('foot_'+lado);
      if (!mano || !pie) continue;
      for (const h of [mano,pie]) {
        for (const b of [h,h.parent,h.parent.parent]) base.set(b,b.quaternion.clone());
      }
      const fase = THREE.MathUtils.euclideanModulo(-resto + (s>0?0.5:0),1);
      const soltar = THREE.MathUtils.smoothstep(fase,0.5,1);
      const paso = desliza ? (s>0 ? -0.22 : 0.02) : (0.25-fase+soltar)*1.1;
      const arco = desliza ? 0 : Math.sin(soltar*Math.PI);
      const alto = Math.max(0.7,Math.min((desliza ? 1.58 : 1.5)+paso*zona, resto+0.12));
      const slot = s<0 ? humano.slots.der : humano.slots.izq;
      // Ejes de la ranura: dedos hacia delante e índice arriba.
      const q = giro.clone().multiply(new Q().setFromAxisAngle(new V(0,1,0),-Math.PI/2))
        .multiply(slot.quaternion.clone().invert());
      const palma = slot.position.clone().multiply(mano.getWorldScale(new V())).applyQuaternion(q);
      const agarre = mundo(s*(0.024+0.085*arco+0.12*salida)+ladea*(alto-1.5),alto,SEPARACION+alto*pendiente-0.085*arco+0.14*salida);
      doblar(mano,agarre.sub(palma),vector(s*0.78,-1,-0.38),q);
      const balanceo = Math.sin((resto-0.16)*Math.PI*2)*s;   // un poco después que los brazos
      const bota = desliza ? mundo(s*0.05-1.2*ladea,0.24+(s>0?0.07:0),SEPARACION-0.05+0.24*pendiente)
        : mundo(s*0.1+0.05*vaiven-1.35*ladea,0.1+0.07*Math.abs(balanceo)+(s>0?0.05:0),0.02+0.15*balanceo);
      if (s>0) bota.lerp(mundo(0.15,resto+0.12,0.49),1-THREE.MathUtils.smoothstep(resto,0.4,0.93));
      doblar(pie,bota,desliza ? vector(s*0.95,0,0.75) : vector(s*0.3,0,1),rotacion(pie));
    }
    for (const [h,q] of base) h.quaternion.slerp(q,1-peso);
  }
  return { restaurar, aplicar };
}
