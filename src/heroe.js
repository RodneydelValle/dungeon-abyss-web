// El héroe: modelo de pocos polígonos (modelos/heroe/heroe.glb) sobre el esqueleto de personaje_modular.js.
// - Trae sus propias medidas: al ponerlo, los huesos del personaje se corren a ellas (ponerMedidas). Los giros de las
//   animaciones son los mismos, así que usa todos los clips del juego.
// - El .glb viene con el color por triángulo y una textura de sombras suaves ya calculadas. Cada zona de color es un
//   material del .glb (pelo, piel, rojo = bufanda, tela, ribete, pantalon, cuero, metal, oro, iris…).
// - Todo se junta en UNA malla con dos materiales (el segundo, a dos caras, para bufanda, hombreras y ribete).
// Los colores que se pueden elegir están en datos/heroe.js.
import * as THREE from 'three';
import { cargar } from './recursos.js';
import { limitar } from './util.js';
import { OJOS, COLORES_PELO } from '../datos/apariencia.js';
import { PIELES_P, TUNICAS, PANOS, CUEROS, METALES } from '../datos/protagonista.js';
import { HEROE_BASE } from '../datos/heroe.js';

const DOBLES = ['rojo', 'metal', 'ribete'], OJO = ['blanco', 'iris', 'pestana'];
const PIEL = new THREE.Color('#f3a06c');   // color parejo con que se pintó la piel
const luz = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// ---------- lo que comparten todos los héroes ----------
let listo = null, D = null;
export function prepararHeroe() {
  if (!listo) listo = cargar('modelos/heroe/heroe.glb').then((g) => {
    g.scene.updateMatrixWorld(true);
    const mallas = []; g.scene.traverse((o) => { if (o.isSkinnedMesh) mallas.push(o); });
    mallas.sort((a, b) => DOBLES.includes(a.material.name) - DOBLES.includes(b.material.name));
    const n = mallas.reduce((q, m) => q + m.geometry.attributes.position.count, 0), hueso = mallas[0].skeleton;
    const d = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), base: new Float32Array(n * 3), ojo: new Float32Array(n).fill(-1), si: new Uint8Array(n * 4), sw: new Float32Array(n * 4), zonas: {}, corte: 0 };
    const blanco = mallas.find((m) => m.material.name === 'blanco').geometry; blanco.computeBoundingBox();
    const y0 = blanco.boundingBox.min.y, alto = blanco.boundingBox.max.y - y0;
    let i = 0;
    for (const m of mallas) {
      const a = m.geometry.attributes, z = m.material.name, desde = i; if (DOBLES.includes(z) && !d.corte) d.corte = i;
      let suma = [0, 0, 0];
      for (let j = 0; j < a.position.count; j++, i++) {
        d.pos.set([a.position.getX(j), a.position.getY(j), a.position.getZ(j)], i * 3); d.nor.set([a.normal.getX(j), a.normal.getY(j), a.normal.getZ(j)], i * 3); d.uv.set([a.uv.getX(j), a.uv.getY(j)], i * 2);
        const c = [a.color.getX(j), a.color.getY(j), a.color.getZ(j)]; d.base.set(c, i * 3); suma = suma.map((s, k) => s + c[k]);
        for (let k = 0; k < 4; k++) { d.si[i * 4 + k] = a.skinIndex.getComponent(j, k); d.sw[i * 4 + k] = a.skinWeight.getComponent(j, k); }
        if (OJO.includes(z)) d.ojo[i] = Math.max(0, (d.pos[i * 3 + 1] - y0) / alto);   // 0 = párpado de abajo, 1 = arriba
      }
      d.zonas[z] = { desde, hasta: i, luz: luz(...suma.map((s) => s / (i - desde))) };
    }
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
  const mejor = new Map(), pelo = d.zonas.pelo, centro = [0, 0, 0], p = [0, 0, 0], lista = [];
  for (let i = pelo.desde; i < pelo.hasta; i++) for (let k = 0; k < 3; k++) centro[k] += d.pos[i * 3 + k] / (pelo.hasta - pelo.desde);
  for (let i = 0; i < d.n; i++) {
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
  const clave = Object.keys(HEROE_BASE).map((k) => ap[k]).join();
  if (!cacheColor.has(clave)) {
    if (cacheColor.size > 30) cacheColor.delete(cacheColor.keys().next().value);   // el creador prueba muchos
    const co = D.base.slice(), c = new THREE.Color();
    // Repinta una zona con otro color, guardando lo claro y lo oscuro de cada triángulo.
    const pintar = (zona, hex) => { const z = D.zonas[zona]; c.set(hex); for (let i = z.desde; i < z.hasta; i++) { const k = limitar(luz(co[i * 3], co[i * 3 + 1], co[i * 3 + 2]) / z.luz, 0, 2.2); co[i * 3] = Math.min(1, c.r * k); co[i * 3 + 1] = Math.min(1, c.g * k); co[i * 3 + 2] = Math.min(1, c.b * k); } };
    const cambia = (campo) => ap[campo] !== HEROE_BASE[campo];
    if (cambia('piel')) { const z = D.zonas.piel; c.set(PIELES_P[ap.piel].color); for (let i = z.desde; i < z.hasta; i++) { co[i * 3] = Math.min(1, co[i * 3] * c.r / PIEL.r); co[i * 3 + 1] = Math.min(1, co[i * 3 + 1] * c.g / PIEL.g); co[i * 3 + 2] = Math.min(1, co[i * 3 + 2] * c.b / PIEL.b); } }
    if (cambia('colorPelo')) pintar('pelo', COLORES_PELO[ap.colorPelo].color);
    if (cambia('ojos')) pintar('iris', OJOS[ap.ojos].color);
    if (cambia('tunica')) { const t = TUNICAS[ap.tunica]; pintar('tela', t.color); pintar('ribete', t.ribete); pintar('pantalon', t.pantalon); }
    if (cambia('pano')) pintar('rojo', PANOS[ap.pano].color);
    if (cambia('cuero')) pintar('cuero', CUEROS[ap.cuero].color);
    if (cambia('metal')) { pintar('metal', METALES[ap.metal].color); pintar('oro', METALES[ap.metal].hebilla); }
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(D.atributos)) g.setAttribute(k, a);
    g.setAttribute('color', new THREE.BufferAttribute(co, 3));
    g.addGroup(0, D.corte, 0); g.addGroup(D.corte, D.n - D.corte, 1); g.computeBoundingSphere();
    cacheColor.set(clave, g);
  }
  return cacheColor.get(clave);
}

