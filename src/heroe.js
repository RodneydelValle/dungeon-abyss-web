// El héroe: modelo de pocos polígonos (modelos/heroe/heroe.glb) sobre el esqueleto de personaje_modular.js.
// - Trae sus propias medidas: al ponerlo, los huesos del personaje se corren a ellas (ponerMedidas). Los giros de las
//   animaciones son los mismos, así que usa todos los clips del juego.
// - El .glb viene con el color por triángulo y una textura de sombras suaves ya calculadas. Cada zona de color es un
//   material del .glb (pelo, piel, rojo = bufanda, tela, ribete, pantalon, cuero, metal, oro, iris…).
// - El cuerpo viene completo, en bóxer, y la ropa y los peinados son piezas aparte. El nombre de cada material dice de qué
//   pieza es y cuáles la tapan: zona@pieza:lo,que,la,tapa («a+b» = la tapan entre las dos). Lo tapado no se dibuja, así la
//   piel no asoma por la ropa. Cada peinado trae además su copia de la piel de frente y sienes, con su propia sombra.
// - Todo se junta en UNA malla con dos materiales (el segundo, a dos caras, para bufanda, hombreras y ribete).
// Los colores, peinados y piezas que se pueden elegir están en datos/heroe.js.
import * as THREE from 'three';
import { cargar } from './recursos.js';
import { limitar } from './util.js';
import { COLORES_PELO, colorPiel, colorOjos } from '../datos/apariencia.js';
import { TUNICAS, PANOS, CUEROS, METALES } from '../datos/protagonista.js';
import { HEROE_BASE, ROPA_BASE, LIBRES, PEINADOS_H, PIEZAS_H, CAMISAS, CHALECOS, BOXERS } from '../datos/heroe.js';
import { imagenBocas, gestoDe, GESTOS, BOCA_UNIFORMES, BOCA_PINTAR } from './boca.js';

