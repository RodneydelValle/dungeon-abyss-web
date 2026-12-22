// Piso 3 «El Laberinto» (datos/pisos/piso3.js): pasillos de bloques de piedra con bóvedas de arista, un arco de piedra
// en cada paso, suelo de losas, antorchas en los muros, cofres, la escalera que sube a La Caldera y una puerta trabada
// (el piso 4). El plano sale de src/laberinto_plano.js, igual para todos los jugadores.
// Vive lejos de los otros mundos (z ≈ −2200; La Caldera llega hasta −1050): la zona sale de la posición (enLaberinto).
// El suelo es plano (y = 0). Devuelve, como los otros mundos: grupo, O, zonas, limitarPos, limitarCamara, actualizar;
// y además: antorchas, antorchaCercana, prender, choca, puntosHallazgo (los cofres, para src/objetos.js), preparar
// (prende todo un momento para compilar al cargar), ambiente y huella (la del plano).
//
// LUCES: hay `datos.antorchas.luces` luces de verdad, creadas al cargar y siempre visibles (apagadas = intensidad 0;
// esconderlas cambia la cuenta de luces y recompila como agregar una). Cada cuadro pasan a las antorchas prendidas más
// cercanas al jugador, con un fundido corto. Las prendidas que quedan sin luz muestran igual su llama y su halo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { generarPlano } from './laberinto_plano.js';
import { materialBloques, materialLosas, alturaArco, geometriaArco, COLORES_PIEDRA } from './piedra.js';
import { crearFuego, chispaRedonda } from './fuego.js';
import { utileria } from './recursos.js';
import { azarConSemilla, limitar } from './util.js';

export const ORIGEN_LABERINTO = new THREE.Vector3(0, 0, -2200);
export const enLaberinto = (p) => p.z < -1900 && p.z > -2500;

const LARGO_ESCALERA = 7;   // la escalera que sube a La Caldera se mete 7 m en la roca, detrás del muro sur

// UV en metros según hacia dónde mira cada cara (para geometrías de caja).
function uvMundo(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const ax = Math.abs(n.getX(k)), ay = Math.abs(n.getY(k)), az = Math.abs(n.getZ(k));
    if (ay >= ax && ay >= az) uv.setXY(k, p.getX(k), p.getZ(k));
    else if (ax >= az) uv.setXY(k, p.getZ(k), p.getY(k));
    else uv.setXY(k, p.getX(k), p.getY(k));
  }
  return geo;
}