// ---------- material ----------
// Va pintado, así que la luz del juego se le aplica suave: guarda algo de su color a oscuras (PROPIO) y la antorcha, que
// cuelga justo encima, no le quema el pelo ni le deja la cara negra (TOPE = lo más que aclara una luz).
// cierra (0-1) baja los párpados: sobre los ojos se pinta piel, con la pestaña en el borde.
const PROPIO = 0.42, TOPE = 0.9;
function material(lado, cierra, piel) {
  const m = new THREE.MeshStandardMaterial({ map: D.mapa, vertexColors: true, roughness: 0.9, metalness: 0, side: lado });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.cierra = cierra; sh.uniforms.colorPiel = piel;
    sh.vertexShader = 'attribute float ojo;\nvarying float vOjo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOjo = ojo;');
    sh.fragmentShader = 'varying float vOjo;\nuniform float cierra;\nuniform vec3 colorPiel;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vOjo > -0.5 && cierra > 0.01) { float borde = mix(1.4, 0.0, cierra); if (vOjo > borde) diffuseColor.rgb = vOjo < borde + 0.2 ? vec3(0.012, 0.004, 0.004) : colorPiel; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 pesoLuz = vec3(0.2126, 0.7152, 0.0722); float llega = dot(reflectedLight.directDiffuse, pesoLuz) / (dot(diffuseColor.rgb, pesoLuz) + 0.0005);
    float baja = 1.0 / (1.0 + llega / ${TOPE.toFixed(2)}); reflectedLight.directDiffuse *= baja; reflectedLight.directSpecular *= baja * 0.5; totalEmissiveRadiance += diffuseColor.rgb * ${PROPIO.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => 'heroe';
  return m;
}

const ALZA = 0.05;   // radianes que alza la cabeza (los clips la traen gacha y la cámara mira desde arriba)
// modelo: grupo del personaje · huesos: Map nombre → hueso (ya con ponerMedidas) · raizHuesos: lo que cuelga de modelo
export function crearHeroe({ modelo, huesos, raizHuesos }) {
  const escala = new THREE.Matrix4().makeScale(...[0, 0, 0].map(() => 1 / raizHuesos.scale.x));
  const esqueleto = new THREE.Skeleton(D.huesos.map((h) => huesos.get(h.nombre)), D.huesos.map((h) => escala.clone().multiply(h.inversa)));
  const cierra = { value: 0 }, piel = { value: new THREE.Color() };
  const cuerpo = new THREE.SkinnedMesh(new THREE.BufferGeometry(), [material(THREE.FrontSide, cierra, piel), material(THREE.DoubleSide, cierra, piel)]);
  cuerpo.name = 'heroe'; cuerpo.frustumCulled = false; cuerpo.bind(esqueleto, new THREE.Matrix4()); modelo.add(cuerpo);

  function aplicar(a) { cuerpo.geometry = geometria(a); piel.value.set(a.piel === HEROE_BASE.piel ? PIEL : PIELES_P[a.piel].color); }

  // ---- movimiento propio: pestañeo, cabeza y no hundirse en el piso ----
  const cab = huesos.get('Head'), qClip = new THREE.Quaternion(), qPuesto = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eje = new THREE.Vector3(), v = new THREE.Vector3();
  let pestaneo = 2 + Math.random() * 3, dolor = 0, nAntes = -1, sube = 0;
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
    if (registro && registro.n !== nAntes) { nAntes = registro.n; if (/^Hit/.test(an)) dolor = 0.4; }
    dolor -= dt; pestaneo -= dt; if (pestaneo < -0.14) pestaneo = 2.2 + Math.random() * 3.6;
    const meta = muere ? 1 : dolor > 0 ? 0.85 : pestaneo < 0 ? 1 : 0;
    cierra.value += (meta - cierra.value) * Math.min(1, dt * 32);
  }
  function mostrar(si) { cuerpo.visible = si; }
  function quitar() { cuerpo.removeFromParent(); cuerpo.material.forEach((m) => m.dispose()); esqueleto.dispose(); raizHuesos.position.y = 0; }
  return { cuerpo, aplicar, animar, mostrar, quitar, cierra, get sube() { return sube; }, get triangulos() { return D.n / 3; } };
}
