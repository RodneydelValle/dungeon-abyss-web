// Boca 2D del héroe: dibujos planos que el material de la cara (src/heroe.js) pinta sobre la piel. Son 8 en una sola
// imagen; el gesto cambia con lo que está haciendo (gestoDe). Para retocar una boca, su dibujo está en DIBUJOS.
import * as THREE from 'three';

// Rectángulo de la cara donde se dibuja, en metros del modelo (el mentón está en y = 1,5086; z hacia adelante).
export const MARCO = { x: 0.034, y0: 1.5236, y1: 1.5766, z: 0.082 };
const ANCHO = 256, ALTO = 200, COLUMNAS = 4;
const LINEA = '#4a1712', DENTRO = '#6d1a1c', LENGUA = '#d9605a', DIENTES = '#fff6ea', LABIO = 'rgba(150, 62, 42, 0.55)';

// Cada dibujo va centrado en (0, 0), con x hacia la izquierda del personaje e y hacia abajo; la boca normal mide ~150 de ancho.
const trazo = (c, ancho = 11) => { c.strokeStyle = LINEA; c.lineWidth = ancho; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); };
const curva = (c, p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); };
const labio = (c, y, w = 26) => { curva(c, [-w, y, 0, y + 9, w, y]); c.strokeStyle = LABIO; c.lineWidth = 8; c.lineCap = 'round'; c.stroke(); };
// Boca abierta: contorno cerrado con el fondo, la lengua y los dientes recortados adentro.
function abierta(c, contorno, { dientes = 0, abajo = 0, lengua = null }) {
  c.save(); contorno(); c.fillStyle = DENTRO; c.fill(); c.clip();
  if (lengua) { c.fillStyle = LENGUA; c.beginPath(); c.ellipse(0, lengua[0], lengua[1], lengua[2], 0, 0, 7); c.fill(); }
  c.fillStyle = DIENTES;
  if (dientes) c.fillRect(-120, -100, 240, 100 + dientes);
  if (abajo) c.fillRect(-120, abajo, 240, 100);
  c.restore(); contorno(); trazo(c, 10);
}
const DIBUJOS = {
  tranquila: (c) => { curva(c, [-64, -2, -20, 14, 22, 9, 52, 5, 70, -13]); trazo(c, 12); labio(c, 34); },
  sonrisa: (c) => abierta(c, () => { c.beginPath(); c.moveTo(-74, -22); c.quadraticCurveTo(0, 4, 74, -22); c.quadraticCurveTo(58, 52, 0, 54); c.quadraticCurveTo(-58, 52, -74, -22); c.closePath(); }, { dientes: 10, lengua: [52, 40, 22] }),
  grito: (c) => abierta(c, () => { c.beginPath(); c.moveTo(-60, -44); c.quadraticCurveTo(0, -60, 60, -44); c.quadraticCurveTo(78, 20, 46, 60); c.quadraticCurveTo(0, 76, -46, 60); c.quadraticCurveTo(-78, 20, -60, -44); c.closePath(); }, { dientes: -26, abajo: 58, lengua: [54, 38, 30] }),
  apretada: (c) => {
    const caja = () => { c.beginPath(); c.moveTo(-68, -22); c.quadraticCurveTo(0, -34, 68, -22); c.quadraticCurveTo(78, 4, 66, 28); c.quadraticCurveTo(0, 38, -66, 28); c.quadraticCurveTo(-78, 4, -68, -22); c.closePath(); };
    caja(); c.fillStyle = DIENTES; c.fill(); c.save(); caja(); c.clip();
    c.beginPath(); c.moveTo(-90, 3); c.lineTo(90, 3); for (const x of [-42, -14, 14, 42]) { c.moveTo(x, -40); c.lineTo(x, 44); } trazo(c, 5);
    c.restore(); caja(); trazo(c, 10);
  },
  asombro: (c) => abierta(c, () => { c.beginPath(); c.ellipse(0, 4, 27, 36, 0, 0, 7); }, { lengua: [38, 22, 14] }),
  esfuerzo: (c) => { curva(c, [-56, 12, -30, -10, 0, 2, 30, 14, 58, -4]); trazo(c, 13); labio(c, 34, 20); },
  desmayo: (c) => { curva(c, [-50, 8, -34, -12, -16, 4, 0, 18, 16, 4, 34, -12, 50, 8]); trazo(c, 12); },
  hablar: (c) => abierta(c, () => { c.beginPath(); c.moveTo(-48, -14); c.quadraticCurveTo(0, -24, 48, -14); c.quadraticCurveTo(40, 32, 0, 34); c.quadraticCurveTo(-40, 32, -48, -14); c.closePath(); }, { dientes: -4, lengua: [34, 26, 14] }),
};
export const GESTOS = Object.keys(DIBUJOS);

let imagen = null;
export function imagenBocas() {
  if (imagen) return imagen;
  const l = document.createElement('canvas'); l.width = ANCHO * COLUMNAS; l.height = ALTO * 2;
  const c = l.getContext('2d');
  c.fillStyle = 'rgba(74, 23, 18, 0.004)'; c.fillRect(0, 0, l.width, l.height);   // el borde se funde hacia el color de la línea, no hacia negro
  GESTOS.forEach((g, i) => { c.save(); c.translate((i % COLUMNAS + 0.5) * ANCHO, (Math.floor(i / COLUMNAS) + 0.5) * ALTO); DIBUJOS[g](c); c.restore(); });
  imagen = new THREE.CanvasTexture(l); imagen.colorSpace = THREE.SRGBColorSpace; imagen.anisotropy = 8; imagen.premultiplyAlpha = false;
  return imagen;
}

// Qué boca pone según la animación en curso y los segundos que lleva.
export function gestoDe(anim, t) {
  if (/^Death/.test(anim)) return t < 0.5 ? 'apretada' : 'desmayo';
  if (/^Hit/.test(anim)) return 'apretada';
  if (/Attack|Throw|Shoot|Spell/.test(anim)) return t < 0.55 ? 'grito' : 'tranquila';
  if (/^Block/.test(anim)) return 'apretada';
  if (/^Dodge/.test(anim)) return 'esfuerzo';
  if (/^Jump/.test(anim)) return t < 0.25 ? 'grito' : 'asombro';
  if (/^PickUp/.test(anim)) return 'sonrisa';
  if (/^Running/.test(anim)) return 'hablar';
  return 'tranquila';
}

// Para el material: pinta la boca donde la posición de reposo (vReposo) cae dentro del marco. La línea que traía el
// modelo queda bajo piel del mismo color.
const f = (x) => x.toFixed(4);
export const BOCA_UNIFORMES = 'uniform sampler2D bocas;\nuniform float boca;\nvarying vec3 vReposo;\n';
export const BOCA_PINTAR = `
  if (vReposo.z > ${f(MARCO.z)} && abs(vReposo.x) < ${f(MARCO.x)} && vReposo.y > ${f(MARCO.y0)} && vReposo.y < ${f(MARCO.y1)}) {
    vec2 q = vec2(vReposo.x / ${f(MARCO.x * 2)} + 0.5, (vReposo.y - ${f(MARCO.y0)}) / ${f(MARCO.y1 - MARCO.y0)});
    if (esTinta > 0.5) diffuseColor.rgb = colorPiel * 0.8;
    vec4 b = texture2D(bocas, vec2((mod(boca, ${COLUMNAS}.0) + q.x) / ${COLUMNAS}.0, (1.0 - floor(boca / ${COLUMNAS}.0) + q.y) / 2.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, b.rgb, b.a);
  }`;