export async function crearLaberinto(escena, datos) {
  const O = ORIGEN_LABERINTO;
  const P = generarPlano(datos);
  const { celda, arranque, clave, alto } = datos.medidas;
  const H = celda / 2;
  const { xs, zs, NX, NZ } = P;
  const arco = (t) => alturaArco(t, arranque, clave);
  const grupo = new THREE.Group();
  grupo.name = 'laberinto';
  grupo.position.copy(O);
  escena.add(grupo);
  const azar = azarConSemilla(datos.semilla + 77);
  const brillo = datos.ambiente.brillo ?? 0;   // luz propia de la piedra (ver materialBloques)
  const matMuro = materialBloques({ brillo }), matArco = materialBloques({ clara: true, brillo }), matSuelo = materialLosas();
  const obstaculos = [];   // { x, z, r } locales (cofres y decorado)
  const animables = [];
  const ZE = P.zonas.escalera, ZP = P.zonas.puertaMuro;

  // ======================================================================
  // MUROS: solo las caras que dan a una baldosa libre
  // ======================================================================
  const pos = [], nor = [], uvs = [];
  // Cara vertical de (ax, az) a (bx, bz), de h0 a h1, mirando hacia (nx, nz).
  function cara(ax, az, bx, bz, nx, nz, h0, h1) {
    if ((-(bz - az) * nx + (bx - ax) * nz) < 0) [ax, az, bx, bz] = [bx, bz, ax, az];   // que el frente mire hacia (nx, nz)
    const u = (x, z) => (nx ? -nx * z : nz * x);
    const v = [[ax, h0, az], [bx, h0, bz], [bx, h1, bz], [ax, h0, az], [bx, h1, bz], [ax, h1, az]];
    for (const [x, y, z] of v) { pos.push(x, y, z); nor.push(nx, 0, nz); uvs.push(u(x, z), y); }
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (!P.solido(i, j)) continue;
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1];
    const esEscalera = i === ZE.i && j === ZE.j;
    if (i + 1 < NX && !P.solido(i + 1, j)) cara(x1, z0, x1, z1, 1, 0, 0, alto);
    if (i > 0 && !P.solido(i - 1, j)) cara(x0, z0, x0, z1, -1, 0, 0, alto);
    if (j + 1 < NZ && !P.solido(i, j + 1)) cara(x0, z1, x1, z1, 0, 1, 0, alto);
    if (j > 0 && !P.solido(i, j - 1) && !esEscalera) cara(x0, z0, x1, z0, 0, -1, 0, alto);
  }
  // La escalera: sus dos muros de costado y el del fondo, más altos porque la escalera sube.
  const zE0 = zs[ZE.j], zE1 = zE0 + LARGO_ESCALERA, xE0 = xs[ZE.i], xE1 = xs[ZE.i + 1];
  cara(xE0, zE0, xE0, zE1, 1, 0, 0, alto + 4);
  cara(xE1, zE0, xE1, zE1, -1, 0, 0, alto + 4);
  cara(xE0, zE1, xE1, zE1, 0, -1, 0, alto + 4);
  // Encima del hueco de la escalera, el muro sigue desde la bóveda hacia arriba (por si la cámara mira alto).
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const m = new THREE.Mesh(g, matMuro);
    m.name = 'muros';
    grupo.add(m);
  }

  // ======================================================================
  // SUELO de losas (uno solo, bajo toda la grilla)
  // ======================================================================
  {
    const g = new THREE.PlaneGeometry(P.ancho, P.largo);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k), p.getZ(k));
    const m = new THREE.Mesh(g, matSuelo);
    m.name = 'suelo';
    grupo.add(m);
  }

  // ======================================================================
  // BÓVEDAS: de arista en cada celda (cruce de dos medios cañones) y de cañón en cada paso. En el borde de una celda
  // el perfil es siempre el mismo arco, así que celdas y pasos calzan, y contra un muro queda el arco dibujado.
  // ======================================================================
  const bovedas = [];
  function boveda(x0, x1, z0, z1, sx, sz, alturaEn) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, sx, sz);
    g.rotateX(Math.PI / 2);   // mira hacia abajo
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); p.setY(k, alturaEn(x, z)); uv.setXY(k, x, z); }
    g.computeVertexNormals();
    bovedas.push(g);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (P.solido(i, j)) continue;
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (i % 2 && j % 2) boveda(x0, x1, z0, z1, 12, 12, (x, z) => Math.max(arco((z - cz) / H), arco((x - cx) / H)));
    else if (i % 2) boveda(x0, x1, z0, z1, 12, 2, (x) => arco((x - cx) / H));
    else boveda(x0, x1, z0, z1, 2, 12, (x, z) => arco((z - cz) / H));
  }
  // La escalera: un cañón que sube con los escalones.
  const PELDANOS = 12, HUELLA = (LARGO_ESCALERA - 0.6) / PELDANOS, CONTRAHUELLA = 0.27;
  const subeEn = (z) => limitar(Math.ceil((z - zE0 - 0.6) / HUELLA), 0, PELDANOS) * CONTRAHUELLA;
  {
    const cx = (xE0 + xE1) / 2;
    boveda(xE0, xE1, zE0, zE1, 12, 14, (x, z) => arco((x - cx) / H) + limitar((z - zE0 - 0.6) / (LARGO_ESCALERA - 0.6), 0, 1) * PELDANOS * CONTRAHUELLA);
  }
  {
    const m = new THREE.Mesh(mergeGeometries(bovedas), matMuro);
    m.name = 'bovedas';
    grupo.add(m);
  }

  // ======================================================================
  // ARCOS de piedra clara: en las dos puntas de cada paso abierto, en la escalera y delante de la puerta trabada
  // ======================================================================
  const arcoBase = geometriaArco(celda, arranque, clave);
  const fondoArco = 0.36;
  const arcos = [];
  const ponerArco = (x, z, giro) => { const g = arcoBase.clone(); g.rotateY(giro); g.translate(x, 0, z); arcos.push(g); };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (P.solido(i, j) || (i % 2 && j % 2)) continue;
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    if (i % 2) { ponerArco(cx, zs[j] + fondoArco / 2, 0); ponerArco(cx, zs[j + 1] - fondoArco / 2, 0); }
    else { ponerArco(xs[i] + fondoArco / 2, cz, Math.PI / 2); ponerArco(xs[i + 1] - fondoArco / 2, cz, Math.PI / 2); }
  }
  ponerArco((xE0 + xE1) / 2, zE0 + fondoArco / 2, 0);
  ponerArco(P.zonas.puertaMuro.x, zs[ZP.j + 1] + fondoArco / 2, 0);
  {
    const m = new THREE.Mesh(mergeGeometries(arcos), matArco);
    m.name = 'arcos';
    grupo.add(m);
  }

  // ======================================================================
  // ESCALERA a La Caldera (al sur de la sala de entrada) y PUERTA trabada (al norte, el piso 4)
  // ======================================================================
  {
    const pel = [];
    for (let k = 0; k < PELDANOS; k++) {
      const h = (k + 1) * CONTRAHUELLA, z0 = zE0 + 0.6 + k * HUELLA;
      const g = new THREE.BoxGeometry(xE1 - xE0, h, zE1 - z0);
      g.translate((xE0 + xE1) / 2, h / 2, (z0 + zE1) / 2);
      pel.push(uvMundo(g));
    }
    const m = new THREE.Mesh(mergeGeometries(pel), matSuelo);
    m.name = 'escalera';
    grupo.add(m);
    // Arriba, la luz gris del día de La Caldera que baja por la escalera.
    const lz = document.createElement('canvas'); lz.width = lz.height = 128;
    const g2 = lz.getContext('2d'), gr = g2.createRadialGradient(64, 40, 0, 64, 40, 90);
    gr.addColorStop(0, 'rgba(230,220,200,0.55)'); gr.addColorStop(0.5, 'rgba(160,150,140,0.18)'); gr.addColorStop(1, 'rgba(60,60,60,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
    const dia = new THREE.Mesh(new THREE.PlaneGeometry(celda * 0.95, 4.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lz), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    dia.position.set((xE0 + xE1) / 2, PELDANOS * CONTRAHUELLA + 2.2, zE1 - 0.05);
    dia.rotation.y = Math.PI;
    grupo.add(dia);
  }
  {
    // Puerta de tablones con bandas de hierro, cruzada por una barra: no se abre (el piso 4 todavía no está).
    const ancho = celda - 1.3, recto = 2.4, sh = new THREE.Shape();
    sh.moveTo(-ancho / 2, 0); sh.lineTo(-ancho / 2, recto); sh.absarc(0, recto, ancho / 2, Math.PI, 0, true); sh.lineTo(ancho / 2, 0); sh.closePath();
    const tabla = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 14 }),
      new THREE.MeshStandardMaterial({ color: COLORES_PIEDRA.madera, roughness: 0.95, metalness: 0 }));
    const puerta = new THREE.Group();
    puerta.add(tabla);
    const hierro = new THREE.MeshStandardMaterial({ color: COLORES_PIEDRA.hierro, roughness: 0.6, metalness: 0.5 });
    for (const y of [0.5, 1.5, 2.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(ancho + 0.04, 0.12, 0.05), hierro); b.position.set(0, y, 0.19); puerta.add(b); }
    for (const x of [-ancho / 4, ancho / 4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, recto + 0.9, 0.04), new THREE.MeshStandardMaterial({ color: 0x1c1710, roughness: 1 })); b.position.set(x, (recto + 0.9) / 2, 0.17); puerta.add(b); }
    const barra = new THREE.Mesh(new THREE.BoxGeometry(ancho + 0.7, 0.2, 0.16), hierro);
    barra.position.set(0, 1.25, 0.32); barra.rotation.z = 0.06;
    puerta.add(barra);
    for (const x of [-(ancho / 2 + 0.25), ancho / 2 + 0.25]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.3), hierro); s.position.set(x, 1.25, 0.2); puerta.add(s); }
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 14), hierro);
    aro.position.set(0.45, 1.65, 0.24); puerta.add(aro);
    puerta.position.set(P.zonas.puertaMuro.x, 0, zs[ZP.j + 1] + 0.02);
    grupo.add(puerta);
  }

  // ======================================================================
  // ANTORCHAS de los muros: soporte de hierro, mango de madera y fuego (con su halo). Sin luz propia: las luces del
  // grupo fijo pasan a las prendidas más cercanas.
  // ======================================================================
  const piezasHierro = [], piezasMadera = [];
  const matHalo = new THREE.SpriteMaterial({ map: chispaRedonda(), color: 0xffa050, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const antorchas = P.antorchas.map((a, k) => {
    const giro = Math.atan2(a.nx, a.nz);   // +z local del soporte = hacia el pasillo
    const m4 = new THREE.Matrix4().makeRotationY(giro).setPosition(a.x, 0, a.z);
    const pieza = (geo, x, y, z, rx = 0) => { geo.rotateX(rx); geo.translate(x, y, z); geo.applyMatrix4(m4); return geo; };
    piezasHierro.push(
      pieza(new THREE.BoxGeometry(0.2, 0.32, 0.04), 0, a.y - 0.25, -0.1),
      pieza(new THREE.BoxGeometry(0.05, 0.05, 0.3), 0, a.y - 0.3, 0.04),
      pieza(new THREE.CylinderGeometry(0.085, 0.06, 0.13, 8), 0, a.y - 0.24, 0.2),
    );
    piezasMadera.push(
      pieza(new THREE.CylinderGeometry(0.035, 0.03, 0.62, 6), 0, a.y - 0.05, 0.24, 0.22),
      pieza(new THREE.CylinderGeometry(0.06, 0.045, 0.12, 6), 0, a.y + 0.25, 0.31, 0.22),
    );
    const punta = new THREE.Vector3(0, a.y + 0.3, 0.32).applyMatrix4(m4);
    const fuego = crearFuego(grupo, punta.x, punta.y, punta.z, { tam: 0.36, luz: 0, chispas: 6 });
    const halo = new THREE.Sprite(matHalo);
    halo.scale.setScalar(1.5);
    halo.position.set(punta.x, punta.y + 0.25, punta.z);
    grupo.add(halo);
    const luzEn = new THREE.Vector3(0, a.y + 0.45, 0.75).applyMatrix4(m4);   // la luz va un poco hacia el pasillo
    return { i: k, x: a.x + O.x, z: a.z + O.z, lx: luzEn.x, ly: luzEn.y, lz: luzEn.z, prendida: a.prendida, fuego, halo, fase: azar() * 10 };
  });
  {
    const hierro = new THREE.Mesh(mergeGeometries(piezasHierro), new THREE.MeshStandardMaterial({ color: COLORES_PIEDRA.hierro, roughness: 0.55, metalness: 0.5 }));
    const madera = new THREE.Mesh(mergeGeometries(piezasMadera), new THREE.MeshStandardMaterial({ color: COLORES_PIEDRA.madera, roughness: 1, metalness: 0 }));
    hierro.name = 'soportes'; madera.name = 'mangos';
    grupo.add(hierro, madera);
  }
  const mostrar = (a) => { a.fuego.grupo.visible = a.prendida; a.halo.visible = a.prendida; };
  antorchas.forEach(mostrar);

  // El grupo fijo de luces (ver arriba).
  const DA = datos.antorchas;
  const luces = Array.from({ length: DA.luces }, () => {
    const l = new THREE.PointLight(0xffa458, 0, DA.alcance, DA.caida ?? 1.8);
    grupo.add(l);
    return { l, a: null, nivel: 0 };
  });
  const lejos = DA.alcance * 2.4;
  function repartirLuces(px, pz, t, dt) {
    const cerca = antorchas.filter((a) => a.prendida && Math.abs(a.x - px) < lejos && Math.abs(a.z - pz) < lejos)
      .map((a) => [a, (a.x - px) ** 2 + (a.z - pz) ** 2]).sort((u, v) => u[1] - v[1]).slice(0, luces.length).map((u) => u[0]);
    for (const L of luces) {
      const sigue = L.a && cerca.includes(L.a);
      L.nivel = limitar(L.nivel + (sigue ? dt : -dt) * 3.5, 0, 1);
      if (!sigue && L.nivel <= 0) L.a = null;
    }
    for (const a of cerca) {
      if (luces.some((L) => L.a === a)) continue;
      const L = luces.find((q) => !q.a);
      if (!L) break;
      L.a = a; L.nivel = 0;
      L.l.position.set(a.lx, a.ly, a.lz);
    }
    for (const L of luces) {
      const f = L.a ? L.a.fase + t : 0;
      L.l.intensity = L.a ? DA.intensidad * L.nivel * (0.9 + 0.07 * Math.sin(f * 11) + 0.05 * Math.sin(f * 23.7)) : 0;
    }
  }

  // ======================================================================
  // DECORADO: pilas de calaveras en los callejones sin cofre y barriles en las salas
  // ======================================================================
  async function poner(url, x, z, { alto: altoObj, giro = 0, colision = 0.8 } = {}) {
    const u = await utileria(url);
    const e = altoObj / u.tam.y;
    const g = new THREE.Group();
    u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y, -(u.caja.min.z + u.caja.max.z) / 2);
    g.add(u.escena);
    g.scale.setScalar(e);
    g.rotation.y = giro;
    g.position.set(x, 0, z);
    grupo.add(g);
    if (colision) obstaculos.push({ x, z, r: Math.max(u.tam.x, u.tam.z) * e * 0.5 * colision });
    return g;
  }
  {
    const conCofre = new Set(P.cofres.map((c) => `${c.cx},${c.cz}`));
    const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    let calaveras = 0;
    for (let cz = 0; cz < P.CH && calaveras < 4; cz++) for (let cx = 0; cx < P.CW && calaveras < 4; cx++) {
      if (P.salidas(cx, cz) !== 1 || P.salaDe(cx, cz) || conCofre.has(`${cx},${cz}`) || azar() < 0.4) continue;
      const [dx, dz] = DIR.find(([a, b]) => P.abierto(cx, cz, a, b));
      const c = P.centro(cx, cz);
      await poner('modelos/entorno/calaveras.glb', c.x - dx * (H - 0.75) + (azar() - 0.5) * 1.2, c.z - dz * (H - 0.75) + (azar() - 0.5) * 1.2, { alto: 0.55 + azar() * 0.25, giro: azar() * 6.3 });
      calaveras++;
    }
    for (const s of P.salas.slice(1)) {
      const c = P.centro(s.x0, s.z0 + s.h - 1);
      await poner('modelos/entorno/barril.glb', c.x - H + 0.6, c.z + H - 0.6, { alto: 1.0, giro: azar() * 6.3 });
      if (azar() < 0.6) await poner('modelos/entorno/barril.glb', c.x - H + 1.45, c.z + H - 0.55, { alto: 0.95, giro: azar() * 6.3 });
    }
  }

  // ======================================================================
  // MOVIMIENTO: choques con los muros (baldosas sólidas) y con el decorado, y cámara
  // ======================================================================
  // Empuja un círculo (x, z, r) locales fuera de las baldosas sólidas de alrededor.
  function fuera(x, z, r) {
    for (let pasada = 0; pasada < 2; pasada++) {
      x = limitar(x, xs[1] + r, xs[NX - 1] - r);
      z = limitar(z, zs[1] + r, zs[NZ - 1] - r);
      const [i0, j0] = P.baldosa(x, z);
      for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
        if (i < 0 || j < 0 || i >= NX || j >= NZ || !P.solido(i, j)) continue;
        const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
        const qx = limitar(x, ax, bx), qz = limitar(z, az, bz), dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-6) { x = qx + (dx / d) * r; z = qz + (dz / d) * r; continue; }
        const pen = [x - ax, bx - x, z - az, bz - z], k = pen.indexOf(Math.min(...pen));   // adentro del muro: sale por el lado más cerca
        if (k === 0) x = ax - r; else if (k === 1) x = bx + r; else if (k === 2) z = az - r; else z = bz + r;
      }
    }
    return [x, z];
  }
  function limitarPos(p, r = 0.4) {
    let x = p.x - O.x, z = p.z - O.z;
    for (const o of obstaculos) {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
    }
    [x, z] = fuera(x, z, r);
    p.x = x + O.x; p.z = z + O.z;
  }
  // ¿El punto (local) queda a menos de r de un muro?
  function pegado(x, z, r) {
    const [i0, j0] = P.baldosa(x, z);
    if (i0 < 0 || j0 < 0) return true;
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      if (!P.solido(i, j)) continue;
      if (i < 0 || j < 0 || i >= NX || j >= NZ) return true;
      const qx = limitar(x, xs[i], xs[i + 1]), qz = limitar(z, zs[j], zs[j + 1]);
      if (Math.hypot(x - qx, z - qz) < r) return true;
    }
    return false;
  }
  // desde: la cabeza del jugador. La cámara avanza desde ahí hacia donde quiere ir y se queda antes del primer muro;
  // y nunca sube a la bóveda.
  function limitarCamara(p, desde = null) {
    if (desde) {
      const hx = desde.x - O.x, hz = desde.z - O.z, dx = p.x - desde.x, dy = p.y - desde.y, dz = p.z - desde.z;
      const L = Math.hypot(dx, dz), pasos = Math.max(1, Math.ceil(L / 0.1));
      let t = 1;
      for (let k = 1; k <= pasos; k++) {
        const u = k / pasos;
        if (pegado(hx + dx * u, hz + dz * u, 0.42)) { t = Math.max(0, (k - 1.5) / pasos); break; }   // 0,42: más que lo que salen las patas de los arcos
      }
      p.set(desde.x + dx * t, desde.y + dy * t, desde.z + dz * t);
    } else {
      const [x, z] = fuera(p.x - O.x, p.z - O.z, 0.42);
      p.x = x + O.x; p.z = z + O.z;
    }
    p.y = limitar(p.y, 0.35, arranque - 0.3);
  }
  const choca = (x, z) => P.solidoEn(x - O.x, z - O.z) || obstaculos.some((o) => Math.hypot(x - O.x - o.x, z - O.z - o.z) < o.r);

  // ======================================================================
  // CRIATURAS (etapa 2): dónde aparecen, qué ven a través de los muros y por dónde caminan (puntos del mundo)
  // ======================================================================
  const { CW, CH } = P;
  const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // La celda de un punto local; en el paso entre dos celdas (o pegado a un muro), la más cercana.
  function celdaDe(x, z) {
    const [i, j] = P.baldosa(x, z);
    if (i < 0 || j < 0) return null;
    const eje = (k, b, v) => (k % 2 ? (k - 1) / 2 : Math.abs(v - b[k]) < Math.abs(v - b[k + 1]) ? k / 2 - 1 : k / 2);
    return { cx: limitar(eje(i, xs, x), 0, CW - 1), cz: limitar(eje(j, zs, z), 0, CH - 1) };
  }
  // Pasos (celdas) desde cada celda hasta una celda dada, por los caminos abiertos. Se arma una vez por celda destino.
  const campos = new Map();
  function campo(cx, cz) {
    const k0 = cz * CW + cx;
    if (campos.has(k0)) return campos.get(k0);
    const d = new Int16Array(CW * CH).fill(-1), cola = [k0];
    d[k0] = 0;
    for (let q = 0; q < cola.length; q++) {
      const a = cola[q], ax = a % CW, az = (a - ax) / CW;
      for (const [dx, dz] of DIRS4) {
        const b = a + dz * CW + dx;
        if (P.abierto(ax, az, dx, dz) && d[b] < 0) { d[b] = d[a] + 1; cola.push(b); }
      }
    }
    campos.set(k0, d);
    return d;
  }
  // ¿Se ve de a hasta b? (ningún muro ni pilar en la línea; se mira cada 0,4 m: los muros miden 1,6).
  // ancho: también dos líneas paralelas a ±ancho (para saber si un cuerpo pasa derecho sin rozar una esquina).
  function linea(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.4);
    for (let k = 1; k < n; k++) if (P.solidoEn(ax + (dx * k) / n, az + (dz * k) / n)) return false;
    return true;
  }
  function vista(a, b, ancho = 0) {
    const ax = a.x - O.x, az = a.z - O.z, bx = b.x - O.x, bz = b.z - O.z;
    if (!linea(ax, az, bx, bz)) return false;
    if (!ancho) return true;
    const L = Math.hypot(bx - ax, bz - az) || 1, px = (-(bz - az) / L) * ancho, pz = ((bx - ax) / L) * ancho;
    return linea(ax + px, az + pz, bx + px, bz + pz) && linea(ax - px, az - pz, bx - px, bz - pz);
  }
  // Cuántas celdas hay que caminar de a a b (Infinity si no hay camino).
  function pasos(a, b) {
    const ca = celdaDe(a.x - O.x, a.z - O.z), cb = celdaDe(b.x - O.x, b.z - O.z);
    if (!ca || !cb) return Infinity;
    const d = campo(cb.cx, cb.cz)[ca.cz * CW + ca.cx];
    return d < 0 ? Infinity : d;
  }
  // Adónde caminar para ir de «desde» a «hacia»: derecho si el cuerpo pasa sin rozar un muro; si no, al centro de la
  // celda siguiente del camino más corto (sin esto, una criatura que te persigue se queda pegada al primer muro).
  function rumbo(desde, hacia, radio = 0.4) {
    if (vista(desde, hacia, radio)) return hacia;
    const a = celdaDe(desde.x - O.x, desde.z - O.z), b = celdaDe(hacia.x - O.x, hacia.z - O.z);
    if (!a || !b || (a.cx === b.cx && a.cz === b.cz)) return hacia;
    const d = campo(b.cx, b.cz), aqui = d[a.cz * CW + a.cx];
    if (aqui <= 0) return hacia;
    for (const [dx, dz] of DIRS4) {
      if (!P.abierto(a.cx, a.cz, dx, dz) || d[(a.cz + dz) * CW + a.cx + dx] !== aqui - 1) continue;
      const c = P.centro(a.cx + dx, a.cz + dz);
      return { x: c.x + O.x, z: c.z + O.z };
    }
    return hacia;
  }
  // Dónde aparece una criatura (datos/pisos/piso3.js → criaturas[].tramo). tramo.laberinto: 'sala' (la sala n.º
  // tramo.sala contando desde la entrada; sin número, una al azar), 'pasillo' (una celda al azar que no sea sala, a
  // tramo.lejos celdas o más de la entrada; 4 si no lo dice) o 'mimico' (el cofre mímico n.º tramo.n: justo donde
  // estaría el cofre y mirando hacia donde miraría; yaw va en el punto). Nunca en la sala de la entrada: ahí se llega.
  const distDe = (cx, cz) => P.dist[cz * CW + cx];
  function puntoParaCriatura(tramo, rng) {
    let c;
    if (tramo.laberinto === 'mimico') {   // sin azar: así no corre a las demás criaturas
      const m = mimicos[tramo.n % mimicos.length];
      return { x: m.x, y: 0, z: m.z, yaw: m.yaw };
    }
    if (tramo.laberinto === 'sala') {
      const salas = P.salas.filter((s) => s.tipo !== 'entrada').sort((s, t) => distDe(s.x0, s.z0) - distDe(t.x0, t.z0));
      const s = salas[(tramo.sala ?? Math.floor(rng() * salas.length)) % salas.length];
      c = { cx: s.x0 + Math.floor(rng() * s.w), cz: s.z0 + Math.floor(rng() * s.h) };
    } else {
      const lejos = tramo.lejos ?? 4, libres = [];
      for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CW; cx++) if (!P.salaDe(cx, cz) && distDe(cx, cz) >= lejos) libres.push({ cx, cz });
      c = libres[Math.floor(rng() * libres.length)];
    }
    const q = P.centro(c.cx, c.cz);
    const p = { x: q.x + O.x + (rng() - 0.5) * 1.6, y: 0, z: q.z + O.z + (rng() - 0.5) * 1.6 };
    limitarPos(p, 0.5);
    return p;
  }

  // ======================================================================
  // INTERFAZ (coordenadas del mundo)
  // ======================================================================
  const W = (q) => ({ x: q.x + O.x, y: 0, z: q.z + O.z });
  const zonas = { llegada: W(P.zonas.llegada), subida: W(P.zonas.subida), puerta: W(P.zonas.puerta) };
  // Los cofres mímicos no dejan un cofre de verdad: en su lugar aparece la criatura (puntoParaCriatura 'mimico').
  const reales = P.cofres.filter((c) => !c.mimico);
  const mimicos = P.cofres.filter((c) => c.mimico).map((c) => ({ x: c.x + O.x, z: c.z + O.z, yaw: c.giro }));
  const puntosHallazgo = reales.map((c) => ({ tipo: 'cofre_laberinto', x: c.x + O.x, z: c.z + O.z, giro: c.giro, uso: W(c.uso) }));
  for (const c of reales) obstaculos.push({ x: c.x, z: c.z, r: 0.5 });
  let preparando = false;

  return {
    grupo, O, plano: P, zonas, antorchas, luces: luces.map((L) => L.l), puntosHallazgo, obstaculos, mimicos,
    huella: P.huella,
    ambiente: datos.ambiente,
    limitarPos, limitarCamara, choca,
    vista, pasos, rumbo, puntoParaCriatura,   // para las criaturas (src/criaturas.js, vía el terreno de main.js)
    solidoEn: (x, z) => P.solidoEn(x - O.x, z - O.z),
    antorchaCercana(x, z, max = 2.3) {
      let mejor = null, dm = max;
      for (const a of antorchas) { const d = Math.hypot(a.x - x, a.z - z); if (d < dm) { dm = d; mejor = a; } }
      return mejor;
    },
    prender(a) { if (!a || a.prendida) return false; a.prendida = true; mostrar(a); return true; },
    // Para compilar al cargar: todo el fuego a la vista y las luces prendidas (después vuelve como estaba).
    preparar(si) {
      preparando = si;
      for (const a of antorchas) { a.fuego.grupo.visible = si || a.prendida; a.halo.visible = si || a.prendida; }
      luces.forEach((L) => { L.l.intensity = si ? DA.intensidad : 0; });
    },
    actualizar(t, dt, jugadorPos) {
      if (preparando) return;
      for (const a of antorchas) if (a.prendida) a.fuego.animar(t, dt);
      if (jugadorPos) repartirLuces(jugadorPos.x, jugadorPos.z, t, dt);
      animables.forEach((f) => f(t, dt));
    },
  };
}
