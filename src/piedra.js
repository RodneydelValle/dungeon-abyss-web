// Piedra del piso 3 «El Laberinto» (bloques gris azulados y losas), pintada en código. La usan el laberinto
// (src/laberinto.js) y su entrada en La Caldera (src/volcan.js), para que la puerta se vea como lo de adentro.
// Las geometrías llevan UV en METROS: cada textura se repite cada METROS_TEXTURA (bloques) o METROS_LOSA (losas).
import * as THREE from 'three';
import { azarConSemilla } from './util.js';

export const METROS_TEXTURA = 2.4;   // la textura de bloques cubre 2,4 × 2,4 m: 4 bloques de 0,6 m por 6 hileras de 0,4 m
export const METROS_LOSA = 3.2;
export const COLORES_PIEDRA = {
  piedra: '#5d6a7e', clara: '#74829a', junta: '#191d25',   // muros y bóvedas
  losa: '#6b6760', losaJunta: '#24221f',                     // suelo
  hierro: '#2b2a2c', madera: '#5a3d24',                      // soportes de antorcha, puertas
};

const cache = new Map();
const PX = 512;

// Dibuja un rectángulo que da la vuelta por el borde (la textura se repite sin costura).
function rectEnvuelto(g, x, y, w, h) {
  for (const dx of [0, -PX]) for (const dy of [0, -PX]) if (x + dx < PX && x + dx + w > 0 && y + dy < PX && y + dy + h > 0) g.fillRect(x + dx, y + dy, w, h);
}
function tono(hex, k, azar) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h + (azar() - 0.5) * 0.02, hsl.s * (0.8 + azar() * 0.4), Math.min(1, Math.max(0, hsl.l * k)));
  return `#${c.getHexString()}`;
}
function moteado(g, n, azar, claro = 0.06) {
  for (let k = 0; k < n; k++) {
    g.fillStyle = azar() < 0.5 ? `rgba(0,0,0,${azar() * claro * 1.4})` : `rgba(255,255,255,${azar() * claro})`;
    const s = 1 + azar() * 3;
    g.fillRect(azar() * PX, azar() * PX, s, s);
  }
}

// Bloques (aparejo de soga): color y relieve (bumpMap, gris: la junta es lo hondo).
function lienzoBloques(base, junta, semilla) {
  const azar = azarConSemilla(semilla);
  const col = document.createElement('canvas'), rel = document.createElement('canvas');
  col.width = col.height = rel.width = rel.height = PX;
  const g = col.getContext('2d'), r = rel.getContext('2d');
  g.fillStyle = junta; g.fillRect(0, 0, PX, PX);
  r.fillStyle = '#000'; r.fillRect(0, 0, PX, PX);
  const filas = 6, cols = 4, alto = PX / filas, ancho = PX / cols, J = 5;
  for (let f = 0; f < filas; f++) {
    const corre = (f % 2) * ancho / 2 + (azar() - 0.5) * 10;
    for (let c = 0; c < cols; c++) {
      const x = c * ancho + corre + J / 2, y = f * alto + J / 2, w = ancho - J + (azar() - 0.5) * 4, h = alto - J;
      g.fillStyle = tono(base, 0.82 + azar() * 0.34, azar); rectEnvuelto(g, x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.07)'; rectEnvuelto(g, x, y, w, 3);            // canto de arriba, gastado
      g.fillStyle = 'rgba(0,0,0,0.16)'; rectEnvuelto(g, x, y + h - 4, w, 4);           // canto de abajo, en sombra
      const v = 150 + Math.floor(azar() * 60);
      r.fillStyle = `rgb(${v},${v},${v})`; rectEnvuelto(r, x + 2, y + 2, w - 4, h - 4);
      r.fillStyle = 'rgb(110,110,110)'; rectEnvuelto(r, x, y, w, 2); rectEnvuelto(r, x, y + h - 2, w, 2);
    }
  }
  moteado(g, 2600, azar);
  // Grietas finas y manchas de humedad.
  for (let k = 0; k < 9; k++) {
    g.strokeStyle = 'rgba(10,12,16,0.45)'; g.lineWidth = 1 + azar();
    g.beginPath(); let x = azar() * PX, y = azar() * PX; g.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (azar() - 0.5) * 30; y += 6 + azar() * 14; g.lineTo(x, y); }
    g.stroke();
  }
  for (let k = 0; k < 5; k++) {
    const x = azar() * PX, y = azar() * PX, rr = 30 + azar() * 60, gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(20,40,38,0.22)'); gr.addColorStop(1, 'rgba(20,40,38,0)');
    g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  return [col, rel];
}

