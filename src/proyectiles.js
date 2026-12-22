// Proyectiles: flechas del arco, chispas del bastón, hechizos de Magia 3 (fuego, hielo, aire) y lo que se lanza con G
// (tipo 'objeto': el material va dando vueltas en arco; su malla la da main.js con mallaObjeto).
// Quien dispara simula su propio proyectil y decide si acertó, con las criaturas que ve. Si acierta, main.js
// aplica el daño (el anfitrión directo; un invitado se lo pide al anfitrión con el id de la criatura).
// Los demás jugadores reciben el disparo y dibujan una copia que solo se ve: nunca hace daño.
import * as THREE from 'three';
import { chispaRedonda } from './fuego.js';

const RESERVA = 14;                 // de cada tipo; si se acaban, se reusa el más viejo
const RESERVA_HECHIZO = 6;          // de cada hechizo (tienen recarga: nunca hay muchos a la vez)
const RESERVA_OBJETO = 4;           // de cada material lanzado con G (se hacen al primer lanzamiento)
const TIPOS = ['flecha', 'chispa', 'fuego', 'hielo', 'aire'];
const ALTO_MANO = 1.2, ALTO_BLANCO = 0.4, RADIO = 0.22;

function mallaFlecha() {
  const madera = new THREE.MeshStandardMaterial({ color: 0x9a7448, flatShading: true, roughness: 1 });
  const punta = new THREE.MeshStandardMaterial({ color: 0x8c8780, flatShading: true, roughness: 0.8 });
  const pluma = new THREE.MeshStandardMaterial({ color: 0xe9dfcc, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const asta = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 5), madera); asta.rotation.x = Math.PI / 2;
  const cab = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 4), punta); cab.rotation.x = Math.PI / 2; cab.position.z = 0.35;
  g.add(asta, cab);
  for (const r of [0, Math.PI / 2]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.13), pluma);
    p.rotation.set(Math.PI / 2, r, 0); p.position.z = -0.25;
    g.add(p);
  }
  // Estela tenue: vista desde atrás, una varilla tan delgada casi no se ve en la cueva.
  const estela = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.03, 1.1, 5, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  estela.rotation.x = -Math.PI / 2; estela.position.z = -0.85;
  g.add(estela);
  return g;
}

