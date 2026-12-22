// Criaturas hechas en código (campo `forma` en datos/criaturas.js), para las que no hay un modelo .glb que sirva.
// Devuelve lo mismo que copia() de src/recursos.js: { escena, animaciones }, así src/criaturas.js las trata igual
// que a un modelo (las mide, las escala a su `largo` y las anima con crearAnimador).
// Miran hacia +z, con los pies en y = 0. Las animaciones mueven nodos con nombre (cuerpo, cabeza, alaI, alaD, pataI,
// pataD), así cada copia se anima sola.
// Una forma puede tardar (si parte de un modelo .glb): formaCriatura puede devolver entonces una promesa.
import * as THREE from 'three';
import { cofre } from './costa.js';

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

// ---------- mímico: un cofre del laberinto que muerde (etapa 3 del piso 3) ----------
// Parte del MISMO cofre que los de verdad (`cofre()` de src/costa.js), a la misma escala (1,1): cerrado no se distingue, y
// si cambia el cofre, el mímico cambia con él. Los dientes, los ojos y la lengua van dentro de la caja y de la tapa,
// donde no se ven hasta que la abre. La única pista: cada tanto la tapa tiembla apenas (en Mimico_Quieto).
const ESCALA_COFRE = 1.1;
function mimico() {
  const caja = cofre(), bisagra = caja.getObjectByName('tapa'); bisagra.name = 'bisagra';

  const diente = material('#e6dbc0'), boca = material('#2a0808'), lengua = material('#a3323b');
  const ojo = material('#ffd84a'); ojo.emissive = new THREE.Color('#b87800');   // brillan solos (brilloPropio)
  // Boca: el fondo oscuro sobre la caja (la tapa del modelo asienta en y = 0,36).
  const fondo = malla(new THREE.PlaneGeometry(0.74, 0.38), boca, 0, 0.362, 0); fondo.rotation.x = -Math.PI / 2;
  caja.add(fondo);
  // Dientes de abajo (en el borde de adelante de la caja, hacia arriba) y de arriba (en la tapa, hacia abajo),
  // trabados. Cerrado, cada fila queda dentro de la madera de la otra mitad.
  const geoDiente = new THREE.ConeGeometry(0.028, 0.075, 4); geoDiente.translate(0, 0.0375, 0);
  for (let k = 0; k < 7; k++) caja.add(malla(geoDiente, diente, -0.315 + k * 0.105, 0.36, 0.165));
  for (let k = 0; k < 6; k++) { const d = malla(geoDiente, diente, -0.2625 + k * 0.105, 0, 0.385); d.rotation.x = Math.PI; bisagra.add(d); }
  const geoColmillo = new THREE.ConeGeometry(0.04, 0.1, 4); geoColmillo.translate(0, 0.05, 0);
  for (const s of [-1, 1]) { const d = malla(geoColmillo, diente, s * 0.33, 0, 0.36); d.rotation.x = Math.PI; bisagra.add(d); }
  // Ojos: bajo la tapa, mirando hacia adelante cuando se abre.
  for (const s of [-1, 1]) { const o = malla(new THREE.SphereGeometry(0.05, 8, 6), ojo, s * 0.13, -0.005, 0.27); o.scale.set(1, 0.45, 1); bisagra.add(o); }
  // Lengua: acostada sobre la caja, gira sobre su raíz (atrás); al estirarse (escala z) cuelga por delante.
  const raiz = new THREE.Group(); raiz.name = 'lengua'; raiz.position.set(0, 0.375, -0.12);
  const geoLengua = new THREE.BoxGeometry(0.16, 0.025, 0.24); geoLengua.translate(0, 0, 0.12);
  raiz.add(malla(geoLengua, lengua));
  caja.add(raiz);

  const cuerpo = new THREE.Group(); cuerpo.name = 'mimicoCuerpo'; cuerpo.add(caja); cuerpo.scale.setScalar(ESCALA_COFRE);
  const todo = new THREE.Group(); todo.name = 'mimico'; todo.add(cuerpo);

  // Cada animación trae todas las pistas (lo que no se mueve, en reposo): al fundir una con otra nada queda a medias.
  const S = ESCALA_COFRE, esc = (x, y) => [S * x, S * y, S * x];
  const reposo = { pos: [[0], [[0, 0, 0]]], giro: [[0], [q()]], escala: [[0], [esc(1, 1)]], tapa: [[0], [q()]], lengua: [[0], [q()]], largo: [[0], [[1, 1, 1]]] };
  const clip = (nombre, dur, p = {}) => {
    const v = { ...reposo, ...p };
    return new THREE.AnimationClip(nombre, dur, [
      pistaPos('mimicoCuerpo', ...v.pos), pista('mimicoCuerpo', ...v.giro),
      new THREE.VectorKeyframeTrack('mimicoCuerpo.scale', v.escala[0], v.escala[1].flat()),
      pista('bisagra', ...v.tapa), pista('lengua', ...v.lengua),
      new THREE.VectorKeyframeTrack('lengua.scale', v.largo[0], v.largo[1].flat()),
    ]);
  };
  const animaciones = [
    // Cerrado e inmóvil; a los 5 s la tapa tiembla un instante (la pista para quien mira con cuidado).
    clip('Mimico_Quieto', 7, { tapa: [[0, 5, 5.08, 5.16, 5.24, 7], [q(), q(), q(-0.07), q(), q(-0.04), q()]] }),
    // Salta: se agacha, sube abriendo la boca y cae de golpe cerrándola.
    clip('Mimico_Salta', 0.5, {
      pos: [[0, 0.1, 0.22, 0.36, 0.5], [[0, 0, 0], [0, 0.08, 0], [0, 0.22, 0], [0, 0, 0], [0, 0, 0]]],
      giro: [[0, 0.15, 0.32, 0.5], [q(), q(-0.14), q(0.07), q()]],
      escala: [[0, 0.1, 0.3, 0.38, 0.5], [esc(1.08, 0.88), esc(0.95, 1.12), esc(1, 1), esc(1.1, 0.86), esc(1.08, 0.88)]],
      tapa: [[0, 0.16, 0.3, 0.36, 0.5], [q(), q(-0.6), q(-0.25), q(), q()]],
    }),
    // Muerde: se echa atrás con la boca abierta y la lengua afuera, se lanza al frente y cierra de golpe (≈ 0,44 s).
    clip('Mimico_Muerde', 0.8, {
      pos: [[0, 0.25, 0.42, 0.5, 0.8], [[0, 0, 0], [0, 0.02, -0.06], [0, 0.1, 0.36], [0, 0.03, 0.3], [0, 0, 0]]],
      giro: [[0, 0.25, 0.42, 0.55, 0.8], [q(), q(-0.18), q(0.22), q(0.1), q()]],
      escala: [[0, 0.25, 0.44, 0.55, 0.8], [esc(1, 1), esc(0.96, 1.08), esc(1, 1), esc(1.08, 0.9), esc(1, 1)]],
      tapa: [[0, 0.25, 0.4, 0.45, 0.8], [q(), q(-1.25), q(-1.0), q(), q()]],
      lengua: [[0, 0.25, 0.4, 0.8], [q(), q(-0.25), q(0.2), q()]],
      largo: [[0, 0.25, 0.4, 0.44, 0.8], [[1, 1, 1], [1, 1, 1.9], [1, 1, 1.6], [1, 1, 1], [1, 1, 1]]],
    }),
    // Golpeado: se sacude de lado y la tapa salta.
    clip('Mimico_Golpeado', 0.4, {
      pos: [[0, 0.08, 0.4], [[0, 0, 0], [0, 0.06, -0.08], [0, 0, 0]]],
      giro: [[0, 0.08, 0.2, 0.4], [q(), q(-0.1, 0, 0.16), q(0, 0, -0.08), q()]],
      tapa: [[0, 0.08, 0.25, 0.4], [q(), q(-0.4), q(-0.1), q()]],
    }),
    // Muere: cae de lado con la boca abierta y la lengua colgando por delante.
    clip('Mimico_Muere', 1.2, {
      pos: [[0, 0.3, 1.2], [[0, 0, 0], [0, 0.12, 0], [0, -0.02, 0]]],
      giro: [[0, 0.3, 1.2], [q(), q(-0.2, 0, 0.1), q(0.05, 0, 0.32)]],
      escala: [[0, 1, 1.2], [esc(1, 1), esc(1, 1), esc(1.04, 0.92)]],
      tapa: [[0, 0.3, 1.2], [q(), q(-1.1), q(-1.85)]],
      lengua: [[0, 0.4, 1.2], [q(), q(-0.1), q(0.55)]],
      largo: [[0, 0.4, 1.2], [[1, 1, 1], [1, 1, 1.5], [1, 1, 2.1]]],
    }),
  ];
  return { escena: todo, animaciones };
}

const FORMAS = { perdiz, mimico };

export function formaCriatura(nombre) {
  const f = FORMAS[nombre];
  if (!f) throw new Error(`No hay forma de criatura «${nombre}» (src/formas_criaturas.js)`);
  return f();
}
