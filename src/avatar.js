// Avatar de un aventurero (el propio o el de un amigo): humano modular (personaje_modular.js), armas en la mano
// y animaciones. La gente del campamento que aún usa un modelo KayKit (id de PERSONAJES) sigue igual que antes.
import * as THREE from 'three';
import { copia, crearAnimador } from './recursos.js';
import { crearHumano } from './personaje_modular.js';
import { chispaRedonda, llamaViva } from './fuego.js';
import { crearTrepa } from './trepa.js';
import { decodificar } from '../datos/apariencia.js';

export const PERSONAJES = {
  picaro:    { nombre: 'Capucha',    modelo: 'modelos/personajes/Rogue.glb' },
  barbaro:   { nombre: 'Gorro de oso', modelo: 'modelos/personajes/Barbarian.glb' },
  caballero: { nombre: 'Yelmo',     modelo: 'modelos/personajes/Knight.glb' },
  maga:      { nombre: 'Sombrero de punta', modelo: 'modelos/personajes/Mage.glb' },
};
const ALTURA = 1.75, ALTO_NATIVO = 2.187;
export const ESCALA_AVATAR = ALTURA / ALTO_NATIVO;

function crearGarrote() {
  const madera = new THREE.MeshStandardMaterial({ color: 0x6e4b2a, flatShading: true, roughness: 1 });
  const piedra = new THREE.MeshStandardMaterial({ color: 0x8a847c, flatShading: true, roughness: 0.9 });
  const cuero = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, flatShading: true, roughness: 1 });
  const g = new THREE.Group();
  const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.62, 6), madera); mango.position.y = 0.22;
  const cabeza = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11), piedra); cabeza.position.y = 0.55; cabeza.scale.set(1, 1.15, 0.9);
  const amarra = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 4, 8), cuero); amarra.position.y = 0.47; amarra.rotation.x = Math.PI / 2;
  const puño = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6), cuero);
  g.add(mango, cabeza, amarra, puño);
  g.scale.setScalar(1 / ESCALA_AVATAR);   // va dentro del modelo escalado
  return g;
}

// Espada de madera (la vende Maira): tabla clara con canto, guarda y mango con cuero.
function crearEspadaMadera() {
  const madera = new THREE.MeshStandardMaterial({ color: 0xb98d58, flatShading: true, roughness: 0.95 });
  const oscura = new THREE.MeshStandardMaterial({ color: 0x5e3f22, flatShading: true, roughness: 1 });
  const cuero = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, flatShading: true, roughness: 1 });
  const g = new THREE.Group();
  const hoja = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.022), madera); hoja.position.y = 0.44;
  const punta = new THREE.Mesh(new THREE.ConeGeometry(0.053, 0.11, 4), madera); punta.position.y = 0.805; punta.rotation.y = Math.PI / 4; punta.scale.z = 0.3;
  const guarda = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), oscura); guarda.position.y = 0.12;
  const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), cuero); mango.position.y = 0.02;
  const pomo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035), oscura); pomo.position.y = -0.08;
  g.add(hoja, punta, guarda, mango, pomo);
  g.scale.setScalar(1 / ESCALA_AVATAR);
  return g;
}

// Arco corto (lo vende Maira): dos palas curvas de madera, cuerda y empuñadura con cuero. Se arma a lo largo de Y,
// como las demás armas, con la empuñadura en el origen (donde la toma la mano).
function crearArco() {
  const madera = new THREE.MeshStandardMaterial({ color: 0x8a5a30, flatShading: true, roughness: 1 });
  const cuero = new THREE.MeshStandardMaterial({ color: 0x5a3e28, flatShading: true, roughness: 1 });
  const cuerda = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 1 });
  const R = 0.36, ARCO = 2.0;
  const g = new THREE.Group();
  const palas = new THREE.Mesh(new THREE.TorusGeometry(R, 0.022, 4, 14, ARCO), madera);
  palas.rotation.z = -ARCO / 2;            // centrado sobre +X: las puntas quedan arriba y abajo
  palas.position.x = -R;                   // la empuñadura (el punto más lejano en +X) cae en el origen
  const xC = -R + R * Math.cos(ARCO / 2), hC = 2 * R * Math.sin(ARCO / 2);
  const hilo = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, hC, 3), cuerda); hilo.position.x = xC;
  const puño = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.13, 6), cuero);
  g.add(palas, hilo, puño);
  g.scale.setScalar(1 / ESCALA_AVATAR);
  g.rotation.z = -Math.PI / 2;   // la mano apunta Y hacia adelante: así el arco queda vertical, con la cuerda hacia el cuerpo
  return g;
}