// Orbe con halo y estela: la chispa del bastón y los hechizos. c = colores y tamaños de cada uno.
const ORBES = {
  chispa: { nucleo: 0xeaf6ff, halo: 0x5aa8ff, estela: 0x7fc0ff, r: 0.1, rHalo: 0.26 },
  fuego: { nucleo: 0xfff1b0, halo: 0xff6a1a, estela: 0xff9a3a, r: 0.13, rHalo: 0.32 },
  hielo: { nucleo: 0xf2fdff, halo: 0x8fe3ff, estela: 0xbff0ff, r: 0.11, rHalo: 0.2, cristal: true },
  aire: { nucleo: 0xffffff, halo: 0xdff2ff, estela: 0xeef8ff, r: 0.06, rHalo: 0.42, anillo: true },
};
// Misil de hielo (dibujo del usuario, 13-12): cristal de seis caras con punta larga adelante y corta atrás, caras en
// tres tonos de celeste y bordes blancos. Sin luz (MeshBasic): se lee igual en la cueva oscura que en la playa.
// El eje mira a +z, que es hacia donde va; en vuelo gira sobre ese eje.
function mallaCristal() {
  const L = 0.36, R = 0.075, P = 0.17, B = 0.08;   // largo del cuerpo, radio, punta de adelante y punta de atrás (m)
  const anillo = (z, r) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r, z]);
  const atras = anillo(-L / 2, R * 0.92), adelante = anillo(L / 2, R), pa = [0, 0, L / 2 + P], pb = [0, 0, -L / 2 - B];
  const TONOS = [0x9adcf2, 0x6cc0e0, 0x4fa6cc].map((h) => new THREE.Color(h));
  const pos = [], col = [];
  const tri = (c, ...v) => { for (const p of v) { pos.push(...p); col.push(c.r, c.g, c.b); } };
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tri(TONOS[(i + 2) % 3], pa, adelante[i], adelante[j]);                                     // punta de adelante
    tri(TONOS[i % 3], adelante[i], atras[i], atras[j], adelante[i], atras[j], adelante[j]);   // cara del cuerpo
    tri(TONOS[2], pb, atras[j], atras[i]);                                                     // punta de atrás
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: 0xffffff })));   // aristas blancas
  return g;
}
function mallaOrbe(tipo) {
  const c = ORBES[tipo];
  const g = new THREE.Group();
  const aditivo = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  // El hielo es un cristal que apunta adonde va; los demás, una bola.
  const nucleo = c.cristal ? mallaCristal() : new THREE.Mesh(new THREE.IcosahedronGeometry(c.r, 0), new THREE.MeshBasicMaterial({ color: c.nucleo }));
  // El aire es un anillo que avanza de frente.
  // El cristal casi sin halo ni estela: si brillan, lo tapan con una mancha blanca (su rastro es la escarcha).
  const halo = new THREE.Mesh(c.anillo ? new THREE.TorusGeometry(c.rHalo, 0.05, 6, 24) : new THREE.IcosahedronGeometry(c.rHalo, 1), aditivo(c.halo, c.anillo ? 0.7 : c.cristal ? 0.08 : 0.55));
  g.add(nucleo, halo);
  // estela: tres halos chicos que siguen al núcleo
  const estela = [];
  for (let k = 0; k < 3; k++) estela.push(new THREE.Mesh(new THREE.IcosahedronGeometry((0.16 - k * 0.035) * (c.anillo ? 1.4 : 1), 0), aditivo(c.estela, (0.35 - k * 0.09) * (c.anillo ? 0.6 : c.cristal ? 0.25 : 1))));
  g.userData = { halo, estela, cristal: c.cristal ? nucleo : null };
  return g;
}

