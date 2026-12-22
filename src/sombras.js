// Sombras reales del sol en la isla y en la caldera (los números van en datos/sombras.js).
// - Usa el sol que ya trae cada zona: la DirectionalLight más fuerte de su grupo. No se agregan luces (agregar
//   luces en marcha recompila los materiales y congela el juego); main.js crea esto ANTES de compilar las zonas.
// - El cuadrado con sombra sigue al jugador y avanza «a saltos» de un píxel de la sombra, para que los bordes no tiemblen.
// - Cada medio segundo marca las mallas nuevas que se ven: proyectan y reciben sombra. Los suelos grandes solo la reciben.
// - La sombra redonda bajo los pies (avatar.js, criaturas.js: userData.sombraRedonda) solo se ve donde no hay sol (la cueva).
import * as THREE from 'three';
import { SOMBRAS } from '../datos/sombras.js';

const DIST = 150;   // metros del sol al centro del cuadrado: más que lo más alto que tiene que cubrir
const ARRIBA = new THREE.Vector3(0, 1, 0), CERO = new THREE.Vector3();
const vMirar = new THREE.Vector3(), vCentro = new THREE.Vector3(), vEscala = new THREE.Vector3();

// Materiales que three ilumina. MeshBasic (sombras redondas, columnas de luz, cielo) y los shaders propios (pasto,
// nubes, partículas) ni proyectan ni reciben.
const iluminado = (m) => !!m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);

function prepararSol(grupo) {
  let sol = null;
  grupo.traverse((o) => { if (o.isDirectionalLight && (!sol || o.intensity > sol.intensity)) sol = o; });
  if (!sol) return null;
  const dir = sol.position.clone().sub(sol.target.position).normalize();   // del suelo hacia el sol
  // Blanco propio: en la caldera el sol comparte el suyo con la luz de rebote, que no debe moverse.
  const blanco = new THREE.Object3D();
  blanco.position.copy(sol.target.position);
  grupo.add(blanco);
  sol.target = blanco;
  sol.position.copy(blanco.position).addScaledVector(dir, DIST);
  sol.castShadow = SOMBRAS.activas;
  const s = sol.shadow, m = SOMBRAS.area / 2, c = s.camera;
  s.mapSize.set(SOMBRAS.mapa, SOMBRAS.mapa);
  s.bias = SOMBRAS.sesgo;
  s.normalBias = SOMBRAS.sesgoNormal;
  s.radius = SOMBRAS.suavidad;
  s.intensity = SOMBRAS.fuerza;
  Object.assign(c, { left: -m, right: m, top: m, bottom: -m, near: 1, far: DIST * 2 });
  c.updateProjectionMatrix();
  // Giro de la cámara de la sombra (mira del sol al suelo, como la orienta three): sirve para los saltos de un píxel.
  const giro = new THREE.Matrix4().lookAt(dir, CERO, ARRIBA);
  const alSol = giro.clone().transpose();   // es solo un giro: su inversa es la transpuesta
  return { sol, blanco, dir, giro, alSol, grupo };
}

/**
 * zonas: { nombreDeZona: grupo } (isla y volcán). Devuelve { actualizar(dt, zona, pos), marcar(raiz), soles }.
 * pos: los pies del jugador (o null en la pantalla de inicio: entonces sigue a la cámara).
 */
export function crearSombras(renderer, escena, camara, zonas) {
  renderer.shadowMap.enabled = SOMBRAS.activas;
  renderer.shadowMap.type = THREE.PCFShadowMap;   // desde r182 ya es suave (PCFSoftShadowMap avisa y cae aquí)
  const soles = {};
  for (const [nombre, grupo] of Object.entries(zonas)) soles[nombre] = prepararSol(grupo);
  const redondas = new Set();
  let redondasVisibles = true, reloj = 0, zonaPrevia = null;

  function marcarUna(o) {
    if (o.userData.sombra !== undefined) return;
    o.userData.sombra = true;
    if (o.userData.sombraRedonda) { redondas.add(o); o.material.visible = redondasVisibles; return; }
    if (!(o.isMesh || o.isSkinnedMesh || o.isInstancedMesh)) return;
    const mats = [].concat(o.material);
    if (!mats.some(iluminado)) return;
    o.receiveShadow = true;
    if (mats.every((mt) => mt.transparent && mt.opacity < 0.6)) return;   // vidrios y brillos: no tapan el sol
    const g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    o.getWorldScale(vEscala);
    // En una InstancedMesh, geometry.boundingSphere es UNA copia (un árbol), no el bosque entero.
    if (g.boundingSphere.radius * Math.max(vEscala.x, vEscala.y, vEscala.z) > SOMBRAS.grande) return;
    o.castShadow = true;
  }
  function marcar(raiz = escena) { raiz.traverseVisible(marcarUna); }

  function verRedondas(si) {
    if (si === redondasVisibles) return;
    redondasVisibles = si;
    for (const o of redondas) { if (o.parent) o.material.visible = si; else redondas.delete(o); }
  }

  function seguir(z, pos) {
    // Centro: los pies (o la cámara) más un poco hacia donde mira la cámara, en coordenadas del grupo de la zona.
    camara.getWorldDirection(vMirar); vMirar.y = 0;
    if (vMirar.lengthSq() > 1e-6) vMirar.normalize();
    const a = SOMBRAS.area * SOMBRAS.adelante, p = pos ?? camara.position, gp = z.grupo.position;
    vCentro.set(p.x + vMirar.x * a - gp.x, (pos ? p.y : 0) - gp.y, p.z + vMirar.z * a - gp.z);
    // Saltos de un píxel de la sombra, medidos en el plano de la cámara del sol.
    const px = SOMBRAS.area / SOMBRAS.mapa;
    vCentro.applyMatrix4(z.alSol);
    vCentro.x = Math.round(vCentro.x / px) * px;
    vCentro.y = Math.round(vCentro.y / px) * px;
    vCentro.applyMatrix4(z.giro);
    z.blanco.position.copy(vCentro);
    z.sol.position.copy(vCentro).addScaledVector(z.dir, DIST);
  }

  function actualizar(dt, zona, pos) {
    const z = SOMBRAS.activas ? soles[zona] : null;
    verRedondas(!z);
    if (!z) { zonaPrevia = zona; return; }
    seguir(z, pos);
    reloj -= dt;
    // Al llegar a la zona se marca enseguida (si no, medio segundo con las dos sombras).
    if (reloj <= 0 || zona !== zonaPrevia) { reloj = SOMBRAS.cadaSeg; zonaPrevia = zona; marcar(); }
  }

  return { actualizar, marcar, soles, get redondasVisibles() { return redondasVisibles; } };
}
