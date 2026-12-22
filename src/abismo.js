// Piso 4, «La Sima» (datos en datos/pisos/piso4.js; hasta el 14-12 era el piso 3): una cueva enorme y alta que baja en 3 niveles, toda luminosa.
// Vive en z ≈ −1400, lejos del volcán (z ≈ −700): como con la isla, la zona de cada jugador sale de su posición.
// Devuelve lo mismo que crearVolcan (grupo, O, zonas, obstaculos, limitarPos, limitarCamara, lugar, altura, alturaLocal,
// transitableLocal, gradiente, pendienteLocal, PIE_MAX, ambiente, escalaParticulas, cuenta, actualizar) y además:
//   soporte(x, z, yPies)  { y, hongo }: lo que hay bajo los pies, contando los sombreros de los hongos gigantes
//                         (mundo; hongo = índice del sombrero o -1 si es roca). Úsalo en vez de altura() para pisar.
//   cuerdas               [{ id, arriba, abajo, camino, largo }]: camino = puntos (mundo) por donde va el que baja
//   rutas                 [{ id, hongos: [{ x, y, z, r }] }]: las escaleras de hongos (mundo; y = arriba del sombrero)
//   techo                 grupo de la bóveda (el visor lo esconde para mirar desde arriba)
// El suelo de roca es una grilla de 1 m (como en el volcán); los sombreros son plataformas aparte, planas arriba y con el
// borde redondeado, y soporte() usa la misma forma que se dibuja.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarConSemilla, ruido3, limitar, suave, lerp } from './util.js';

export const ORIGEN_ABISMO = new THREE.Vector3(0, 0, -1400);
export const enAbismo = (p) => p.z <= -1050;

const PASO = 1;             // metros entre vértices del suelo
const MEDIO = 165;          // el suelo cubre de −165 a +165 en x y en z (locales)
const PENDIENTE_MAX = 1;    // tan(45°): más empinado que esto no se sube caminando
const PIE_MAX = 1.15;       // más empinado que esto (≈49°) no se puede estar parado: se resbala
const PROFUNDO = 0.8;       // agua más honda que esto no deja pasar
const ESCALON = 0.35;       // lo que se sube sin saltar (el borde de un sombrero, una piedra)