// Bastón de aprendiz: vara torcida con un cristal azul que brilla en la punta. La mano lo toma en el origen, a un poco
// más de la mitad del largo: así, parado al lado del cuerpo, la punta de abajo llega cerca del suelo. No lleva giro
// propio: actualizar() lo orienta cada cuadro (vertical al caminar, apuntando al frente al lanzar).
// El cristal es una gema redonda de azul profundo: alargado y claro parecía la punta de una lanza. Cargado se pone
// celeste (no blanco) y lo rodea un halo azul que crece.
const COLOR_CRISTAL = new THREE.Color(0x1f56c8), COLOR_CRISTAL_CARGADO = new THREE.Color(0x4fb4ff);
let texturaHalo = null;
function haloAzul() {
  if (texturaHalo) return texturaHalo;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(210,235,255,0.95)'); gr.addColorStop(0.25, 'rgba(90,170,255,0.55)'); gr.addColorStop(1, 'rgba(30,90,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  texturaHalo = new THREE.CanvasTexture(c);
  return texturaHalo;
}
function crearBaston() {
  const madera = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, flatShading: true, roughness: 1 });
  const cristal = new THREE.MeshStandardMaterial({ color: 0x2f6fd8, emissive: COLOR_CRISTAL.clone(), emissiveIntensity: 1, flatShading: true, roughness: 0.25, metalness: 0.1 });
  const g = new THREE.Group();
  const vara = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.5, 6), madera); vara.position.y = -0.06;
  const nudo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05), madera); nudo.position.y = 0.7;
  const piedra = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 0), cristal); piedra.position.y = 0.81; piedra.scale.y = 1.2;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloAzul(), color: 0x6fb8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 0.81; halo.scale.setScalar(0.2);
  g.add(vara, nudo, piedra, halo);
  for (let k = 0; k < 3; k++) {            // garras de madera que sostienen el cristal
    const garra = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.14, 4), madera);
    const a = (k / 3) * Math.PI * 2;
    garra.position.set(Math.cos(a) * 0.045, 0.77, Math.sin(a) * 0.045);
    garra.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(garra);
  }
  g.scale.setScalar(1 / ESCALA_AVATAR);
  g.userData.cristal = piedra; g.userData.halo = halo;
  return g;
}

