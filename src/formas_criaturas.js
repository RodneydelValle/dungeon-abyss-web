// Criaturas hechas en código (campo `forma` en datos/criaturas.js), para las que no hay un modelo .glb que sirva.
// Devuelve lo mismo que copia() de src/recursos.js: { escena, animaciones }, así src/criaturas.js las trata igual
// que a un modelo (las mide, las escala a su `largo` y las anima con crearAnimador).
// Miran hacia +z, con los pies en y = 0. Las animaciones mueven nodos con nombre (cuerpo, cabeza, alaI, alaD, pataI,
// pataD), así cada copia se anima sola.
import * as THREE from 'three';

const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const quat = new THREE.Quaternion();
// Giro como cuaternión: primero z (en el nodo), después x y al final y.
const q = (x = 0, y = 0, z = 0) => quat.setFromEuler(euler.set(x, y, z, 'YXZ')).toArray();
const pista = (nodo, tiempos, valores) => new THREE.QuaternionKeyframeTrack(`${nodo}.quaternion`, tiempos, valores.flat());
const pistaPos = (nodo, tiempos, valores) => new THREE.VectorKeyframeTrack(`${nodo}.position`, tiempos, valores.flat());

function material(color) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0 });
}
function malla(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ---------- perdiz: un ave de suelo que picotea en el pasto y sale volando cuando se asusta ----------
const ALTO_CUERPO = 0.42;   // del suelo al centro del cuerpo (lo largo de las patas)
const PLEGADA_I = [0, 1.45, -0.28], PLEGADA_D = [0, -1.45, 0.28];   // alas recogidas a lo largo del cuerpo

function perdiz() {
  const pardo = material('#7a5638'), pecho = material('#c9a47a'), oscuro = material('#4a3424');
  const pico = material('#d9a23a'), ojo = material('#141010'), pata = material('#c8873a');
  const raiz = new THREE.Group(); raiz.name = 'perdiz';
  const cuerpo = new THREE.Group(); cuerpo.name = 'cuerpo'; cuerpo.position.y = ALTO_CUERPO;
  raiz.add(cuerpo);

  const tronco = malla(new THREE.IcosahedronGeometry(0.5, 1), pardo); tronco.scale.set(0.62, 0.55, 1);
  const buche = malla(new THREE.IcosahedronGeometry(0.42, 1), pecho, 0, -0.07, 0.24); buche.scale.set(0.56, 0.52, 0.62);
  const cola = malla(new THREE.ConeGeometry(0.22, 0.55, 4), oscuro, 0, 0.06, -0.62);
  cola.rotation.x = -Math.PI / 2; cola.scale.set(1, 1, 0.3);
  cuerpo.add(tronco, buche, cola);

  const cabeza = new THREE.Group(); cabeza.name = 'cabeza'; cabeza.position.set(0, 0.3, 0.46);
  cabeza.add(malla(new THREE.IcosahedronGeometry(0.26, 1), pardo));
  const p = malla(new THREE.ConeGeometry(0.07, 0.22, 4), pico, 0, -0.03, 0.3); p.rotation.x = Math.PI / 2;
  cabeza.add(p);
  for (const s of [-1, 1]) cabeza.add(malla(new THREE.SphereGeometry(0.04, 6, 4), ojo, s * 0.16, 0.06, 0.13));
  cuerpo.add(cabeza);

  // Alas: salen hacia el costado desde el hombro; recogidas, se giran hacia atrás.
  for (const [nombre, s, pose] of [['alaI', 1, PLEGADA_I], ['alaD', -1, PLEGADA_D]]) {
    const ala = new THREE.Group(); ala.name = nombre; ala.position.set(s * 0.26, 0.1, 0.08);
    const geo = new THREE.BoxGeometry(0.78, 0.05, 0.4); geo.translate(s * 0.39, 0, -0.04);
    ala.add(malla(geo, oscuro));
    ala.quaternion.fromArray(q(...pose));
    cuerpo.add(ala);
  }
  // Patas: cuelgan del cuerpo hasta el suelo (y se recogen hacia atrás al volar).
  for (const [nombre, s] of [['pataI', 1], ['pataD', -1]]) {
    const cadera = new THREE.Group(); cadera.name = nombre; cadera.position.set(s * 0.1, 0, 0.05);
    const geo = new THREE.CylinderGeometry(0.025, 0.025, ALTO_CUERPO, 4); geo.translate(0, -ALTO_CUERPO / 2, 0);
    cadera.add(malla(geo, pata));
    cuerpo.add(cadera);
  }

  const C = (n) => [0, ALTO_CUERPO, 0];
  const quietas = (dur) => [pista('alaI', [0], [q(...PLEGADA_I)]), pista('alaD', [0], [q(...PLEGADA_D)]),
    pista('pataI', [0], [q()]), pista('pataD', [0], [q()]), pistaPos('cuerpo', [0, dur], [C(), C()])];
  const animaciones = [
    // Mira a los lados y picotea el suelo.
    new THREE.AnimationClip('Perdiz_Quieta', 2.6, [
      ...quietas(2.6),
      pista('cabeza', [0, 0.5, 0.8, 1.0, 1.25, 1.65, 2.05, 2.6],
        [q(), q(0, 0.5), q(0, 0.5), q(0.95), q(), q(0, -0.5), q(0, -0.5), q()]),
      pista('cuerpo', [0, 0.8, 1.0, 1.25, 2.6], [q(), q(), q(0.28), q(), q()]),
    ]),
    // Pasitos cortos, con el cuerpo que sube y baja.
    new THREE.AnimationClip('Perdiz_Camina', 0.5, [
      pista('alaI', [0], [q(...PLEGADA_I)]), pista('alaD', [0], [q(...PLEGADA_D)]),
      pista('pataI', [0, 0.25, 0.5], [q(0.5), q(-0.5), q(0.5)]),
      pista('pataD', [0, 0.25, 0.5], [q(-0.5), q(0.5), q(-0.5)]),
      pistaPos('cuerpo', [0, 0.125, 0.25, 0.375, 0.5], [C(), [0, ALTO_CUERPO + 0.05, 0], C(), [0, ALTO_CUERPO + 0.05, 0], C()]),
      pista('cuerpo', [0], [q(0.08)]), pista('cabeza', [0, 0.25, 0.5], [q(0.2), q(0.05), q(0.2)]),
    ]),
    // Aletea rápido, con las patas recogidas.
    new THREE.AnimationClip('Perdiz_Vuela', 0.32, [
      pista('alaI', [0, 0.16, 0.32], [q(0, 0.2, 0.95), q(0, 0.28, -0.75), q(0, 0.2, 0.95)]),
      pista('alaD', [0, 0.16, 0.32], [q(0, -0.2, -0.95), q(0, -0.28, 0.75), q(0, -0.2, -0.95)]),
      pista('pataI', [0], [q(1.2)]), pista('pataD', [0], [q(1.2)]),
      pistaPos('cuerpo', [0, 0.16, 0.32], [C(), [0, ALTO_CUERPO - 0.07, 0], C()]),
      pista('cuerpo', [0], [q(0.1)]), pista('cabeza', [0], [q(-0.1)]),
    ]),
    // Cae de lado, con las alas medio abiertas.
    new THREE.AnimationClip('Perdiz_Muere', 0.7, [
      pista('cuerpo', [0, 0.7], [q(), q(0, 0, 1.5)]),
      pistaPos('cuerpo', [0, 0.7], [C(), [0, 0.24, 0]]),
      pista('alaI', [0, 0.7], [q(...PLEGADA_I), q(0, 0.6, 0.3)]),
      pista('alaD', [0, 0.7], [q(...PLEGADA_D), q(0, -0.6, -0.3)]),
      pista('cabeza', [0, 0.7], [q(), q(0.6)]),
    ]),
  ];
  return { escena: raiz, animaciones };
}

const FORMAS = { perdiz };

export function formaCriatura(nombre) {
  const f = FORMAS[nombre];
  if (!f) throw new Error(`No hay forma de criatura «${nombre}» (src/formas_criaturas.js)`);
  return f();
}
