// Forma de cada objeto cuando está en el suelo (botín de las criaturas y lo que tiras de la mochila).
// Pedido 13-12: «los items cuando caigan deben tener la forma del item en el suelo». Todo en código, low poly:
// el grupo tiene su base en y = 0 (apoyado en el suelo) y mide unos 30-50 cm, un poco más grande que en la vida real
// para que se lea de lejos. Brillan apenas con su color (en la cueva casi no hay luz) y llevan un aro en el suelo.
// Para un objeto nuevo: una entrada en FORMAS con su id de datos/materiales.js; sin entrada sale una gema.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALES } from '../datos/materiales.js';

// Los materiales se arman una vez y se comparten (nadie los cambia ni los libera); las geometrías son pocas por pieza.
const mats = new Map();
function mat(color, { brillo = 0.22, rugosidad = 0.8, metal = 0, transparente = 0, doble = false } = {}) {
  const k = `${color}|${brillo}|${rugosidad}|${metal}|${transparente}|${doble}`;
  if (!mats.has(k)) {
    const c = new THREE.Color(color);
    mats.set(k, new THREE.MeshStandardMaterial({
      color: c, emissive: c, emissiveIntensity: brillo, roughness: rugosidad, metalness: metal, flatShading: true,
      transparent: transparente > 0, opacity: transparente > 0 ? transparente : 1, depthWrite: !(transparente > 0),
      side: doble ? THREE.DoubleSide : THREE.FrontSide,
    }));
  }
  return mats.get(k);
}
const malla = (geo, m, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o;
};
// Un contorno (pares x, y; la y del dibujo es la z del suelo) con su lado derecho; se espeja para el izquierdo.
function simetrico(der) {
  const pts = [...der, ...der.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
}
// Plancha con grosor, acostada en el suelo (de y = 0 a y = grosor), con una ondulación suave para que no se vea tiesa.
function plancha(forma, grosor, onda = 0) {
  const g = new THREE.ExtrudeGeometry(forma, { depth: grosor, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  if (onda) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + onda * (1 + Math.sin(p.getX(i) * 11) * Math.cos(p.getZ(i) * 9)));
    g.computeVertexNormals();
  }
  return g;
}
const tubo = (pts, r, lados = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), pts.length * 6, r, lados, false);