const OJO = ['blanco', 'iris', 'pestana'];
const PIEL = new THREE.Color('#f3a06c');   // color parejo con que se pintó la piel
const ORIGINAL = { ...HEROE_BASE, ...ROPA_BASE, ...LIBRES };
const luz = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// ---------- lo que comparten todos los héroes ----------
// Al cambiar el .glb, subir el número: si no, un navegador que ya entró a la web puede juntar el código nuevo con el modelo viejo.
const MODELO = 'modelos/heroe/heroe.glb?v=3';
let listo = null, D = null;
export function prepararHeroe() {
  if (!listo) listo = cargar(MODELO).then((g) => {
    g.scene.updateMatrixWorld(true);
    const mallas = []; g.scene.traverse((o) => { if (o.isSkinnedMesh) mallas.push(o); });
    const partes = new Map(mallas.map((m) => { const [zona, r] = m.material.name.split('@'), [pieza, tapan] = r.split(':'); return [m, { zona, pieza, tapan: tapan ? tapan.split(',') : [] }]; }));
    const zonaDe = (m) => partes.get(m).zona;
    const n = mallas.reduce((q, m) => q + m.geometry.attributes.position.count, 0), hueso = mallas[0].skeleton;
    const d = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), base: new Float32Array(n * 3), ojo: new Float32Array(n).fill(-1), si: new Uint8Array(n * 4), sw: new Float32Array(n * 4), zonas: {}, partes: [] };
    const blanco = mallas.find((m) => zonaDe(m) === 'blanco').geometry; blanco.computeBoundingBox();
    const y0 = blanco.boundingBox.min.y, alto = blanco.boundingBox.max.y - y0;
    let i = 0;
    for (const m of mallas) {
      const a = m.geometry.attributes, z = zonaDe(m), desde = i;
      let suma = [0, 0, 0];
      for (let j = 0; j < a.position.count; j++, i++) {
        d.pos.set([a.position.getX(j), a.position.getY(j), a.position.getZ(j)], i * 3); d.nor.set([a.normal.getX(j), a.normal.getY(j), a.normal.getZ(j)], i * 3); d.uv.set([a.uv.getX(j), a.uv.getY(j)], i * 2);
        const c = [a.color.getX(j), a.color.getY(j), a.color.getZ(j)]; d.base.set(c, i * 3); suma = suma.map((s, k) => s + c[k]);
        for (let k = 0; k < 4; k++) { d.si[i * 4 + k] = a.skinIndex.getComponent(j, k); d.sw[i * 4 + k] = a.skinWeight.getComponent(j, k); }
        if (z === 'tinta') d.ojo[i] = -2;   // cejas y la línea de la boca del modelo (esa la tapa la boca 2D)
        else if (OJO.includes(z)) d.ojo[i] = Math.max(0, (d.pos[i * 3 + 1] - y0) / alto);   // 0 = párpado de abajo, 1 = arriba
      }
      (d.zonas[z] ||= []).push({ desde, hasta: i, suma, n: i - desde }); d.partes.push({ ...partes.get(m), desde, hasta: i });
    }
    for (const [z, q] of Object.entries(d.zonas)) { const l = z === 'pelo' ? q.slice(0, 1) : q; const n2 = l.reduce((q, r) => q + r.n, 0); q.luz = luz(...[0, 1, 2].map((k) => l.reduce((q, r) => q + r.suma[k], 0) / n2)); }   // el pelo se mide con el Rebelde: los demás peinados ya traen su sombra en el color
    const fijo = (arr, k, norm) => new THREE.BufferAttribute(arr, k, norm);
    d.atributos = { position: fijo(d.pos, 3), normal: fijo(d.nor, 3), uv: fijo(d.uv, 2), ojo: fijo(d.ojo, 1), skinIndex: fijo(d.si, 4), skinWeight: fijo(d.sw, 4) };
    d.huesos = hueso.bones.map((b, k) => ({ nombre: b.name, pos: b.position.clone(), inversa: hueso.boneInverses[k].clone() }));
    d.mapa = mallas[0].material.map; d.mapa.anisotropy = 4;
    d.tope = topes(d);
    return D = d;
  });
  return listo;
}
// Puntos que sobresalen (nuca, codos, talones…): con ellos se mide si algo se hunde en el piso al rodar o caer. El pelo
// cuenta solo hasta la nuca (BLANDO): sus puntas se aplastan contra el piso; si no, el cuerpo quedaba flotando sobre ellas.
const BLANDO = 0.46;
function topes(d) {
  const dir = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) dir.push([x, y, z]);
  const mejor = new Map(), pelo = d.zonas.pelo[0], centro = [0, 0, 0], p = [0, 0, 0], lista = [];
  for (let i = pelo.desde; i < pelo.hasta; i++) for (let k = 0; k < 3; k++) centro[k] += d.pos[i * 3 + k] / (pelo.hasta - pelo.desde);
  const FIRME = ['cuerpo', 'cabeza', 'peinado-rebelde'], firme = d.partes.filter((r) => FIRME.includes(r.pieza)).at(-1).hasta;   // los demás peinados no cuentan
  for (let i = 0; i < d.n; i++) {
    if (i >= firme && !d.partes.some((r) => FIRME.includes(r.pieza) && i >= r.desde && i < r.hasta)) continue;
    let h = 0; for (let k = 1; k < 4; k++) if (d.sw[i * 4 + k] > d.sw[i * 4 + h]) h = k;
    const b = d.si[i * 4 + h], k = i >= pelo.desde && i < pelo.hasta ? BLANDO : 1; if (!mejor.has(b)) mejor.set(b, dir.map(() => [-1e9, 0]));
    for (let q = 0; q < 3; q++) p[q] = centro[q] + (d.pos[i * 3 + q] - centro[q]) * k;
    lista[i] = k === 1 ? null : p.slice();
    mejor.get(b).forEach((m, q) => { const v = p[0] * dir[q][0] + p[1] * dir[q][1] + p[2] * dir[q][2]; if (v > m[0]) { m[0] = v; m[1] = i; } });
  }
  return [...mejor].flatMap(([b, l]) => [...new Set(l.map((m) => m[1]))].map((i) => ({ b, p: new THREE.Vector3().fromArray(lista[i] || d.pos, lista[i] ? 0 : i * 3).applyMatrix4(d.huesos[b].inversa) })));
}