// Brasas de la antorcha: chispas que suben desde la llama. Viven en el mundo (no en la mano), así quedan atrás al
// caminar y no se inclinan con el brazo. Más un halo tibio alrededor de la llama.
const N_BRASAS = 40;
function crearBrasas(escena) {
  const pos = new Float32Array(N_BRASAS * 3), col = new Float32Array(N_BRASAS * 3);
  const vel = new Float32Array(N_BRASAS * 3), edad = new Float32Array(N_BRASAS).fill(1), dura = new Float32Array(N_BRASAS).fill(1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = (size, opacity) => new THREE.PointsMaterial({ size, map: chispaRedonda(), vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const puntos = new THREE.Points(geo, mat(0.075, 1));
  puntos.frustumCulled = false;
  const geoHalo = new THREE.BufferGeometry();
  geoHalo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  geoHalo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 0.55, 0.2]), 3));
  const halo = new THREE.Points(geoHalo, mat(1.1, 0.5));
  halo.frustumCulled = false;
  escena.add(puntos, halo);
  let siguiente = 0, porSalir = 0, t = 0;
  // origen: posición de la llama en el mundo; encendida: si sale fuego (si no, las que quedan se apagan solas).
  function actualizar(dt, origen, encendida, visible) {
    t += dt;
    puntos.visible = visible;
    halo.visible = visible && encendida;
    if (encendida) {
      halo.geometry.attributes.position.array.set([origen.x, origen.y + 0.05, origen.z]);
      halo.geometry.attributes.position.needsUpdate = true;
      halo.material.opacity = 0.42 + Math.sin(t * 17) * 0.06 + Math.sin(t * 31) * 0.04;
      porSalir += dt * 34;   // brasas por segundo
      while (porSalir >= 1) {
        porSalir -= 1;
        const i = siguiente; siguiente = (siguiente + 1) % N_BRASAS;
        pos[i * 3] = origen.x + (Math.random() - 0.5) * 0.08;
        pos[i * 3 + 1] = origen.y + Math.random() * 0.08;
        pos[i * 3 + 2] = origen.z + (Math.random() - 0.5) * 0.08;
        vel[i * 3] = (Math.random() - 0.5) * 0.35; vel[i * 3 + 1] = 0.55 + Math.random() * 0.8; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
        edad[i] = 0; dura[i] = 0.45 + Math.random() * 0.65;
      }
    }
    for (let i = 0; i < N_BRASAS; i++) {
      if (edad[i] >= 1) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
      edad[i] = Math.min(1, edad[i] + dt / dura[i]);
      vel[i * 3 + 1] += 0.5 * dt;                                         // el aire caliente las sube
      vel[i * 3] += Math.sin(t * 7 + i * 1.7) * 0.9 * dt;                  // y las mece
      vel[i * 3 + 2] += Math.cos(t * 6 + i * 2.3) * 0.9 * dt;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      const e = edad[i], brillo = (1 - e) * (1 - e);                       // amarilla → naranja → roja que se apaga
      col[i * 3] = brillo; col[i * 3 + 1] = brillo * (0.85 - 0.6 * e); col[i * 3 + 2] = brillo * 0.35 * (1 - e);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }
  const quitar = () => { escena.remove(puntos, halo); };
  const vivas = () => { let n = 0; for (let i = 0; i < N_BRASAS; i++) if (edad[i] < 1) n++; return n; };
  return { actualizar, quitar, vivas };
}

// Antorcha de mano: palo, trapo aceitado y llama (la luz de verdad la pone main.js en el farol del jugador).
function crearAntorcha() {
  const g = new THREE.Group();
  const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.46, 6), new THREE.MeshStandardMaterial({ color: 0x5a3b20, flatShading: true, roughness: 1 }));
  palo.position.y = 0.1;
  const trapo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 7), new THREE.MeshStandardMaterial({ color: 0x3a2d22, flatShading: true, roughness: 1 }));
  trapo.position.y = 0.36;
  const llama = llamaViva(0.32); llama.position.y = 0.42;
  g.add(palo, trapo, llama);
  g.scale.setScalar(1 / ESCALA_AVATAR);
  g.rotation.x = 0.7;   // inclinada hacia afuera: derecha, la llama se metía en la cabeza
  g.userData.llama = llama;
  return g;
}