const FORMAS = {
  // Cuero extendido: cuerpo con cuatro patas, cuello y cola corta.
  piel(c) {
    const forma = simetrico([[0, 0.25], [0.05, 0.21], [0.1, 0.19], [0.19, 0.25], [0.23, 0.2], [0.15, 0.11], [0.16, -0.04],
      [0.24, -0.11], [0.2, -0.17], [0.12, -0.13], [0.06, -0.19], [0.025, -0.32], [0, -0.3]]);
    return [malla(plancha(forma, 0.02, 0.012), mat(c, { rugosidad: 1 }))];
  },
  // Colmillo curvo, acostado.
  cuerno_almiraj(c) {   // el cuerno acostado, con su espiral: anillos que se achican hasta la punta
    const piezas = [], n = 7, largo = 0.46;
    for (let i = 0; i < n; i++) {
      const r0 = 0.062 * (1 - i / n) + 0.004, r1 = 0.062 * (1 - (i + 1) / n) + 0.002, g = new THREE.CylinderGeometry(r1, r0 * 1.12, largo / n, 7);
      g.rotateZ(-Math.PI / 2 + 0.12);
      piezas.push(malla(g, mat(i % 2 ? '#a8741f' : c, { rugosidad: 0.45 }), [-largo / 2 + (i + 0.5) * (largo / n), 0.066 - i * 0.004, 0]));
    }
    return piezas;
  },
  colmillo(c) {
    const g = new THREE.ConeGeometry(0.045, 0.3, 7, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const h = (p.getY(i) + 0.15) / 0.3; p.setX(i, p.getX(i) + 0.07 * h * h); }
    g.computeVertexNormals();
    g.rotateZ(Math.PI / 2);   // acostado, con la punta curvada hacia arriba
    return [malla(g, mat(c, { rugosidad: 0.45 }), [0, 0.045, 0])];
  },
  // Cola de rata: un cordel en S que se angosta.
  cola(c) {
    const m = mat(c, { rugosidad: 0.9 });
    return [
      malla(tubo([[-0.24, 0.022, 0.05], [-0.12, 0.022, -0.06], [0.02, 0.022, 0.03], [0.12, 0.018, -0.03]], 0.022), m),
      malla(tubo([[0.12, 0.018, -0.03], [0.2, 0.014, -0.05], [0.28, 0.01, 0.0]], 0.012, 5), m),
    ];
  },
  // Raíz: una rama gruesa con dos brotes y unos pelos.
  // La cuerda con gancho: el rollo acostado y los tres colmillos amarrados encima.
  cuerda(c) {
    const m = mat(c, { rugosidad: 1 }), hueso = mat('#efe6cf', { rugosidad: 0.45 }), piezas = [];
    for (let k = 0; k < 4; k++) piezas.push(malla(new THREE.TorusGeometry(0.17 - (k % 2) * 0.02, 0.026, 5, 14), m, [(k % 2) * 0.01, 0.026 + k * 0.042, 0], [Math.PI / 2, 0, k * 0.4]));
    piezas.push(malla(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), m, [0, 0.19, 0.02], [Math.PI / 2, 0, 0]));
    for (const a of [-0.9, 0, 0.9]) piezas.push(malla(tubo([[0, 0.19, 0.06], [Math.sin(a) * 0.08, 0.2, 0.16], [Math.sin(a) * 0.17, 0.17, 0.14], [Math.sin(a) * 0.21, 0.12, 0.07]], 0.016, 5), hueso));
    return piezas;
  },
  raiz(c) {
    const m = mat(c, { rugosidad: 1 });
    return [
      malla(tubo([[-0.25, 0.035, 0.02], [-0.08, 0.04, -0.03], [0.08, 0.035, 0.02], [0.24, 0.03, -0.02]], 0.035), m),
      malla(tubo([[-0.04, 0.035, -0.02], [0.02, 0.025, -0.13], [0.1, 0.02, -0.2]], 0.018, 5), m),
      malla(tubo([[0.12, 0.03, 0.02], [0.17, 0.022, 0.12], [0.14, 0.015, 0.21]], 0.016, 5), m),
      malla(tubo([[0.24, 0.03, -0.02], [0.3, 0.02, 0.03], [0.34, 0.012, 0.0]], 0.009, 4), m),
    ];
  },
  // Piedra: un canto irregular.
  piedra(c) {
    const g = new THREE.DodecahedronGeometry(0.14, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = 1 + 0.18 * Math.sin(p.getX(i) * 40 + p.getZ(i) * 23);   // mismo desvío para vértices iguales: sin grietas
      p.setXYZ(i, p.getX(i) * s * 1.2, p.getY(i) * s * 0.72, p.getZ(i) * s);
    }
    g.computeVertexNormals();
    return [malla(g, mat(c, { rugosidad: 1, brillo: 0.12 }), [0, 0.085, 0], [0.2, 0.6, 0.1])];
  },
  // Hongo de cueva: uno grande y uno chico, con el sombrero que brilla como los de las paredes.
  hongo(c) {
    const pie = mat('#d8efe6', { brillo: 0.3 }), sombrero = mat(c, { brillo: 0.85, rugosidad: 0.6 }), laminas = mat('#3a8f86', { brillo: 0.4 });
    const uno = (x, z, k) => [
      malla(new THREE.CylinderGeometry(0.028 * k, 0.04 * k, 0.13 * k, 7), pie, [x, 0.065 * k, z]),
      malla(new THREE.SphereGeometry(0.1 * k, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), sombrero, [x, 0.12 * k, z]),
      malla(new THREE.CircleGeometry(0.098 * k, 10), laminas, [x, 0.121 * k, z], [Math.PI / 2, 0, 0]),
    ];
    const s = uno(0, 0, 1); s.forEach((o, i) => { if (i === 1) o.scale.y = 0.62; });
    const t = uno(0.13, 0.07, 0.6); t.forEach((o, i) => { if (i === 1) o.scale.y = 0.7; });
    return [...s, ...t];
  },
  // Flor de cueva (una cala): tallo acostado, la campana pálida con su espiga amarilla y una hoja.
  flor(c) {
    const tallo = mat('#5f9a5a', { brillo: 0.15 }), petalo = mat(c, { brillo: 0.6, rugosidad: 0.55, doble: true }), espiga = mat('#ffd75e', { brillo: 0.7 });
    const perfil = [[0.002, 0], [0.02, 0.02], [0.045, 0.07], [0.07, 0.13], [0.085, 0.16]].map(([r, y]) => new THREE.Vector2(r, y));
    const campana = new THREE.LatheGeometry(perfil, 10);
    const flor = new THREE.Group();
    flor.add(malla(campana, petalo));
    flor.add(malla(new THREE.CylinderGeometry(0.009, 0.012, 0.11, 6), espiga, [0, 0.07, 0]));
    flor.position.set(0.16, 0.075, 0); flor.rotation.z = -Math.PI / 2 + 0.35;   // la boca mira hacia adelante y un poco arriba
    const hoja = new THREE.SphereGeometry(0.1, 8, 4); hoja.scale(1, 0.12, 0.38);
    return [
      malla(new THREE.CylinderGeometry(0.011, 0.013, 0.34, 6), tallo, [0, 0.014, 0], [0, 0, Math.PI / 2]),
      flor,
      malla(hoja, tallo, [-0.06, 0.012, 0.06], [0, 0.6, 0]),
    ];
  },
  // Ala de murciélago: membrana con el borde festoneado y los huesos de los dedos.
  ala_murcielago(c) {
    const s = new THREE.Shape();
    s.moveTo(-0.26, 0.05); s.lineTo(0.0, 0.1); s.lineTo(0.27, 0.06);   // el brazo, arriba
    s.quadraticCurveTo(0.2, -0.04, 0.2, -0.14);                         // festones entre los dedos
    s.quadraticCurveTo(0.1, -0.06, 0.05, -0.2);
    s.quadraticCurveTo(-0.04, -0.08, -0.12, -0.17);
    s.quadraticCurveTo(-0.16, -0.04, -0.26, 0.05);
    const membrana = plancha(s, 0.006, 0.01);
    const hueso = mat('#2e2236', { brillo: 0.12 });
    const dedo = (b) => malla(tubo([[0.0, 0.02, -0.1], [b[0] * 0.5, 0.022, b[1] * 0.5 - 0.05], [b[0], 0.02, b[1]]], 0.006, 4), hueso);
    return [
      malla(membrana, mat(c, { brillo: 0.18, rugosidad: 0.9, doble: true })),
      malla(tubo([[-0.26, 0.02, -0.05], [0.0, 0.025, -0.1], [0.27, 0.02, -0.06]], 0.011, 5), hueso),
      dedo([0.2, 0.14]), dedo([0.05, 0.2]), dedo([-0.12, 0.17]),
    ];
  },
  // Poción de vida: frasco redondo de vidrio con el líquido rojo que brilla, cuello y corcho.
  pocion_vida(c) {
    const vidrio = mat('#ffe9e9', { brillo: 0.15, rugosidad: 0.15, transparente: 0.32 });
    const oro = mat('#ffc65a', { metal: 0.38, rugosidad: 0.36 });
    return [
      ...[0.031, 0.12, 0.17].map(y => malla(new THREE.TorusGeometry(y > 0.15 ? 0.031 : 0.063, 0.006, 5, 16), oro, [0,y,0], [Math.PI/2,0,0])),
      malla(new THREE.OctahedronGeometry(0.029), oro, [0,0.076,0.076]),
      malla(new THREE.SphereGeometry(0.058, 12, 9), mat(c, { brillo: 0.9, rugosidad: 0.3 }), [0, 0.072, 0]),
      malla(new THREE.SphereGeometry(0.076, 14, 10), vidrio, [0, 0.076, 0]),
      malla(new THREE.CylinderGeometry(0.024, 0.03, 0.07, 10, 1, true), vidrio, [0, 0.175, 0]),
      malla(new THREE.TorusGeometry(0.026, 0.006, 5, 12), vidrio, [0, 0.21, 0], [Math.PI / 2, 0, 0]),
      malla(new THREE.CylinderGeometry(0.026, 0.021, 0.04, 8), mat('#9a6b3c', { brillo: 0.1, rugosidad: 1 }), [0, 0.225, 0]),
    ];
  },
  // Venda: el rollo acostado y una punta desenrollada en el suelo.
  venda(c) {
    const tela = mat(c, { rugosidad: 1 }), centro = mat('#a8946e', { brillo: 0.1 });
    return [
      ...[-0.033, 0.033].map(x => malla(new THREE.CylinderGeometry(0.061, 0.061, 0.009, 14), mat('#a22e32'), [x, 0.06, 0], [0, 0, Math.PI / 2])),
      ...[0, Math.PI / 2].map(a => malla(new THREE.BoxGeometry(0.057, 0.002, 0.016), mat('#b63038'), [0.007, 0.006, 0.145], [0, a + 0.12, 0])),
      malla(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 14), tela, [0, 0.06, 0], [0, 0, Math.PI / 2]),
      malla(new THREE.CircleGeometry(0.022, 10), centro, [0.0502, 0.06, 0], [0, Math.PI / 2, 0]),
      malla(new THREE.CircleGeometry(0.022, 10), centro, [-0.0502, 0.06, 0], [0, -Math.PI / 2, 0]),
      malla(new THREE.BoxGeometry(0.095, 0.004, 0.2), tela, [0, 0.003, 0.1], [0, 0.12, 0]),
    ];
  },
  // Flecha: astil, punta de fierro y plumas.
  flecha(c) {
    const pluma = mat('#e8e2d6', { brillo: 0.2, doble: true }), roja = mat('#b8483a', { brillo: 0.2, doble: true });
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.09, 0, 0), new THREE.Vector3(0.07, 0.035, 0)]);
    tri.computeVertexNormals();
    return [
      malla(new THREE.CylinderGeometry(0.008, 0.008, 0.52, 5), mat(c, { rugosidad: 0.9 }), [0, 0.012, 0], [0, 0, Math.PI / 2]),
      malla(new THREE.ConeGeometry(0.02, 0.06, 4), mat('#9aa0a6', { brillo: 0.15, rugosidad: 0.4, metal: 0.6 }), [0.29, 0.012, 0], [0, 0, -Math.PI / 2]),
      malla(tri, pluma, [-0.26, 0.012, 0], [0, 0, 0]),
      malla(tri, roja, [-0.26, 0.012, 0], [Math.PI * 2 / 3, 0, 0]),
      malla(tri, pluma, [-0.26, 0.012, 0], [-Math.PI * 2 / 3, 0, 0]),
    ];
  },
  // Flecha de madera: pura madera, sin plumas: astil, punta aguzada a cuchillo y una muesca atrás.
  flecha_madera(c) {
    const oscura = mat('#7a5530', { brillo: 0.1, rugosidad: 1 });
    return [
      malla(new THREE.CylinderGeometry(0.009, 0.009, 0.54, 5), mat(c, { rugosidad: 1 }), [0, 0.012, 0], [0, 0, Math.PI / 2]),
      malla(new THREE.ConeGeometry(0.012, 0.08, 5), oscura, [0.31, 0.012, 0], [0, 0, -Math.PI / 2]),
      malla(new THREE.BoxGeometry(0.03, 0.022, 0.006), oscura, [-0.27, 0.012, 0]),   // muesca para la cuerda
      malla(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 5), oscura, [-0.2, 0.012, 0], [0, 0, Math.PI / 2]),   // atado
    ];
  },
  // ---- piso 2, La Caldera ----
  // Madera: un atado de tres ramas secas, una con un muñón.
  madera(c) {
    const m = mat(c, { rugosidad: 1 }), clara = mat('#c9a477', { brillo: 0.12, rugosidad: 1 });
    return [
      malla(tubo([[-0.26, 0.03, -0.04], [-0.05, 0.034, -0.02], [0.14, 0.03, -0.05], [0.27, 0.026, -0.03]], 0.028), m),
      malla(tubo([[-0.24, 0.03, 0.04], [0.0, 0.034, 0.05], [0.25, 0.03, 0.03]], 0.024), m),
      malla(tubo([[-0.2, 0.075, 0.0], [0.02, 0.08, 0.01], [0.22, 0.072, -0.01]], 0.022), m),
      malla(tubo([[0.05, 0.034, -0.02], [0.1, 0.05, -0.12], [0.12, 0.05, -0.17]], 0.011, 5), m),
      malla(new THREE.CircleGeometry(0.024, 7), clara, [0.2502, 0.03, 0.03], [0, Math.PI / 2, 0]),   // corte limpio
      malla(new THREE.CircleGeometry(0.022, 7), clara, [0.2202, 0.072, -0.01], [0, Math.PI / 2, 0]),
    ];
  },
  // Pluma: el cañón y las dos barbas, con la punta oscura.
  pluma(c) {
    const forma = simetrico([[0, 0.24], [0.03, 0.2], [0.05, 0.1], [0.055, -0.02], [0.04, -0.12], [0.012, -0.16], [0, -0.15]]);
    const punta = simetrico([[0, 0.24], [0.03, 0.2], [0.042, 0.15], [0, 0.17]]);
    return [
      malla(plancha(forma, 0.004, 0.008), mat(c, { brillo: 0.3, rugosidad: 0.9, doble: true })),
      malla(plancha(punta, 0.004, 0.008), mat('#5b4a3a', { brillo: 0.15, rugosidad: 0.9, doble: true }), [0, 0.002, 0]),
      malla(tubo([[0, 0.014, 0.25], [0, 0.016, 0.0], [0, 0.012, -0.24]], 0.006, 4), mat('#f8f2e2', { brillo: 0.3 })),
    ];
  },
  // Piel de lobo: más grande que la de rata, gris con el lomo oscuro.
  piel_lobo(c) {
    const forma = simetrico([[0, 0.32], [0.07, 0.28], [0.13, 0.25], [0.25, 0.32], [0.3, 0.25], [0.2, 0.14], [0.21, -0.05],
      [0.31, -0.14], [0.26, -0.22], [0.15, -0.17], [0.06, -0.24], [0.03, -0.44], [0, -0.42]]);
    const lomo = simetrico([[0, 0.24], [0.05, 0.2], [0.07, 0.0], [0.04, -0.2], [0.015, -0.4], [0, -0.38]]);
    return [
      malla(plancha(forma, 0.025, 0.014), mat(c, { rugosidad: 1 })),
      malla(plancha(lomo, 0.006, 0.014), mat('#3f3b38', { brillo: 0.12, rugosidad: 1 }), [0, 0.022, 0]),
    ];
  },
  // Flecha emplumada: astil, punta de madera aguzada y plumas grises de perdiz.
  flecha_pluma(c) {
    const pluma = mat('#f2ede2', { brillo: 0.25, doble: true }), gris = mat('#8a7a68', { brillo: 0.2, doble: true });
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.11, 0, 0), new THREE.Vector3(0.08, 0.042, 0)]);
    tri.computeVertexNormals();
    return [
      malla(new THREE.CylinderGeometry(0.008, 0.008, 0.52, 5), mat('#b08850', { rugosidad: 0.9 }), [0, 0.012, 0], [0, 0, Math.PI / 2]),
      malla(new THREE.ConeGeometry(0.014, 0.07, 5), mat('#8a6238', { brillo: 0.12, rugosidad: 0.9 }), [0.295, 0.012, 0], [0, 0, -Math.PI / 2]),
      malla(tri, pluma, [-0.27, 0.012, 0], [0, 0, 0]),
      malla(tri, gris, [-0.27, 0.012, 0], [Math.PI * 2 / 3, 0, 0]),
      malla(tri, pluma, [-0.27, 0.012, 0], [-Math.PI * 2 / 3, 0, 0]),
    ];
  },
};
// Hueso (lo que sueltan los esqueletos del laberinto): una caña con dos nudos en cada punta, acostada.
FORMAS.hueso = (c) => {
  const m = mat(c, { rugosidad: 0.7, brillo: 0.18 });
  const cana = new THREE.CylinderGeometry(0.028, 0.028, 0.3, 7); cana.rotateZ(Math.PI / 2);
  const nudo = new THREE.SphereGeometry(0.045, 7, 5);
  return [
    malla(cana, m, [0, 0.045, 0]),
    ...[[-0.16, 0.035], [-0.16, -0.035], [0.16, 0.035], [0.16, -0.035]].map(([x, z]) => malla(nudo, m, [x, 0.045, z])),
  ];
};
// Los núcleos: una gema que brilla, medio enterrada y ladeada.
function nucleo(c) {
  const g = new THREE.OctahedronGeometry(0.12); g.scale(1, 1.4, 1);
  const cristal = mat(c, { brillo: 0.85, rugosidad: 0.22 });
  return [
    malla(g, cristal, [0, 0.16, 0], [0.25, 0, 0.2]),
    ...[-1,1].map(s => malla(new THREE.OctahedronGeometry(0.065).scale(1,1.6,1), cristal, [s*0.098,0.09,0.04], [0,0,-s*0.65])),
    malla(new THREE.TorusGeometry(0.134,0.009,5,16), mat('#efbf68'), [0,0.14,0], [1.3,0.26,0]),
  ];
}