// Corre los huesos del personaje (recién clonados) a las medidas del héroe. escala = la de la raíz del esqueleto.
// Devuelve la altura de la cadera, para que las animaciones queden a su altura.
export function ponerMedidas(huesos, escala) {
  for (const h of D.huesos) huesos.get(h.nombre)?.position.copy(h.pos).divideScalar(escala);
  return huesos.get('pelvis').position.z;
}

// ---------- colores ----------
const cacheColor = new Map();
function geometria(ap) {
  const puestas = PIEZAS_H.filter((p) => ap.piezas[p.id]).map((p) => p.id), peinado = 'peinado-' + PEINADOS_H[ap.peinado].id;
  const clave = Object.keys(ORIGINAL).map((k) => ap[k]).join() + puestas.join() + peinado;
  if (!cacheColor.has(clave)) {
    if (cacheColor.size > 30) cacheColor.delete(cacheColor.keys().next().value);   // el creador prueba muchos
    const co = D.base.slice(), c = new THREE.Color();
    // Repinta una zona con otro color, guardando lo claro y lo oscuro de cada triángulo.
    const pintar = (zona, hex) => { const l = D.zonas[zona]; if (!l) return; c.set(hex); for (const z of l) for (let i = z.desde; i < z.hasta; i++) { const k = limitar(luz(co[i * 3], co[i * 3 + 1], co[i * 3 + 2]) / l.luz, 0, 2.2); co[i * 3] = Math.min(1, c.r * k); co[i * 3 + 1] = Math.min(1, c.g * k); co[i * 3 + 2] = Math.min(1, c.b * k); } };
    const cambia = (campo) => ap[campo] !== ORIGINAL[campo];
    if (cambia('piel') || ap.pielLibre) { c.set(colorPiel(ap)); for (const z of D.zonas.piel) for (let i = z.desde; i < z.hasta; i++) { co[i * 3] = Math.min(1, co[i * 3] * c.r / PIEL.r); co[i * 3 + 1] = Math.min(1, co[i * 3 + 1] * c.g / PIEL.g); co[i * 3 + 2] = Math.min(1, co[i * 3 + 2] * c.b / PIEL.b); } }
    if (cambia('colorPelo')) pintar('pelo', COLORES_PELO[ap.colorPelo].color);
    if (cambia('ojos') || ap.ojosLibre) pintar('iris', colorOjos(ap));
    if (cambia('tunica')) { const t = TUNICAS[ap.tunica]; pintar('tela', t.color); pintar('ribete', t.ribete); pintar('pantalon', t.pantalon); }
    if (cambia('pano')) pintar('rojo', PANOS[ap.pano].color);
    if (cambia('colorCamisa')) pintar('lino', CAMISAS[ap.colorCamisa].color);
    if (cambia('colorChaleco')) pintar('jubon', CHALECOS[ap.colorChaleco].color);
    if (cambia('colorBoxer')) pintar('boxer', BOXERS[ap.colorBoxer].color);
    if (cambia('cuero')) pintar('cuero', CUEROS[ap.cuero].color);
    if (cambia('metal')) { pintar('metal', METALES[ap.metal].color); pintar('oro', METALES[ap.metal].hebilla); }
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(D.atributos)) g.setAttribute(k, a);
    g.setAttribute('color', new THREE.BufferAttribute(co, 3));
    // Se dibujan la cabeza, las piezas puestas y la piel que ninguna tapa. La ropa va a dos caras.
    const ver = D.partes.filter((r) => !r.tapan.some((q) => q.split('+').every((x) => puestas.includes(x))) && (r.pieza === 'cuerpo' || r.pieza === 'cabeza' || r.pieza === peinado || (r.pieza === 'boxer' ? !puestas.includes('pantalon') : puestas.includes(r.pieza))));
    const una = ver.filter((r) => ['cuerpo', 'cabeza', peinado].includes(r.pieza)), dos = ver.filter((r) => !una.includes(r)), ind = [];
    for (const r of [...una, ...dos]) for (let i = r.desde; i < r.hasta; i++) ind.push(i);
    const nUna = una.reduce((q, r) => q + r.hasta - r.desde, 0);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ind), 1)); g.addGroup(0, nUna, 0); g.addGroup(nUna, ind.length - nUna, 1); g.computeBoundingSphere();
    cacheColor.set(clave, g);
  }
  return cacheColor.get(clave);
}