export async function crearAbismo(escena, datos) {
  const O = ORIGEN_ABISMO;
  const grupo = new THREE.Group();
  grupo.name = 'abismo';
  grupo.position.copy(O);
  escena.add(grupo);
  const azar = azarConSemilla(datos.semilla);
  const colores = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new THREE.Color(v)]));
  const C = colores(datos.colores), BR = colores(datos.brillos);
  const SI = datos.sima, TAL = datos.talud, [N1, N2, N3] = datos.niveles, C2 = N2.centro;
  const PZ = datos.poza, AG = N3.y - 0.4;   // nivel del agua de la poza
  const RU = datos.rutas, DEC = datos.decorado;
  const mat = (color, op = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0, ...op });
  // Brillo por instancia: el color de cada instancia tiñe también su luz propia.
  const brilloPorInstancia = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif');
    };
    return m;
  };
  const animables = [];
  const obstaculos = [];     // { x, z, r, y0?, y1? } locales; con y0/y1 solo choca si los pies están en ese rango
  const plataformas = [];    // sombreros pisables { x, z, y, r, caida }
  const tmp = new THREE.Color();
  const polar = (x, z) => [Math.hypot(x, z), Math.atan2(x, z)];     // theta desde +z hacia +x
  const punto = (r, th) => [Math.sin(th) * r, Math.cos(th) * r];

  // ======================================================================
  // FORMA DEL SUELO: tres niveles escalonados y la pared exterior
  // ======================================================================
  const borde1 = (th) => N1.radio + ruido3(Math.sin(th) * 1.8 + 5, Math.cos(th) * 1.8 + 5, 1.3) * N1.ruido;
  const borde2 = (th) => N2.radio + ruido3(Math.sin(th) * 1.6 + 9, Math.cos(th) * 1.6 + 9, 6.1) * N2.ruido;
  const radioPared = (th) => SI.radioPared + ruido3(Math.sin(th) * 2.1 + 7, Math.cos(th) * 2.1 + 7, 2.9) * 7;
  // Cada borde, como «nivel de arriba → nivel de abajo», con su centro (para las cuerdas y los hongos).
  const BORDES = {
    1: { cx: 0, cz: 0, radio: borde1, arriba: N1.y, abajo: N2.y },
    2: { cx: C2[0], cz: C2[1], radio: borde2, arriba: N2.y, abajo: N3.y },
  };
  const relieve = (x, z) => ruido3(x * 0.05, z * 0.05, 4.1) * 0.45 + ruido3(x * 0.17, z * 0.17, 8.3) * 0.12;
  const techoY = (r) => (r >= 150 ? SI.techoBorde - (r - 150) * 0.02 : SI.techoBorde + (SI.techoCentro - SI.techoBorde) * (1 - (r / 150) ** 2));
  function forma(x, z) {
    const [r, th] = polar(x, z);
    const rel = relieve(x, z);
    let h;
    const r1 = borde1(th);
    if (r >= r1) h = N1.y + rel;
    else {
      const t = (r1 - r) / TAL;
      h = t >= 1 ? N2.y + rel : lerp(N1.y, N2.y, t) + ruido3(x * 0.3, z * 0.3, 1.7) * 0.7 * Math.sin(t * Math.PI);
    }
    const [r2, th2] = polar(x - C2[0], z - C2[1]);
    const rb2 = borde2(th2);
    if (r2 < rb2) {
      const t = (rb2 - r2) / TAL;
      h = Math.min(h, t >= 1 ? N3.y + rel : lerp(N2.y, N3.y, t) + ruido3(x * 0.3, z * 0.3, 5.2) * 0.7 * Math.sin(t * Math.PI));
    }
    const dp = Math.hypot(x - PZ.x, z - PZ.z) / PZ.r;
    if (dp < 1) h = AG - PZ.hondo * (1 - dp * dp) + ruido3(x * 0.3, z * 0.3, 1.9) * 0.08;
    else if (dp < 1.4) h = lerp(AG + 0.12, h, suave((dp - 1) / 0.4));
    const rp = radioPared(th);
    if (r > rp) {
      const t = (r - rp) / 16;
      const rug = ruido3(x * 0.07, z * 0.07, 9.9) * 3 + ruido3(x * 0.21, z * 0.21, 2.2);
      h = Math.max(h, N1.y + (t < 1 ? 47 * Math.pow(t, 0.7) : 47 + (r - rp - 16) * 0.3) + rug * Math.min(1, t * 3));
    }
    return h;
  }

  // Grilla de alturas: lo que se dibuja y lo que se pisa son los mismos triángulos.
  const N = Math.round((2 * MEDIO) / PASO) + 1;
  const alturas = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) alturas[j * N + i] = forma(-MEDIO + i * PASO, -MEDIO + j * PASO);
  function alturaLocal(x, z) {
    const fx = limitar((x + MEDIO) / PASO, 0, N - 1.0001), fz = limitar((z + MEDIO) / PASO, 0, N - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h00 = alturas[j * N + i], h10 = alturas[j * N + i + 1], h01 = alturas[(j + 1) * N + i], h11 = alturas[(j + 1) * N + i + 1];
    return u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }
  function gradienteLocal(x, z) {
    const fx = limitar((x + MEDIO) / PASO, 0, N - 1.0001), fz = limitar((z + MEDIO) / PASO, 0, N - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h00 = alturas[j * N + i], h10 = alturas[j * N + i + 1], h01 = alturas[(j + 1) * N + i], h11 = alturas[(j + 1) * N + i + 1];
    return u + v <= 1 ? [(h10 - h00) / PASO, (h01 - h00) / PASO] : [(h11 - h01) / PASO, (h11 - h10) / PASO];
  }
  const pendienteLocal = (x, z) => Math.hypot(...gradienteLocal(x, z));
  // En qué nivel está un punto (por su forma, no por su altura): 1, 2, 3, o 0 si es acantilado o pared.
  function nivelDe(x, z) {
    const [r, th] = polar(x, z);
    if (r > radioPared(th) + 0.5) return 0;
    const r1 = borde1(th);
    if (r >= r1) return 1;
    if (r >= r1 - TAL) return 0;
    const [r2, th2] = polar(x - C2[0], z - C2[1]);
    const rb2 = borde2(th2);
    if (r2 >= rb2) return 2;
    if (r2 >= rb2 - TAL) return 0;
    return 3;
  }
  const enPoza = (x, z) => Math.hypot(x - PZ.x, z - PZ.z) < PZ.r * 1.05;

  // ======================================================================
  // SUELO DIBUJADO: color y brillo pintados en los vértices
  // ======================================================================
  function pintar(x, z, h, pend, c, b) {
    const [r, th] = polar(x, z);
    const n = ruido3(x * 0.13, z * 0.13, 8.1), n2 = ruido3(x * 0.55, z * 0.55, 3.3);
    b.setRGB(0, 0, 0);
    if (pend > 1.0 || r > radioPared(th) + 0.5) {
      c.copy(C.roca).multiplyScalar(0.85 + n * 0.18 + n2 * 0.06);
      c.lerp(C.rocaClara, suave(limitar((Math.sin(h * 0.35 + n * 1.8) - 0.3) / 0.6, 0, 1)) * 0.4);   // estratos
      if (h < N2.y + 6) c.lerp(C.rocaHonda, 0.45);
      // Sin brillo pintado en la roca empinada (en caras tan paradas se estira en manchas): ahí brillan los cristales.
      const l = ruido3(x * 0.09 + 3, h * 0.09, z * 0.09);
      if (l > 0.5) c.lerp(C.liquen, 0.45);
      b.copy(BR.veta).multiplyScalar(0.022);   // un brillo parejo y muy bajo: sin dibujo, así no se estira
      return;
    }
    c.copy(C.tierra).multiplyScalar(0.9 + n2 * 0.1);
    const m = ruido3(x * 0.07, z * 0.07, 2.2);
    if (m > 0.25) {
      c.lerp(C.musgo, limitar((m - 0.25) * 2.5, 0, 0.85));
      b.add(tmp.copy(BR.musgo).multiplyScalar(limitar((m - 0.3) * 1.0, 0, 0.24) * limitar(0.55 + n2 * 0.9, 0, 1)));
    }
    // Zonas oscuras grandes: ahí no brilla nada (para que las lámparas sirvan).
    const osc = ruido3(x * 0.018, z * 0.018, 6.6);
    if (osc > 0.15) b.multiplyScalar(limitar(1 - (osc - 0.15) * 3.5, 0, 1));
    // La orilla de cada nivel lleva una franja de liquen que brilla: así se ve el borde antes de caerse.
    const [r2, th2] = polar(x - C2[0], z - C2[1]);
    const r1 = borde1(th), rb2 = borde2(th2);
    const dOrilla = r >= r1 ? r - r1 : (r2 >= rb2 && r < r1 - TAL ? r2 - rb2 : Infinity);
    // La franja arranca a 0,5 m del filo: los triángulos que bajan al acantilado no la arrastran en dientes.
    if (dOrilla < 2.6) { const k = suave(limitar((dOrilla - 0.5) / 0.8, 0, 1)) * (1 - suave(limitar((dOrilla - 1.4) / 1.2, 0, 1))); b.add(tmp.copy(BR.orilla).multiplyScalar(k * 0.45)); c.lerp(C.liquen, k * 0.4); }
    // El lecho brilla alrededor de la poza.
    if (h < N3.y + 3) {
      const dp = Math.hypot(x - PZ.x, z - PZ.z) / PZ.r;
      b.add(tmp.copy(BR.lecho).multiplyScalar(limitar(1.7 - dp, 0, 1) * 0.12));
      if (dp < 1.05) c.lerp(C.agua, 0.6);
    }
  }
  const matSuelo = mat(0xffffff, { vertexColors: true });
  matSuelo.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 brillo;\nvarying vec3 vBrillo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBrillo = brillo;');
    sh.fragmentShader = 'varying vec3 vBrillo;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vBrillo;');
  };
  {
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), bri = new Float32Array(N * N * 3);
    const c = new THREE.Color(), b = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -MEDIO + i * PASO, z = -MEDIO + j * PASO, h = alturas[k];
      const hx = alturas[j * N + Math.min(N - 1, i + 1)] - alturas[j * N + Math.max(0, i - 1)];
      const hz = alturas[Math.min(N - 1, j + 1) * N + i] - alturas[Math.max(0, j - 1) * N + i];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      pintar(x, z, h, Math.hypot(hx, hz) / (2 * PASO), c, b);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      bri[k * 3] = b.r; bri[k * 3 + 1] = b.g; bri[k * 3 + 2] = b.b;
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let q = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, bb = a + 1, d = a + N, e = d + 1;
      idx[q++] = a; idx[q++] = d; idx[q++] = bb;
      idx[q++] = d; idx[q++] = e; idx[q++] = bb;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('brillo', new THREE.BufferAttribute(bri, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const suelo = new THREE.Mesh(geo, matSuelo);
    suelo.name = 'suelo';
    grupo.add(suelo);
  }

  // ======================================================================
  // LUZ: poca luz general; el resto lo ponen los brillos
  // ======================================================================
  const hemi = new THREE.HemisphereLight(0x5f84c4, 0x16233c, 1.15);   // abajo: lo que devuelve el suelo que brilla
  const deArriba = new THREE.DirectionalLight(0x9fd8ff, 0.45);   // lo que alumbra la bóveda llena de puntitos
  deArriba.position.set(20, 100, 35);
  const blanco = new THREE.Object3D();
  grupo.add(hemi, deArriba, blanco);
  deArriba.target = blanco;
  const luz = (color, intensidad, alcance, x, y, z) => { const l = new THREE.PointLight(color, intensidad, alcance, 2); l.position.set(x, y, z); grupo.add(l); return l; };

  // ======================================================================
  // TECHO: bóveda, estalactitas, puntitos de luz e hilos que cuelgan
  // ======================================================================
  const techo = new THREE.Group();
  techo.name = 'techo';
  grupo.add(techo);
  const bultoTecho = (x, z) => ruido3(x * 0.04, z * 0.04, 11.3) * 4 + ruido3(x * 0.13, z * 0.13, 12.9) * 1.2;
  const techoEn = (x, z) => techoY(Math.hypot(x, z)) + bultoTecho(x, z);
  {
    const anillos = 60, lados = 96, pos = [], col = [], idx = [];
    const c = new THREE.Color();
    for (let i = 0; i <= anillos; i++) {
      const r = 240 * Math.pow(i / anillos, 1.15);
      for (let j = 0; j < lados; j++) {
        const a = (j / lados) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
        pos.push(x, techoEn(x, z), z);
        c.copy(C.rocaHonda).multiplyScalar(0.8 + ruido3(x * 0.1, z * 0.1, 4.4) * 0.25);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < anillos; i++) for (let j = 0; j < lados; j++) {
      const a = i * lados + j, b = i * lados + ((j + 1) % lados), d = a + lados, e = b + lados;
      idx.push(a, b, d, b, e, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const boveda = new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
    boveda.name = 'boveda';
    techo.add(boveda);
  }
  // Estalactitas (algunas con la punta que brilla).
  {
    const geo = new THREE.ConeGeometry(1, 1, 6, 1);
    geo.rotateX(Math.PI);           // punta hacia abajo
    geo.translate(0, -0.5, 0);      // el origen queda en la base (arriba)
    const im = new THREE.InstancedMesh(geo, mat(C.rocaClara), DEC.estalactitas);
    const puntas = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    for (let k = 0; k < DEC.estalactitas; k++) {
      const r = Math.sqrt(azar()) * 145, a = azar() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const largo = 2 + Math.pow(azar(), 2) * 12, ancho = largo * (0.1 + azar() * 0.06);
      const y = techoEn(x, z) + 0.6;
      e.set((azar() - 0.5) * 0.12, azar() * 6, (azar() - 0.5) * 0.12);
      m.compose(p.set(x, y, z), q.setFromEuler(e), s.set(ancho, largo, ancho));
      im.setMatrixAt(k, m);
      if (azar() < 0.35) puntas.push([x, y - largo + 0.15, z, ancho * 0.5 + 0.12]);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    techo.add(im);
    const geoP = new THREE.IcosahedronGeometry(1, 0);
    const ip = new THREE.InstancedMesh(geoP, mat(0x1d4a66, { emissive: BR.hongoA, emissiveIntensity: 1.1 }), puntas.length);
    puntas.forEach(([x, y, z, rr], k) => { m.compose(p.set(x, y, z), q.identity(), s.set(rr, rr * 1.3, rr)); ip.setMatrixAt(k, m); });
    ip.instanceMatrix.needsUpdate = true;
    ip.computeBoundingSphere();
    techo.add(ip);
  }
  const escalaPx = { value: 600 };
  const uT = { value: 0 };
  const texPunto = (() => {
    const lz = document.createElement('canvas'); lz.width = lz.height = 64;
    const g = lz.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(lz);
  })();
  // Puntitos fijos que titilan (los del techo y las gotas de los hilos): todo en la GPU, sin moverlos desde JS.
  function puntitos(lista, padre) {
    const n = lista.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), tam = new Float32Array(n), fase = new Float32Array(n);
    lista.forEach((d, i) => { pos.set(d.p, i * 3); col.set([d.c.r, d.c.g, d.c.b], i * 3); tam[i] = d.t; fase[i] = d.f; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
    geo.setAttribute('fase', new THREE.BufferAttribute(fase, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { mapa: { value: null } },
      vertexShader: `attribute float tam; attribute float fase; attribute vec3 color; varying vec3 vC; varying float vA;
        uniform float escalaPx; uniform float uT;
        void main() { vC = color; vA = 0.55 + 0.45 * sin(uT * (0.6 + fract(fase * 7.3) * 1.4) + fase * 6.283);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = max(1.5, tam * escalaPx / max(0.1, -mvPosition.z)); gl_Position = projectionMatrix * mvPosition;
        }`,
      fragmentShader: `uniform sampler2D mapa; varying vec3 vC; varying float vA;
        void main() { vec4 t = texture2D(mapa, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    });
    m.uniforms.escalaPx = escalaPx;
    m.uniforms.uT = uT;
    m.uniforms.mapa.value = texPunto;
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    padre.add(pts);
    return pts;
  }
  {
    const lista = [];
    for (let k = 0; k < DEC.lucesTecho; k++) {
      const r = Math.sqrt(azar()) * 150, a = azar() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const violeta = azar() < 0.18;
      lista.push({ p: [x, techoEn(x, z) - 0.4, z], c: tmp.copy(violeta ? BR.hongoB : BR.techo).multiplyScalar(0.8 + azar() * 0.6).clone(), t: 0.5 + azar() * 0.6, f: azar() });
    }
    // Gotas de luz que cuelgan del techo a distintas alturas (los hilos no se dibujan: con líneas parecía lluvia).
    for (let k = 0; k < DEC.hilos; k++) {
      const r = Math.sqrt(azar()) * 140, a = azar() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const largo = 0.8 + Math.pow(azar(), 1.5) * 6;
      lista.push({ p: [x, techoEn(x, z) - 0.3 - largo, z], c: BR.techo.clone().multiplyScalar(1.1), t: 0.16 + azar() * 0.1, f: azar() });
    }
    puntitos(lista, techo);
  }

  // ======================================================================
  // LA POZA DEL LECHO
  // ======================================================================
  {
    const matAgua = mat(C.agua, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88, flatShading: false, emissive: BR.agua, emissiveIntensity: 0.16 });
    matAgua.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT;
      sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 pm = (modelMatrix * vec4(position, 1.0)).xyz;
        transformed.z += sin(pm.x * 0.6 + uT * 1.1) * 0.03 + cos(pm.z * 0.5 + uT * 0.9) * 0.03;`);
    };
    const agua = new THREE.Mesh(new THREE.CircleGeometry(PZ.r * 1.12, 64), matAgua);
    agua.rotation.x = -Math.PI / 2;
    agua.position.set(PZ.x, AG, PZ.z);
    agua.name = 'poza';
    grupo.add(agua);
    // La luz de la poza sube por toda la sima y alumbra las caras de los acantilados que miran al centro.
    const luzSima = new THREE.PointLight(0x3a9cff, 120, 170, 1.3);
    luzSima.position.set(C2[0], N3.y + 25, C2[1]);
    grupo.add(luzSima);
  }

  // ======================================================================
  // HONGOS GIGANTES: escaleras para bajar (rutas) y otros de adorno. Todos se pueden pisar.
  // ======================================================================
  // El sombrero, de radio 1 y grosor 1: un domo suave, arriba = −DOMO·d² (d de 0 a 1), que se enrosca bajo el borde.
  // soporte() pisa la misma fórmula, así nadie flota ni se hunde: alto en d = y − DOMO·grosor·(d/r)².
  const DOMO = 0.4;
  const perfilArriba = [[0.001, 0], [0.25, -0.025], [0.5, -0.1], [0.7, -0.196], [0.85, -0.289], [0.95, -0.361], [1.0, -DOMO], [1.03, -0.52], [1.0, -0.66], [0.9, -0.74]];
  const perfilLaminas = [[0.9, -0.74], [0.62, -0.9], [0.36, -1.04], [0.15, -1.14], [0.001, -1.18]];
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const sombreros = [];   // { x, z, y, r, g, tinte }
  const tallos = [];      // { base: [x, y, z], arriba: [x, y, z], radio }
  // y = lo más alto del sombrero (el centro del domo).
  function hongoGigante(x, z, y, r, g, tinte, base) {
    const i = plataformas.length;
    plataformas.push({ x, z, y, r, domo: DOMO * g });
    sombreros.push({ x, z, y, r, g, tinte });
    const alto = y - g * 1.1 - base[1];
    const radio = 0.45 + alto * 0.028 + r * 0.06;
    tallos.push({ base, arriba: [x, y - g * 1.1, z], radio, alto });
    // Choques: el tallo abajo (donde se camina) y el cuerpo del sombrero de lado (si los pies quedan bajo el borde).
    obstaculos.push({ x: base[0], z: base[2], r: radio * 1.7 + 0.1, y0: base[1] - 1, y1: base[1] + 3 });
    obstaculos.push({ x, z, r: r - 0.2, y0: y - g * 1.2 - 1.75, y1: y - DOMO * g - 0.4 });
    return i;
  }
  function soporteLocal(x, z, yPies) {
    let y = alturaLocal(x, z), hongo = -1;
    for (let i = 0; i < plataformas.length; i++) {
      const p = plataformas[i], d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r) continue;
      const arriba = p.y - p.domo * (d / p.r) ** 2;
      if (arriba <= yPies + ESCALON && arriba > y) { y = arriba; hongo = i; }
    }
    return { y, hongo };
  }

  // Las rutas: sombreros pegados al acantilado que bajan en espiral. Bajas y huecos salen de datos.rutas, elegidos a
  // mano para el salto supuesto de datos.salto (1,2 m): si el salto cambia, se ajustan los dos y la prueba.
  const rutas = datos.rutasHongos.map((rd, ri) => {
    const Bd = BORDES[rd.desde], H = Bd.arriba - Bd.abajo;
    const az = azarConSemilla(datos.semilla + 101 * (ri + 1));
    const entre = (a, b) => a + (b - a) * az();
    // El centro más afuera posible para un sombrero de radio rr a la altura y: que el acantilado quede debajo.
    const centroMax = (th, y, rr) => Bd.radio(th) - (TAL * (Bd.arriba - y + 2.0)) / H - rr - 1.0;
    const lista = [];
    let th = rd.theta, y = Bd.arriba - RU.primeraBaja, rr = entre(RU.radioMin, RU.radioMax), rc = centroMax(th, y, rr);
    lista.push({ th, rc, y, r: rr });
    while (y - Bd.abajo > RU.bajaMax + 0.01) {
      let baja = entre(RU.bajaMin, RU.bajaMax);
      if (y - baja - Bd.abajo < RU.ultimoMin) baja = y - Bd.abajo - RU.ultimoMin;
      const y2 = y - baja, rr2 = entre(RU.radioMin, RU.radioMax), hueco = entre(RU.huecoMin, RU.huecoMax);
      const D = rr + hueco + rr2;
      let th2 = th + (rd.sentido * D) / rc, rc2 = rc;
      for (let it = 0; it < 6; it++) {
        rc2 = centroMax(th2, y2, rr2);
        const cosd = limitar((rc * rc + rc2 * rc2 - D * D) / (2 * rc * rc2), -1, 1);
        th2 = th + rd.sentido * Math.acos(cosd);
      }
      rc2 = centroMax(th2, y2, rr2);
      lista.push({ th: th2, rc: rc2, y: y2, r: rr2 });
      th = th2; y = y2; rr = rr2; rc = rc2;
    }
    const hongos = lista.map((h) => {
      const [px, pz] = punto(h.rc, h.th);
      const x = px + Bd.cx, z = pz + Bd.cz;
      // El pie va en el suelo de abajo, un poco hacia adentro si el sombrero queda sobre el acantilado.
      const rb = Math.min(h.rc, Bd.radio(h.th) - TAL - 1.4);
      const [bx, bz] = punto(rb, h.th);
      const base = [bx + Bd.cx, 0, bz + Bd.cz];
      base[1] = alturaLocal(base[0], base[2]) - 0.3;
      const g = 1 + az() * 0.2;
      const i = hongoGigante(x, z, h.y, h.r, g, BR[rd.tinte], base);
      return { i, x, z, y: h.y, r: h.r };
    });
    // Dónde pararse para el primer salto: en la orilla de arriba, de cara al primer sombrero.
    const h0 = lista[0];
    const [sx, sz] = punto(Bd.radio(h0.th) + 1.0, h0.th);
    const salida = [sx + Bd.cx, sz + Bd.cz];
    const ult = hongos[hongos.length - 1];
    const [lx, lz] = punto(Math.min(lista[lista.length - 1].rc, Bd.radio(lista[lista.length - 1].th) - TAL - 1.4) - ult.r - 2.5, lista[lista.length - 1].th);
    return { id: rd.id, desde: rd.desde, hongos, salida, llegada: [lx + Bd.cx, lz + Bd.cz], luzEn: hongos[Math.floor(hongos.length / 2)], tinte: BR[rd.tinte] };
  });
  for (const ru of rutas) luz(ru.tinte, 70, 32, ru.luzEn.x, ru.luzEn.y + 3, ru.luzEn.z);

  // ======================================================================
  // CUERDAS VIEJAS: una por borde, ya puestas (30 m, más largas que la del piso 2)
  // ======================================================================
  const cuerdas = datos.cuerdas.map((cd) => {
    const Bd = BORDES[cd.desde];
    const rb = Bd.radio(cd.theta);
    const en = (r) => { const [x, z] = punto(r, cd.theta); return [x + Bd.cx, z + Bd.cz]; };
    const estaca = en(rb + 1.9), arriba = en(rb + 1.1), abajo = en(rb - TAL - 2.2);
    // Camino del que baja: hasta el borde, colgado por la cara del acantilado (0,8 m afuera de la roca) y al suelo.
    const camino = [{ x: arriba[0], y: alturaLocal(...arriba), z: arriba[1] }];
    const [bx, bz] = en(rb - 0.1);
    camino.push({ x: bx, y: Bd.arriba + 0.05, z: bz });
    for (let k = 1; k <= 12; k++) {
      const r = rb - 0.1 - ((TAL + 0.3) * k) / 12;
      const [x, z] = en(r - 0.8);
      camino.push({ x, y: Math.max(alturaLocal(...en(r)) + 0.15, alturaLocal(x, z)), z });
    }
    camino.push({ x: abajo[0], y: alturaLocal(...abajo), z: abajo[1] });
    // La cuerda dibujada: de la estaca al borde y pegada a la cara del acantilado.
    const pts = [new THREE.Vector3(estaca[0], alturaLocal(...estaca) + 0.75, estaca[1]), new THREE.Vector3(bx, Bd.arriba + 0.08, bz)];
    for (let k = 1; k <= 14; k++) {
      const r = rb - 0.1 - ((TAL + 0.6) * k) / 14;
      const [x, z] = en(r);
      pts.push(new THREE.Vector3(x, alturaLocal(x, z) + 0.07, z));
    }
    const cuerdaMat = mat(C.cuerda, { emissive: C.cuerda, emissiveIntensity: 0.12 });
    grupo.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.045, 5), cuerdaMat));
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6), mat(C.madera));
    palo.position.set(estaca[0], alturaLocal(...estaca) + 0.45, estaca[1]);
    palo.rotation.z = 0.12;
    grupo.add(palo);
    const rollo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 5, 14), cuerdaMat);
    const [rx, rz] = en(rb - TAL - 0.9);
    rollo.position.set(rx, alturaLocal(rx, rz) + 0.06, rz);
    rollo.rotation.x = Math.PI / 2;
    grupo.add(rollo);
    obstaculos.push({ x: estaca[0], z: estaca[1], r: 0.1 });
    let largo = 0;
    for (let k = 1; k < camino.length; k++) largo += Math.hypot(camino[k].x - camino[k - 1].x, camino[k].y - camino[k - 1].y, camino[k].z - camino[k - 1].z);
    return { id: cd.id, desde: cd.desde, arriba: camino[0], abajo: camino[camino.length - 1], camino, largo };
  });

  // ======================================================================
  // HONGOS GIGANTES DE ADORNO (lejos de las rutas, las cuerdas, la poza y los bordes)
  // ======================================================================
  const columnas = datos.columnas;
  const lejosDeTodo = (x, z, margen) => {
    for (const s of sombreros) if (Math.hypot(x - s.x, z - s.z) < s.r + margen) return false;
    for (const t of tallos) if (Math.hypot(x - t.base[0], z - t.base[2]) < margen) return false;
    for (const cu of cuerdas) for (const p of [cu.arriba, cu.abajo]) if (Math.hypot(x - p.x, z - p.z) < margen + 4) return false;
    for (const c of columnas) if (Math.hypot(x - c.x, z - c.z) < c.r + margen) return false;
    return true;
  };
  const distBorde = (x, z) => {
    const [r, th] = polar(x, z), [r2, th2] = polar(x - C2[0], z - C2[1]);
    return Math.min(Math.abs(r - borde1(th)), Math.abs(r - (borde1(th) - TAL)), Math.abs(r2 - borde2(th2)), Math.abs(r2 - (borde2(th2) - TAL)), radioPared(th) - r);
  };
  const tintes = [BR.hongoA, BR.hongoB, BR.hongoC];
  const llegadaLocal = punto(radioPared(datos.llegada.theta) - 8, datos.llegada.theta);
  // Donde uno se para (extremos de las cuerdas, salida y llegada de las rutas, la llegada): ahí no va nada encima.
  const cerca = (x, z, lista, d) => lista.some((q) => Math.hypot(x - q[0], z - q[1]) < d);
  const evitar = [
    ...cuerdas.flatMap((c) => [[c.arriba.x, c.arriba.z], [c.abajo.x, c.abajo.z]]),
    ...rutas.flatMap((r) => [r.salida, r.llegada]),
    llegadaLocal, punto(radioPared(datos.llegada.theta) - 2, datos.llegada.theta),
  ];
  {
    // Uno grande a un lado de la llegada: lo primero que se ve al salir del túnel.
    const [gx, gz] = punto(radioPared(datos.llegada.theta) - 24, datos.llegada.theta + 0.1);
    const sg = alturaLocal(gx, gz);
    hongoGigante(gx, gz, sg + 9.5, 4.2, 1.25, BR.hongoC, [gx + 0.6, sg - 0.3, gz - 0.4]);
  }
  {
    let puestos = 0;
    for (let intento = 0; intento < 4000 && puestos < DEC.hongosGigantes; intento++) {
      const r = Math.sqrt(azar()) * 125, a = azar() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const nv = nivelDe(x, z);
      if (!nv || enPoza(x, z) || Math.hypot(x - PZ.x, z - PZ.z) < PZ.r + 6) continue;
      const rr = 2.6 + azar() * 2.6;
      if (distBorde(x, z) < rr + 2.5 || !lejosDeTodo(x, z, rr + 4)) continue;
      if (Math.hypot(x - llegadaLocal[0], z - llegadaLocal[1]) < 16) continue;
      const suelo = alturaLocal(x, z);
      const alto = (nv === 1 ? 6 : 8) + azar() * (nv === 1 ? 9 : nv === 2 ? 14 : 18);
      const g = 1 + azar() * 0.35;
      hongoGigante(x, z, suelo + alto, rr, g, tintes[Math.floor(azar() * 3)], [x + (azar() - 0.5) * 1.5, suelo - 0.3, z + (azar() - 0.5) * 1.5]);
      puestos++;
    }
  }
  // Se dibujan todos juntos: sombreros y láminas instanciados (luz propia del color de cada uno), tallos en una malla.
  {
    const n = sombreros.length;
    const matArriba = brilloPorInstancia(mat(0x7a8090, { emissive: 0xffffff, emissiveIntensity: 0.07, side: THREE.DoubleSide }));
    const matLaminas = brilloPorInstancia(mat(0x606878, { emissive: 0xffffff, emissiveIntensity: 0.95, side: THREE.DoubleSide }));
    const imA = new THREE.InstancedMesh(lathe(perfilArriba, 28), matArriba, n);
    const imL = new THREE.InstancedMesh(lathe(perfilLaminas, 28), matLaminas, n);
    imA.name = 'sombreros'; imL.name = 'laminas';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    sombreros.forEach((h, k) => {
      m.compose(p.set(h.x, h.y, h.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), azar() * 6), s.set(h.r, h.g, h.r));
      imA.setMatrixAt(k, m); imL.setMatrixAt(k, m);
      imA.setColorAt(k, h.tinte); imL.setColorAt(k, h.tinte);
    });
    for (const im of [imA, imL]) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); grupo.add(im); }
    // Manchas que brillan sobre el domo (planas: no cambian por dónde se pisa).
    const manchas = [];
    for (const h of sombreros) {
      const cuantas = 7 + Math.floor(azar() * 7), claro = h.tinte.clone().lerp(new THREE.Color(1, 1, 1), 0.15);
      for (let k = 0; k < cuantas; k++) {
        const d = Math.sqrt(azar()) * 0.82 * h.r, a = azar() * Math.PI * 2, x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d;
        manchas.push({ x, z, y: h.y - DOMO * h.g * (d / h.r) ** 2 + 0.01, t: (0.06 + azar() * 0.09) * h.r, c: claro });
      }
    }
    const imM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), brilloPorInstancia(mat(0x8890a0, { emissive: 0xffffff, emissiveIntensity: 0.6 })), manchas.length);
    imM.name = 'manchas';
    manchas.forEach((mm, k) => { m.compose(p.set(mm.x, mm.y, mm.z), q.identity(), s.set(mm.t, mm.t * 0.22, mm.t)); imM.setMatrixAt(k, m); imM.setColorAt(k, mm.c); });
    imM.instanceMatrix.needsUpdate = true; imM.instanceColor.needsUpdate = true; imM.computeBoundingSphere();
    grupo.add(imM);
    const partes = [];
    for (const t of tallos) {
      const [bx, by, bz] = t.base, [ax, ay, az2] = t.arriba;
      // Tallo curvo: se tuerce un poco hacia un lado a media altura, como si buscara la luz.
      const ang = azar() * Math.PI * 2, curvo = Math.min(2.2, t.alto * 0.08) * (0.4 + azar() * 0.6);
      const ox = Math.sin(ang) * curvo, oz = Math.cos(ang) * curvo;
      const curva = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx, by, bz),
        new THREE.Vector3(lerp(bx, ax, 0.2) + ox * 0.6, lerp(by, ay, 0.3), lerp(bz, az2, 0.2) + oz * 0.6),
        new THREE.Vector3(lerp(bx, ax, 0.55) + ox, lerp(by, ay, 0.65), lerp(bz, az2, 0.55) + oz),
        new THREE.Vector3(ax, ay + 0.3, az2),
      ]);
      const tubo = new THREE.TubeGeometry(curva, 14, 1, 8);
      // Más grueso abajo y bajo el sombrero, más fino al medio.
      const pa = tubo.attributes.position, centro = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) {
        const fila = Math.floor(i / 9), u = fila / 14;
        curva.getPointAt(u, centro);
        const k = t.radio * (0.85 + 0.55 * Math.pow(1 - u, 4) + 0.35 * Math.pow(u, 6));
        pa.setXYZ(i, centro.x + (pa.getX(i) - centro.x) * k, centro.y + (pa.getY(i) - centro.y) * k, centro.z + (pa.getZ(i) - centro.z) * k);
      }
      partes.push(tubo);
      const pie = new THREE.CylinderGeometry(t.radio * 1.2, t.radio * 2.1, 1.4, 8);
      pie.translate(bx, by + 0.7, bz);
      partes.push(pie);
    }
    const geoT = mergeGeometries(partes.map((g) => (g.index ? g.toNonIndexed() : g)));
    partes.forEach((g) => g.dispose());
    geoT.computeVertexNormals();
    const matTallo = mat(0xc9d2dc, { emissive: 0x1d3442, emissiveIntensity: 1 });
    const tallosM = new THREE.Mesh(geoT, matTallo);
    tallosM.name = 'tallos';
    grupo.add(tallosM);
  }

  // ======================================================================
  // HONGOS CHICOS en grupos (de adorno, sin choque)
  // ======================================================================
  let cuentaChicos = 0, cuentaGrupos = 0;
  {
    const lista = [];
    let grupos = 0;
    for (let intento = 0; intento < 3000 && lista.length < DEC.hongosChicos; intento++) {
      const r = Math.sqrt(azar()) * 126, a = azar() * Math.PI * 2, cx = Math.sin(a) * r, cz = Math.cos(a) * r;
      if (!nivelDe(cx, cz) || enPoza(cx, cz) || pendienteLocal(cx, cz) > 0.5 || cerca(cx, cz, evitar, 4)) continue;
      grupos++;
      const tinte = tintes[Math.floor(azar() * 3)], cuantos = 4 + Math.floor(azar() * 10);
      for (let k = 0; k < cuantos; k++) {
        const x = cx + (azar() - 0.5) * 4, z = cz + (azar() - 0.5) * 4;
        if (!nivelDe(x, z) || enPoza(x, z) || pendienteLocal(x, z) > 0.6 || cerca(x, z, evitar, 2.5)) continue;
        const alto = 0.15 + Math.pow(azar(), 2) * 1.1;
        lista.push({ x, z, y: alturaLocal(x, z) - 0.03, alto, ancho: alto * (0.45 + azar() * 0.35), tinte: tinte.clone().multiplyScalar(0.75 + azar() * 0.5) });
      }
    }
    const geoPie = new THREE.CylinderGeometry(0.12, 0.17, 1, 5);
    geoPie.translate(0, 0.5, 0);
    const geoSom = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    geoSom.scale(1, 0.55, 1);
    const imP = new THREE.InstancedMesh(geoPie, mat(0xbfc8d4, { emissive: 0x16303c }), lista.length);
    const imS = new THREE.InstancedMesh(geoSom, brilloPorInstancia(mat(0x6a7080, { emissive: 0xffffff, emissiveIntensity: 0.75 })), lista.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    lista.forEach((h, k) => {
      e.set((azar() - 0.5) * 0.3, azar() * 6, (azar() - 0.5) * 0.3);
      q.setFromEuler(e);
      m.compose(p.set(h.x, h.y, h.z), q, s.set(h.alto, h.alto, h.alto)); imP.setMatrixAt(k, m);
      m.compose(p.set(h.x, h.y, h.z).add(new THREE.Vector3(0, h.alto * 0.97, 0).applyQuaternion(q)), q, s.set(h.ancho, h.ancho, h.ancho)); imS.setMatrixAt(k, m);
      imS.setColorAt(k, h.tinte);
    });
    for (const im of [imP, imS]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); grupo.add(im); }
    imP.name = 'hongos_chicos_pie'; imS.name = 'hongos_chicos';
    cuentaChicos = lista.length; cuentaGrupos = grupos;
  }

  // ======================================================================
  // CRISTALES QUE BRILLAN en la pared y los acantilados; ROCAS y ESTALAGMITAS en el suelo
  // ======================================================================
  let cuentaCristales = 0, cuentaRocas = 0;
  {
    const lista = [];
    const tintesCristal = [BR.veta, BR.hongoA, BR.hongoB];
    for (let intento = 0; intento < 12000 && lista.length < 560; intento++) {
      const r = 40 + azar() * 110, a = azar() * Math.PI * 2, cx = Math.sin(a) * r, cz = Math.cos(a) * r;
      const h = alturaLocal(cx, cz), pend = pendienteLocal(cx, cz);
      if (pend < 1.6 || h > N1.y + 32 || h < N3.y + 0.5) continue;
      if (cerca(cx, cz, evitar, 5)) continue;
      const tinte = tintesCristal[Math.floor(azar() * 3)], cuantos = 2 + Math.floor(azar() * 4);
      const [gx, gz] = gradienteLocal(cx, cz), normal = new THREE.Vector3(-gx, 1, -gz).normalize();
      for (let k = 0; k < cuantos && lista.length < 560; k++) {
        const x = cx + (azar() - 0.5) * 1.2, z = cz + (azar() - 0.5) * 1.2;
        const largo = 0.35 + Math.pow(azar(), 2) * 1.4;
        const dir = normal.clone().add(new THREE.Vector3((azar() - 0.5) * 0.9, azar() * 0.4, (azar() - 0.5) * 0.9)).normalize();
        lista.push({ x, z, y: alturaLocal(x, z), largo, dir, tinte: tinte.clone().multiplyScalar(0.7 + azar() * 0.6) });
      }
    }
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.translate(0, 1, 0);     // la base en el origen, la punta hacia +y
    const im = new THREE.InstancedMesh(geo, brilloPorInstancia(mat(0x4a5068, { emissive: 0xffffff, emissiveIntensity: 0.85 })), lista.length);
    im.name = 'cristales';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0);
    lista.forEach((c, k) => {
      q.setFromUnitVectors(arriba, c.dir);
      m.compose(p.set(c.x, c.y - 0.15, c.z), q, s.set(c.largo * 0.2, c.largo * 0.5, c.largo * 0.2));
      im.setMatrixAt(k, m); im.setColorAt(k, c.tinte);
    });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
    grupo.add(im);
    cuentaCristales = lista.length;
  }
  {
    // Rocas: una forma con bultos, instanciada con escalas y giros distintos.
    const geoRoca = new THREE.IcosahedronGeometry(1, 1);
    const pa = geoRoca.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = 1 + ruido3(x * 1.7 + 3, y * 1.7, z * 1.7) * 0.28;
      pa.setXYZ(i, x * k, y * k * 0.75, z * k);
    }
    geoRoca.computeVertexNormals();
    const geoPunta = new THREE.ConeGeometry(1, 1, 6, 1);
    geoPunta.translate(0, 0.5, 0);
    const rocas = [], puntas = [];
    for (let intento = 0; intento < 5000 && (rocas.length < 170 || puntas.length < 90); intento++) {
      const r = Math.sqrt(azar()) * 126, a = azar() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!nivelDe(x, z) || enPoza(x, z) || pendienteLocal(x, z) > 0.5 || cerca(x, z, evitar, 6)) continue;
      if (distBorde(x, z) < 2.5 || !lejosDeTodo(x, z, 2) || Math.hypot(x - llegadaLocal[0], z - llegadaLocal[1]) < 11) continue;
      const y = alturaLocal(x, z);
      if (azar() < 0.65 && rocas.length < 170) {
        const t = 0.35 + Math.pow(azar(), 2.2) * 2.6;
        rocas.push({ x, y, z, t, giro: azar() * 6, ancho: 0.8 + azar() * 0.6 });
        if (t > 0.8) obstaculos.push({ x, z, r: t * 0.85 });
      } else if (puntas.length < 90) {
        const alto = 0.6 + Math.pow(azar(), 1.8) * 4.5;
        puntas.push({ x, y, z, alto, ancho: alto * (0.16 + azar() * 0.1) });
        if (alto > 1.2) obstaculos.push({ x, z, r: alto * 0.2 + 0.1 });
      }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const imR = new THREE.InstancedMesh(geoRoca, mat(C.rocaClara), rocas.length);
    rocas.forEach((rr, k) => {
      e.set(0, rr.giro, 0); q.setFromEuler(e);
      m.compose(p.set(rr.x, rr.y + rr.t * 0.3, rr.z), q, s.set(rr.t * rr.ancho, rr.t, rr.t));
      imR.setMatrixAt(k, m);
      imR.setColorAt(k, tmp.setRGB(1, 1, 1).lerp(C.musgo, azar() * 0.6).multiplyScalar(0.8 + azar() * 0.4));
    });
    const imE = new THREE.InstancedMesh(geoPunta, mat(C.rocaClara), puntas.length);
    puntas.forEach((pp, k) => {
      e.set((azar() - 0.5) * 0.1, azar() * 6, (azar() - 0.5) * 0.1); q.setFromEuler(e);
      m.compose(p.set(pp.x, pp.y - 0.1, pp.z), q, s.set(pp.ancho, pp.alto, pp.ancho));
      imE.setMatrixAt(k, m);
    });
    for (const im of [imR, imE]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); grupo.add(im); }
    imR.name = 'rocas'; imE.name = 'estalagmitas';
    cuentaRocas = rocas.length + puntas.length;
  }

  // ======================================================================
  // COLUMNAS: de un nivel hasta el techo (la cueva se ve alta)
  // ======================================================================
  {
    const partes = [];
    for (const c of columnas) {
      const y0 = alturaLocal(c.x, c.z) - 1, y1 = techoEn(c.x, c.z) + 2, alto = y1 - y0;
      const pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, ancho = c.r * (0.45 + 0.55 * Math.pow(Math.abs(2 * t - 1), 1.8));
        pts.push(new THREE.Vector2(Math.max(0.2, ancho), t * alto));
      }
      const g = new THREE.LatheGeometry(pts, 14);
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = 1 + ruido3(x * 0.4 + c.x, y * 0.15, z * 0.4) * 0.18;
        pa.setXYZ(i, x * k + c.x, y + y0, z * k + c.z);
      }
      partes.push(g.toNonIndexed());
      g.dispose();
      obstaculos.push({ x: c.x, z: c.z, r: c.r * 0.97 });
    }
    const geo = mergeGeometries(partes);
    geo.computeVertexNormals();
    const col = new THREE.Mesh(geo, mat(C.rocaClara));
    col.name = 'columnas';
    grupo.add(col);
  }

  // ======================================================================
  // TELARAÑAS en el nivel 2, contra el acantilado (las arañas llegan en la etapa siguiente)
  // ======================================================================
  {
    const lz = document.createElement('canvas'); lz.width = lz.height = 256;
    const g = lz.getContext('2d');
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.4;
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126); g.stroke(); }
    g.lineWidth = 1;
    for (let rr = 10; rr < 124; rr += 9) {
      g.beginPath();
      for (let k = 0; k <= 14; k++) { const a = (k / 14) * Math.PI * 2, w = rr * (0.92 + 0.08 * Math.sin(k * 3)); const px = 128 + Math.cos(a) * w, py = 128 + Math.sin(a) * w; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(lz);
    const matTela = new THREE.MeshBasicMaterial({ map: tex, color: BR.espora, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < DEC.telas; k++) {
      const th = (k / DEC.telas) * Math.PI * 2 + azar() * 0.4 + 0.3;
      const r = borde1(th) - TAL - 0.2, [x, z] = punto(r, th);
      if (Math.abs(alturaLocal(x, z) - N2.y) > 2) continue;
      const tam = 3 + azar() * 2.5;
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), matTela);
      tela.position.set(x, alturaLocal(x, z) + tam * 0.55 + 0.6, z);
      tela.rotation.set(-0.2, th + Math.PI, azar() * 0.6);
      grupo.add(tela);
    }
  }

  // ======================================================================
  // PARTÍCULAS QUE SE MUEVEN: esporas bajo los sombreros y luciérnagas de adorno
  // ======================================================================
  function particulas(cantidad, color, mover) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cantidad * 3), alfa = new Float32Array(cantidad), tam = new Float32Array(cantidad);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('alfa', new THREE.BufferAttribute(alfa, 1));
    geo.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { mapa: { value: null }, color: { value: new THREE.Color(color) } }]),
      vertexShader: `attribute float alfa; attribute float tam; varying float vA; uniform float escalaPx;
        #include <fog_pars_vertex>
        void main() { vA = alfa; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = max(1.5, tam * escalaPx / max(0.1, -mvPosition.z)); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D mapa; uniform vec3 color; varying float vA;
        #include <fog_pars_fragment>
        void main() { vec4 t = texture2D(mapa, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true, depthWrite: false, fog: true, blending: THREE.AdditiveBlending,
    });
    m.uniforms.escalaPx = escalaPx;
    m.uniforms.mapa.value = texPunto;
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    grupo.add(pts);
    const fases = Array.from({ length: cantidad }, () => [azar(), azar(), azar()]);
    animables.push((t) => {
      for (let i = 0; i < cantidad; i++) mover(i, t, fases[i], pos, alfa, tam);
      geo.attributes.position.needsUpdate = true; geo.attributes.alfa.needsUpdate = true; geo.attributes.tam.needsUpdate = true;
    });
  }
  {
    const debajo = sombreros.map((s) => [s.x, s.y - s.g, s.z, s.r]);
    particulas(DEC.esporas, BR.espora, (i, t, [a, b, c], pos, alfa, tam) => {
      const s = debajo[i % debajo.length], e = (t * (0.03 + c * 0.03) + a) % 1;
      const ang = b * 6.283 + t * 0.2, rr = s[3] * (0.2 + c * 0.7);
      pos[i * 3] = s[0] + Math.sin(ang) * rr; pos[i * 3 + 1] = s[1] - e * 9; pos[i * 3 + 2] = s[2] + Math.cos(ang) * rr;
      alfa[i] = Math.sin(e * Math.PI) * 0.7; tam[i] = 0.07 + c * 0.08;
    });
    // Luciérnagas: dan vueltas lentas sobre el nivel 2 y el lecho, y se prenden y apagan.
    const nidos = [];
    for (let k = 0; nidos.length < 14 && k < 400; k++) {
      const r = Math.sqrt(azar()) * 110, a = azar() * 6.283, x = Math.sin(a) * r, z = Math.cos(a) * r, nv = nivelDe(x, z);
      if (nv >= 2 && !enPoza(x, z)) nidos.push([x, alturaLocal(x, z), z]);
    }
    particulas(DEC.luciernagas, BR.luciernaga, (i, t, [a, b, c], pos, alfa, tam) => {
      const n = nidos[i % nidos.length], w = 0.15 + c * 0.2;
      pos[i * 3] = n[0] + Math.sin(t * w + a * 20) * (3 + b * 4);
      pos[i * 3 + 1] = n[1] + 0.8 + b * 2.5 + Math.sin(t * w * 1.7 + c * 9) * 0.6;
      pos[i * 3 + 2] = n[2] + Math.cos(t * w * 0.8 + b * 20) * (3 + c * 4);
      alfa[i] = limitar(Math.sin(t * (1.2 + c) + a * 30) * 1.6 - 0.4, 0, 1);
      tam[i] = 0.14;
    });
  }

  // ======================================================================
  // LLEGADA: la boca del túnel que viene del volcán, y un cartel
  // ======================================================================
  const LL = datos.llegada, BO = datos.boca;
  const rpL = radioPared(LL.theta), FRENTE = rpL - 1.0;
  {
    const giro = LL.theta + Math.PI;
    const yBase = alturaLocal(...punto(FRENTE - 0.5, LL.theta)) - 0.15;
    const capa = (geo, material, r, y = 0) => {
      const m = new THREE.Mesh(geo, material);
      const [ox, oz] = punto(r, LL.theta);
      m.position.set(ox, yBase + y, oz);
      m.rotation.y = giro;
      grupo.add(m);
      return m;
    };
    const arcoBoca = (a, h) => {
      const sh = new THREE.Shape();
      sh.moveTo(-a / 2, 0); sh.lineTo(-a / 2, h - a / 2); sh.absarc(0, h - a / 2, a / 2, Math.PI, 0, true); sh.lineTo(a / 2, 0); sh.closePath();
      return sh;
    };
    const marco = arcoBoca(BO.ancho + 2.4, BO.alto + 1.6);
    const hueco = arcoBoca(BO.ancho, BO.alto);
    marco.holes.push(new THREE.Path(hueco.getPoints(12)));
    capa(new THREE.ExtrudeGeometry(marco, { depth: 2.6, bevelEnabled: false, curveSegments: 12 }), mat(C.rocaClara), FRENTE + 2.6, -0.3);
    capa(new THREE.ShapeGeometry(hueco, 12), new THREE.MeshBasicMaterial({ color: 0x07080a }), FRENTE + 0.4);
    // Al fondo del túnel se ve un poco de la luz de día del volcán.
    const lz = document.createElement('canvas'); lz.width = lz.height = 128;
    const g = lz.getContext('2d');
    const gr = g.createRadialGradient(64, 40, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,226,170,0.8)'); gr.addColorStop(0.4, 'rgba(200,150,90,0.3)'); gr.addColorStop(1, 'rgba(60,40,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    capa(new THREE.PlaneGeometry(BO.ancho * 0.7, BO.alto * 0.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lz), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), FRENTE + 0.35, BO.alto * 0.35);
    const [lx, lz2] = punto(FRENTE - 2.5, LL.theta);
    luz(0xffd8a8, 18, 16, lx, yBase + 4, lz2);
    for (let s = -(BO.ancho / 2 + 1.2); s <= BO.ancho / 2 + 1.2; s += 1) {
      const [ox, oz] = punto(FRENTE + 0.7, LL.theta + s / FRENTE);
      obstaculos.push({ x: ox, z: oz, r: 0.75 });
    }
  }
  {
    const CT = datos.cartel;
    const lz = document.createElement('canvas'); lz.width = 512; lz.height = 288;
    const g = lz.getContext('2d');
    g.fillStyle = '#3a2c1f'; g.fillRect(0, 0, 512, 288);
    for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(0,0,0,${0.05 + (k % 3) * 0.04})`; g.fillRect(0, k * 32, 512, 2); }
    g.fillStyle = '#e9dcc0'; g.textAlign = 'center';
    g.font = 'bold 60px Georgia, serif'; g.fillText(CT.titulo, 256, 78);
    g.font = '30px Georgia, serif';
    CT.lineas.forEach((l, k) => g.fillText(l, 256, 140 + k * 46));
    const tex = new THREE.CanvasTexture(lz);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tabla = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.24, 0.08), [
      mat(C.madera), mat(C.madera), mat(C.madera), mat(C.madera),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32, roughness: 1 }), mat(C.madera),
    ]);
    const [cx, cz] = punto(CT.r, CT.theta), y0 = alturaLocal(cx, cz);
    const cartel = new THREE.Group();
    cartel.position.set(cx, y0, cz);
    cartel.rotation.y = CT.theta + Math.PI - 0.45;
    tabla.position.y = 1.55;
    cartel.add(tabla);
    for (const sx of [-0.9, 0.9]) {
      const poste = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.12), mat(C.madera));
      poste.position.set(sx, 1.0, -0.08);
      cartel.add(poste);
    }
    grupo.add(cartel);
    obstaculos.push({ x: cx, z: cz, r: 0.6 });
  }

  // ======================================================================
  // MOVIMIENTO: pendiente, agua honda, choques con altura y cámara
  // ======================================================================
  function transitableLocal(x0, z0, h0, x1, z1) {
    const h1 = alturaLocal(x1, z1);
    const d = Math.hypot(x1 - x0, z1 - z0);
    if (h1 - h0 > Math.max(0.08, d * PENDIENTE_MAX)) return 'pared';
    if (h1 > h0 - 0.02 && pendienteLocal(x1, z1) > PIE_MAX) return 'pared';
    if (AG - h1 > PROFUNDO && h1 < h0 && enPoza(x1, z1)) return 'agua';
    return null;
  }
  let alBorde = null;
  let ultimo = null;
  // previo: { x, y, z } en el mundo, con «y» = los pies (en el aire o sobre un sombrero también).
  function limitarPos(p, r = 0.4, previo = null) {
    let x = p.x - O.x, z = p.z - O.z;
    const pies = previo && Number.isFinite(previo.y) ? previo.y - O.y : null;
    for (const o of obstaculos) {
      if (o.y0 !== undefined && (pies === null || pies < o.y0 || pies > o.y1)) continue;
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
    }
    const rr = Math.hypot(x, z);
    if (rr > SI.radioPared + 12) { x *= (SI.radioPared + 12) / rr; z *= (SI.radioPared + 12) / rr; }
    const desde = previo ? { x: previo.x - O.x, z: previo.z - O.z } : ultimo;
    if (desde) {
      const h0 = pies !== null ? Math.max(pies, alturaLocal(desde.x, desde.z) - 0.05) : alturaLocal(desde.x, desde.z);
      const choque = transitableLocal(desde.x, desde.z, h0, x, z);
      if (choque) {
        if (!transitableLocal(desde.x, desde.z, h0, x, desde.z)) z = desde.z;
        else if (!transitableLocal(desde.x, desde.z, h0, desde.x, z)) x = desde.x;
        else { x = desde.x; z = desde.z; }
        alBorde?.(choque);
      }
    }
    p.x = x + O.x; p.z = z + O.z;
    ultimo = { x, z };
  }
  function limitarCamara(p, desde = null) {
    let x = p.x - O.x, z = p.z - O.z;
    const rr = Math.hypot(x, z);
    if (rr > 140) { x *= 140 / rr; z *= 140 / rr; }
    p.x = x + O.x; p.z = z + O.z;
    if (desde) for (let k = 0; k < 16 && p.y - O.y < alturaLocal(x, z) + 0.4; k++) p.lerp(desde, 0.15);
    p.y = Math.min(Math.max(p.y, alturaLocal(p.x - O.x, p.z - O.z) + 0.45 + O.y), techoEn(p.x - O.x, p.z - O.z) - 1 + O.y);
  }
  function lugar(p) {
    const x = p.x - O.x, z = p.z - O.z;
    if (Number.isFinite(p.y) && soporteLocal(x, z, p.y - O.y + 0.05).hongo >= 0) return 'hongo';
    if (enPoza(x, z) && alturaLocal(x, z) < AG - 0.05) return 'agua';
    const nv = nivelDe(x, z);
    return nv ? 'nivel' + nv : 'pared';
  }

  // ======================================================================
  // ZONAS (en coordenadas del mundo)
  // ======================================================================
  const W = (x, y, z) => ({ x: x + O.x, y: y + O.y, z: z + O.z });
  const WP = (p) => W(p.x, p.y, p.z);
  const [ix, iz] = punto(FRENTE - 7, LL.theta), [bx2, bz2] = punto(FRENTE - 1.4, LL.theta);
  const orillaPoza = [PZ.x - PZ.r * 1.35, PZ.z];
  const zonas = {
    inicio: W(ix, alturaLocal(ix, iz), iz),       // al salir del túnel que viene del volcán
    boca: W(bx2, alturaLocal(bx2, bz2), bz2),     // E aquí: volver al volcán
    poza: { ...W(PZ.x, AG, PZ.z), r: PZ.r, orilla: W(orillaPoza[0], alturaLocal(...orillaPoza), orillaPoza[1]) },
  };
  const cuerdasW = cuerdas.map((c) => ({ id: c.id, desde: c.desde, arriba: WP(c.arriba), abajo: WP(c.abajo), camino: c.camino.map(WP), largo: c.largo }));
  const rutasW = rutas.map((r) => ({
    id: r.id, desde: r.desde,
    salida: W(r.salida[0], alturaLocal(...r.salida), r.salida[1]),
    llegada: W(r.llegada[0], alturaLocal(...r.llegada), r.llegada[1]),
    hongos: r.hongos.map((h) => ({ ...W(h.x, h.y, h.z), r: h.r, i: h.i })),
  }));

  return {
    grupo, O, zonas, obstaculos, limitarPos, limitarCamara, lugar, techo,
    altura: (x, z) => alturaLocal(x - O.x, z - O.z) + O.y,
    alturaLocal,
    soporte: (x, z, yPies) => { const s = soporteLocal(x - O.x, z - O.z, yPies - O.y); return { y: s.y + O.y, hongo: s.hongo }; },
    soporteLocal,
    transitableLocal,
    gradiente: (x, z) => gradienteLocal(x - O.x, z - O.z),
    pendienteLocal, PIE_MAX, ESCALON, nivelDe,
    cuerdas: cuerdasW, rutas: rutasW, plataformas,
    niveles: datos.niveles.map((n) => ({ id: n.id, nombre: n.nombre, y: n.y + O.y })),
    nivelAgua: AG + O.y,
    salto: datos.salto,
    ambiente: datos.ambiente,
    escalaParticulas: escalaPx,
    cuenta: { hongosGigantes: sombreros.length, enRutas: rutas.reduce((s, r) => s + r.hongos.length, 0), hongosChicos: cuentaChicos, gruposChicos: cuentaGrupos, cristales: cuentaCristales, rocas: cuentaRocas },
    set alBorde(fn) { alBorde = fn; },
    actualizar(t, dt) { uT.value = t; for (const f of animables) f(t, dt); },
  };
}
