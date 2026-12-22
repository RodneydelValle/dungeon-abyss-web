import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarConSemilla } from './util.js';

// Una textura periódica para roca, vegetación y agua. R: relieve, G: juntas, B: grano.
export function texturaMineral(semilla) {
  const azar = azarConSemilla(semilla), n = 512, bytes = new Uint8Array(n * n * 4);
  const capas = [4, 8, 16, 32, 64, 128, 256].map(l => {
    const tabla = Float32Array.from({ length: l * l }, azar);
    const valor = (x, y) => tabla[(y & (l - 1)) * l + (x & (l - 1))];
    return (u, v) => {
      const x = Math.floor(u *= l), y = Math.floor(v *= l);
      let a = u - x, b = v - y;
      a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
      return (1-b) * ((1-a)*valor(x,y) + a*valor(x+1,y)) + b * ((1-a)*valor(x,y+1) + a*valor(x+1,y+1));
    };
  });
  const centros = Array.from({ length: 64 }, () => [azar(), azar()]);
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n, v = Math.floor(i / n) / n;
    let r = 0, peso = .4;
    for (const ruido of capas) { r += peso * (ruido(u,v) - .5); peso *= .66; }
    const x = u*8 + r*.9, y = v*8 + capas[1](v,u)*.35 + r*.25;
    let a = 9, b = 9;
    for (let j = Math.floor(y)-1; j <= Math.floor(y)+1; j++) {
      for (let k = Math.floor(x)-1; k <= Math.floor(x)+1; k++) {
        const c = centros[(j & 7)*8 + (k & 7)];
        const d = (k+c[0]-x)**2 + (j+c[1]-y)**2;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
    }
    bytes[4*i] = THREE.MathUtils.clamp(128 + 310*r, 0, 255);
    bytes[4*i+1] = Math.min(255, (Math.sqrt(b)-Math.sqrt(a))*380);
    bytes[4*i+2] = 255*azar();
    bytes[4*i+3] = 255;
  }
  const t = new THREE.DataTexture(bytes,n,n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function mineral(tex, reloj, color = 0xffffff, vertexColors = true) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors, roughness: .91 });
  m.onBeforeCompile = sh => {
    sh.uniforms.rocaTex = { value: tex };
    sh.uniforms.reloj = reloj;
    const vars = 'varying vec3 sitio, eje;\n';
    sh.vertexShader = vars + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      sitio = position;
      eje = normal;
      #ifdef USE_INSTANCING
        sitio = (instanceMatrix * vec4(position,1.)).xyz;
        eje = transpose(inverse(mat3(instanceMatrix))) * normal;
      #endif
    `);
    sh.fragmentShader = vars + `
      uniform sampler2D rocaTex;
      uniform float reloj;
      vec3 mineralEn(vec3 p, vec3 w) {
        return texture2D(rocaTex,p.zy).rgb*w.x + texture2D(rocaTex,p.xz).rgb*w.y + texture2D(rocaTex,p.xy).rgb*w.z;
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 w = pow(abs(normalize(eje)),vec3(4.));
      w /= dot(w,vec3(1.));
      vec3 veta = mineralEn(sitio*.042,w);
      vec3 piedra = mineralEn(sitio*.18 + .085*veta.r,w);
      vec3 grano = mineralEn(sitio*1.27,w);
      float talud = 1.-w.y;
      float hierba = smoothstep(.005,.065,diffuseColor.g-diffuseColor.r);
      float junta = (1.-smoothstep(.012,.095,piedra.g))*(1.-hierba)*smoothstep(.14,.62,veta.r)*(.25+.75*veta.r);
      float capa = sin(sitio.y*2.7+veta.r*13.+sitio.x*.16+piedra.r*1.5)*talud;
      float relieve = .038*piedra.r + .009*grano.r - .014*junta + .005*capa;
      diffuseColor.rgb *= max(.26, 1.+.72*(veta.r-.5)+.64*(piedra.r-.5)+.53*(grano.r-.5)+.24*(piedra.b-.5)-.58*junta+.055*capa);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.64,.82,.49),smoothstep(.62,.81,veta.r+.2*(grano.r-.5))*talud);
      diffuseColor.rgb *= .82+.32*texture2D(rocaTex,sitio.xz*.005+reloj*vec2(.0015,.0007)).r;
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 rx = cross(dy,normal), ry = cross(normal,dx);
      float det = dot(dx,rx);
      normal = normalize(max(abs(det),1.e-9)*normal-sign(det)*(rx*dFdx(relieve)+ry*dFdy(relieve)));
    `);
  };
  return m;
}

// Cantos erosionados, con base enterrada y líquenes en las caras superiores.
export function canto(musgo, detalle = 3) {
  const base = new THREE.IcosahedronGeometry(1, detalle);
  base.deleteAttribute('normal'); base.deleteAttribute('uv');
  const geo = mergeVertices(base), p = geo.attributes.position, colores = [];
  const c = new THREE.Color(), liquen = new THREE.Color(0x738747);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ruido = Math.sin(5*x+3*z)*Math.cos(4*y-z) + .42*Math.sin(9*z-7*y);
    const r = 1 + .09*ruido;
    p.setXYZ(i, x*r*.85+y*.09, .48+.53*Math.tanh(y*1.55)+.055*ruido, z*r*.69);
    c.set(musgo ? 0x67655a : 0x504c4c);
    if (musgo) c.lerp(liquen, THREE.MathUtils.smoothstep(y+.26*ruido,.14,.65));
    c.multiplyScalar(.76+.33*y+.1*ruido);
    colores.push(c.r,c.g,c.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colores,3));
  geo.computeVertexNormals();
  return geo;
}

export function agua(tex, reloj, colores) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: .9 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { rocaTex: { value:tex }, reloj, honda:{value:colores.aguaHonda}, cieloAgua:{value:colores.horizonte} });
    const vars = 'varying vec3 mundo; varying float fondo; uniform float reloj;\n';
    sh.vertexShader = vars + 'attribute float profundidad;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mundo = (modelMatrix*vec4(position,1.)).xyz;
      fondo = profundidad;
      transformed.z += .024*sin(mundo.x*1.8+reloj*1.9)+.018*cos(mundo.z*2.4-reloj*1.5);
    `);
    sh.fragmentShader = vars + 'uniform sampler2D rocaTex; uniform vec3 honda, cieloAgua;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = mundo.xz;
      vec2 n = vec2(texture2D(rocaTex,p*vec2(.13,.35)+reloj*.031).r,
                    texture2D(rocaTex,p.yx*vec2(.21,.11)-reloj*.019).r)-.5;
      vec3 vista = normalize(cameraPosition-mundo);
      vec3 N = normalize(vec3(n.x*.52,1.,n.y*.64));
      float brillo = pow(1.-clamp(dot(vista,N),0.,1.),4.);
      float ola = fondo+.22*n.x+.06*sin(12.*fondo-2.*reloj+n.y*5.);
      vec3 aguaBase = mix(vec3(.067,.47,.37),honda,smoothstep(.0,2.4,ola));
      diffuseColor.rgb = mix(aguaBase,cieloAgua,.025+brillo*.31)+.085*n.y;
      diffuseColor.rgb += vec3(1.,.96,.75)*pow(max(0.,dot(reflect(-vista,N),normalize(vec3(.46,.69,.55)))),170.);
      diffuseColor.rgb += (1.-smoothstep(.01,.08,abs(ola-.085)))*.36;
      diffuseColor.a = .48+.46*smoothstep(.0,.85,fondo);
    `);
  };
  return m;
}

export function espumaMovil(m, tex, reloj, caida) {
  m.customProgramCacheKey = () => 'espuma'+caida;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms,{ rocaTex:{value:tex}, reloj });
    sh.vertexShader = 'varying vec2 coord;\n'+sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      coord = uv;
    `);
    sh.fragmentShader = 'varying vec2 coord; uniform sampler2D rocaTex; uniform float reloj;\n'+sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 q = coord-.5;
      float flujo = texture2D(rocaTex,coord*vec2(1.8,2.3)+vec2(0.,reloj*.67)).r;
      ${caida ? `
        diffuseColor.a *= (1.-smoothstep(.28,.52,abs(q.x)+.31*(flujo-.5)))*(.41+.83*flujo);
        diffuseColor.rgb *= vec3(.66,.86,.96)+.34*flujo;
      ` : `
        float r = length(q)*2.+.16*(flujo-.5);
        diffuseColor.a *= (1.-smoothstep(.38,1.,r))*(.75+.5*sin(29.*r-reloj*4.)+flujo);
      `}
    `);
  };
}
