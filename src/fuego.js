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

// La llama siempre sube en vertical, incluso si la mano se inclina al caminar.
const plano = new THREE.PlaneGeometry(1, 1);
export function llamaViva(tam) {
  const material = new THREE.ShaderMaterial({
    uniforms: { reloj: { value: 0 }, tam: { value: tam } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform float tam;
      varying vec2 p;
      void main(){
        p = vec2(position.x * 1.9, position.y * 2.15 + 0.87);
        vec4 v = modelViewMatrix * vec4(0.,0.,0.,1.);
        v.xyz += mat3(viewMatrix) * vec3(0.,p.y*tam,0.);
        v.x += p.x*tam;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float reloj;
      float hash(vec2 v) {
        vec3 q = fract(v.xyx * vec3(.1031,.1030,.0973));
        q += dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float ruido(vec2 v) {
        vec2 i=floor(v), f=fract(v);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float t=reloj, h=max(p.y,0.);
        vec2 v=vec2(p.x*5.,p.y*3.-t*3.6);
        float x=p.x+h*(.16*sin(5.*h-t*3.)+.19*(ruido(v*.65)-.5));
        v.x=x*5.;
        float n=.58*ruido(v)+.28*ruido(v*2.4)+.14*ruido(v*5.);
        float calor=1.05-length(vec2(x*2.3,h*.91))+(n-.53)*(.91+h*.55);
        float alfa=smoothstep(.02,.19,calor)*smoothstep(-.09,.07,p.y)*(1.-smoothstep(1.05,1.58,h));
        vec3 color=mix(vec3(1.,.045,.002),vec3(1.,.46,.016),smoothstep(.1,.5,calor));
        color=mix(color,vec3(1.,.96,.54),smoothstep(.45,.93,calor));
        float halo=.34*exp(-5.*length(vec2(p.x,p.y*.68-.27)));
        float humo=smoothstep(.62,1.15,h)*(1.-smoothstep(1.15,1.9,h))
          * (1.-smoothstep(.1,.6,abs(x)))*smoothstep(.38,.75,n)*.23;
        gl_FragColor=vec4(mix(color,vec3(.19,.16,.15),humo/(humo+alfa+halo+.001)),max(alfa,halo+humo));
        #include <colorspace_fragment>
      }`,
  });
  const llama = new THREE.Mesh(plano, material);
  llama.frustumCulled = false;
  return llama;
}

// tam 1 = fogata; 0,35 aprox. = antorcha. luz = intensidad base (0 = sin luz).
export function crearFuego(padre, x, y, z, { tam = 1, luz = 28, alcance = 16, chispas = 24 } = {}) {
  const fuego = new THREE.Group();
  fuego.position.set(x, y, z);
  const llama = llamaViva(tam);
  fuego.add(llama);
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
  const brillo = new THREE.BufferAttribute(new Float32Array(nCh * 3), 3);
  geo.setAttribute('color', brillo);
  if (nCh) fuego.add(new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 0.066 * Math.max(0.6, tam), map: chispaRedonda(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  padre.add(fuego);
  const fase = Math.random() * 10;
  function animar(t, dt) {
    t += fase;
    llama.material.uniforms.reloj.value = t;
    if (luzFuego) luzFuego.intensity = luz * (0.93 + Math.sin(t * 11) * 0.14 + Math.sin(t * 27) * 0.09);
    for (let q = 0; q < nCh; q++) {
      chVida[q] += dt * (0.5 + (q % 5) * 0.12);
      if (chVida[q] > 1) chVida[q] = 0;
      const v = chVida[q];
      const k = (1 - v) ** 2;
      brillo.setXYZ(q, 2*k, 0.85*k, 0.12*k);
      chPos[q * 3] = (Math.sin(q * 7.1 + v * 6) * 0.25 * (0.3 + v) + v*v*0.35) * tam;
      chPos[q * 3 + 1] = 0.3 * tam + v * 2.2 * tam;
      chPos[q * 3 + 2] = Math.cos(q * 5.3 + v * 2) * 0.25 * tam * (0.3 + v);
    }
    if (nCh) geo.attributes.position.needsUpdate = brillo.needsUpdate = true;
  }
  return { grupo: fuego, animar, luz: luzFuego };
}
