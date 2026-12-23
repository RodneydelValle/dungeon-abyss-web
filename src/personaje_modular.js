// Personaje humano modular (Quaternius, CC0): cuerpo, ropa, pelo y cejas montados sobre UN esqueleto,
// con piel, ojos y pelo teñidos en código. Lo usan el jugador, los amigos, la gente del campamento y el creador.
//
// - El esqueleto maestro es el del traje de campesino (proporciones «normales»). El cuerpo gratis es «superhéroe»:
//   al enlazarlo a estos huesos toma las proporciones del traje, y la ropa calza justa.
// - Cada pieza (otro .gltf) trae sus 65 huesos; se enlaza a los del maestro por nombre, con sus propias matrices
//   inversas de reposo.
// - El cuerpo se esconde donde lo tapa la ropa (si no, la piel asoma entre los pliegues).
// - Las animaciones son de la Universal Animation Library. El juego las pide con los nombres de KayKit
//   ('Walking_A', '1H_Melee_Attack_Chop'…): mapearAnim() los traduce, y cada clip se estira a la duración de su par
//   de KayKit para que jugador.js (velocidades, golpeEn) siga igual.
import * as THREE from 'three';
import { cargar } from './recursos.js';
import { clone as clonarConEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import { CUERPOS, PIELES, OJOS, PEINADOS, COLORES_PELO, BARBAS, CEJAS, cejasPara, ROSTROS, BRILLO_OJOS, PRENDAS, TRAJES, decodificar, conArmadura } from '../datos/apariencia.js';
import { ponerRostro, armarPeinado } from './cabeza.js';
import { crearProtagonista } from './protagonista.js';
import { crearHeroe, ponerMedidas, prepararHeroe } from './heroe.js';

const R = 'modelos/humanos/';
const url = (n) => `${R}${n}.gltf`;
export const ALTURA_HUMANO = 1.78;

// ---------- animaciones ----------
// nombre de KayKit → [clip de la UAL, duración que debe tener (s), desde, hasta (recorte opcional en s del clip)]
const MAPA_ANIM = {
  // Reposo con arma = el mismo reposo tranquilo que sin arma (la guardia agachada 'Sword_Idle' se veía rara).
  Idle: ['Idle_Loop', 2.5], Unarmed_Idle: ['Idle_Loop', 2.5], Walking_A: ['Walk_Loop', 1.067], Running_A: ['Jog_Fwd_Loop', 0.8],
  Dodge_Forward: ['Roll', 0.4, 0.05, 0.95], PickUp: ['PickUp_Table', 1.3], Hit_A: ['Hit_Chest', 0.667], Death_A: ['Death01', 1.6],
  Unarmed_Melee_Attack_Punch_A: ['Punch_Jab', 1.467], Unarmed_Melee_Attack_Punch_B: ['Punch_Cross', 1.667],
  '1H_Melee_Attack_Chop': ['Sword_Attack', 1.067], '1H_Melee_Attack_Slice_Diagonal': ['Sword_Attack', 1.0],
  '1H_Melee_Attack_Slice_Horizontal': ['Sword_Attack', 1.067], '1H_Melee_Attack_Stab': ['Sword_Attack', 1.6],   // con arma, nunca un puñetazo
  '1H_Ranged_Shoot': ['Pistol_Shoot', 1.067], Interact: ['Interact', 1.3],
  // La magia se lanza CON el bastón (pedido 13-12): las dos manos lo apuntan al frente (src/avatar.js lo orienta).
  // En 'Spell_Simple_Shoot' el gesto lo hacía la mano izquierda y el bastón colgaba atrás en la derecha.
  Spellcast_Shoot: ['Pistol_Shoot', 1.067],
  // «_Andando»: el torso del clip y las piernas de la caminata, para lanzar o cubrirse sin patinar (ver `piernas`).
  // paso 0,64: el bastón lo reproduce a ~0,75× (jugador.js lo estira a la cadencia), así el paso real queda en ~0,85 s.
  Spellcast_Shoot_Andando: { partes: [['Pistol_Shoot']], dur: 1.067, piernas: 'Walk_Loop', paso: 0.64 },
  // Bloqueo (clic derecho): la UAL gratis no trae clip de cubrirse. 'Pistol_Aim_Neutral' (una pose de 0,167 s, estirada)
  // deja las dos manos al frente del pecho; src/avatar.js alza el arma en diagonal delante de la cara.
  Block: ['Pistol_Aim_Neutral', 1.7], Block_Andando: { partes: [['Pistol_Aim_Neutral']], dur: 1.7, piernas: 'Walk_Loop' },
  Use_Item: ['PickUp_Table', 1.6], Throw: ['Punch_Cross', 1.367], Cheer: ['Dance_Loop', 1.667], Sit_Chair_Idle: ['Sitting_Idle_Loop', 1.667],
  Idle_Torch: ['Idle_Torch_Loop', 1.267], Talk: ['Idle_Talking_Loop', 2.933],
  // Etapa 3 (habilidades). La UAL gratis no trae giro: el Tajo giratorio es el tajo de espada con una vuelta entera.
  '2H_Melee_Attack_Spin': { partes: [['Sword_Attack']], dur: 2.4, giro: 1 },
  '2H_Melee_Attack_Spinning': { partes: [['Sword_Attack']], dur: 0.667, giro: 1 },
  Spellcast_Long: { partes: [['Spell_Simple_Enter'], ['Spell_Simple_Idle_Loop', 0, 1.5], ['Spell_Simple_Shoot']], dur: 2.533 },
  Spellcast_Raise: { partes: [['Spell_Simple_Enter'], ['Spell_Simple_Idle_Loop', 0, 1.567]], dur: 2.1 },
};
// Lo que no está en el mapa se parece por el nombre (así un nombre nuevo de KayKit no deja al personaje quieto).
const PARECIDOS = [[/Idle/i, 'Idle_Loop'], [/Walk/i, 'Walk_Loop'], [/Run/i, 'Jog_Fwd_Loop'], [/Punch|Unarmed.*Attack/i, 'Punch_Cross'],
  [/Spell|Cast/i, 'Pistol_Shoot'], [/Ranged|Shoot|Bow/i, 'Pistol_Shoot'], [/Attack|Melee|Slice|Chop|Stab/i, 'Sword_Attack'],
  [/Death/i, 'Death01'], [/Hit/i, 'Hit_Chest'], [/Dodge|Roll/i, 'Roll'], [/Pick|Use|Interact/i, 'Interact'], [/Throw/i, 'Punch_Cross'],
  [/Cheer|Dance/i, 'Dance_Loop'], [/Sit/i, 'Sitting_Idle_Loop'], [/Jump/i, 'Jump_Start']];

let animBase = null;            // promesa de { clips (UAL limpios), alias: Map nombre KayKit → clip }
async function animaciones() {
  if (!animBase) animBase = (async () => {
    const g = await cargar(`${R}animaciones.glb`);
    const pelvisUAL = g.parser.json.nodes.find((n) => n.name === 'pelvis')?.translation?.[2] || 0.9167;
    const clips = new Map();
    for (const c of g.animations) {
      // Solo rotaciones (más la posición de root y pelvis): las posiciones de cada hueso traen el largo de los huesos
      // del maniquí y estirarían brazos y piernas de nuestro esqueleto. Las escalas sobran.
      const pistas = c.tracks.filter((t) => t.name.endsWith('.quaternion') || /^(root|pelvis)\.position$/.test(t.name)).map((t) => t.clone());
      clips.set(c.name, new THREE.AnimationClip(c.name, c.duration, pistas));
    }
    return { clips, alias: new Map(), pelvisUAL };
  })();
  return animBase;
}

// Trozo [desde, hasta] (s) de un clip, con los tiempos partiendo en 0.
function trozo(clip, desde = 0, hasta = clip.duration) {
  const pistas = clip.tracks.map((t) => {
    const n = t.getValueSize(), tiempos = [], valores = [];
    for (let i = 0; i < t.times.length; i++) {
      if (t.times[i] < desde - 1e-4 || t.times[i] > hasta + 1e-4) continue;
      tiempos.push(t.times[i] - desde);
      for (let k = 0; k < n; k++) valores.push(t.values[i * n + k]);
    }
    if (!tiempos.length) { tiempos.push(0); const v = t.createInterpolant().evaluate(desde); valores.push(...v); }
    return new t.constructor(t.name, tiempos, valores);
  });
  return new THREE.AnimationClip(clip.name, hasta - desde, pistas);
}
// Une trozos uno detrás de otro (pistas con el mismo nombre se encadenan).
function unir(trozos) {
  const mapa = new Map();
  let t0 = 0;
  for (const c of trozos) {
    for (const t of c.tracks) {
      let m = mapa.get(t.name);
      if (!m) mapa.set(t.name, m = { tipo: t.constructor, tiempos: [], valores: [] });
      for (let i = 0; i < t.times.length; i++) m.tiempos.push(t.times[i] + t0 + (i === 0 && t0 > 0 ? 1e-3 : 0));
      m.valores.push(...t.values);
    }
    t0 += c.duration;
  }
  return new THREE.AnimationClip('unido', t0, [...mapa].map(([n, m]) => new m.tipo(n, m.tiempos, m.valores)));
}

// Copia del clip con el nombre de KayKit, recortada, estirada a la duración pedida y con la cadera a nuestra altura.
function aliasDe(base, nombre, altoPelvis) {
  const clave = `${nombre}@${altoPelvis.toFixed(3)}`;
  if (base.alias.has(clave)) return base.alias.get(clave);
  let def = MAPA_ANIM[nombre] || (base.clips.has(nombre) ? [nombre, null] : null);   // también acepta nombres de la UAL
  if (!def) { const p = PARECIDOS.find(([re]) => re.test(nombre)); def = [p ? p[1] : 'Idle_Loop', null]; }
  if (Array.isArray(def)) def = { partes: [[def[0], def[2], def[3]]], dur: def[1] };
  const clipDe = (n) => base.clips.get(n) || base.clips.get('Idle_Loop');
  const clip = unir(def.partes.map(([n, desde, hasta]) => trozo(clipDe(n), desde, hasta)));
  clip.name = nombre;
  const k = def.dur ? def.dur / clip.duration : 1;
  for (const t of clip.tracks) {
    if (k !== 1) for (let i = 0; i < t.times.length; i++) t.times[i] *= k;
    if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= altoPelvis / base.pelvisUAL;
  }
  clip.duration *= k;
  if (def.piernas) {
    // Cadera y piernas salen de la caminata, repetida para durar lo mismo que el clip (ciclos enteros, para que
    // también calce en bucle). El resto del cuerpo (root, columna, brazos, cabeza) sigue siendo el del clip.
    const esPierna = (n) => /^(pelvis|thigh_[lr]|calf_[lr]|foot_[lr]|ball_[lr]|ball_leaf_[lr])\./.test(n);
    const ciclo = trozo(clipDe(def.piernas));
    const n = Math.max(1, Math.round(clip.duration / (def.paso ?? 0.85)));   // 0,85 s = un paso de Walking_A a 1,25×
    const kc = clip.duration / n / ciclo.duration;
    for (const t of ciclo.tracks) {
      for (let i = 0; i < t.times.length; i++) t.times[i] *= kc;
      if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= altoPelvis / base.pelvisUAL;
    }
    ciclo.duration *= kc;
    const piernas = unir(Array(n).fill(ciclo)).tracks.filter((t) => esPierna(t.name));
    clip.tracks = clip.tracks.filter((t) => !esPierna(t.name)).concat(piernas);
  }
  if (def.giro) {
    // Una vuelta entera sobre el eje vertical, sumada a la rotación de root (30 cuadros por segundo).
    const vieja = clip.tracks.find((t) => t.name === 'root.quaternion');
    const interp = vieja?.createInterpolant();
    const N = Math.max(2, Math.round(clip.duration * 30)), tiempos = [], valores = [];
    const qy = new THREE.Quaternion(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * clip.duration;
      if (interp) q.fromArray(interp.evaluate(t)); else q.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
      qy.setFromAxisAngle(eje, -def.giro * Math.PI * 2 * (i / N));
      q.premultiply(qy);
      tiempos.push(t); valores.push(q.x, q.y, q.z, q.w);
    }
    clip.tracks = clip.tracks.filter((t) => t !== vieja);
    clip.tracks.push(new THREE.QuaternionKeyframeTrack('root.quaternion', tiempos, valores));
  }
  base.alias.set(clave, clip);
  return clip;
}

// ---------- texturas teñidas ----------
const cargadorTex = new THREE.TextureLoader();
const texCache = new Map();
function textura(nombre) {
  if (!texCache.has(nombre)) {
    const t = cargadorTex.load(`${R}tex/${nombre}`);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(nombre, t);
  }
  return texCache.get(nombre);
}
// Ojo: se repinta solo el iris (los píxeles saturados del centro), conservando su brillo y la pupila.
// Además se arma el mapa de brillo: negro entero salvo el iris, con el color elegido bien vivo (va al `emissiveMap`).
const ojoCache = new Map();
let ojoImg = null;
function texturaOjo(color) {
  if (ojoCache.has(color)) return ojoCache.get(color);
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = 256;
  const lienzoB = document.createElement('canvas'); lienzoB.width = lienzoB.height = 256;
  const tex = new THREE.CanvasTexture(lienzo), brillo = new THREE.CanvasTexture(lienzoB);
  for (const t of [tex, brillo]) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; }
  const par = { mapa: tex, brillo };
  ojoCache.set(color, par);
  const pintar = () => {
    const c = lienzo.getContext('2d', { willReadFrequently: true });
    c.drawImage(ojoImg, 0, 0, 256, 256);
    const d = c.getImageData(0, 0, 256, 256), px = d.data;
    const cB = lienzoB.getContext('2d'), dB = cB.createImageData(256, 256), pb = dB.data;
    for (let i = 3; i < pb.length; i += 4) pb[i] = 255;
    const vivo = new THREE.Color();
    const obj = new THREE.Color(color), hsl = {}; obj.getHSL(hsl);
    const tmp = new THREE.Color();
    // Centro del iris = centro de la pupila (los píxeles casi negros).
    let sx = 0, sy = 0, sn = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 75) { const p = i / 4; sx += p % 256; sy += Math.floor(p / 256); sn++; }
    const cx = sn ? sx / sn : 128, cy = sn ? sy / sn : 128;
    for (let i = 0; i < px.length; i += 4) {
      const p = i / 4, dx = (p % 256) - cx, dy = Math.floor(p / 256) - cy;
      if (dx * dx + dy * dy > 38 * 38) continue;
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx - mn;
      // Iris café: rojizo, saturado y de brillo medio. La esclera (blanca) y la piel rosada del borde quedan igual.
      if (s > 0.16 && r > b * 1.2 && l < 0.62 && l > 0.06) {
        tmp.setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.min(0.85, l * (hsl.l / 0.28)));
        px[i] = tmp.r * 255; px[i + 1] = tmp.g * 255; px[i + 2] = tmp.b * 255;
        // Brillo: el color elegido, más saturado y claro, con el dibujo del iris (más claro hacia el borde de la pupila).
        // Los ojos negros casi no brillan (si brillaran se verían cafés).
        const fuerza = hsl.l < 0.15 ? 0.25 : 1;
        // Los colores apagados (gris) no se saturan: si no, el gris salía celeste.
        vivo.setHSL(hsl.h, hsl.s < 0.25 ? hsl.s : Math.min(1, hsl.s * 1.05 + 0.05), Math.min(0.56, Math.max(0.34, hsl.l * 1.1)) * (0.55 + l * 1.1));
        pb[i] = vivo.r * 255 * fuerza; pb[i + 1] = vivo.g * 255 * fuerza; pb[i + 2] = vivo.b * 255 * fuerza;
      }
    }
    c.putImageData(d, 0, 0);
    cB.putImageData(dB, 0, 0);
    tex.needsUpdate = true; brillo.needsUpdate = true;
  };
  if (ojoImg?.complete) pintar();
  else {
    if (!ojoImg) { ojoImg = new Image(); ojoImg.src = `${R}tex/ojo.png`; }
    ojoImg.addEventListener('load', pintar, { once: true });
  }
  return par;
}