// ---------- material ----------
// Va pintado, así que la luz del juego se le aplica suave: guarda algo de su color a oscuras (PROPIO) y la antorcha, que
// cuelga justo encima, no le quema el pelo ni le deja la cara negra (TOPE = lo más que aclara una luz).
// cierra (0-1) baja los párpados: sobre los ojos se pinta piel, con la pestaña en el borde.
const PROPIO = 0.42, TOPE = 0.9;
function material(lado, cierra, piel, boca) {   // boca: solo la lleva el material de la cara (el de la ropa no)
  const m = new THREE.MeshStandardMaterial({ map: D.mapa, vertexColors: true, roughness: 0.9, metalness: 0, side: lado });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.cierra = cierra; sh.uniforms.colorPiel = piel;
    if (boca) { sh.uniforms.boca = boca; sh.uniforms.bocas = { value: imagenBocas() }; }
    sh.vertexShader = `attribute float ojo;\nvarying float vOjo;\n${boca ? 'varying vec3 vReposo;\n' : ''}` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vOjo = ojo;${boca ? '\n  vReposo = position;' : ''}`);
    sh.fragmentShader = `varying float vOjo;\nuniform float cierra;\nuniform vec3 colorPiel;\n${boca ? BOCA_UNIFORMES : ''}` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vOjo > -0.5 && cierra > 0.01) { float borde = mix(1.4, 0.0, cierra); if (vOjo > borde) diffuseColor.rgb = vOjo < borde + 0.2 ? vec3(0.012, 0.004, 0.004) : colorPiel; }${boca ? '\n  float esTinta = step(vOjo, -1.5);' + BOCA_PINTAR : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 pesoLuz = vec3(0.2126, 0.7152, 0.0722); float llega = dot(reflectedLight.directDiffuse, pesoLuz) / (dot(diffuseColor.rgb, pesoLuz) + 0.0005);
    float baja = 1.0 / (1.0 + llega / ${TOPE.toFixed(2)}); reflectedLight.directDiffuse *= baja; reflectedLight.directSpecular *= baja * 0.5; totalEmissiveRadiance += diffuseColor.rgb * ${PROPIO.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => (boca ? 'heroe-boca' : 'heroe');
  return m;
}

const ALZA = 0.05;   // radianes que alza la cabeza (los clips la traen gacha y la cámara mira desde arriba)
// modelo: grupo del personaje · huesos: Map nombre → hueso (ya con ponerMedidas) · raizHuesos: lo que cuelga de modelo
export function crearHeroe({ modelo, huesos, raizHuesos }) {
  const escala = new THREE.Matrix4().makeScale(...[0, 0, 0].map(() => 1 / raizHuesos.scale.x));
  const esqueleto = new THREE.Skeleton(D.huesos.map((h) => huesos.get(h.nombre)), D.huesos.map((h) => escala.clone().multiply(h.inversa)));
  const cierra = { value: 0 }, piel = { value: new THREE.Color() }, boca = { value: 0 };
  const cuerpo = new THREE.SkinnedMesh(new THREE.BufferGeometry(), [material(THREE.FrontSide, cierra, piel, boca), material(THREE.DoubleSide, cierra, piel)]);
  cuerpo.name = 'heroe'; cuerpo.frustumCulled = false; cuerpo.renderOrder = 2;   // después de su sombra redonda (src/avatar.js)
  cuerpo.bind(esqueleto, new THREE.Matrix4()); modelo.add(cuerpo);

  function aplicar(a) { cuerpo.geometry = geometria(a); piel.value.set(a.piel === HEROE_BASE.piel && !a.pielLibre ? PIEL : colorPiel(a)); }

  // ---- movimiento propio: pestañeo, cabeza y no hundirse en el piso ----
  const cab = huesos.get('Head'), qClip = new THREE.Quaternion(), qPuesto = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eje = new THREE.Vector3(), v = new THREE.Vector3();
  let pestaneo = 2 + Math.random() * 3, dolor = 0, nAntes = -1, sube = 0, tAnim = 0, gestoFijo = null;
  function alzarCabeza() {
    if (cab.quaternion.equals(qPuesto)) cab.quaternion.copy(qClip); else qClip.copy(cab.quaternion);   // si el clip no la movió, no se acumula
    cab.getWorldQuaternion(q1).invert(); modelo.getWorldQuaternion(q2); eje.set(1, 0, 0).applyQuaternion(q1.multiply(q2));
    cab.quaternion.multiply(q2.setFromAxisAngle(eje, -ALZA)); qPuesto.copy(cab.quaternion);
  }
  // Al rodar y al caer muerto, la cabeza y la espalda atravesaban el piso: el cuerpo sube justo lo que se hunde.
  function apoyar(dt, midiendo) {
    let falta = 0;
    if (midiendo) {
      modelo.updateWorldMatrix(true, true); const piso = modelo.getWorldPosition(v).y; let min = 0;
      for (const t of D.tope) min = Math.min(min, v.copy(t.p).multiplyScalar(1 / raizHuesos.scale.x).applyMatrix4(esqueleto.bones[t.b].matrixWorld).y - piso - sube);
      falta = -min;
    }
    sube = Math.max(falta, sube - dt * 1.6); raizHuesos.position.y = sube;
  }
  function animar(dt, registro) {
    if (!cuerpo.visible) return;
    const an = registro?.anim || '', muere = /^Death/.test(an), rueda = /^Dodge/.test(an);
    if (!muere && !rueda) alzarCabeza();
    if (muere || rueda || sube > 0) apoyar(dt, muere || rueda);
    if (registro && registro.n !== nAntes) { nAntes = registro.n; tAnim = 0; if (/^Hit/.test(an)) dolor = 0.4; }
    tAnim += dt; if (gestoFijo === null) boca.value = GESTOS.indexOf(gestoDe(an, tAnim));
    dolor -= dt; pestaneo -= dt; if (pestaneo < -0.14) pestaneo = 2.2 + Math.random() * 3.6;
    const meta = muere ? 1 : dolor > 0 ? 0.85 : pestaneo < 0 ? 1 : 0;
    cierra.value += (meta - cierra.value) * Math.min(1, dt * 32);
  }
  // Deja una boca fija (el nombre está en GESTOS, src/boca.js) o, con null, la que toque según lo que hace.
  function gesto(g) { gestoFijo = g; if (g !== null) boca.value = Math.max(0, GESTOS.indexOf(g)); }
  function mostrar(si) { cuerpo.visible = si; }
  function quitar() { cuerpo.removeFromParent(); cuerpo.material.forEach((m) => m.dispose()); esqueleto.dispose(); raizHuesos.position.y = 0; }
  return { cuerpo, aplicar, animar, mostrar, gesto, boca, quitar, cierra, get sube() { return sube; }, get triangulos() { return cuerpo.geometry.index.count / 3; } };
}