// personaje: código de apariencia ('hh…' héroe, 'a…' Aventurero o 'q…' clásico, ver datos/apariencia.js). Los nombres viejos
// ('picaro'…) dan el héroe. armasPropias + un id de PERSONAJES: modelo KayKit que muestra lo que trae en las manos (gente del campamento).
export async function crearAvatar(escena, personaje = 'picaro', { armasPropias = false } = {}) {
  const kaykit = armasPropias ? PERSONAJES[personaje] : null;
  let modelo, animaciones, humano = null;
  if (kaykit) {
    ({ escena: modelo, animaciones } = await copia(kaykit.modelo));
    modelo.scale.setScalar(ESCALA_AVATAR);
  } else {
    humano = await crearHumano(personaje);
    modelo = humano.modelo;
    animaciones = humano.clips;      // crece a medida que se piden animaciones (nombres de KayKit)
  }
  // El juego pide las animaciones con los nombres de KayKit; el humano las traduce a las suyas.
  const mapear = humano ? humano.mapearAnim : (n) => n;
  const raiz = new THREE.Group();
  raiz.add(modelo);
  escena.add(raiz);
  modelo.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  // Lo que el modelo trae en las manos (hachas, escudos, libros…) se esconde: las armas son las del juego.
  const buscar = (n) => modelo.getObjectByName(n) || modelo.getObjectByName(n.replace(/[.\s]/g, ''));
  const manoDer = buscar('handslot.r'), manoIzq = buscar('handslot.l');
  if (!armasPropias) for (const m of [manoDer, manoIzq]) m?.children.forEach((h) => { h.visible = false; });

  const garrote = crearGarrote();
  garrote.visible = false;
  (manoDer || modelo).add(garrote);
  const { escena: daga } = await copia('modelos/personajes/dagger.gltf');
  daga.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color('#fff1d2'); } });
  daga.visible = false;
  (manoDer || modelo).add(daga);
  const espada = crearEspadaMadera();
  espada.visible = false;
  (manoDer || modelo).add(espada);
  const arco = crearArco();
  arco.visible = false;
  (manoDer || modelo).add(arco);
  const baston = crearBaston();
  baston.visible = false;
  (manoDer || modelo).add(baston);
  const tea = crearAntorcha();
  tea.visible = false;
  (manoIzq || modelo).add(tea);
  const brasas = crearBrasas(escena);
  if (humano) {
    // Las animaciones del humano giran la mano distinto que las de KayKit. Su ranura: X = dedos, Y = de meñique a
    // índice, Z = dorso (derecha) o palma (izquierda). Ángulos elegidos midiendo reposo, caminata, tajo y disparo.
    const hoja = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.28, 0.93, 0.17).normalize());
    for (const a of [garrote, daga, espada]) a.quaternion.copy(hoja);   // en reposo y caminando, la punta va al frente
    daga.scale.multiplyScalar(0.75);  // al lado de un humano, la daga de KayKit parecía cuchilla
    arco.rotation.set(0, 0, 0);       // vertical al apuntar, con la cuerda hacia el arquero
    tea.rotation.set(-0.35, 0, 0);    // inclinada hacia afuera, lejos de la cabeza
  }

  // Se mezcla con el piso pero va entre lo opaco, después del piso y antes que el héroe (renderOrder 2): como transparente se
  // dibujaba al final y le oscurecía los pies descalzos.
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, opacity: 0.4, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.renderOrder = 1;
  sombra.userData.sombraRedonda = true;   // bajo el sol se apaga: ahí la sombra es real (src/sombras.js)
  escena.add(sombra);

  let anim = crearAnimador(modelo, animaciones);
  // Registro de la última animación pedida, para mandarla por la red (n sube con cada animación de una vez).
  const registro = { anim: null, n: 0, una: false, vel: 1 };
  function reproducir(nombre, op = {}) {
    const a = anim.reproducir(mapear(nombre), op);   // op.tiempo: segundo del clip desde donde parte
    if (a && (op.una || registro.anim !== nombre)) { registro.anim = nombre; registro.una = !!op.una; registro.vel = +(op.velocidad ?? 1).toFixed(2); registro.n++; }
    return a;
  }
  let equipo, escalando = false;
  function equipar(id) {
    equipo = id;
    if (escalando) id = null;
    garrote.visible = id === 'garrote';
    daga.visible = id === 'daga';
    espada.visible = id === 'espada_madera';
    arco.visible = id === 'arco_corto';
    baston.visible = id === 'baston_aprendiz';
  }
  function antorcha(si) { tea.visible = !!si; }

  // ---- bastón: se orienta en el mundo, no según la mano (las animaciones de la UAL la giran de cualquier forma) ----
  // De pie o caminando va vertical al lado del cuerpo, con el cristal arriba. Al lanzar (animaciones Spellcast_*)
  // las dos manos lo apuntan al frente, un poco hacia arriba, y se corre hacia adelante en la mano para no
  // atravesar el cuerpo. El cristal se carga de luz hasta que sale el hechizo (golpeEn ≈ 0,45 de la animación).
  const Y = new THREE.Vector3(0, 1, 0), vDir = new THREE.Vector3(), vRep = new THREE.Vector3(), vApu = new THREE.Vector3();
  const vMano = new THREE.Vector3(), vFuera = new THREE.Vector3(), qMundo = new THREE.Quaternion(), qPadre = new THREE.Quaternion();
  const vGuardia = new THREE.Vector3(), qLocal = new THREE.Quaternion();
  let apunte = 0, guardia = 0;   // 0 = de pie; 1 = apuntando / cubriéndose (se pasa suave de uno a otro)
  const lanzando = () => /^Spellcast/.test(registro.anim || '');
  const cubriendo = () => /^Block/.test(registro.anim || '');
  // Hacia la izquierda del personaje (mira a +Z local: su mano derecha queda en −X).
  const izquierda = (v) => v.set(Math.cos(raiz.rotation.y), 0, -Math.sin(raiz.rotation.y));
  function orientarBaston(dt) {
    const padre = baston.parent;
    padre.updateWorldMatrix(true, false);
    padre.getWorldPosition(vMano);
    const yaw = raiz.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
    vFuera.set(vMano.x - raiz.position.x, 0, vMano.z - raiz.position.z);
    if (vFuera.lengthSq() > 1e-6) vFuera.normalize();
    vRep.set(fx * 0.1 + vFuera.x * 0.1, 1, fz * 0.1 + vFuera.z * 0.1).normalize();   // casi vertical, apenas hacia afuera
    vApu.set(fx, 0.95, fz).normalize();                                             // al frente, alzado ~44°
    izquierda(vGuardia).y = 0.3; vGuardia.normalize();                              // cubriéndose: atravesado delante del pecho
    apunte += ((lanzando() ? 1 : 0) - apunte) * Math.min(1, dt * 14);
    vDir.copy(vRep).lerp(vApu, apunte).lerp(vGuardia, guardia).normalize();
    qMundo.setFromUnitVectors(Y, vDir);
    padre.getWorldQuaternion(qPadre);
    baston.quaternion.copy(qPadre.invert().multiply(qMundo));
    baston.position.copy(padre.worldToLocal(vMano.addScaledVector(vDir, 0.15 * apunte)));
    // Carga del cristal: sube hasta el instante en que sale el hechizo y se apaga rápido después.
    const a = anim.actual, cr = baston.userData.cristal;
    let carga = 0;
    if (lanzando() && a) {
      const p = a.time / a.getClip().duration;
      carga = p < 0.45 ? p / 0.45 : Math.max(0, 1 - (p - 0.45) / 0.18);
    }
    cr.material.emissive.copy(COLOR_CRISTAL).lerp(COLOR_CRISTAL_CARGADO, carga);
    cr.scale.set(1 + carga * 0.25, 1.2 * (1 + carga * 0.25), 1 + carga * 0.25);
    cr.rotation.y += dt * (1.6 + carga * 10);
    const halo = baston.userData.halo;
    if (halo) { halo.scale.setScalar(0.2 + carga * 0.5); halo.material.opacity = 0.35 + carga * 0.6; }
  }
  // Cubriéndose (clic derecho): la espada, la daga o el garrote se alzan en diagonal delante de la cara, con la punta
  // arriba y hacia la izquierda. Fuera de la guardia vuelven a su ángulo de siempre (el del bloque `if (humano)`).
  const reposoArma = new Map();
  function orientarGuardia(dt) {
    guardia += ((cubriendo() ? 1 : 0) - guardia) * Math.min(1, dt * 16);
    for (const a of [garrote, daga, espada]) {
      if (guardia < 0.002 || !a.visible) {
        // Fuera de la guardia no se toca el arma: solo se le devuelve el ángulo que tenía al alzarla.
        if (reposoArma.has(a)) { a.quaternion.copy(reposoArma.get(a)); reposoArma.delete(a); }
        continue;
      }
      if (!reposoArma.has(a)) reposoArma.set(a, a.quaternion.clone());
      const base = reposoArma.get(a);
      const padre = a.parent;
      padre.updateWorldMatrix(true, false);
      izquierda(vGuardia).multiplyScalar(0.5);
      vGuardia.x += Math.sin(raiz.rotation.y) * 0.3; vGuardia.z += Math.cos(raiz.rotation.y) * 0.3; vGuardia.y = 1;
      qMundo.setFromUnitVectors(Y, vGuardia.normalize());
      padre.getWorldQuaternion(qPadre);
      qLocal.copy(qPadre.invert().multiply(qMundo));
      a.quaternion.copy(base).slerp(qLocal, guardia);
    }
  }
  // Dónde está el cristal en el mundo (de ahí sale el hechizo).
  function puntaBaston(v = new THREE.Vector3()) {
    raiz.updateWorldMatrix(true, true);
    return baston.userData.cristal.getWorldPosition(v);
  }

  let tLlama = Math.random() * 10;
  const vLlama = new THREE.Vector3();
  const trepa = humano && crearTrepa(raiz, humano);
  function actualizar(dt, cuerda = null) {
    trepa?.restaurar();
    if (escalando !== !!cuerda) {
      escalando = !!cuerda;
      equipar(equipo);
    }
    anim.actualizar(dt);
    if (cuerda) trepa?.aplicar(cuerda);
    tLlama += dt;
    if (humano) { orientarGuardia(dt); humano.animarExtras(dt, registro, raiz); }   // capa, farol y cara del protagonista
    if (baston.visible) orientarBaston(dt);
    if (tea.visible) {
      tea.userData.llama.material.uniforms.reloj.value = tLlama;
      tea.userData.llama.updateWorldMatrix(true, false);
      tea.userData.llama.getWorldPosition(vLlama);
      vLlama.y += 0.1;
    }
    brasas.actualizar(dt, vLlama, tea.visible, raiz.visible);
  }
  // suelo = altura del suelo bajo los pies (sin dato: los pies). La sombra se queda ahí al saltar y se achica y aclara
  // con la altura, como la de los murciélagos (src/vuelo.js).
  function colocar(pos, yaw, visible = true, suelo = pos.y) {
    raiz.position.copy(pos);
    raiz.rotation.y = yaw;
    const k = Math.max(0.35, 1 - Math.max(0, pos.y - suelo) / 2.5);
    sombra.position.set(pos.x, suelo + 0.03, pos.z);
    sombra.scale.set(k, k, 1);
    sombra.material.opacity = 0.4 * k;
    modelo.visible = visible;
  }
  function eliminar() { escena.remove(raiz); escena.remove(sombra); brasas.quitar(); }
  function mostrar(si) { raiz.visible = si; sombra.visible = si; }
  // La armadura que lleva puesta (ids de datos/armaduras.js), encima de su ropa. Van en orden, por si cambia seguido.
  let vistiendo = Promise.resolve();
  function vestirArmadura(lista) { return vistiendo = vistiendo.then(() => cambiarApariencia({ ...decodificar(personaje), armadura: lista })).catch((e) => console.warn(e)); }
  // Cambia la apariencia en vivo (creador / vestidor). Si cambia el cuerpo, el esqueleto es otro: animador nuevo.
  async function cambiarApariencia(nueva) {
    if (!humano) return null;
    const antes = humano.hueso('pelvis');
    const ap = await humano.aplicar(nueva);
    if (humano.hueso('pelvis') !== antes) {
      anim.mixer.stopAllAction();
      anim = crearAnimador(modelo, animaciones);
      if (registro.anim) anim.reproducir(mapear(registro.anim), { velocidad: registro.vel });
    }
    return ap;
  }

  return {
    raiz, modelo, tea, espada, arco, baston, reproducir, registro, equipar, antorcha, colocar, eliminar, mostrar, actualizar, personaje,
    puntaBaston, brasas, get accion() { return anim.actual; },
    duracion: (n) => anim.duracion(mapear(n)), nombres: () => anim.nombres(), pesos: () => anim.pesos(),
    humano, cambiarApariencia, vestirArmadura, get mixer() { return anim.mixer; },
  };
}
