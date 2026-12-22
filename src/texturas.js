import * as THREE from 'three';
import { azarConSemilla } from './util.js';

// Los mapas se comparten entre superficies. El color base sigue viniendo de cada vértice.
const mapas = new Map();
function textura(tipo) {
  if (mapas.has(tipo)) return mapas.get(tipo);
  const azar = azarConSemilla(3419);
  const lado = 512;
  const datos = new Uint8Array(lado * lado * 4);
  const campo = Float32Array.from({ length: 256 * 256 }, () => azar() - 0.5);
  // Ruido periódico: los extremos de cada baldosa comparten las mismas muestras.
  function ruido(u, v, n) {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
    const a = x - i, b = y - j;
    const p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
    const x0 = i & (n - 1), x1 = (i + 1) & (n - 1);
    const y0 = (j & (n - 1)) * 256, y1 = ((j + 1) & (n - 1)) * 256;
    return (campo[y0+x0]*(1-p) + campo[y0+x1]*p)*(1-q)
      + (campo[y1+x0]*(1-p) + campo[y1+x1]*p)*q;
  }
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const u = x / lado, v = y / lado;
    const base = ruido(u, v, 4), medio = ruido(u, v, 16), fino = ruido(u, v, 64);
    const grano = azar() - 0.5;
    let luz;
    if (tipo === 'arena') {
      const onda = Math.sin(2 * Math.PI * (v * 13 + base * 1.6 + medio * 0.24));
      luz = 222 + 36*base + 24*medio + 20*fino + 45*grano + 9*onda;
      if (azar() < 0.006) luz -= 85;
    } else if (tipo === 'madera') {
      const veta = v + 0.038*base + 0.006*medio;
      luz = 203 + 72*ruido(u/4, veta, 128) + 22*Math.sin(190*Math.PI*veta) + 26*grano;
    } else {
      const estrato = v * 6 + base + 0.31*medio + 0.12*fino;
      const grieta = Math.max(0, 1 - Math.abs(estrato - Math.round(estrato)) * 22);
      luz = 207 + 63*base + 49*medio + 34*fino + 29*grano - 58*grieta;
    }
    const i = (y * lado + x) * 4;
    datos[i] = datos[i+1] = datos[i+2] = Math.min(255, luz);
    datos[i+3] = 255;
  }
  const mapa = new THREE.DataTexture(datos, lado, lado);
  mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
  mapa.generateMipmaps = true;
  mapa.minFilter = THREE.LinearMipmapLinearFilter;
  mapa.magFilter = THREE.LinearFilter;
  mapa.anisotropy = 4;
  mapa.needsUpdate = true;
  mapas.set(tipo, mapa);
  return mapa;
}

export function superficie(geo, tipo, escala, plano = 'xz') {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Proyección oblicua para que la veta continúe al doblar el túnel.
    uv[2*i] = (plano === 'tunel' ? z + 0.7*x : x) / escala;
    uv[2*i+1] = (plano === 'xz' ? z : plano === 'tunel' ? y + 0.32*x : y) / escala;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const map = textura(tipo);
  return { map, bumpMap: map, bumpScale: tipo === 'arena' ? 0.012 : 0.035 };
}

export const vetaMadera = () => textura('madera');
