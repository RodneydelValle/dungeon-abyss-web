import { leno, portada } from './campamento.js';
import { mar, palmera, cubierta, cofre } from './costa.js';
import { formaObjeto } from './formas_objetos.js';
// La isla: playa con el campamento de la Compañía, mar con barcos a lo lejos y la boca de la mazmorra en el acantilado.
// Vive lejos de la cueva (z ≈ +300), así la red no cambia: la zona de cada jugador sale de su posición.
import * as THREE from 'three';
import { superficie, vetaMadera } from './texturas.js';
import { utileria, copia } from './recursos.js';
import { crearFuego } from './fuego.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarConSemilla, ruido3, limitar, suave } from './util.js';
import { crearPasto, interpolarMalla } from './pasto.js';

export const ORIGEN_ISLA = new THREE.Vector3(0, 0, 300);
export const enIsla = (p) => p.z > 150;

// Zona caminable (metros, coordenadas locales de la playa) y la orilla del mar.
const LIM = { x0: -23, x1: 23, z0: -12.3, z1: 10.6 };

export async function crearIsla(escena, datos) {
  const O = ORIGEN_ISLA;
  const grupo = new THREE.Group();
  grupo.position.copy(O);
  escena.add(grupo);
  const azar = azarConSemilla(datos.semilla);
  const C = Object.fromEntries(Object.entries(datos.colores).map(([k, v]) => [k, new THREE.Color(v)]));
  // { x, z, r } en coordenadas locales. Con y0/y1 (cajas, barriles, fogata) solo choca si los pies están debajo de su
  // tope (ver limitarPos); caja = { h, c, s } choca como el cuadrado girado; pisable = se puede estar parado encima.
  const obstaculos = [];
  const fuegos = [];       // { x, z, r, alto } locales: llamas que queman (datos/muerte.js → FUEGO)
  const animables = [];    // (t, dt) => void
  const mat = (color, op = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0, ...op });

  // ---------- luz y cielo ----------
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0xd9c08c, 1.15);
  const sol = new THREE.DirectionalLight(0xfff0d6, 2.6);
  sol.position.set(-70, 90, 120);
  const blanco = new THREE.Object3D();
  grupo.add(hemi, sol, blanco);
  sol.target = blanco;

  const geoCielo = new THREE.SphereGeometry(950, 32, 16);
  const colCielo = [], pc = geoCielo.attributes.position;
  for (let i = 0; i < pc.count; i++) {
    const y = pc.getY(i) / 950;
    const c = y > 0 ? C.horizonte.clone().lerp(C.cielo, Math.min(1, Math.pow(y, 0.55) * 1.15)) : C.horizonte.clone().lerp(C.mar, Math.min(1, -y * 4));
    colCielo.push(c.r, c.g, c.b);
  }
  geoCielo.setAttribute('color', new THREE.Float32BufferAttribute(colCielo, 3));
  const cielo = new THREE.Mesh(geoCielo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  cielo.renderOrder = -10;
  grupo.add(cielo);
  // El sol: un disco cálido en el cielo, del lado de donde viene la luz.
  const disco = new THREE.Mesh(new THREE.CircleGeometry(38, 24), new THREE.MeshBasicMaterial({ color: 0xfff4d8, fog: false, transparent: true, opacity: 0.95 }));
  disco.position.copy(sol.position).normalize().multiplyScalar(900);
  disco.lookAt(0, 0, 0);
  grupo.add(disco);

  // ---------- arena ----------
  const altura = (x, z) => {
    let h = 0;
    if (z > LIM.z1) h -= (z - LIM.z1) * 0.2;
    if (z < -13 && Math.abs(x) > 4) h += (-13 - z) * 0.9;
    const fuera = Math.max(0, Math.abs(x) - 24);
    if (fuera) h += fuera * (z < 10 ? 0.45 : 0.15);
    if (Math.abs(x) > 24 || z < -12.6 || z > 11.5) h += ruido3(x * 0.3, z * 0.3, 1.7) * 0.25;
    return h;
  };
  // Cuánto verde tiene la arena en un punto (la franja del fondo). Lo usan los colores de la arena y el pasto.
  const verdeSuelo = (x, z) => (z < -8.5 && ruido3(x * 0.4, z * 0.4, 9.1) > -0.25 ? limitar((-8.5 - z) / 3, 0, 1) : 0);
  const MALLA = { x0: -48, z0: -24, ancho: 96, fondo: 56 };   // la malla de arena: un vértice por metro
  const geoArena = new THREE.PlaneGeometry(96, 56, 96, 56);
  geoArena.rotateX(-Math.PI / 2);
  geoArena.translate(0, 0, 4);
  const pa = geoArena.attributes.position, colA = [];
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i);
    pa.setY(i, altura(x, z));
    const n = ruido3(x * 0.4, z * 0.4, 9.1);
    let c = C.arena.clone().multiplyScalar(0.94 + n * 0.06);
    if (z > LIM.z1 - 1.2) c.lerp(C.arenaMojada, limitar((z - LIM.z1 + 1.2) / 1.6, 0, 1));
    c.lerp(C.pasto, verdeSuelo(x, z) * 0.85);
    if (z < -12.4 && Math.abs(x) < 4.5) c.lerp(new THREE.Color(0x2e2419), limitar((-12.4 - z) / 2.5, 0, 1));   // tierra pisada de la boca
    colA.push(c.r, c.g, c.b);
  }
  geoArena.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
  geoArena.computeVertexNormals();
  grupo.add(new THREE.Mesh(geoArena, mat(0xffffff, { vertexColors: true, ...superficie(geoArena, 'arena', 4) })));

  // ---------- mar ----------
  mar(grupo, LIM.z1, animables);

  // ---------- cerros y puntas que cierran la bahía ----------
  function cerro(x, z, sx, sy, sz, semilla, verde = 0.5) {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position, cols = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = ruido3(v.x * 2.1 + semilla, v.y * 2.1, v.z * 2.1) * 0.22 + ruido3(v.x * 5 + semilla, v.y * 5, v.z * 5) * 0.07;
      v.multiplyScalar(1 + n);
      if (v.y < 0) v.y *= 0.05;
      p.setXYZ(i, v.x, v.y, v.z);
      const alto = v.y;
      const c = C.roca.clone().multiplyScalar(0.8 + n);
      if (alto > 0.15 && alto < 0.85 && n > -0.05) c.lerp(C.pasto, verde);
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true }));
    m.scale.set(sx, sy, sz);
    m.position.set(x, -0.5, z);
    grupo.add(m);
  }
  cerro(0, -56, 62, 38, 24, 1.3, 0.55);
  cerro(-50, -24, 30, 24, 30, 4.1, 0.6);
  cerro(52, -20, 32, 28, 28, 7.7, 0.6);
  cerro(-62, 22, 30, 15, 42, 2.2, 0.45);
  cerro(66, 30, 34, 17, 46, 5.5, 0.45);
  cerro(-300, 430, 70, 26, 44, 8.8, 0.3);
  cerro(340, 560, 90, 32, 52, 3.3, 0.3);

  // ---------- utilería ----------
  const E = (n) => `modelos/entorno/${n}.glb`;
  // inclinar = [x, z] en radianes, antes del giro: el modelo se tumba (ej. el ancla) y se vuelve a apoyar en la arena.
  // hundir = cuánto se entierra (m, antes de escalar).
  // subir = te puedes parar encima (barriles); tope = el choque llega solo hasta esa altura (la fogata: se salta adentro).
  async function poner(url, x, z, { escala = 1, alto, giro = 0, y = 0, colision = 0, ocultar = [], emisivo, inclinar, hundir = 0, subir = false, tope } = {}) {
    const u = await utileria(url, { emisivo });
    u.escena.traverse((o) => { if (o.isMesh && ocultar.some((n) => o.name.toLowerCase().includes(n))) o.visible = false; });
    if (inclinar) {
      const r = new THREE.Group();
      r.add(u.escena);
      r.rotation.set(inclinar[0], 0, inclinar[1]);
      r.updateMatrixWorld(true);
      u.caja.setFromObject(r); u.caja.getSize(u.tam);
      u.escena = r;
    }
    const e = alto ? alto / u.tam.y : escala;
    const g = new THREE.Group();
    u.escena.position.set(-(u.caja.min.x + u.caja.max.x) / 2, -u.caja.min.y - hundir, -(u.caja.min.z + u.caja.max.z) / 2);
    g.add(u.escena);
    g.scale.setScalar(e);
    g.rotation.y = giro;
    g.position.set(x, y, z);
    grupo.add(g);
    if (colision) {
      const radio = Math.max(u.tam.x, u.tam.z) * e * 0.5, o = { x, z, r: radio * colision };
      if (subir) Object.assign(o, { y0: y, y1: y + u.tam.y * e, pisable: true, radioTope: radio });
      else if (tope) Object.assign(o, { y0: y, y1: y + tope });
      obstaculos.push(o);
    }
    return g;
  }
  const madera = mat(0x7a5536), maderaClara = mat(0xa8804f), maderaOscura = mat(0x4f3622), lona = mat(0xe6d8b8), lonaRoja = mat(0x9c4a32), cuerda = mat(0xc2a36a);

  // Caja de expedición: tablas con rendijas, marco, cruceta y cuerdas trenzadas. Se arma UNA malla por estilo
  // (medida 1, colores por vértice) y cada caja la reusa escalada. Ninguna cara del marco queda en el mismo plano que
  // las tablas: así no aparece el rayado (z-fighting) que tenía la caja de antes.
  const matCaja = mat(0xffffff, { vertexColors: true, map: vetaMadera() });
  for (const m of [madera, maderaClara, maderaOscura]) m.map = vetaMadera();
  const geoCajas = new Map();
  function geoCaja(cuerdas, tono) {
    const clave = `${cuerdas}:${tono}`;
    if (geoCajas.has(clave)) return geoCajas.get(clave);
    const rnd = azarConSemilla(41 + cuerdas * 7 + tono * 13);
    const piezas = [];
    const color = (geo, hex, varia = 0.1) => {
      const c = new THREE.Color(hex).multiplyScalar(1 - varia + rnd() * varia * 2);
      const n = geo.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return geo;
    };
    const tabla = (sx, sy, sz, x, y, z, hex, varia, rotY = 0) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      if (rotY) g.rotateY(rotY);
      g.translate(x, y, z);
      piezas.push(color(g, hex, varia));
      return g;
    };
    const claro = [0xa8804f, 0xb59060, 0x97714a][tono], oscuro = [0x4f3622, 0x5a3e26, 0x463020][tono];
    tabla(0.94, 0.94, 0.94, 0, 0, 0, 0x24180f, 0);                          // el fondo oscuro que se ve por las rendijas
    const H = 0.94, N = 4, RENDIJA = 0.024, h = (H - RENDIJA * (N - 1)) / N;
    for (let lado = 0; lado < 4; lado++) {
      const rot = lado * Math.PI / 2;
      for (let k = 0; k < N; k++) {
        const y = -H / 2 + h / 2 + k * (h + RENDIJA);
        const g = new THREE.BoxGeometry(0.94, h, 0.03); g.translate(0, y, 0.485); g.rotateY(rot);
        piezas.push(color(g, claro, 0.12));
      }
      // marco de arriba y de abajo (0,485-0,535) y cruceta en diagonal (0,496-0,532)
      for (const sy of [-1, 1]) { const g = new THREE.BoxGeometry(0.94, 0.08, 0.05); g.translate(0, sy * 0.46, 0.51); g.rotateY(rot); piezas.push(color(g, oscuro, 0.08)); }
      const d = new THREE.BoxGeometry(1.12, 0.075, 0.036); d.rotateZ((lado % 2 ? -1 : 1) * Math.PI / 4); d.translate(0, 0, 0.514); d.rotateY(rot);
      piezas.push(color(d, oscuro, 0.08));
      // Cantoneras de hierro con remaches de latón y marca de la expedición.
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const placa = new THREE.BoxGeometry(0.18, 0.115, 0.022);
        placa.translate(sx * 0.43, sy * 0.438, 0.546).rotateY(rot);
        piezas.push(color(placa, 0x404955));
        const clavo = new THREE.IcosahedronGeometry(0.024);
        clavo.translate(sx * 0.4, sy * 0.438, 0.562).rotateY(rot);
        piezas.push(color(clavo, 0xe7b965));
      }
      if (lado % 2 === 0) {
        for (const [tam, z, tinte] of [[0.22, 0.541, 0xdeb36c], [0.17, 0.554, [0x235965, 0x963829, 0x365242][tono]]]) {
          const sello = new THREE.BoxGeometry(tam, tam, 0.018);
          sello.rotateZ(Math.PI / 4).translate(0, 0, z).rotateY(rot);
          piezas.push(color(sello, tinte));
        }
        const gema = new THREE.OctahedronGeometry(0.063);
        gema.scale(0.62, 1.32, 0.38).translate(0, 0, 0.567).rotateY(rot);
        piezas.push(color(gema, 0xffd987));
      }
    }
    for (let k = 0; k < N; k++) tabla(0.94, 0.03, h, 0, 0.485, -H / 2 + h / 2 + k * (h + RENDIJA), claro, 0.12);   // tapa
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tabla(0.1, 1.02, 0.1, sx * 0.47, 0, sz * 0.47, oscuro, 0.06);   // postes (asoman 0,52)
    // Cuerdas: una vuelta completa por encima y por debajo, un poco afuera del marco. Las rayas en diagonal la hacen trenzada.
    const vuelta = (plano, desp) => {
      const pts = [], A = 0.565, R = 0.06;
      const esquinas = [[A, 0.545], [-A, 0.545], [-A, -0.52], [A, -0.52]];
      for (let e = 0; e < 4; e++) {
        const [cx, cy] = esquinas[e], ang0 = e * Math.PI / 2;
        for (let s = 0; s <= 4; s++) {
          const a = ang0 + (s / 4) * Math.PI / 2;
          const px = cx - Math.sign(cx) * R + Math.cos(a) * R, py = cy - Math.sign(cy) * R + Math.sin(a) * R;
          pts.push(plano === 'x' ? new THREE.Vector3(px, py, desp) : new THREE.Vector3(desp, py, px));
        }
      }
      const curva = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
      const SEG = 90, RAD = 5;
      const g = new THREE.TubeGeometry(curva, SEG, 0.019, RAD, true);
      const n = g.attributes.position.count, a = new Float32Array(n * 3), base = new THREE.Color(0xc2a36a);
      for (let i = 0; i < n; i++) {
        const anillo = Math.floor(i / (RAD + 1)), lado = i % (RAD + 1);
        const k = ((anillo + lado) % 3 === 0 ? 0.72 : 1) * (0.95 + rnd() * 0.08);
        a[i * 3] = base.r * k; a[i * 3 + 1] = base.g * k; a[i * 3 + 2] = base.b * k;
      }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      piezas.push(g);
    };
    if (cuerdas >= 1) vuelta('x', 0.16);
    if (cuerdas >= 2) vuelta('z', -0.12);
    if (cuerdas >= 1) {
      // nudo arriba, con las dos puntas sueltas sobre la tapa
      const nudo = new THREE.IcosahedronGeometry(0.05, 0); nudo.scale(1.2, 0.7, 1); nudo.translate(cuerdas >= 2 ? -0.12 : 0.1, 0.56, 0.16);
      piezas.push(color(nudo, 0xb39358, 0.05));
      for (const k of [0, 1]) {
        const p = new THREE.CylinderGeometry(0.014, 0.012, 0.22 + k * 0.08, 5); p.rotateZ(1.25 + k * 0.25); p.translate(0.2 + k * 0.05, 0.52 - k * 0.02, 0.16 + k * 0.03);
        piezas.push(color(p, 0xc2a36a, 0.06));
      }
    }
    const lista = piezas.map((g) => g.index ? g.toNonIndexed() : g);
    const geo = mergeGeometries(lista);
    lista.forEach((g) => g.dispose());
    geoCajas.set(clave, geo);
    return geo;
  }
  // cuerdas: 0, 1 o 2 vueltas (sin dato: sale del lugar, así cada caja es distinta). tono: 0-2, la madera.
  function caja(x, z, { tam = 0.8, giro = 0, y = 0, colision = true, cuerdas, tono } = {}) {
    const semilla = Math.abs(Math.round(x * 7 + z * 13 + y * 5));
    const m = new THREE.Mesh(geoCaja(cuerdas ?? [2, 1, 0, 2, 1][semilla % 5], tono ?? semilla % 3), matCaja);
    m.scale.setScalar(tam);
    m.position.set(x, y + tam / 2, z);
    m.rotation.y = giro;
    grupo.add(m);
    // Choca como su cuadrado y se puede estar parado encima. Las de arriba de una pila también chocan (desde su base):
    // antes nadie llegaba a ellas, ahora se camina por la caja de abajo.
    if (colision || y > 0) obstaculos.push({ x, z, r: tam * 0.62, y0: y, y1: y + tam, caja: { h: tam / 2, c: Math.cos(giro), s: Math.sin(giro) }, pisable: true });
    return m;
  }
  // Pila: cajas de abajo (lista de [dx, dz, tam, giro]) y una encima de la primera, todo con cuerdas.
  function pila(x, z, abajo, arriba) {
    for (const [dx, dz, tam, giro] of abajo) caja(x + dx, z + dz, { tam, giro });
    if (arriba) { const [dx, dz, tam, giro] = arriba, base = abajo[0]; caja(x + base[0] + dx, z + base[1] + dz, { tam, giro, y: base[2], colision: false }); }
  }
  function rollo(x, z, { y = 0, r = 0.26 } = {}) {
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r - k * 0.02, 0.055, 5, 12), cuerda);
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.055 + k * 0.1;
      g.add(t);
    }
    g.position.set(x, y, z);
    grupo.add(g);
    return g;
  }
  function tronco(x, z, giro, largo = 1.6) {
    const g = leno(largo, Math.round(1234 + x*197));
    g.position.set(x, 0.22, z); g.rotation.y = giro;
    grupo.add(g);
    obstaculos.push({ x, z, r: 0.45 });
  }
  function carpa(x, z, giro = 0, color = lona) {
    const g = new THREE.Group();
    const L = 3.2, A = 2.6, H = 1.9;
    const forma = new THREE.Shape([new THREE.Vector2(-A / 2, 0), new THREE.Vector2(A / 2, 0), new THREE.Vector2(0, H)]);
    const tela = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: L, bevelEnabled: false }), color);
    tela.position.z = -L / 2;
    g.add(tela);
    const boca = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.55, 0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0, 1.25)])), mat(0x2a2016));
    boca.position.set(0, 0, L / 2 + 0.01);
    g.add(boca);
    // Refuerzos de lona teñida en las costuras y en la entrada.
    const ribete = mat(x < 0 ? 0x226266 : 0x963e2c);
    for (const s of [-1, 1]) {
      for (const dz of [-1.54, -0.64, 0.64, 1.54]) {
        const cinta = new THREE.Mesh(new THREE.BoxGeometry(0.035, Math.hypot(A / 2, H), 0.105), ribete);
        cinta.position.set(s * A / 4, H / 2, dz);
        cinta.rotation.z = s * Math.atan2(A / 2, H);
        g.add(cinta);
      }
      const borde = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.39, 0.045), ribete);
      borde.position.set(s * 0.31, 0.63, L / 2 + 0.025);
      borde.rotation.z = s * Math.atan2(0.55, 1.25);
      g.add(borde);
    }
    for (const sz of [-1, 1]) {
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, H + 0.35, 5), maderaOscura);
      poste.position.set(0, (H + 0.35) / 2, sz * (L / 2 + 0.05));
      g.add(poste);
      for (const sx of [-1, 1]) {
        const v = new THREE.Vector3(sx * 1.6, -H - 0.25, sz * 0.6);
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, v.length(), 3), cuerda);
        c.position.set(sx * 0.8, H + 0.3 - (H + 0.25) / 2, sz * (L / 2 + 0.05 + 0.3));
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
        g.add(c);
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = giro;
    grupo.add(g);
    obstaculos.push({ x, z, r: 1.7 });
  }
  function toldo(x, z, { ancho = 4, fondo = 3, alto = 2.5, giro = 0, color = lonaRoja } = {}) {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, alto + (sz < 0 ? 0.3 : 0), 6), maderaOscura);
      poste.position.set(sx * ancho / 2, (alto + (sz < 0 ? 0.3 : 0)) / 2, sz * fondo / 2);
      g.add(poste);
    }
    g.add(cubierta(ancho, fondo, alto, color === lona ? 0x246d75 : 0xb33931));
    g.position.set(x, 0, z);
    g.rotation.y = giro;
    grupo.add(g);
    const c = Math.cos(giro), s = Math.sin(giro);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = sx * ancho / 2, lz = sz * fondo / 2;
      obstaculos.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r: 0.15 });
    }
  }
  function mostrador(x, z, largo = 3.6, giro = 0) {
    const g = new THREE.Group();
    const tablero = new THREE.Mesh(new THREE.BoxGeometry(largo, 0.08, 0.75), maderaClara);
    tablero.position.y = 0.95;
    const frente = new THREE.Mesh(new THREE.BoxGeometry(largo, 0.9, 0.08), madera);
    frente.position.set(0, 0.47, 0.3);
    g.add(tablero, frente);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.7), maderaOscura); p.position.set(sx * (largo / 2 - 0.05), 0.46, 0); g.add(p); }
    g.position.set(x, 0, z);
    g.rotation.y = giro;
    grupo.add(g);
    for (let k = -1; k <= 1; k++) obstaculos.push({ x: x + k * largo / 3 * Math.cos(giro), z: z - k * largo / 3 * Math.sin(giro), r: 0.55 });
    return g;
  }
  function antorcha(x, z, alto = 1.9) {
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, alto, 5), maderaOscura);
    palo.position.set(x, alto / 2, z);
    const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.16, 6), mat(0x3a3028));
    copa.position.set(x, alto + 0.02, z);
    grupo.add(palo, copa);
    const f = crearFuego(grupo, x, alto + 0.05, z, { tam: 0.5, luz: 5, alcance: 6, chispas: 6 });
    animables.push(f.animar);
    obstaculos.push({ x, z, r: 0.2 });
  }
  // Estante con armas a la vista (espadas y un escudo hechos en código, más el hacha de KayKit).
  async function armero(x, z, giro) {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), maderaOscura); p.position.set(sx * 0.85, 0.75, 0); g.add(p); }
    for (const y of [0.5, 1.3]) { const v = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.1), madera); v.position.y = y; g.add(v); }
    const metal = mat(0xb8b8c0, { roughness: 0.5 }), hoja = mat(0xcfc9b8, { roughness: 0.6 });
    for (let k = 0; k < 3; k++) {
      const e = new THREE.Group();
      const filo = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.02), k === 0 ? maderaClara : hoja); filo.position.y = 0.55;
      const guarda = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), metal); guarda.position.y = 0.15;
      const puño = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 5), maderaOscura); puño.position.y = 0.04;
      e.add(filo, guarda, puño);
      e.position.set(-0.55 + k * 0.4, 0.45, 0.07);
      e.rotation.z = 0.06;
      g.add(e);
    }
    const escudo = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10), maderaClara);
    escudo.rotation.x = Math.PI / 2; escudo.position.set(0.55, 0.95, 0.09);
    const umbo = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), metal); umbo.position.set(0.55, 0.95, 0.14);
    g.add(escudo, umbo);
    try {
      const { escena: hacha } = await copia('modelos/personajes/axe_1handed.gltf');
      hacha.scale.setScalar(0.8); hacha.position.set(0.55, 0.15, 0.08); hacha.rotation.z = 0.1;
      g.add(hacha);
    } catch { /* sin hacha */ }
    g.position.set(x, 0, z);
    g.rotation.y = giro;
    grupo.add(g);
    obstaculos.push({ x, z, r: 0.9 });
  }
  function mesaMapa(x, z, giro) {
    const g = new THREE.Group();
    const tabla = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.8), maderaClara); tabla.position.y = 0.82;
    g.add(tabla);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), maderaOscura); p.position.set(sx * 0.58, 0.4, sz * 0.33); g.add(p); }
    const lz = document.createElement('canvas'); lz.width = 128; lz.height = 80;
    const c = lz.getContext('2d');
    c.fillStyle = '#e8d6a8'; c.fillRect(0, 0, 128, 80);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(20, 60); c.bezierCurveTo(30, 20, 70, 10, 100, 28); c.bezierCurveTo(115, 40, 100, 66, 60, 68); c.closePath(); c.stroke();
    c.fillStyle = '#9c2a20'; c.font = 'bold 16px serif'; c.fillText('✕', 58, 46);
    const mapa = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(lz), roughness: 1 }));
    mapa.rotation.x = -Math.PI / 2; mapa.rotation.z = 0.15; mapa.position.y = 0.86;
    g.add(mapa);
    g.position.set(x, 0, z); g.rotation.y = giro;
    grupo.add(g);
    obstaculos.push({ x, z, r: 0.75 });
  }
  function letrero(g, texto, sub) {
    let panel = null;
    g.traverse((o) => { if (o.isMesh && o.name.toLowerCase().includes('panel')) panel = o; });
    if (!panel) return;
    const lz = document.createElement('canvas'); lz.width = 256; lz.height = 160;
    const c = lz.getContext('2d');
    c.fillStyle = '#c8a878'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = '#3a2412'; c.textAlign = 'center';
    c.font = 'bold 40px Georgia, serif'; c.fillText(texto, 128, 70);
    c.font = '20px Georgia, serif'; c.fillText(sub, 128, 112);
    const tex = new THREE.CanvasTexture(lz);
    tex.colorSpace = THREE.SRGBColorSpace;
    panel.geometry.computeBoundingBox();
    // Proyección plana del lienzo sobre el panel (el modelo trae el panel sin coordenadas de textura útiles).
    const bb = panel.geometry.boundingBox, uv = [], p = panel.geometry.attributes.position;
    const ancho = bb.max.x - bb.min.x > bb.max.z - bb.min.z;
    for (let i = 0; i < p.count; i++) {
      const u = ancho ? (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x) : (p.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z);
      uv.push(u, (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    }
    panel.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    panel.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  }

  // ---------- acantilado del fondo y boca de la mazmorra ----------
  // Pared de roca hecha en código: estratos, pasto arriba, base que sobresale y, si lleva boca, un hueco que se hunde a lo oscuro.
  function pared(cx, cz, ancho, alto, giro, semilla, boca = null) {
    const segX = Math.round(ancho * 4), segY = Math.round(alto * 4);
    const g = new THREE.PlaneGeometry(ancho, alto, segX, segY);
    g.translate(0, alto / 2 - 1.2, 0);
    const p = g.attributes.position, cols = [];
    const oscuro = new THREE.Color(0x0b0806);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i);
      const n = ruido3(u * 0.22 + semilla, v * 0.22, semilla) * 1.3 + ruido3(u * 0.75, v * 0.75 + semilla, 2.2) * 0.35;
      let z = n - Math.pow(Math.max(0, v) / alto, 2) * 5 + Math.max(0, 1 - (v + 1.2) / 2) * 0.9;
      let fondo = 0;
      if (boca) {
        const e = Math.hypot((u - boca.x) / boca.rx, (v - boca.y) / boca.ry);
        if (e < 1) { fondo = 1 - e * e; z -= fondo * 6 + 0.6; }
        else if (e < 1.3) z += (1.3 - e) * 1.4;
      }
      p.setZ(i, z);
      const franja = Math.sin(v * 2.6 + n * 1.5) > 0.55 ? 1.12 : 1;
      const c = C.roca.clone().multiplyScalar((0.82 + n * 0.12) * franja);
      if (v > alto - 3.2 + n) c.lerp(C.pasto, 0.75);
      if (fondo > 0) c.lerp(oscuro, Math.min(1, fondo * 1.6 + 0.35));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, flatShading: false, ...superficie(g, 'roca', 5, 'xy') }));
    m.position.set(cx, 0, cz);
    m.rotation.y = giro;
    grupo.add(m);
  }
  const ent = datos.entrada;
  pared(0, ent.z - 1.4, 64, 15, 0, 1.7, { x: ent.x, y: 1.6, rx: 2.6, ry: 3.0 });
  pared(-30.5, -1, 34, 11, Math.PI / 2, 5.3);
  pared(30.5, -1, 34, 11, -Math.PI / 2, 8.1);
  {
    portada(grupo, ent, animables);
    for (const sx of [-1, 1]) antorcha(ent.x + sx * 2.45, ent.z + 0.52, 1.78);
    const cartel = await poner(E('letrero'), ent.x + 4.2, ent.z + 1.4, { escala: 1.3, giro: -0.35, colision: 0.6 });
    letrero(cartel, datos.mazmorra.toUpperCase(), 'Solo expedicionarios');
  }

  // ---------- campamento ----------
  const fog = datos.fogata;
  // El choque de la fogata es bajo (las piedras): de pie al lado no quema, pero se puede saltar adentro de las llamas.
  // El radio que quema queda dentro del choque + el cuerpo, así que solo quema si saltas (o caes) adentro.
  await poner(E('fogata'), fog.x, fog.z, { escala: 1.15, colision: 0.8, tope: 0.45 });
  const choqueFog = obstaculos[obstaculos.length - 1];
  fuegos.push({ x: fog.x, z: fog.z, r: Math.min(0.62, choqueFog.r + 0.28), alto: 1.0 });
  animables.push(crearFuego(grupo, fog.x, 0.18, fog.z, { luz: 8, alcance: 9, tam: 1.08, chispas: 36 }).animar);
  tronco(fog.x - 2.3, fog.z + 0.4, 1.4);
  tronco(fog.x + 2.2, fog.z + 0.8, -1.2);
  tronco(fog.x + 0.2, fog.z - 2.4, 0.1);
  await poner(E('lena'), fog.x + 3.6, fog.z - 2.6, { escala: 1.1, giro: 0.8, colision: 0.7 });

  const ms = datos.mesa;
  await poner(E('yunque'), ms.x, ms.z, { escala: 1.3, giro: 0.2, colision: 0.9 });
  toldo(ms.x, ms.z - 0.3, { ancho: 3.4, fondo: 2.6, alto: 2.4, giro: 0.2, color: lona });
  caja(ms.x + 1.9, ms.z - 0.9, { tam: 0.7, giro: 0.4 });
  await poner(E('barril'), ms.x - 1.8, ms.z - 0.6, { escala: 1.1, colision: 0.8, subir: true });

  // Puesto de Tobías: palapa, mostrador, cajas, barriles y sacos.
  const mer = datos.npcs.find((n) => n.id === 'mercader');
  await poner(E('palapa'), mer.x, mer.z - 0.6, { escala: 1.0 });
  const puesto = mostrador(mer.x, mer.z + 1.15, 3.6, 0);
  const tapiz = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.76, 0.035), mat(0x1e6067));
  tapiz.position.set(0, 0.56, 0.36);
  puesto.add(tapiz);
  for (const x of [-0.6, 0, 0.6]) {
    const adorno = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.045 : 0.34, x ? 0.76 : 0.34, 0.025), mat(0xf1bd62));
    adorno.position.set(x, 0.56, 0.39);
    if (!x) adorno.rotation.z = Math.PI / 4;
    puesto.add(adorno);
  }
  for (const [id, x] of [['pocion_vida', 0.66], ['venda', 1.06], ['pocion_vida', 1.36], ['hongo', -0.67]]) {
    const muestra = formaObjeto(id);
    muestra.position.set(x, 0.99, 0);
    puesto.add(muestra);
  }
  rollo(mer.x - 1.2, mer.z + 1.15, { y: 0.99, r: 0.2 });
  caja(mer.x - 3.0, mer.z - 0.8, { tam: 0.8, giro: 0.2 });
  caja(mer.x - 3.0, mer.z - 0.8, { tam: 0.7, giro: 0.9, y: 0.8, colision: false });
  caja(mer.x - 3.3, mer.z + 0.4, { tam: 0.75, giro: -0.3 });
  await poner(E('barril'), mer.x + 2.9, mer.z - 0.6, { escala: 1.1, colision: 0.8, subir: true });
  await poner(E('barril'), mer.x + 3.4, mer.z + 0.5, { escala: 1.05, colision: 0.8, subir: true });
  await poner(E('saco'), mer.x + 2.4, mer.z - 1.9, { escala: 1.1, giro: 0.5, ocultar: ['hueso'], colision: 0.7 });
  await poner(E('saco'), mer.x - 2.2, mer.z - 2.0, { escala: 1.0, giro: -0.8, ocultar: ['hueso'], colision: 0.7 });
  antorcha(mer.x + 2.5, mer.z + 1.7);

  // Puesto de Maira: toldo rojo, estante de armas y barriles.
  const arm = datos.npcs.find((n) => n.id === 'armera');
  toldo(arm.x, arm.z - 0.4, { ancho: 3.8, fondo: 2.8, alto: 2.5, giro: 0.35 });
  await armero(arm.x - 1.6, arm.z - 1.3, 0.35);
  await poner(E('barril'), arm.x + 2.0, arm.z - 1.0, { escala: 1.05, colision: 0.8, subir: true });
  caja(arm.x + 2.3, arm.z + 0.3, { tam: 0.7, giro: 0.6 });
  caja(arm.x + 2.3, arm.z + 0.3, { tam: 0.55, giro: 0.15, y: 0.7, colision: false, cuerdas: 2 });
  antorcha(arm.x + 2.6, arm.z + 1.5);

  // La cartógrafa espera junto al muelle, con su mesa de mapas y el cofre de la Compañía.
  const cap = datos.npcs.find((n) => n.id === 'cartografa');
  mesaMapa(cap.x - 1.4, cap.z - 0.9, 0.5);
  const baul = cofre();
  baul.scale.setScalar(1.15);
  baul.position.set(cap.x - 2.2, 0, cap.z + 1.1);
  baul.rotation.y = 0.9;
  grupo.add(baul);
  obstaculos.push({ x: baul.position.x, z: baul.position.z, r: 0.42 });

  // Carpas, víveres y cuerdas de los exploradores.
  carpa(15.5, 1.2, -0.25);
  carpa(19.6, -3.2, -0.5, mat(0xd8c8a0));
  carpa(-19.2, -1.2, 0.45, mat(0xcdb894));
  caja(-16.6, 8.2, { tam: 0.85, giro: 0.3 });
  caja(-17.5, 7.1, { tam: 0.75, giro: -0.2 });
  caja(-16.6, 8.2, { tam: 0.65, giro: 0.8, y: 0.85, colision: false });
  caja(-6.6, 9.2, { tam: 0.8, giro: 0.5 });
  caja(-6.6, 9.2, { tam: 0.62, giro: 0.15, y: 0.8, colision: false, cuerdas: 2 });
  caja(-7.6, 9.9, { tam: 0.7, giro: -0.35, cuerdas: 1 });
  rollo(-15.2, 9.3); rollo(-5.4, 9.6); rollo(13.2, 3.6);
  caja(12.2, 4.4, { tam: 0.8, giro: -0.4 });
  caja(12.2, 4.4, { tam: 0.6, giro: 0.2, y: 0.8, colision: false, cuerdas: 1 });
  caja(11.3, 5.1, { tam: 0.7, giro: 0.3, cuerdas: 2 });
  // Carga recién bajada del bote, al pie del muelle, y víveres de la expedición junto a la boca de la mazmorra.
  pila(-13.9, 9.2, [[0, 0, 0.8, 0.15], [0.92, 0.15, 0.72, -0.2], [0.3, -0.95, 0.7, 0.5]], [0.04, 0, 0.62, 0.65]);
  pila(-4.6, -10.6, [[0, 0, 0.85, -0.25], [-0.95, 0.25, 0.7, 0.2]], [0, 0.03, 0.66, 0.4]);
  rollo(-3.4, -11.1);
  pila(6.2, -10.4, [[0, 0, 0.75, 0.35]], [0.02, 0, 0.58, -0.1]);
  await poner(E('barril'), 17.4, 3.4, { escala: 1.1, colision: 0.8, subir: true });
  await poner(E('saco'), 18.2, 4.1, { escala: 1.0, giro: 2.2, ocultar: ['hueso'], colision: 0.7 });
  await poner(E('redes_boyas'), -20.2, 4.6, { escala: 1.2, giro: 1.2, colision: 0.7 });
  // El ancla, recostada en la arena (parada se veía rara): un brazo enterrado y el cepo apoyado.
  await poner(E('ancla'), -3.6, 10.0, { escala: 1.1, giro: 0.5, inclinar: [0, Math.PI / 2], hundir: 0.38, colision: 0.55 });

  // Muelle y bote de remos.
  for (let k = 0; k < 4; k++) await poner(E('muelle'), -11.2, 11.6 + k * 3, { escala: 1, y: -1.95 });
  obstaculos.push({ x: -11.2, z: 10.8, r: 1.3 });
  const bote = await poner(E('bote_remos'), -8.4, 15.8, { escala: 1.05, giro: 0.15, y: -0.5 });
  animables.push((t) => { bote.position.y = -0.5 + Math.sin(t * 1.1) * 0.08; bote.rotation.z = Math.sin(t * 0.9) * 0.04; });

  // Palmeras y rocas de la orilla.
  for (const [x, z, e, g] of [[-21.8, 8.6, 1.5, 0.4], [21.2, 8.9, 1.7, 2.6], [23.4, -5.2, 1.5, 4.1], [-23.6, -7.0, 1.6, 1.1], [13.6, 9.6, 1.25, 5.3]]) {
    palmera(grupo, x, z, e, g, animables);
    obstaculos.push({ x, z, r: 0.45 });
  }
  for (const [x, z, e, g] of [[-21, 11.6, 1.6, 0.3], [4.2, 12.4, 1.1, 2.0], [19.2, 11.3, 1.8, 4.0], [-2.4, 13.6, 1.0, 1.2], [26, 9, 2.2, 0.8], [-27, 10, 2.0, 2.5]]) {
    await poner(E('roca_costa'), x, z, { escala: e, giro: g, y: -0.15 });
  }

  // ---------- barcos a lo lejos y gaviotas ----------
  function barco(x, z, e, giro, vela = 0xf2ead8) {
    const g = new THREE.Group();
    const casco = new THREE.BoxGeometry(4.2, 1.6, 15, 1, 2, 6);
    const p = casco.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const zz = p.getZ(i) / 7.5, yy = p.getY(i);
      let k = 1 - Math.max(0, zz) ** 2 * 0.95;          // la proa se afina
      if (zz < -0.8) k *= 0.85;                         // la popa, un poco
      if (yy < 0) k *= 0.55;                            // el fondo es más angosto
      p.setX(i, p.getX(i) * k);
      if (yy > 0) p.setY(i, yy + Math.max(0, zz) * 0.6 + Math.max(0, -zz - 0.6) * 0.8);
    }
    casco.computeVertexNormals();
    g.add(new THREE.Mesh(casco, mat(0x4a2e1c)));
    const franja = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 12), mat(0xc9a050));
    franja.position.set(0, 0.55, -0.6); franja.scale.x = 1.0;
    g.add(franja);
    const camarote = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.3, 3.0), mat(0x6b4428));
    camarote.position.set(0, 1.4, -5.2);
    g.add(camarote);
    const matVela = mat(vela, { side: THREE.DoubleSide });
    for (const [mz, alto, ancho] of [[2.4, 11, 5.2], [-1.6, 13, 6]]) {
      const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, alto, 6), mat(0x3a2616));
      mastil.position.set(0, alto / 2 + 0.6, mz);
      g.add(mastil);
      for (const [vy, va] of [[alto * 0.45, alto * 0.38], [alto * 0.82, alto * 0.26]]) {
        const geo = new THREE.PlaneGeometry(ancho * (va / (alto * 0.38)), va, 6, 3);
        const pv = geo.attributes.position;
        for (let i = 0; i < pv.count; i++) pv.setZ(i, Math.cos((pv.getX(i) / (ancho * 0.6)) * Math.PI / 2) * 0.7);
        geo.computeVertexNormals();
        const v = new THREE.Mesh(geo, matVela);
        v.rotation.y = Math.PI / 2;
        v.position.set(0.35, vy + 0.6, mz);
        g.add(v);
      }
      const bandera = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), mat(0xa83224, { side: THREE.DoubleSide }));
      bandera.position.set(0, alto + 0.9, mz - 0.7);
      bandera.rotation.y = Math.PI / 2;
      g.add(bandera);
    }
    g.scale.setScalar(e);
    g.position.set(x, -0.6, z);
    g.rotation.y = giro;
    grupo.add(g);
    const fase = azar() * 10;
    animables.push((t) => { g.position.y = -0.6 + Math.sin(t * 0.5 + fase) * 0.25; g.rotation.z = Math.sin(t * 0.4 + fase) * 0.035; g.rotation.x = Math.sin(t * 0.33 + fase) * 0.02; });
  }
  barco(-135, 165, 1.5, 0.9);
  barco(75, 235, 1.9, -0.45, 0xe8dcc4);
  barco(205, 150, 1.25, 2.3);

  const gaviotas = [];
  const matAve = new THREE.MeshBasicMaterial({ color: 0xf6f6f2, side: THREE.DoubleSide });
  for (let k = 0; k < 6; k++) {
    const ave = new THREE.Group();
    for (const s of [-1, 1]) {
      const ala = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.9, 0.15, -0.1), new THREE.Vector3(0, 0, -0.35)]), matAve);
      ala.userData.lado = s;
      ave.add(ala);
    }
    ave.userData = { r: 14 + azar() * 22, h: 11 + azar() * 9, v: (0.12 + azar() * 0.12) * (azar() < 0.5 ? -1 : 1), f: azar() * 6.3, cx: -10 + azar() * 20, cz: 6 + azar() * 22 };
    grupo.add(ave);
    gaviotas.push(ave);
  }
  animables.push((t) => {
    for (const a of gaviotas) {
      const d = a.userData, ang = d.f + t * d.v;
      a.position.set(d.cx + Math.cos(ang) * d.r, d.h + Math.sin(t * 0.7 + d.f) * 1.2, d.cz + Math.sin(ang) * d.r);
      a.rotation.y = -ang + (d.v > 0 ? 0 : Math.PI);
      const aleteo = Math.sin(t * 6 + d.f) * 0.5;
      a.children.forEach((ala) => { ala.rotation.z = ala.userData.lado * aleteo; });
    }
  });

  // ---------- pasto y flores (src/pasto.js) ----------
  // Crece donde la arena ya es verde, menos en la tierra pisada de la boca, en el sendero que llega a ella, detrás del
  // acantilado y de las paredes, y bajo las cosas del campamento (por eso va después de ponerlas).
  const verdeMalla = interpolarMalla(verdeSuelo, MALLA), bx = datos.entrada.x;
  const crece = (x, z) => {
    let a = verdeMalla(x, z);
    if (a <= 0) return 0;
    a *= limitar((z + 13.6) / 0.6, 0, 1) * limitar((30 - Math.abs(x)) / 0.6, 0, 1);
    const boca = limitar((-12.0 - z) / 0.8, 0, 1) * limitar((5 - Math.abs(x - bx)) / 1.5, 0, 1);
    const sendero = limitar((1.9 - Math.abs(x - bx - ruido3(z * 0.35, 0, 4.4) * 0.6)) / 0.8, 0, 1) * 0.85;
    a *= 1 - Math.max(boca, sendero);
    for (const o of obstaculos) { const d = Math.hypot(x - o.x, z - o.z); if (d < o.r + 0.3) a *= limitar((d - o.r * 0.7) / (o.r * 0.3 + 0.3), 0, 1); }
    return a;
  };
  const floresEn = (x, z) => 0.08 + 0.7 * suave(limitar((ruido3(x * 0.07 + 50, z * 0.07, 3.3) + 0.5 * ruido3(x * 0.2, z * 0.2 + 9, 1.1)) * 1.2, 0, 1));
  const pasto = crearPasto({ origen: O, malla: MALLA, altura, crece, flores: floresEn, luces: { sol, cielo: hemi }, datos: datos.pasto });
  grupo.add(pasto.grupo);

  // ---------- colisión y cámara ----------
  const W = (p) => ({ x: p.x + O.x, z: p.z + O.z });
  let alBorde = null;
  // Subirse a las cosas (pedido 13-12). Un obstáculo con tope (y1) deja de chocar cuando los pies llegan a menos de
  // PASO de ese tope: así se salta encima. Si es pisable, apoyo() da el tope como suelo (src/jugador.js).
  const PASO = 0.3;      // m bajo el tope desde donde ya no choca (y lo más alto que se sube sin saltar)
  const MARGEN = 0.22;   // m que el centro del jugador puede pasarse del borde de arriba y seguir parado
  const CUERPO = 1.7;    // alto del personaje: pasa por debajo de lo que empieza más arriba de su cabeza
  const BORDE = 0.75;    // las cajas te paran a r × BORDE de su cara (con el círculo de antes quedabas a medio metro)
  const BORDE_ARRIBA = 0.45;   // la de arriba de una pila, menos: si no, no quedaba borde libre en la de abajo para pararse
  // Coordenadas de la caja girada (three.js: rotation.y = giro), donde la caja va de -h a h.
  const enCaja = (o, x, z) => { const dx = x - o.x, dz = z - o.z, k = o.caja; return [dx * k.c - dz * k.s, dx * k.s + dz * k.c]; };
  const deCaja = (o, lx, lz) => { const k = o.caja; return [o.x + lx * k.c + lz * k.s, o.z - lx * k.s + lz * k.c]; };
  function limitarPos(p, r) {
    let x = p.x - O.x, z = p.z - O.z;
    if (z > LIM.z1 - r) { z = LIM.z1 - r; alBorde?.('mar'); }
    if (x < LIM.x0 + r || x > LIM.x1 - r || z < LIM.z0 + r) alBorde?.('borde');
    x = limitar(x, LIM.x0 + r, LIM.x1 - r);
    z = Math.max(z, LIM.z0 + r);
    const pies = typeof p.y === 'number' ? p.y : null;   // sin altura (otras llamadas) choca con todo
    for (const o of obstaculos) {
      if (o.y1 !== undefined && pies !== null && (pies >= o.y1 - PASO || pies + CUERPO < o.y0)) continue;
      if (o.caja) {
        const [lx, lz] = enCaja(o, x, z), h = o.caja.h, m = r * (o.y0 > 0 ? BORDE_ARRIBA : BORDE);
        const qx = limitar(lx, -h, h), qz = limitar(lz, -h, h), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
        if (d >= m) continue;
        let nx = lx, nz = lz;
        if (d > 1e-5) { nx = qx + (ex / d) * m; nz = qz + (ez / d) * m; }
        else if (Math.abs(lx) > Math.abs(lz)) nx = Math.sign(lx || 1) * (h + m);   // adentro: sale por la cara más cerca
        else nz = Math.sign(lz || 1) * (h + m);
        [x, z] = deCaja(o, nx, nz);
        continue;
      }
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
    }
    p.x = x + O.x; p.z = z + O.z;
  }
  // Dónde se apoyan los pies en p (mundo): 0 (la arena) o el tope más alto de una caja o barril bajo el centro, sin
  // pasar de p.y + paso. Para la sombra, paso ≈ 0 (lo que está bajo los pies, no lo que se alcanza a subir).
  function apoyo(p, paso = PASO) {
    const x = p.x - O.x, z = p.z - O.z, lim = (p.y ?? 0) + paso;
    let h = 0;
    for (const o of obstaculos) {
      if (!o.pisable || o.y1 > lim || o.y1 <= h) continue;
      if (o.caja) { const [lx, lz] = enCaja(o, x, z), b = o.caja.h + MARGEN; if (Math.abs(lx) > b || Math.abs(lz) > b) continue; }
      else if (Math.hypot(x - o.x, z - o.z) > o.radioTope + MARGEN) continue;
      h = o.y1;
    }
    return h;
  }
  function limitarCamara(p) {
    const x = limitar(p.x - O.x, -34, 34), z = limitar(p.z - O.z, -12.8, 40);
    p.x = x + O.x; p.z = z + O.z;
    p.y = Math.max(p.y, altura(x, z) + 0.45);
  }

  const zonas = {
    inicio: W(datos.llegada), fogata: W(datos.fogata), mesa: W(datos.mesa), entrada: W(datos.entrada),
  };
  return {
    grupo, O, zonas, obstaculos, limitarPos, limitarCamara, altura, pasto, apoyo,
    fuegos: fuegos.map((f) => ({ ...f, ...W(f) })),   // en coordenadas del mundo
    set alBorde(fn) { alBorde = fn; },
    // pisadores: posiciones de los jugadores en la isla (hasta 4), que apartan el pasto al pasar.
    actualizar(t, dt, pisadores) { for (const f of animables) f(t, dt); pasto.actualizar(t, pisadores); },
  };
}