// suelo(x, z) (opcional): la altura del suelo en ese punto, o null donde es plano (y = 0). En La Caldera (piso 2) las
// alturas de salida y del blanco se miden desde el suelo de cada uno, el proyectil choca con el suelo que tenga debajo
// y solo pega a las criaturas que estén a su altura (no a un lobo 8 m más abajo del peldaño).
export function crearProyectiles(escena, { criaturas, choca, alAcertar, alTerminar, mallaObjeto, suelo }) {
  const sueloEn = (x, z) => { const s = suelo?.(x, z); return Number.isFinite(s) ? s : null; };
  const reserva = Object.fromEntries(TIPOS.map((t) => [t, []]));
  for (const tipo of TIPOS) {
    for (let k = 0; k < (tipo === 'flecha' || tipo === 'chispa' ? RESERVA : RESERVA_HECHIZO); k++) {
      const m = tipo === 'flecha' ? mallaFlecha() : mallaOrbe(tipo);
      m.visible = false;
      m.rotation.order = 'YXZ';   // primero el rumbo, después la inclinación
      escena.add(m);
      m.userData.estela?.forEach((e) => { e.visible = false; escena.add(e); });
      reserva[tipo].push({ activo: false, malla: m, nacido: 0 });
    }
  }
  // Destello donde pega (lo ven todos, también en las copias): una esfera que se abre y se apaga.
  const COLOR_DESTELLO = { flecha: 0xffd9a0, chispa: 0x7fc0ff, fuego: 0xff8a3a, hielo: 0xbfefff, aire: 0xe8f4ff, objeto: 0xfff0d0 };
  const destellos = [];
  for (let k = 0; k < 8; k++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.visible = false;
    escena.add(m);
    destellos.push({ m, t: 1 });
  }
  function destello(tipo, x, y, z) {
    const d = destellos.reduce((a, b) => (a.t > b.t ? a : b));   // el más viejo
    d.t = 0; d.m.material.color.setHex(COLOR_DESTELLO[tipo]); d.m.position.set(x, y, z); d.m.visible = true;
    if (tipo === 'fuego') estallido(x, y, z);
    else if (tipo === 'hielo') estallidoHielo(x, y, z);
  }

  // Partículas de la bola de fuego (pedido 13-12): brasas y llamitas que quedan atrás en el aire, suben y se apagan,
  // y un estallido de chispas donde pega. El misil de hielo usa las mismas nubes con otra paleta (escarcha y neblina).
  // Viven en coordenadas de mundo (no son hijas del orbe), así dejan rastro.
  // Se apagan llevando su color a negro: con mezcla aditiva el negro no se ve. Una sola reserva para todos los tiros.
  const PARTICULAS = [
    { n: 420, tam: 0.13 },   // brasas (o destellos de escarcha) chicas y brillantes
    { n: 180, tam: 0.42 },   // llamitas (o neblina fría) grandes y suaves
  ];
  const nubes = PARTICULAS.map(({ n, tam }) => {
    const pos = new Float32Array(n * 3).fill(-40), col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const puntos = new THREE.Points(geo, new THREE.PointsMaterial({ size: tam, map: chispaRedonda(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    puntos.frustumCulled = false;
    escena.add(puntos);
    return { puntos, pos, col, vel: new Float32Array(n * 3), vida: new Float32Array(n).fill(1), dura: new Float32Array(n).fill(1), cae: new Float32Array(n), pal: new Uint8Array(n), sig: 0, n };
  });
  const tmpColor = new THREE.Color();
  // Colores de cada partícula, de nueva a vieja: 0 = fuego (amarillo → naranjo → rojo), 1 = hielo (blanco → celeste → azul).
  const PALETAS = [[0xffe9a0, 0xff8a2a, 0xb3260a], [0xffffff, 0x9fe4ff, 0x2a6fa8]].map((p) => p.map((h) => new THREE.Color(h)));
  // Lanza una partícula: nube 0 = brasa, 1 = llamita. v = velocidad (m/s), cae = gravedad propia (negativa: sube).
  function soltar(k, x, y, z, vx, vy, vz, dura, cae, pal = 0) {
    const u = nubes[k], i = u.sig;
    u.sig = (u.sig + 1) % u.n;   // si se acaban, se reusa la más vieja
    u.pos[i * 3] = x; u.pos[i * 3 + 1] = y; u.pos[i * 3 + 2] = z;
    u.vel[i * 3] = vx; u.vel[i * 3 + 1] = vy; u.vel[i * 3 + 2] = vz;
    u.vida[i] = 0; u.dura[i] = dura; u.cae[i] = cae; u.pal[i] = pal;
  }
  const az = (a) => (Math.random() * 2 - 1) * a;
  function estallido(x, y, z) {
    for (let q = 0; q < 46; q++) {
      const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 2.6;
      soltar(0, x, y, z, Math.cos(a) * r, 0.8 + Math.random() * 2.6, Math.sin(a) * r, 0.45 + Math.random() * 0.4, 7);
    }
    for (let q = 0; q < 12; q++) soltar(1, x + az(0.15), y + az(0.1), z + az(0.15), az(0.9), 0.4 + Math.random() * 0.9, az(0.9), 0.35 + Math.random() * 0.25, -1.5);
  }
  // Donde pega el misil de hielo: esquirlas que saltan y caen, y una neblina fría que se abre a ras del golpe.
  function estallidoHielo(x, y, z) {
    for (let q = 0; q < 40; q++) {
      const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 2.4;
      soltar(0, x, y, z, Math.cos(a) * r, 0.6 + Math.random() * 2.4, Math.sin(a) * r, 0.5 + Math.random() * 0.4, 9, 1);
    }
    for (let q = 0; q < 14; q++) soltar(1, x + az(0.2), y + az(0.15), z + az(0.2), az(1.1), az(0.4), az(1.1), 0.45 + Math.random() * 0.3, 0.3, 1);
  }
  function moverParticulas(dt) {
    for (const u of nubes) {
      let vivas = 0;
      for (let i = 0; i < u.n; i++) {
        if (u.vida[i] >= u.dura[i]) continue;
        u.vida[i] += dt;
        const t = Math.min(1, u.vida[i] / u.dura[i]);
        if (t >= 1) { u.pos[i * 3 + 1] = -40; u.col[i * 3] = u.col[i * 3 + 1] = u.col[i * 3 + 2] = 0; continue; }
        vivas++;
        u.vel[i * 3 + 1] -= u.cae[i] * dt;
        const freno = Math.max(0, 1 - dt * 2.2);
        u.vel[i * 3] *= freno; u.vel[i * 3 + 2] *= freno;
        u.pos[i * 3] += u.vel[i * 3] * dt; u.pos[i * 3 + 1] += u.vel[i * 3 + 1] * dt; u.pos[i * 3 + 2] += u.vel[i * 3 + 2] * dt;
        if (u.pos[i * 3 + 1] < 0.03) { u.pos[i * 3 + 1] = 0.03; u.vel[i * 3 + 1] *= -0.3; }
        // de su color nuevo al viejo (fuego: amarillo → naranjo → rojo oscuro), y se apaga
        const P = PALETAS[u.pal[i]];
        const c = t < 0.35 ? tmpColor.lerpColors(P[0], P[1], t / 0.35) : tmpColor.lerpColors(P[1], P[2], (t - 0.35) / 0.65);
        const brillo = (1 - t) * (1 - t) * (u === nubes[1] ? (u.pal[i] ? 0.3 : 0.8) : 1);   // la neblina blanca, más tenue
        u.col[i * 3] = c.r * brillo; u.col[i * 3 + 1] = c.g * brillo; u.col[i * 3 + 2] = c.b * brillo;
      }
      if (vivas || u.activa) {
        u.puntos.geometry.attributes.position.needsUpdate = true;
        u.puntos.geometry.attributes.color.needsUpdate = true;
      }
      u.activa = vivas > 0;
    }
  }
  // Cada bola de fuego en vuelo suelta brasas y llamitas detrás, en el tramo que recorrió este cuadro.
  function rastroFuego(p, dt, x0, y0, z0) {
    p.brasas = (p.brasas || 0) + dt * 170;
    p.llamas = (p.llamas || 0) + dt * 75;
    const n = Math.floor(p.brasas), m = Math.floor(p.llamas);
    p.brasas -= n; p.llamas -= m;
    for (let q = 0; q < n + m; q++) {
      const f = Math.random(), x = x0 + (p.x - x0) * f, y = y0 + (p.y - y0) * f, z = z0 + (p.z - z0) * f;
      if (q < n) soltar(0, x + az(0.08), y + az(0.08), z + az(0.08), -p.dx * 1.2 + az(0.7), 0.3 + Math.random() * 0.9, -p.dz * 1.2 + az(0.7), 0.4 + Math.random() * 0.4, -0.8);
      else soltar(1, x + az(0.05), y + az(0.05), z + az(0.05), -p.dx * 0.6 + az(0.25), 0.2 + Math.random() * 0.4, -p.dz * 0.6 + az(0.25), 0.22 + Math.random() * 0.16, -1.2);
    }
  }
  // El misil de hielo deja escarcha: destellos chicos que quedan flotando alrededor de su camino y caen despacio, y una
  // neblina fría que se hunde. Va a 18 m/s: las partículas salen repartidas en todo el tramo del cuadro.
  function rastroHielo(p, dt, x0, y0, z0) {
    p.brasas = (p.brasas || 0) + dt * 150;
    p.llamas = (p.llamas || 0) + dt * 50;
    const n = Math.floor(p.brasas), m = Math.floor(p.llamas);
    p.brasas -= n; p.llamas -= m;
    for (let q = 0; q < n + m; q++) {
      const f = Math.random(), x = x0 + (p.x - x0) * f, y = y0 + (p.y - y0) * f, z = z0 + (p.z - z0) * f;
      if (q < n) soltar(0, x + az(0.14), y + az(0.14), z + az(0.14), -p.dx * 0.5 + az(0.5), az(0.4), -p.dz * 0.5 + az(0.5), 0.5 + Math.random() * 0.5, 0.9, 1);
      else soltar(1, x - p.dx * 0.4 + az(0.06), y + az(0.06), z - p.dz * 0.4 + az(0.06), az(0.3), -0.1 + az(0.15), az(0.3), 0.3 + Math.random() * 0.2, 0.4, 1);   // nace detrás del cristal: encima lo tapa
    }
  }
  const activos = [];
  let reloj = 0;
  const cuenta = { disparados: 0, copias: 0, aciertos: 0, ultimo: null };

  // Mientras carga el juego: todo visible para que se compilen los materiales (si no, el primer tiro congela).
  function preparar(si) {
    for (const lista of Object.values(reserva)) for (const p of lista) {
      p.malla.visible = si;
      p.malla.position.set(0, -40, 0);
      p.malla.userData.estela?.forEach((e) => { e.visible = si; e.position.set(0, -40, 0); });
    }
    for (const d of destellos) { d.m.visible = si; d.m.position.set(0, -40, 0); }
    for (const u of nubes) u.puntos.visible = true;   // siempre visibles: las partículas muertas están en negro y bajo el suelo
  }

  function tomar(tipo) {
    const lista = reserva[tipo];
    let p = lista.find((x) => !x.activo);
    if (!p) { p = lista.reduce((a, b) => (a.nacido < b.nacido ? a : b)); activos.splice(activos.indexOf(p), 1); }
    return p;
  }
  // Lo lanzado con G: una reserva chica por material, hecha al primer lanzamiento (null si no se puede lanzar).
  function tomarObjeto(mat) {
    const clave = `objeto:${mat}`, lista = reserva[clave] || (reserva[clave] = []);
    if (!lista.some((x) => !x.activo) && lista.length < RESERVA_OBJETO) {
      const m = mallaObjeto?.(mat);
      if (!m) return null;
      m.visible = false;
      escena.add(m);
      lista.push({ activo: false, malla: m, nacido: 0 });
    }
    return lista.length ? tomar(clave) : null;
  }

  // d = { tipo, x, z, dx, dz, vel, alcance, daño, empuje, distBlanco, mio, de, aid, hechizo, y, yBlanco }
  // y: altura de salida (el cristal del bastón); sin ella sale a la altura de la mano.
  // yBlanco: altura a la que va la criatura (un murciélago en lo alto); sin ella, la de una rata.
  // Tipo 'objeto': mat = el material, arco = cuánto sube (m) sobre la recta entre la mano y el blanco.
  function disparar(d) {
    const objeto = d.tipo === 'objeto';
    if (!objeto && !reserva[d.tipo]) return null;   // un tipo que este navegador no conoce (versión vieja del juego)
    const p = objeto ? tomarObjeto(String(d.mat)) : tomar(d.tipo);
    if (!p) return null;
    p.hechizo = null;
    const largo = Math.hypot(d.dx, d.dz) || 1;
    const base = sueloEn(d.x, d.z) ?? 0;   // el suelo donde sale (0 en la cueva y la isla)
    const y0 = base + (Number.isFinite(d.y) ? Math.min(2.4, Math.max(0.3, d.y - base)) : ALTO_MANO);
    Object.assign(p, d, { activo: true, nacido: reloj, dx: d.dx / largo, dz: d.dz / largo, recorrido: 0, y: y0, rastro: [], brasas: 0, llamas: 0 });
    // Cae de la altura de salida a la de una rata justo en el blanco (no hay mira: el arco apunta solo).
    const dB = d.distBlanco || d.alcance, l0 = Math.hypot(d.dx, d.dz) || 1;
    const baseB = (d.distBlanco && d.distBlanco < d.alcance ? sueloEn(d.x + (d.dx / l0) * dB, d.z + (d.dz / l0) * dB) : null) ?? base;   // el suelo del blanco
    const yB = baseB + (Number.isFinite(d.yBlanco) ? Math.min(3.2, Math.max(0.2, d.yBlanco)) : ALTO_BLANCO);
    p.bajada = (y0 - yB) / Math.max(2, d.distBlanco || d.alcance);   // negativa: la flecha sube
    // Lo lanzado sigue una parábola por lo recorrido (no por el tiempo): llega a yB justo en el blanco y después cae.
    p.arco = objeto ? Math.min(3, Math.max(0, +d.arco || 0)) : null;
    if (objeto) Object.assign(p, { y0, yB, dB: Math.max(0.5, d.distBlanco || d.alcance) });
    cuenta.salida = { x: +p.x.toFixed(2), y: +y0.toFixed(2), z: +p.z.toFixed(2) };
    p.malla.visible = true;
    p.malla.position.set(p.x, p.y, p.z);
    p.malla.rotation.set(0, Math.atan2(p.dx, p.dz), 0);
    p.malla.userData.estela?.forEach((e) => { e.visible = true; e.position.copy(p.malla.position); });
    activos.push(p);
    if (d.mio) cuenta.disparados++; else cuenta.copias++;
    return p;
  }

  function terminar(p, motivo, criatura = null) {
    p.activo = false;
    p.malla.visible = false;
    p.malla.userData.estela?.forEach((e) => { e.visible = false; });
    activos.splice(activos.indexOf(p), 1);
    if (motivo !== 'lejos' && (p.tipo !== 'objeto' || motivo === 'criatura')) destello(p.tipo, p.x, motivo === 'criatura' ? Math.max(p.y, 0.35) : p.y, p.z);   // lo lanzado que cae no brilla
    cuenta.ultimo = { tipo: p.tipo, mat: p.tipo === 'objeto' ? p.mat : undefined, motivo, mio: !!p.mio, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), criatura: criatura?.id ?? null, hechizo: p.hechizo ?? null };
    if (motivo === 'criatura') {
      if (p.mio) { cuenta.aciertos++; alAcertar?.(p, criatura); }
    } else if (p.mio) alTerminar?.(p, motivo);
  }

  // Velocidad de cada criatura (medida por cuánto se movió; sirve igual en el invitado, que solo ve posiciones):
  // con ella el disparo se adelanta a donde va a estar la criatura.
  const VEL_MAX = 9;   // la perdiz huye a 7 m/s; más que esto es un salto (aparecer, corrección de la red)
  function medirCriaturas(dt) {
    if (dt <= 0) return;
    const k = Math.min(1, dt * 10);
    for (const c of criaturas.lista) {
      const u = c.rastroVel || (c.rastroVel = { x: c.pos.x, z: c.pos.z, vx: 0, vz: 0 });
      let vx = (c.pos.x - u.x) / dt, vz = (c.pos.z - u.z) / dt;
      const v = Math.hypot(vx, vz);
      if (v > VEL_MAX) { vx = 0; vz = 0; }   // un salto (aparecer, corrección de la red): no es velocidad
      u.vx += (vx - u.vx) * k; u.vz += (vz - u.vz) * k;
      u.x = c.pos.x; u.z = c.pos.z;
    }
  }
  // Hacia dónde apuntar desde (x, z) para cruzarse con la criatura c a velocidad `vel` (con tope de tiempo de vuelo).
  function apuntar(x, z, c, vel, tMax = 1.6) {
    const px = c.pos.x - x, pz = c.pos.z - z, u = c.rastroVel || { vx: 0, vz: 0 };
    const a = u.vx * u.vx + u.vz * u.vz - vel * vel, b = 2 * (px * u.vx + pz * u.vz), cc = px * px + pz * pz;
    let t = Math.sqrt(cc) / vel;
    if (Math.abs(a) > 1e-6) {
      const disc = b * b - 4 * a * cc;
      if (disc >= 0) {
        const r1 = (-b - Math.sqrt(disc)) / (2 * a), r2 = (-b + Math.sqrt(disc)) / (2 * a);
        const pos = [r1, r2].filter((r) => r > 0);
        if (pos.length) t = Math.min(...pos);
      }
    }
    t = Math.min(t, tMax);
    return { dx: px + u.vx * t, dz: pz + u.vz * t };
  }

  function actualizar(dt) {
    reloj += dt;
    medirCriaturas(dt);
    for (const d of destellos) {
      if (d.t >= 1) continue;
      d.t = Math.min(1, d.t + dt / 0.22);
      d.m.scale.setScalar(0.2 + d.t * 0.8);
      d.m.material.opacity = 0.75 * (1 - d.t);
      if (d.t >= 1) d.m.visible = false;
    }
    moverParticulas(dt);
    for (const p of [...activos]) {
      const x0 = p.x, y0 = p.y, z0 = p.z;
      const total = p.vel * dt, n = Math.max(1, Math.ceil(total / 0.25)), sub = total / n;
      let fin = null, blanco = null;
      for (let k = 0; k < n && !fin; k++) {
        p.x += p.dx * sub; p.z += p.dz * sub; p.recorrido += sub;
        const s = sueloEn(p.x, p.z), piso = (s ?? 0) + 0.06;   // con relieve (s no es null) también cuenta la altura
        if (p.arco !== null) { const u = p.recorrido / p.dB; p.y = Math.max(piso, p.y0 + (p.yB - p.y0) * u + p.arco * 4 * u * (1 - u)); }
        else p.y = Math.max(piso, p.y - p.bajada * sub);
        for (const c of criaturas.lista) {
          if (!c.viva()) continue;
          if (s !== null && Math.abs(p.y - ((c.y ?? 0) + (c.altura ?? 0) + 0.45)) > 1.6) continue;   // otro peldaño
          if (Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < c.d.radio + RADIO) { fin = 'criatura'; blanco = c; break; }
        }
        if (fin) break;
        if (choca(p.x, p.z)) fin = 'pared';
        else if (p.recorrido >= p.alcance) fin = 'lejos';
        else if (p.y <= piso) fin = 'suelo';
      }
      p.malla.position.set(p.x, p.y, p.z);
      if (p.tipo === 'fuego') rastroFuego(p, dt, x0, y0, z0);
      else if (p.tipo === 'hielo') rastroHielo(p, dt, x0, y0, z0);
      if (p.tipo === 'flecha') p.malla.rotation.x = Math.atan(p.bajada);   // la punta va un poco hacia abajo
      else if (p.tipo === 'objeto') { p.malla.rotation.x += dt * 11; p.malla.rotation.z += dt * 6; }   // da vueltas en el aire
      else {
        const u = p.malla.userData, k = 1 + Math.sin(reloj * 40) * 0.18;
        u.halo.scale.setScalar(k);
        if (u.cristal) { u.cristal.rotation.z += dt * 4; p.malla.rotation.x = Math.atan(p.bajada); }   // el cristal gira sobre su eje y la punta sigue la caída
        p.rastro.unshift(p.malla.position.clone());
        p.rastro.length = Math.min(p.rastro.length, 9);
        u.estela.forEach((e, i) => { const q = p.rastro[Math.min(p.rastro.length - 1, (i + 1) * 3)]; if (q) e.position.copy(q); });
      }
      if (fin) terminar(p, fin, blanco);
    }
  }

  const particulas = () => nubes.reduce((s, u) => s + u.vida.reduce((a, v, i) => a + (v < u.dura[i] ? 1 : 0), 0), 0);
  return { disparar, actualizar, preparar, apuntar, cuenta, particulas, get activos() { return activos.length; } };
}