// Tamaño en el suelo (las formas de arriba van a escala real; así se leen desde la cámara). Los chicos, más.
const ESCALA = { pocion_vida: 1.75, venda: 1.6, piedra: 1.15 };

// ¿Tiene forma propia? (si no, sale la gema genérica; probar_formas.mjs avisa).
export const tieneForma = (id) => !!(FORMAS[id] || MATERIALES[id]?.nucleo);

export function formaObjeto(id) {
  const c = MATERIALES[id]?.color || '#ffffff';
  const hacer = FORMAS[id] || (MATERIALES[id]?.nucleo ? nucleo : null);
  const g = new THREE.Group();
  if (hacer) hacer(c).forEach((o) => g.add(o));
  else g.add(malla(new THREE.IcosahedronGeometry(0.12), mat(c, { brillo: 0.3 }), [0, 0.11, 0]));
  g.scale.setScalar(ESCALA[id] ?? 1.3);   // la base sigue en y = 0
  return g;
}

// Aro de luz en el suelo, del color del objeto, para encontrarlo en la oscuridad (suave: en la arena se veía blanco).
const aroGeo = mergeGeometries([
  new THREE.RingGeometry(0.32, 0.336, 48).toNonIndexed(),
  ...[0, 1, 2, 3].map(i => new THREE.OctahedronGeometry(0.032)
    .scale(0.7, 1.6, 0.25).translate(0, 0.33, 0.002).rotateZ(i * Math.PI / 2)),
]);
const aroMats = new Map();
export function aroObjeto(id) {
  const c = MATERIALES[id]?.color || '#ffffff';
  if (!aroMats.has(c)) aroMats.set(c, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const aro = new THREE.Mesh(aroGeo, aroMats.get(c));
  aro.rotation.x = -Math.PI / 2; aro.position.y = 0.015;
  return aro;
}