function material(base, { mapa, color, rugosidad = 0.85 } = {}) {
  const m = base.clone();
  if (mapa) m.map = mapa;
  if (color) m.color = new THREE.Color(color);
  m.roughness = rugosidad; m.metalness = 0;
  return m;
}

// ---------- enlazar piezas al esqueleto maestro ----------
function reenlazar(malla, huesos) {
  const viejo = malla.skeleton;
  const nuevos = viejo.bones.map((b) => huesos.get(b.name));
  if (nuevos.some((b) => !b)) { console.warn('Pieza con huesos desconocidos', malla.name); return false; }
  malla.bind(new THREE.Skeleton(nuevos, viejo.boneInverses.map((m) => m.clone())), malla.bindMatrix.clone());
  malla.frustumCulled = false;
  return true;
}

// Posición y normal de cada vértice en la pose de reposo del maestro (para saber qué parte del cuerpo tapa la ropa).
function reposo(malla, mundoReposo) {
  const geo = malla.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const mats = malla.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(mundoReposo.get(b.name), malla.skeleton.boneInverses[i]));
  const p = new Float32Array(pos.count * 3), n = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3(), t = new THREE.Vector3(), acc = new THREE.Vector3(), vn = new THREE.Vector3(), accN = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(malla.bindMatrix);
    vn.fromBufferAttribute(nor, i);
    acc.set(0, 0, 0); accN.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (w <= 0) continue;
      const m = mats[si.getComponent(i, k)];
      acc.addScaledVector(t.copy(v).applyMatrix4(m), w);
      accN.addScaledVector(t.copy(vn).transformDirection(m), w);
    }
    accN.normalize();
    p[i * 3] = acc.x; p[i * 3 + 1] = acc.y; p[i * 3 + 2] = acc.z;
    n[i * 3] = accN.x; n[i * 3 + 1] = accN.y; n[i * 3 + 2] = accN.z;
  }
  return { p, n };
}

