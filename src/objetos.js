import { cofre } from './costa.js';
// Nodos de recolección (raíces, piedras, hongos, flores), hallazgos (cofres y flechas clavadas en la roca) y botín que
// sueltan las criaturas.
import * as THREE from 'three';
import { utileria } from './recursos.js';
import { MATERIALES } from '../datos/materiales.js';
import { HALLAZGOS } from '../datos/hallazgos.js';
import { azarConSemilla } from './util.js';
import { formaObjeto, aroObjeto } from './formas_objetos.js';

const CALIDO = new THREE.Color(1, 0.65, 0.3);
const RECARGA = 45;   // segundos para que un nodo agotado vuelva a dar
const USOS = 3;

// op (piso 2, La Caldera; todo opcional, sin op queda como en la cueva):
//   grupoDe(x, z): el grupo del mundo donde va lo que cae ahí (null = escena); alturaDe(x, z): el suelo en ese punto;
//   limitarPos(p, r, previo): el paso del terreno (en la caldera no deja pasar paredes, agua ni barrancos).
export async function crearObjetos(escena, cueva, op = {}) {
  const rng = azarConSemilla(99);
  const grupoDe = (x, z) => op.grupoDe?.(x, z) ?? escena;
  const alturaDe = (x, z) => op.alturaDe?.(x, z) ?? 0;
  const limitar = (p, r, previo) => (op.limitarPos ? op.limitarPos(p, r, previo) : cueva.limitarPos(p, r));
  const nodos = [];
  const botines = [];

  function raices(lado) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x4f3420, flatShading: true, roughness: 1 });
    for (let k = 0; k < 7; k++) {
      const h0 = 0.9 + rng() * 1.9, dz = (rng() - 0.5) * 1.5, colgante = k >= 5;
      const pts = [
        new THREE.Vector3(lado * 1.9, h0 + 0.4, dz),
        new THREE.Vector3(-lado * 0.05, h0, dz + (rng() - 0.5) * 0.3),
        new THREE.Vector3(-lado * (0.25 + rng() * 0.35), h0 * 0.5, dz + (rng() - 0.5) * 0.4),
      ];
      if (!colgante) pts.push(new THREE.Vector3(-lado * (0.45 + rng() * 0.5), -0.05, dz + (rng() - 0.5) * 0.5));
      const curva = new THREE.CatmullRomCurve3(pts);
      const r = colgante ? 0.025 : 0.055 + rng() * 0.04;
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 12, r, 5, false), mat));
    }
    return g;
  }

  for (const p of cueva.puntosRecurso) {
    const grupo = new THREE.Group();
    grupo.position.set(p.x, 0, p.z);
    let uso = { x: p.x, z: p.z };
    if (p.tipo === 'raiz') {
      grupo.add(raices(p.lado));
      uso = { x: p.x - p.lado * 0.9, z: p.z };
    } else if (p.tipo === 'piedra') {
      const u = await utileria('modelos/entorno/piedras.glb');
      u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
      const h = new THREE.Group(); h.add(u.escena); h.scale.setScalar(1.15); h.rotation.y = rng() * 6.28;
      grupo.add(h);
    } else if (p.tipo === 'hongo') {
      const u = await utileria('modelos/entorno/hongos.glb', { emisivo: { mallas: [''], color: '#1fb8a8', intensidad: 0.75, tinte: '#7fe6d6' } });
      u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
      const h = new THREE.Group(); h.add(u.escena); h.scale.setScalar(2.0); h.rotation.y = rng() * 6.28;
      grupo.add(h);
      const luz = new THREE.PointLight(0x40e0c8, 3, 4, 1.6); luz.position.y = 0.5; grupo.add(luz);
    } else if (p.tipo === 'flor') {
      // Calas pálidas que brillan apenas (sin luz propia, para no sumar luces: se ven por su brillo).
      const u = await utileria('modelos/entorno/calas.glb', { emisivo: { mallas: ['flores', 'espadices'], color: '#a990ff', intensidad: 0.55, tinte: '#efe8ff' } });
      u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
      const h = new THREE.Group(); h.add(u.escena); h.scale.setScalar(0.95); h.rotation.y = rng() * 6.28;
      grupo.add(h);
    }
    const mats = [];
    grupo.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
    escena.add(grupo);
    nodos.push({ tipo: p.tipo, x: uso.x, z: uso.z, usos: USOS, recarga: 0, grupo, mats, texto: `Recoger ${MATERIALES[p.tipo].nombre.toLowerCase()}` });
  }

  // ---- hallazgos (datos/hallazgos.js): nodos con `hallazgo`, de un solo uso; dan lo de `da` y vuelven a tener a los
  // `recarga` s. El cofre queda abierto mientras tanto (la tapa gira sobre su borde de atrás); las flechas desaparecen.
  // Brillan apenas (la pluma más): en la oscuridad de la cueva, si no, no se encuentran.
  const MADERA = new THREE.MeshStandardMaterial({ color: 0xb08850, flatShading: true, roughness: 1, emissive: 0xb08850, emissiveIntensity: 0.18 });
  const PLUMA = new THREE.MeshStandardMaterial({ color: 0xf2e8d4, flatShading: true, roughness: 1, side: THREE.DoubleSide, emissive: 0xf2e8d4, emissiveIntensity: 0.4 });
  const azarH = azarConSemilla(131);   // su propio azar: los hallazgos no cambian cuánto dan los nodos ni el botín
  // 2 o 3 flechas de madera clavadas en la pared que queda hacia `lado`, con la punta 40 cm adentro de la roca.
  function flechasClavadas(lado) {
    const g = new THREE.Group(), z0 = new THREE.Vector3(0, 0, 1);
    for (let k = 0, n = 2 + (azarH() < 0.5 ? 1 : 0); k < n; k++) {
      const f = new THREE.Group();
      const asta = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 6), MADERA.clone()); asta.rotation.x = Math.PI / 2;
      f.add(asta);
      for (const r of [0, Math.PI / 2]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.18), PLUMA.clone());
        p.rotation.set(Math.PI / 2, r, 0); p.position.z = -0.32;
        f.add(p);
      }
      const d = new THREE.Vector3(lado, -0.2 + azarH() * 0.35, (azarH() - 0.5) * 0.6).normalize();
      f.quaternion.setFromUnitVectors(z0, d);
      const punta = new THREE.Vector3(lado * 0.4, 1.0 + azarH() * 0.7, (azarH() - 0.5) * 0.7);
      f.position.copy(punta).addScaledVector(d, -0.4);
      g.add(f);
    }
    return g;
  }
  // Arma un hallazgo en padre (un grupo del mundo; su posición se resta). giro: hacia dónde mira el frente del cofre
  // (el modelo trae la cerradura hacia +z). uso: desde dónde se abre con E (en el mundo).
  async function hacerHallazgo(p, h, padre, giro, uso) {
    const grupo = new THREE.Group();
    grupo.position.set(p.x - padre.position.x, (p.y ?? 0) - padre.position.y, p.z - padre.position.z);   // y: el cofre sobre una repisa
    let tapa = null;
    if (h.modelo === 'cofre') {
      const c = cofre();
      tapa = c.getObjectByName('tapa');
      c.scale.setScalar(1.1);
      c.rotation.y = giro;
      grupo.add(c);
    } else grupo.add(flechasClavadas(p.lado));
    const mats = [];
    grupo.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
    padre.add(grupo);
    nodos.push({ tipo: p.tipo, hallazgo: h, x: uso.x, z: uso.z, usos: 1, usosMax: 1, recarga: 0, grupo, mats, tapa, texto: h.texto });
  }
  for (const p of cueva.puntosHallazgo || []) {
    const h = HALLAZGOS[p.tipo];
    if (!h) continue;
    // Se usa desde el pasillo: un poco hacia el centro (el cofre, delante de su cerradura); el frente mira al pasillo.
    await hacerHallazgo(p, h, escena, p.y ? -0.25 * p.lado : -p.lado * Math.PI / 2, p.y ? { x: p.x - p.lado * 0.8, z: p.z + 1.3 } : { x: p.x - p.lado * (h.modelo === 'cofre' ? 0.95 : 0.8), z: p.z });
  }
  // Hallazgos de otro mundo (los cofres del laberinto, piso 3): puntos = [{ tipo, x, z, giro, uso: { x, z } }] en
  // coordenadas del mundo; cada uno va en el grupo de su mundo (grupoDe).
  async function agregarHallazgos(puntos) {
    for (const p of puntos) { const h = HALLAZGOS[p.tipo]; if (h) await hacerHallazgo(p, h, grupoDe(p.x, p.z), p.giro, p.uso); }
  }

  // ---- botín ----
  // La pieza tiene la forma del objeto (src/formas_objetos.js) con su base en y = 0, y un aro de luz en el suelo.
  // children[0] es el objeto (gira mientras vuela).
  function mallaBotin(id) {
    const g = new THREE.Group();
    const f = formaObjeto(id); f.rotation.y = rng() * Math.PI * 2;
    g.add(f);
    g.add(aroObjeto(id));
    return g;
  }

  // propio: lo tiraste tú (una flecha o algo lanzado con G); al recogerlo no cuenta como material juntado.
  // b.y es la altura sobre el suelo que tiene debajo (en la caldera el suelo sube y baja); va en el grupo del mundo
  // donde cayó (gr), con su posición relativa a ese grupo.
  function soltarBotin(id, cantidad, x, z, propio = false) {
    for (let q = 0; q < cantidad; q++) {
      const g = mallaBotin(id), gr = grupoDe(x, z);
      const ang = rng() * Math.PI * 2, vel = 1.2 + rng() * 1.2;
      const b = { id, g, gr, x, z, y: 0.5, suelo: alturaDe(x, z), vx: Math.cos(ang) * vel, vz: Math.sin(ang) * vel, vy: 3.2 + rng(), t: 0, quieto: false, propio };
      g.position.set(x - gr.position.x, b.suelo + 0.5 - gr.position.y, z - gr.position.z);
      gr.add(g);
      botines.push(b);
    }
  }

  // Nodos que se agregan después de armar la cueva (las ramas de madera de La Caldera): puntos = [{ tipo, x, z }] en
  // coordenadas del mundo. Cada uno es un montón de su forma (src/formas_objetos.js) apoyado en el suelo.
  function agregarNodos(puntos) {
    for (const p of puntos) {
      const gr = grupoDe(p.x, p.z), y = alturaDe(p.x, p.z);
      const grupo = new THREE.Group();
      grupo.position.set(p.x - gr.position.x, y - gr.position.y, p.z - gr.position.z);
      for (let k = 0; k < 3; k++) {
        const f = formaObjeto(p.tipo);
        f.scale.multiplyScalar(1.7);
        f.rotation.y = rng() * Math.PI * 2;
        f.position.set((rng() - 0.5) * 0.5, k * 0.09, (rng() - 0.5) * 0.5);
        grupo.add(f);
      }
      const mats = [];
      grupo.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });   // los de la forma son compartidos
      gr.add(grupo);
      nodos.push({ tipo: p.tipo, x: p.x, z: p.z, y, usos: USOS, recarga: 0, grupo, mats, texto: `Recoger ${MATERIALES[p.tipo].nombre.toLowerCase()}` });
    }
  }

  // y: la altura de quien busca; con ella no se toman nodos de otro peldaño (en la caldera).
  function masCercano(x, z, maxDist = 1.7, y = null) {
    let mejor = null, dm = maxDist;
    for (const n of nodos) {
      if (n.usos <= 0) continue;
      if (y !== null && Math.abs((n.y ?? 0) - y) > 2.5) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < dm) { dm = d; mejor = n; }
    }
    return mejor;
  }

  // Abre un cofre o saca las flechas clavadas: devuelve [[material, cantidad], …], o null si estaba vacío.
  function abrirHallazgo(n) {
    if (!n?.hallazgo || n.usos <= 0) return null;
    n.usos = 0; n.recarga = n.hallazgo.recarga;
    if (!n.hallazgo.queda) n.grupo.visible = false;
    return Object.entries(n.hallazgo.da).map(([id, [a, b]]) => [id, a + Math.floor(azarH() * (b - a + 1))]);
  }

  function usarNodo(n) {
    if (!n || n.usos <= 0) return 0;
    n.usos--;
    if (n.usos <= 0) { n.recarga = RECARGA; n.grupo.visible = false; }
    else n.grupo.scale.setScalar(0.65 + 0.35 * (n.usos / USOS));
    return 1 + (rng() < 0.35 ? 1 : 0);
  }

  let resaltado = null;
  function resaltar(n, t) {
    if (resaltado && resaltado !== n) resaltado.mats.forEach((m) => { if (m.userData.emiCol) m.emissive.copy(m.userData.emiCol); });
    resaltado = n;
    if (!n) return;
    // Suma un tono cálido suave al brillo propio del material (sin tocar su intensidad).
    const k = 0.07 + 0.05 * Math.sin(t * 6);
    n.mats.forEach((m) => {
      if (!m.emissive) return;
      if (!m.userData.emiCol) m.userData.emiCol = m.emissive.clone();
      const i = Math.max(0.01, m.emissiveIntensity);
      m.emissive.copy(m.userData.emiCol).add(CALIDO.clone().multiplyScalar(k / i));
    });
  }

  // puede(id): ¿cabe en la mochila? Si no, el botín se queda en el suelo (mochila con sus 20 espacios ocupados).
  function actualizar(dt, t, jugador, alRecoger, puede) {
    for (const n of nodos) {
      if (n.usos <= 0) {
        n.recarga -= dt;
        if (n.recarga <= 0) { n.usos = n.usosMax ?? USOS; n.grupo.visible = true; n.grupo.scale.setScalar(1); }
      }
      if (n.tapa) { const meta = n.usos > 0 ? 0 : -1.25; n.tapa.rotation.x += (meta - n.tapa.rotation.x) * Math.min(1, dt * 7); }   // el cofre se abre y se cierra
    }
    const px = jugador.pos.x, pz = jugador.pos.z, py = Number.isFinite(jugador.pos.y) ? jugador.pos.y : 0;
    for (let i = botines.length - 1; i >= 0; i--) {
      const b = botines[i];
      b.t += dt;
      if (!b.quieto) {
        const x0 = b.x, z0 = b.z, s0 = b.suelo;
        b.vy -= 12 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
        const p = new THREE.Vector3(b.x, s0, b.z); limitar(p, 0.15, { x: x0, y: s0, z: z0 }); b.x = p.x; b.z = p.z;
        b.suelo = alturaDe(b.x, b.z);
        b.y += s0 - b.suelo;   // sigue a la misma altura del mundo aunque el suelo de debajo cambie
        if (b.y <= 0) { b.y = 0; if (Math.abs(b.vy) < 1.5) { b.quieto = true; } b.vy = -b.vy * 0.35; b.vx *= 0.5; b.vz *= 0.5; }   // apoyado en el suelo
      }
      const d = Math.hypot(px - b.x, pz - b.z), dy = py - (b.suelo + b.y);
      if (b.t > 0.6 && d < 2.2 && Math.abs(dy) < 2.2 && jugador.vivo() && (!puede || puede(b.id))) {
        const k = Math.min(1, dt * (10 / Math.max(0.3, d)));
        const meta = py + 0.45 - b.suelo;   // hacia tus pies, aunque estés un poco más arriba o más abajo
        b.x += (px - b.x) * k; b.z += (pz - b.z) * k; b.y += (meta - b.y) * k; b.quieto = true;   // se levanta hacia ti
        if (d < 0.6) { b.g.parent?.remove(b.g); botines.splice(i, 1); alRecoger(b.id, 1, b.propio); continue; }
      }
      b.g.position.set(b.x - b.gr.position.x, b.suelo + b.y - b.gr.position.y, b.z - b.gr.position.z);
      if (!b.quieto) b.g.children[0].rotation.y += dt * 7;   // gira en el aire; en el suelo queda quieto, con su forma
    }
  }

  return { nodos, botines, soltarBotin, agregarNodos, agregarHallazgos, mallaBotin, masCercano, usarNodo, abrirHallazgo, resaltar, actualizar };   // mallaBotin: también para lo que tiras (tirados.js)
}