// Losas irregulares por hileras.
function lienzoLosas(base, junta, semilla) {
  const azar = azarConSemilla(semilla);
  const col = document.createElement('canvas'), rel = document.createElement('canvas');
  col.width = col.height = rel.width = rel.height = PX;
  const g = col.getContext('2d'), r = rel.getContext('2d');
  g.fillStyle = junta; g.fillRect(0, 0, PX, PX);
  r.fillStyle = '#000'; r.fillRect(0, 0, PX, PX);
  const altos = [118, 86, 104, 92, 112]; const J = 6;   // suman 512
  let y = 0;
  for (const h of altos) {
    let x = azar() * 80, hecho = 0;
    while (hecho < PX) {
      const w = Math.min(PX - hecho, 90 + Math.floor(azar() * 80));
      g.fillStyle = tono(base, 0.8 + azar() * 0.36, azar); rectEnvuelto(g, x + J / 2, y + J / 2, w - J, h - J);
      g.fillStyle = 'rgba(255,255,255,0.05)'; rectEnvuelto(g, x + J / 2, y + J / 2, w - J, 3);
      const v = 150 + Math.floor(azar() * 70);
      r.fillStyle = `rgb(${v},${v},${v})`; rectEnvuelto(r, x + J / 2 + 2, y + J / 2 + 2, w - J - 4, h - J - 4);
      x = (x + w) % PX; hecho += w;
    }
    y += h;
  }
  moteado(g, 3200, azar, 0.05);
  for (let k = 0; k < 6; k++) {
    g.strokeStyle = 'rgba(8,8,8,0.5)'; g.lineWidth = 1.2;
    g.beginPath(); let x = azar() * PX, yy = azar() * PX; g.moveTo(x, yy);
    for (let s = 0; s < 4; s++) { x += 8 + azar() * 22; yy += (azar() - 0.5) * 24; g.lineTo(x, yy); }
    g.stroke();
  }
  return [col, rel];
}

function texturas(tipo, base, junta, semilla, metros) {
  const clave = `${tipo}|${base}|${junta}|${semilla}`;
  if (cache.has(clave)) return cache.get(clave);
  const [col, rel] = (tipo === 'losa' ? lienzoLosas : lienzoBloques)(base, junta, semilla);
  const hacer = (lz, srgb) => {
    const t = new THREE.CanvasTexture(lz);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / metros, 1 / metros);
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const par = { map: hacer(col, true), bump: hacer(rel, false) };
  cache.set(clave, par);
  return par;
}

// clara: los arcos y las columnas, un poco más claros que los muros.
// brillo: luz propia de la piedra, teñida por su misma textura (0 = nada). Sirve donde solo alumbra el fuego: la cara
// que da la espalda a todas las llamas (el respaldo de un arco visto desde atrás) se lee como piedra en sombra y no
// como un hueco negro. Se fija al crear el material: no recompila en juego.
export function materialBloques({ clara = false, colores = COLORES_PIEDRA, semilla = 31, brillo = 0 } = {}) {
  const t = texturas('bloque', clara ? colores.clara : colores.piedra, colores.junta, semilla + (clara ? 1 : 0), METROS_TEXTURA);
  const m = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.2, roughness: 0.93, metalness: 0 });
  if (brillo > 0) { m.emissiveMap = t.map; m.emissive.setScalar(brillo); }
  return m;
}
export function materialLosas({ colores = COLORES_PIEDRA, semilla = 37 } = {}) {
  const t = texturas('losa', colores.losa, colores.losaJunta, semilla, METROS_LOSA);
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.6, roughness: 0.9, metalness: 0 });
}

// Perfil de los arcos y bóvedas: t de −1 a 1 de lado a lado; a la altura del arranque en los lados y de la clave al medio.
export const alturaArco = (t, arranque, clave) => arranque + (clave - arranque) * Math.sqrt(Math.max(0, 1 - t * t));

// Un arco de piedra de luz `luz` m pegado bajo la bóveda del mismo perfil: el borde de afuera sigue la bóveda y las
// paredes; adentro baja `grueso` m en la clave y sus patas (pilastras) salen `pata` m de cada pared hasta el suelo.
// `fondo` m de espesor (en z). Centrado en x = 0, z = 0. UV en metros.
export function geometriaArco(luz, arranque, clave, { grueso = 0.3, fondo = 0.36, pata = 0.18, seg = 16 } = {}) {
  const sh = new THREE.Shape();
  const m = luz / 2, mi = m - pata;
  sh.moveTo(-m, 0);
  sh.lineTo(-m, arranque);
  for (let k = 1; k < seg; k++) { const t = -1 + (2 * k) / seg; sh.lineTo(t * m, alturaArco(t, arranque, clave)); }
  sh.lineTo(m, arranque);
  sh.lineTo(m, 0);
  sh.lineTo(mi, 0);
  sh.lineTo(mi, arranque);
  for (let k = seg - 1; k > 0; k--) { const t = -1 + (2 * k) / seg; sh.lineTo(t * mi, alturaArco(t, arranque, clave - grueso)); }
  sh.lineTo(-mi, arranque);
  sh.lineTo(-mi, 0);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: fondo, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -fondo / 2);
  return geo;
}
