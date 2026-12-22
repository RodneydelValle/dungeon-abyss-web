import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarConSemilla } from './util.js';

// Una sola malla por conjunto rígido, incluidos herrajes y adornos.
function taller() {
  const piezas = [];
  function pieza(geo, tono, x=0, y=0, z=0, giro=0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.rotateY(giro).translate(x,y,z);
    const c = new T.Color(tono), colores = new Float32Array(g.attributes.position.count*3);
    for (let i=0; i<colores.length; i+=3) c.toArray(colores,i);
    g.setAttribute('color', new T.BufferAttribute(colores,3));
    piezas.push(g);
  }
  const caja = (w,h,d,...args) => pieza(new T.BoxGeometry(w,h,d),...args);
  function cara(vertices,tono,giro=0) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    pieza(g,tono,0,0,0,giro);
  }
  function unir() {
    return new T.Mesh(mergeGeometries(piezas),new T.MeshStandardMaterial({
      vertexColors:true, flatShading:true, side:T.DoubleSide, roughness:0.8
    }));
  }
  return { pieza,caja,cara,unir };
}

export function palmera(grupo,x,z,escala,giro,animables) {
  const tronco=taller(), copa=taller(), azar=azarConSemilla(Math.abs(x*157));
  const raiz=new T.Group();
  const eje=t=>0.65*t*t+0.2*Math.sin(t*Math.PI);
  for(let i=0;i<22;i++){
    const t=i/22, r=0.18-0.082*t+0.08*Math.exp(-t*14);
    const g=new T.CylinderGeometry(r*0.93,r*1.06,0.21,9);
    g.rotateZ(-Math.atan((eje(t+1/22)-eje(t))/0.18));
    tronco.pieza(g,new T.Color(0x996338).multiplyScalar(0.77+azar()*0.45),eje(t),0.08+i*0.18,0);
  }
  for(let i=0;i<17;i++){
    const fase=i*2.4, largo=1.6+azar()*0.85, subida=0.55+azar()*0.55;
    const caida=i<10?0.7+azar()*0.7:-0.35-azar()*0.65;
    const tono=[0x378249,0x499843,0x236d44,0x629b38,0x227956][i%5];
    const punto=t=>[0,4*subida*t*(1-t)-caida*t,largo*t];
    for(let j=0;j<13;j++){
      const t=j/13, a=punto(t), b=punto((j+1)/13);
      const ancho=0.34*Math.pow(Math.sin(Math.PI*(t+0.035)),0.65);
      for(const s of [-1,1]){
        const extremo=[s*ancho,a[1]-ancho*0.66,a[2]+ancho*0.83];
        const fin=[s*ancho*0.96,b[1]-ancho*0.72,b[2]+ancho*0.76-azar()*0.07];
        copa.cara([...a,...b,...extremo,...extremo,...b,...fin],new T.Color(tono).multiplyScalar(s>0?1.16:0.85),fase);
      }
    }
  }
  for(let j=0;j<5;j++) copa.pieza(new T.DodecahedronGeometry(0.145),0x744023,0.18*Math.cos(j*1.25),-0.16-azar()*0.18,0.18*Math.sin(j*1.25));
  const hojas=copa.unir();
  hojas.position.set(eje(1),3.92,0);
  raiz.add(tronco.unir(),hojas);
  raiz.position.set(x,-0.04,z);
  raiz.rotation.y=giro;
  raiz.scale.setScalar(escala);
  grupo.add(raiz);
  animables.push(t=>{
    hojas.rotation.z=0.042*Math.sin(t*1.35+x)+0.014*Math.sin(t*2.4+z);
    hojas.rotation.x=0.03*Math.cos(t*1.1+z);
  });
}

export function cubierta(ancho,fondo,alto,tono) {
  const b=taller(), oro=0xf0bc62;
  const w=(ancho+0.5)/9, d=fondo/2+0.26;
  for(let i=0;i<9;i++){
    const x=(i-4.5)*w, color=i%2?0xffe4ad:tono;
    for(let j=0;j<8;j++){
      const fila=k=>[alto+0.3*(1-k/8)+0.33*Math.sin(k*Math.PI/8),d*(k/4-1)];
      const a=fila(j), c=fila(j+1);
      b.cara([x,...a,x+w,...a,x,...c,x,...c,x+w,...a,x+w,...c],color);
    }
    b.cara([x,alto,d,x+w,alto,d,x+w,alto-0.16,d,x,alto,d,x+w,alto-0.16,d,x,alto-0.16,d,
      x,alto-0.16,d,x+w,alto-0.16,d,x+w/2,alto-0.32,d],color);
    b.pieza(new T.OctahedronGeometry(0.045),oro,x+w/2,alto-0.32,d);
  }
  b.caja(ancho+0.68,0.08,0.09,0x633a20,0,alto,d);
  for(const s of [-1,1]){
    const x=s*ancho/2;
    b.caja(0.14,0.18,0.14,oro,x,alto-0.22,fondo/2);
    b.pieza(new T.CylinderGeometry(0.09,0.09,0.35,8),0x55331d,x,alto+0.08,fondo/2);
    b.pieza(new T.OctahedronGeometry(0.12),oro,x,alto+0.3,fondo/2);
    const u=x*0.76;
    b.caja(0.025,0.4,0.025,0x503323,u,alto-0.2,d-0.09);
    b.pieza(new T.CylinderGeometry(0.09,0.115,0.23,6),0xffb33b,u,alto-0.5,d-0.09);
    for(const h of [-0.63,-0.37]) b.pieza(new T.CylinderGeometry(0.09,0.135,0.06,6),0x503323,u,alto+h,d-0.09);
  }
  return b.unir();
}