// ---------- fábrica ----------
const datosSexo = new Map();   // sexo → promesa de lo que comparten todos los personajes de ese sexo
async function prepararSexo(sexo) {
  if (!datosSexo.has(sexo)) datosSexo.set(sexo, (async () => {
    const s = sexo === 'm' ? 'mujer' : 'hombre';
    const [campesino, explorador, cuerpo] = await Promise.all([cargar(url(`campesino_${s}`)), cargar(url(`explorador_${s}`)), cargar(url(`cuerpo_${s}`))]);
    return { s, campesino, explorador, cuerpo, reposos: new Map(), ocultos: new Map() };
  })());
  return datosSexo.get(sexo);
}
// Pelo, barba o cejas: un archivo del pack o un peinado armado con piezas (receta, ver src/cabeza.js).
const armados = new Map();
function cargarPelo(def) {
  if (!def) return Promise.resolve(null);
  if (def.archivo) return cargar(url(def.archivo));
  if (def.receta) {
    if (!armados.has(def.nombre)) armados.set(def.nombre, armarPeinado(def.receta, (a) => cargar(url(a))));
    return armados.get(def.nombre);
  }
  return Promise.resolve(null);
}

export function precargarHumanos() {
  return Promise.all([prepararSexo('h'), prepararSexo('m'), animaciones(), prepararHeroe(), ...PEINADOS.map(cargarPelo), ...BARBAS.map(cargarPelo), ...CEJAS.map(cargarPelo)]);
}

