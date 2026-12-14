// Fuego hecho en código: llamas que se mecen, luz que parpadea y chispas. Lo usan la fogata y las antorchas.
import * as THREE from 'three';

let texturaChispa = null;
export function chispaRedonda() {
  if (texturaChispa) return texturaChispa;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,200,120,0.6)'); gr.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  texturaChispa = new THREE.CanvasTexture(c);
  return texturaChispa;
}

// tam 1 = fogata; 0,35 aprox. = antorcha. luz = intensidad base (0 = sin luz).
export function crearFuego(padre, x, y, z, { tam = 1, luz = 28, alcance = 16, chispas = 24 } = {}) {
  const fuego = new THREE.Group();
  fuego.position.set(x, y, z);
  const llamas = [];
  for (let k = 0; k < 5; k++) {
    const m = new THREE.Mesh(
      new THREE.ConeGeometry((0.2 - k * 0.025) * tam, (0.85 - k * 0.1) * tam, 5),
      new THREE.MeshBasicMaterial({ color: [0xff5a14, 0xff9a2a, 0xffc840, 0xff7a20, 0xffe08a][k], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const ang = k * 2.4;
    m.position.set(Math.cos(ang) * 0.12 * tam * (k ? 1 : 0), 0.35 * tam, Math.sin(ang) * 0.12 * tam * (k ? 1 : 0));
    fuego.add(m); llamas.push(m);
  }
  let luzFuego = null;
  if (luz > 0) {
    luzFuego = new THREE.PointLight(0xff8a3a, luz, alcance, 1.5);
    luzFuego.position.set(0, 1.0 * tam, 0);
    fuego.add(luzFuego);
  }
  const nCh = chispas, chPos = new Float32Array(nCh * 3), chVida = new Float32Array(nCh);
  for (let q = 0; q < nCh; q++) chVida[q] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(chPos, 3));
  if (nCh) fuego.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb050, size: 0.09 * Math.max(0.6, tam), map: chispaRedonda(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  padre.add(fuego);
  const fase = Math.random() * 10;
  function animar(t, dt) {
    t += fase;
    llamas.forEach((m, k) => {
      m.scale.set(1 + Math.sin(t * 13 + k) * 0.1, 0.75 + Math.sin(t * 9 + k * 1.7) * 0.25 + Math.sin(t * 23 + k) * 0.08, 1);
      m.rotation.y = t * (1 + k * 0.3);
    });
    if (luzFuego) luzFuego.intensity = luz * (0.93 + Math.sin(t * 11) * 0.14 + Math.sin(t * 27) * 0.09);
    for (let q = 0; q < nCh; q++) {
      chVida[q] += dt * (0.5 + (q % 5) * 0.12);
      if (chVida[q] > 1) chVida[q] = 0;
      const v = chVida[q];
      chPos[q * 3] = Math.sin(q * 7.1 + v * 3) * 0.25 * tam * (0.3 + v);
      chPos[q * 3 + 1] = 0.3 * tam + v * 2.2 * tam;
      chPos[q * 3 + 2] = Math.cos(q * 5.3 + v * 2) * 0.25 * tam * (0.3 + v);
    }
    if (nCh) geo.attributes.position.needsUpdate = true;
  }
  return { grupo: fuego, animar, luz: luzFuego };
}