let modelo;
export function cofre() {
  if (modelo) return modelo.clone();
  const base=taller(), tapa=taller(), metal=0x35424b, oro=0xe4a547;
  const tabla=[0x91482a,0xb06131,0x854128];
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      base.caja(0.84,0.105,0.045,tabla[j],0,0.08+j*0.109,s*0.21);
      base.caja(0.045,0.105,0.4,tabla[j],s*0.397,0.08+j*0.109,0);
    }
    for(const y of [0.035,0.335]){
      base.caja(0.87,0.055,0.035,metal,0,y,s*0.235);
      base.caja(0.035,0.055,0.47,metal,s*0.418,y,0);
    }
    for(const x of [-0.32,0.32]){
      base.caja(0.085,0.36,0.035,metal,x,0.18,s*0.25);
      for(const y of [0.05,0.18,0.31]) base.pieza(new T.IcosahedronGeometry(0.019),oro,x,y,s*0.269);
    }
    base.pieza(new T.TorusGeometry(0.073,0.013,5,10).rotateY(Math.PI/2),oro,s*0.445,0.18,0);
    tapa.pieza(new T.CircleGeometry(0.236,16,0,Math.PI).rotateY(Math.PI/2),tabla[0],s*0.416,0,0.23);
  }
  base.caja(0.8,0.045,0.42,0x41251d,0,0.035,0);
  for(let j=0;j<10;j++){
    const a=(j+0.5)*Math.PI/10;
    for(const x of [0,-0.32,0.32]){
      const r=x?0.249:0.233;
      tapa.pieza(new T.BoxGeometry(x?0.086:0.84,0.026,r*0.32).rotateX(Math.PI/2-a),
        x?metal:tabla[j%3],x,r*Math.sin(a),0.23+r*Math.cos(a));
      if(x && j%2===0) tapa.pieza(new T.IcosahedronGeometry(0.017),oro,x,0.265*Math.sin(a),0.23+0.265*Math.cos(a));
    }
  }
  base.pieza(new T.BoxGeometry(0.16,0.16,0.05).rotateZ(Math.PI/4),oro,0,0.266,0.263);
  base.pieza(new T.CylinderGeometry(0.026,0.026,0.02,8).rotateX(Math.PI/2),0x301d17,0,0.28,0.29);
  base.caja(0.02,0.05,0.02,0x301d17,0,0.25,0.29);
  modelo=new T.Group();
  const bisagra=tapa.unir();
  bisagra.name='tapa';
  bisagra.position.set(0,0.36,-0.23);
  modelo.add(base.unir(),bisagra);
  return modelo.clone();
}

export function mar(grupo,orilla,animables) {
  const tiempo={value:0};
  const material=new T.MeshBasicMaterial();
  material.onBeforeCompile=sh=>{
    sh.uniforms.reloj=tiempo;
    const comun=`uniform float reloj;
      varying vec2 costa;
      float fase(vec2 p) {
        return p.y*1.58+reloj*1.65+0.54*sin(p.x*0.74+p.y*0.43+reloj*0.32)
          +0.36*sin(p.x*1.37-p.y*0.61-reloj*0.58);
      }\n`;
    sh.vertexShader=comun+sh.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      costa=position.xz;
      float ola=sin(fase(costa));
      float muelle=(1.-smoothstep(1.4,3.8,abs(costa.x+11.2)))*(1.-smoothstep(12.,16.,costa.y));
      float altura=0.105*ola+0.045*sin(costa.x*1.1+costa.y*2.5+reloj*1.9)
        +0.14*sin(costa.y*0.57+reloj*0.93)*smoothstep(2.,12.,costa.y);
      transformed.y+=mix(altura,0.024*ola-0.06,muelle);`);
    sh.fragmentShader=comun+sh.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=costa;
      float a=fase(p);
      float grano=sin(p.x*7.+p.y*4.+reloj)+sin(p.y*11.-p.x*3.-reloj*1.3);
      float rizo=sin(a*3.+0.42*grano+sin(p.x*2.5+reloj));
      float cerca=1.-smoothstep(8.,45.,p.y);
      vec3 agua=mix(vec3(0.035,0.64,0.52),vec3(0.006,0.23,0.32),smoothstep(0.,13.,p.y));
      agua=mix(agua,vec3(0.009,0.087,0.19),smoothstep(10.,70.,p.y));
      agua*=1.+0.15*sin(a)+0.11*rizo*cerca;
      float borde=1.65+0.46*cos(reloj*1.65)+0.21*sin(p.x*1.2+reloj)+0.09*grano;
      float espuma=1.-smoothstep(0.,0.52,p.y-borde);
      espuma=max(espuma,smoothstep(0.89,1.1,sin(a)+0.09*grano+0.1*rizo)*0.77*cerca);
      float reflejo=smoothstep(1.02,1.18,rizo+0.13*grano)*cerca;
      diffuseColor.rgb=mix(agua,vec3(0.77,0.98,0.92),espuma*0.89+0.1*reflejo);
    `);
  };
  // Más vértices cerca de la playa, pocos en el horizonte.
  const g=new T.PlaneGeometry(2,2,220,160);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=(1-p.getY(i))/2;
    p.setXYZ(i,36*x+464*x**9,0,26*z+734*z**6);
  }
  const agua=new T.Mesh(g,material);
  agua.position.set(0,-0.24,orilla);
  grupo.add(agua);
  animables.push(t=>{ tiempo.value=t; });
}