// Crea un personaje. Devuelve el modelo (un Group listo para escena, en metros), sus clips y funciones para
// cambiarle la apariencia en vivo (el creador lo usa al elegir) y para traducir nombres de animación.
export async function crearHumano(apariencia) {
  let ap = decodificar(apariencia);
  const [base, dS] = await Promise.all([animaciones(), prepararSexo(ap.sexo), ap.estilo === 'heroe' && prepararHeroe()]);
  let d = dS;

  const modelo = new THREE.Group();
  modelo.name = 'humano';
  let esqueleto = null, huesos = null, mundoReposo = null, altoPelvis = 0.958;
  const mallas = { cuerpo: null, ojos: null, cejasCuerpo: null, cejas: null, pelo: null, barba: null, ropa: new Map() };
  const mats = {};
  let prota = null, reposoModelo = null;   // el protagonista (src/protagonista.js) va sobre este mismo esqueleto
  let heroe = null;                       // el héroe (src/heroe.js) también, con los huesos corridos a sus medidas
  const clips = [];
  const slots = { der: new THREE.Group(), izq: new THREE.Group() };
  slots.der.name = 'handslot.r'; slots.izq.name = 'handslot.l';

  // Arma el esqueleto (de un clon del traje de campesino) y deja las piezas del cuerpo enlazadas.
  function armar() {
    prota?.quitar(); prota = null; heroe?.quitar(); heroe = null;
    clips.length = 0;   // los clips van a la altura de la cadera de este cuerpo: los del anterior no sirven
    modelo.clear();
    const raizMaestra = clonarConEsqueleto(d.campesino.scene);
    raizMaestra.updateMatrixWorld(true);
    huesos = new Map();
    raizMaestra.traverse((o) => { if (o.isBone) huesos.set(o.name, o); });
    mundoReposo = new Map([...huesos].map(([n, b]) => [n, b.matrixWorld.clone()]));
    altoPelvis = huesos.get('pelvis').position.z;
    esqueleto = raizMaestra;
    // Las mallas del campesino quedan como ropa (piezas del maestro, ya enlazadas).
    const armature = raizMaestra.getObjectByName('Armature') || raizMaestra;
    mallas.ropa.clear();
    // Nombre de malla → pieza ('Male_Ranger_Head_Hood' → 'head_hood'). La mujer trae «Acc_Pauldrons» en plural: se
    // iguala al del hombre (sin eso la hombrera de la mujer nunca se veía).
    const piezaDe = (nombre) => nombre.toLowerCase().split('_').slice(2).join('_').replace(/^acc_pauldrons$/, 'acc_pauldron');
    raizMaestra.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; mallas.ropa.set(`campesino:${piezaDe(o.name)}`, o); } });
    // Explorador: se clonan sus mallas y se enlazan a este esqueleto.
    const exp = clonarConEsqueleto(d.explorador.scene);
    exp.traverse((o) => { if (o.isSkinnedMesh) mallas.ropa.set(`explorador:${piezaDe(o.name)}`, o); });
    for (const [k, m] of mallas.ropa) if (k.startsWith('explorador:')) { reenlazar(m, huesos); armature.add(m); }
    // Cuerpo, ojos y cejas que trae el cuerpo.
    const cuerpo = clonarConEsqueleto(d.cuerpo.scene);
    const piezasCuerpo = [];
    cuerpo.traverse((o) => { if (o.isSkinnedMesh) piezasCuerpo.push(o); });
    for (const m of piezasCuerpo) {
      reenlazar(m, huesos); armature.add(m);
      const n = m.name.toLowerCase();
      if (n.startsWith('eyes')) mallas.ojos = m; else if (n.startsWith('eyebrows')) mallas.cejasCuerpo = m; else mallas.cuerpo = m;
    }
    // Las cejas que trae el cuerpo no se usan: se ponen las elegidas (CEJAS), igual que el pelo.
    mallas.cejasCuerpo.visible = false;
    mallas.cejas = null;
    // El cuerpo tiene su propia copia del índice (para esconder lo que tapa la ropa sin tocar a los demás personajes).
    const g = mallas.cuerpo.geometry, g2 = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) g2.setAttribute(k, a);
    g2.setIndex(g.index); g2.groups = g.groups; g2.boundingSphere = g.boundingSphere; g2.userData.indice = g.index;
    mallas.cuerpo.geometry = g2;
    mallas.cuerpo.userData.geometriaPropia = true;   // el rostro (src/cabeza.js) puede cambiarle la posición sin copiarla
    mallas.pelo = null; mallas.barba = null;
    // Materiales propios de este personaje (se tiñen sin afectar a otros).
    mats.piel = material(mallas.cuerpo.material, { rugosidad: 0.8 });
    mallas.cuerpo.material = mats.piel;
    mats.ojos = material(mallas.ojos.material, { rugosidad: 0.35 });
    mats.ojos.emissive = new THREE.Color(1, 1, 1);   // el emissiveMap (solo el iris) pone el color del brillo
    mats.ojos.emissiveIntensity = BRILLO_OJOS;
    mallas.ojos.material = mats.ojos;
    // Pelo, cejas y barba: cada malla guarda su textura (hay dos atlas de pelo) y se tiñe con el mismo color.
    mats.pelos = [];
    for (const traje of Object.keys(TRAJES)) {
      const m0 = [...mallas.ropa].find(([k]) => k.startsWith(traje + ':'))?.[1];
      mats[traje] = material(m0.material, { rugosidad: 0.9 });
      for (const [k, m] of mallas.ropa) if (k.startsWith(traje + ':')) m.material = mats[traje];
    }
    // Ranuras para las armas: en la palma, con la escala que esperan las armas del juego (hechas para KayKit).
    huesos.get('hand_r').add(slots.der);
    huesos.get('hand_l').add(slots.izq);
    // Z arriba (Unreal) → Y arriba ya viene en el nodo root. Se escala a la altura del juego.
    modelo.add(raizMaestra);
    const caja = new THREE.Box3().setFromObject(mallas.cuerpo, true);
    const alto = caja.max.y - caja.min.y || 1.8;
    raizMaestra.scale.setScalar((ap.sexo === 'm' ? ALTURA_HUMANO * 0.96 : ALTURA_HUMANO) / alto);
    if (ap.estilo === 'heroe') altoPelvis = ponerMedidas(huesos, raizMaestra.scale.x);
    modelo.updateMatrixWorld(true);
    ajustarSlot(slots.der, 'r'); ajustarSlot(slots.izq, 'l');
    // Reposo visto desde el modelo y en metros (los huesos recién clonados están en reposo; después ya no).
    const inv = modelo.matrixWorld.clone().invert();
    reposoModelo = new Map([...huesos].map(([n, b]) => [n, new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld)]));
  }
  function protagonista() {
    if (prota) return prota;
    const { p } = d.guia || (d.guia = reposo(mallas.cuerpo, mundoReposo)), k = esqueleto.scale.x;
    const si = mallas.cuerpo.geometry.attributes.skinIndex, sw = mallas.cuerpo.geometry.attributes.skinWeight, nombres = mallas.cuerpo.skeleton.bones.map((b) => b.name);
    const guia = { pos: p.map((v) => v * k), pesos: (i) => [0, 1, 2, 3].map((j) => [nombres[si.getComponent(i, j)], sw.getComponent(i, j)]).filter(([, w]) => w > 0) };
    return prota = crearProtagonista({ modelo, huesos, reposo: reposoModelo, sexo: ap.sexo, guia });
  }

  // Ranura de arma en la palma, con los mismos ejes que la de KayKit (para que las armas de avatar.js calcen):
  // X = hacia donde apuntan los dedos, Y = sale del puño por el lado del índice (por ahí sale la hoja),
  // Z = el dorso de la mano. Se arma desde la posición de reposo de los dedos, así que no depende de la animación.
  // Las armas vienen escaladas por 1/ESCALA_AVATAR (hechas para KayKit, 0,8): la ranura deja su escala en 0,8.
  function ajustarSlot(slot, lado) {
    const p = (n) => huesos.get(`${n}_${lado}`).position;
    const dedos = new THREE.Vector3().addVectors(p('index_01'), p('pinky_01')).multiplyScalar(0.5);
    const x = dedos.clone().normalize();
    const y = new THREE.Vector3().subVectors(p('index_01'), p('pinky_01'));
    y.addScaledVector(x, -y.dot(x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    // En la mano derecha Z queda en el dorso. En la izquierda (espejo) queda en la palma: la antorcha es simétrica.
    slot.userData.pulgarEnZ = +z.dot(p('thumb_01')).toFixed(3);
    slot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    // Centro del puño: un poco antes de los nudillos y hacia la palma.
    slot.position.copy(dedos).multiplyScalar(0.62).addScaledVector(z, -0.022);
    const sMano = new THREE.Vector3(); huesos.get(`hand_${lado}`).getWorldScale(sMano);
    slot.scale.setScalar(0.8 / sMano.x);
  }

  // ¿Qué triángulos del cuerpo quedan tapados por la ropa puesta? Se calcula en la pose de reposo, una vez por
  // combinación de prendas, y se comparte entre todos los personajes del mismo sexo.
  function esconderCuerpo(visibles) {
    const clave = visibles.map((m) => m.userData.clave).sort().join('|');
    let indice = d.ocultos.get(clave);
    if (!indice) {
      const rep = (m, k) => { if (!d.reposos.has(k)) d.reposos.set(k, reposo(m, mundoReposo)); return d.reposos.get(k); };
      // Un punto de piel está tapado si hay tela justo encima o justo debajo (hasta 9 cm, porque el cuerpo superhéroe
      // es más ancho y atraviesa la tela). «Justo» = el desvío a lo largo de la tela es menor que 3 cm: así la piel
      // que sigue después del borde de una manga o del pantalón no se esconde (quedaría un hueco).
      // Además la tela tiene que ir en paralelo a la piel (normales a menos de ~45°): el canto de una manga o de un
      // cinturón mira a lo largo del brazo o del cuerpo, y sin esto borraba 9 cm de piel más allá del borde.
      const { p: pc, n: npc } = rep(mallas.cuerpo, 'cuerpo');
      const CELDA = 0.09, R2 = CELDA * CELDA, T2 = 0.025 * 0.025, PARALELO = 0.7;
      const grilla = new Map();
      const llave = (x, y, z) => `${Math.floor(x / CELDA)},${Math.floor(y / CELDA)},${Math.floor(z / CELDA)}`;
      const meter = (x, y, z, nx, ny, nz) => {
        const k = llave(x, y, z), largo = Math.hypot(nx, ny, nz) || 1;   // la normal de un punto medio es un promedio: se normaliza
        let l = grilla.get(k); if (!l) grilla.set(k, l = []); l.push(x, y, z, nx / largo, ny / largo, nz / largo);
      };
      for (const m of visibles) {
        const { p, n } = rep(m, m.userData.clave);
        for (let i = 0; i < p.length; i += 3) meter(p[i], p[i + 1], p[i + 2], n[i], n[i + 1], n[i + 2]);
        // En las zonas planas la tela tiene pocos vértices: se suman el centro y los puntos medios de cada triángulo.
        const ix = m.geometry.index.array;
        const medio = (a, b, c, wa, wb, wc) => meter(
          p[a * 3] * wa + p[b * 3] * wb + p[c * 3] * wc, p[a * 3 + 1] * wa + p[b * 3 + 1] * wb + p[c * 3 + 1] * wc, p[a * 3 + 2] * wa + p[b * 3 + 2] * wb + p[c * 3 + 2] * wc,
          n[a * 3] * wa + n[b * 3] * wb + n[c * 3] * wc, n[a * 3 + 1] * wa + n[b * 3 + 1] * wb + n[c * 3 + 1] * wc, n[a * 3 + 2] * wa + n[b * 3 + 2] * wb + n[c * 3 + 2] * wc);
        for (let t = 0; t < ix.length; t += 3) {
          const a = ix[t], b = ix[t + 1], c = ix[t + 2];
          medio(a, b, c, 1 / 3, 1 / 3, 1 / 3); medio(a, b, c, 0.5, 0.5, 0); medio(a, b, c, 0, 0.5, 0.5); medio(a, b, c, 0.5, 0, 0.5);
        }
      }
      const n = pc.length / 3, tapado = new Uint8Array(n);
      // La cara y el cuello no se esconden nunca (el borde de un cuello de camisa los tomaba por tapados).
      const geoC = mallas.cuerpo.geometry, si = geoC.attributes.skinIndex, sw = geoC.attributes.skinWeight;
      const protegidos = new Set(mallas.cuerpo.skeleton.bones.map((b, i) => (b.name === 'Head' || b.name === 'neck_01' ? i : -1)).filter((i) => i >= 0));
      for (let i = 0; i < n; i++) {
        let mejor = 0, hueso = -1;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > mejor) { mejor = w; hueso = si.getComponent(i, k); } }
        if (protegidos.has(hueso)) continue;
        const x = pc[i * 3], y = pc[i * 3 + 1], z = pc[i * 3 + 2];
        const sx = npc[i * 3], sy = npc[i * 3 + 1], sz = npc[i * 3 + 2];
        const cx = Math.floor(x / CELDA), cy = Math.floor(y / CELDA), cz = Math.floor(z / CELDA);
        buscar: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const l = grilla.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
          for (let j = 0; j < l.length; j += 6) {
            const dx = x - l[j], dy = y - l[j + 1], dz = z - l[j + 2];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > R2) continue;
            if (Math.abs(sx * l[j + 3] + sy * l[j + 4] + sz * l[j + 5]) < PARALELO) continue;
            const dn = dx * l[j + 3] + dy * l[j + 4] + dz * l[j + 5];
            if (d2 - dn * dn < T2) { tapado[i] = 1; break buscar; }
          }
        }
      }
      const orig = mallas.cuerpo.geometry.userData.indice.array;
      const queda = [];
      for (let t = 0; t < orig.length; t += 3) {
        const a = orig[t], b = orig[t + 1], c = orig[t + 2];
        if (!(tapado[a] && tapado[b] && tapado[c])) queda.push(a, b, c);
      }
      indice = new THREE.BufferAttribute(n > 65535 ? new Uint32Array(queda) : new Uint16Array(queda), 1);
      indice.userData = { tapados: tapado.reduce((x, y) => x + y, 0), vertices: n, triangulos: [orig.length / 3, queda.length / 3] };
      d.ocultos.set(clave, indice);
    }
    mallas.cuerpo.geometry.setIndex(indice);
  }

  // Aplica la apariencia: colores, pelo y ropa. Cambiar de sexo rearma el esqueleto (el creador lo hace en vivo).
  async function aplicar(nueva) {
    const a = conArmadura(decodificar(nueva));
    const esHeroe = a.estilo === 'heroe';
    if (esHeroe) await prepararHeroe();
    if (!esqueleto || a.sexo !== ap.sexo || esHeroe !== (ap.estilo === 'heroe')) { ap = a; d = await prepararSexo(a.sexo); armar(); }
    ap = a;
    const esProta = a.estilo === 'protagonista';
    if (esProta || esHeroe) {
      for (const m of [mallas.cuerpo, mallas.ojos, mallas.cejas, mallas.pelo, mallas.barba, ...mallas.ropa.values()]) if (m) m.visible = false;
      if (esHeroe) { heroe ||= crearHeroe({ modelo, huesos, raizHuesos: esqueleto }); heroe.aplicar(a); return ap; }
      protagonista().aplicar(a); prota.mostrar(true);
      return ap;
    }
    prota?.mostrar(false);
    mallas.cuerpo.visible = mallas.ojos.visible = true;
    // Piel
    const piel = PIELES[a.piel];
    mats.piel.map = textura(`piel_${d.s}_${piel.tex}.jpg`);
    mats.piel.color.setRGB(...piel.tinte);
    mats.piel.needsUpdate = true;
    // Ojos: el iris con el color elegido, y que brille con ese color
    const ojo = texturaOjo(OJOS[a.ojos].color);
    mats.ojos.map = ojo.mapa; mats.ojos.emissiveMap = ojo.brillo; mats.ojos.emissiveIntensity = BRILLO_OJOS;
    mats.ojos.needsUpdate = true;
    // Pelo, cejas y barba (mismo material teñido). Un peinado armado puede traer dos materiales (los dos atlas).
    const colorPelo = COLORES_PELO[a.colorPelo].color;
    const [pelo, barba, cejas] = await Promise.all([cargarPelo(PEINADOS[a.peinado]), cargarPelo(BARBAS[a.barba]), cargarPelo(cejasPara(a.cejas, a.sexo))]);
    for (const [k, g] of [['pelo', pelo], ['barba', barba], ['cejas', cejas]]) {
      if (mallas[k]) { mallas[k].parent?.remove(mallas[k]); const viejos = [].concat(mallas[k].material); mats.pelos = mats.pelos.filter((m) => !viejos.includes(m)); mallas[k] = null; }
      if (!g) continue;
      const c = clonarConEsqueleto(g.scene);
      c.traverse((o) => {
        if (!o.isSkinnedMesh || mallas[k]) return;
        reenlazar(o, huesos);
        o.material = Array.isArray(o.material) ? o.material.map((m) => material(m, { rugosidad: 0.75 })) : material(o.material, { rugosidad: 0.75 });
        mats.pelos.push(...[].concat(o.material));
        mallas[k] = o;
      });
      if (mallas[k]) (esqueleto.getObjectByName('Armature') || esqueleto).add(mallas[k]);
    }
    for (const m of mats.pelos) m.color.set(colorPelo);
    // Ropa: la variante de color de cada traje y las piezas puestas.
    for (const [traje] of Object.entries(TRAJES)) {
      mats[traje].map = textura(`${traje}_${(a.variantes?.[traje] ?? 0) + 1}.jpg`);
      mats[traje].needsUpdate = true;
    }
    const puestas = new Set(Object.values(a.ropa).map((id) => PRENDAS[id] && `${PRENDAS[id].traje}:${PRENDAS[id].pieza}`));
    // Los accesorios (tapaPiel: false) se ven, pero no esconden la piel de abajo: solo tapan a medias.
    const accesorios = new Set(Object.values(PRENDAS).filter((p) => p.tapaPiel === false).map((p) => `${p.traje}:${p.pieza}`));
    const tapan = [];
    for (const [k, m] of mallas.ropa) {
      m.userData.clave = k;
      m.visible = puestas.has(k);
      if (m.visible && !accesorios.has(k)) tapan.push(m);
    }
    esconderCuerpo(tapan);
    // Rostro: la misma deformación en todo lo que va pegado a la cara (si no, la barba o las cejas quedarían flotando).
    const forma = ROSTROS[a.rostro]?.forma;
    for (const m of [mallas.cuerpo, mallas.ojos, mallas.cejas, mallas.pelo, mallas.barba, ...[...mallas.ropa].filter(([k]) => k.includes('head')).map(([, m]) => m)]) ponerRostro(m, forma, a.sexo);
    return ap;
  }

  // Traduce un nombre de animación de KayKit al clip de este esqueleto (creándolo la primera vez).
  function mapearAnim(nombre) {
    const clip = aliasDe(base, nombre, altoPelvis);
    if (!clips.includes(clip)) clips.push(clip);
    return nombre;
  }

  armar();
  await aplicar(ap);
  return {
    modelo, clips, mapearAnim, aplicar, slots,
    get apariencia() { return ap; },
    hueso: (n) => huesos.get(n),
    get protagonista() { return ap.estilo === 'protagonista' ? prota : null; },
    get heroe() { return heroe; },
    animarExtras: (dt, registro, raiz) => (heroe || prota)?.animar(dt, registro, raiz),
    mallas,
  };
}
