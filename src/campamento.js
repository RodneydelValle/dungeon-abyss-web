import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarConSemilla } from './util.js';
import { superficie, vetaMadera } from './texturas.js';
import { crearFuego } from './fuego.js';

// Corte transversal de la madera, con anillos descentrados y grietas radiales.
function corte() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), azar = azarConSemilla(57);
  g.fillStyle = '#573520'; g.fillRect(0,0,256,256);
  g.beginPath(); g.arc(128,128,115,0,Math.PI*2); g.clip();
  g.fillStyle = '#dfad72'; g.fillRect(0,0,256,256);
  for (let r=4; r<132; r+=4+azar()*7) {
    g.beginPath();
    for (let j=0; j<=100; j++) {
      const a = Math.PI*j/50, d = r*(1+0.04*Math.cos(3*a)+0.025*Math.sin(8*a));
      g.lineTo(119+d*Math.cos(a),135+d*Math.sin(a));
    }
    g.lineWidth = 1+azar()*3; g.strokeStyle = '#97522988'; g.stroke();
  }
  for (let i=0; i<6; i++) {
    const a=azar()*Math.PI*2;
    g.beginPath(); g.moveTo(128+116*Math.cos(a),128+116*Math.sin(a));
    g.lineTo(128+84*Math.cos(a+.05),128+84*Math.sin(a+.05));
    g.lineTo(128+52*Math.cos(a),128+52*Math.sin(a));
    g.strokeStyle='#673c27'; g.lineWidth=2; g.stroke();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map, roughness:0.92});
}

let extremos;
export function leno(largo, semilla) {
  const azar = azarConSemilla(semilla), g = new T.Group();
  const geo = new T.CylinderGeometry(0.22,0.24,largo,48,14,true);
  const { position:p, uv } = geo.attributes;
  for (let i=0;i<p.count;i++) {
    const a = uv.getX(i)*Math.PI*2, h = uv.getY(i);
    const r = 1+Math.sin(h*Math.PI)**0.35*(0.046*Math.sin(a*13+2*h)+0.022*Math.sin(a*21-h)+0.035*Math.cos(3*a));
    p.setXYZ(i,p.getX(i)*r,p.getY(i),p.getZ(i)*r);
    uv.setXY(i,h,a/Math.PI);
  }
  geo.computeVertexNormals();
  const map=vetaMadera();
  const corteza=new T.MeshStandardMaterial({color:0x85502e,map,bumpMap:map,bumpScale:0.045});
  const madera=new T.Mesh(geo,corteza);
  madera.rotation.z=Math.PI/2;
  g.add(madera);
  extremos ??= corte();
  for (const s of [-1,1]) {
    const fin = new T.Mesh(new T.CircleGeometry(s>0?0.241:0.221,48),extremos);
    fin.position.x=s*largo/2; fin.rotation.y=s*Math.PI/2;
    fin.rotateZ(azar()*6);
    g.add(fin);
    const rama=new T.Mesh(new T.CylinderGeometry(0.058,0.092,0.15,18),[corteza,extremos,corteza]);
    rama.rotation.z=s*0.48; rama.rotation.x=s*0.85;
    rama.position.set(s*largo*(0.14+azar()*0.19),0.15,s*0.17);
    g.add(rama);
  }
  return g;
}

export function portada(grupo,entrada,animables) {
  const arco=new T.Group(), azar=azarConSemilla(374);
  arco.position.set(entrada.x,0,entrada.z-0.45);
  grupo.add(arco);
  const piedras=[];
  function bloque(geo,valor) {
    const g=geo.index?geo.toNonIndexed():geo;
    const color=new T.Color(0x9e9380).multiplyScalar(valor);
    const datos=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<datos.length;i+=3) color.toArray(datos,i);
    g.setAttribute('color',new T.BufferAttribute(datos,3));
    piedras.push(g);
  }
  const forma=(puntos,prof)=>new T.ExtrudeGeometry(new T.Shape(puntos.map(([x,y])=>new T.Vector2(x,y))),
    {depth:prof,bevelThickness:0.036,bevelSize:0.032,bevelSegments:3});
  for(let s of [-1,1]) {
    for(let j=0;j<5;j++) {
      const w=j===0||j===4?1.06:0.85;
      bloque(forma([[-w/2,0],[w/2,0],[w/2,0.36],[-w/2,0.36]],1.45)
        .translate(s*2.41,j*0.45,-1.3+azar()*0.07),0.68+azar()*0.4);
    }
    for(let j=0;j<16;j++){
      const r=0.16+azar()*0.52;
      bloque(new T.DodecahedronGeometry(r,1).scale(1,0.55+azar(),1).rotateZ(azar()*3)
        .translate(s*(2.8+azar()*1.2),0.08+azar()*0.43,azar()*1.15-0.7),0.4+azar()*0.55);
    }
  }
  for(let j=0;j<15;j++) {
    const a=j*Math.PI/15+0.023, b=(j+1)*Math.PI/15-0.023;
    const v=(r,t)=>[r*Math.cos(t),2.22+r*Math.sin(t)];
    const clave=j===7, r=clave?3.13:2.85+azar()*0.07, ri=clave?1.84:2;
    bloque(forma([v(ri,a),v(r,a),v(r,b),v(ri,b)],1.48)
      .translate(0,0,clave?-1.08:-1.32+azar()*0.06),clave?1.24:0.74+azar()*0.36);
  }
  for(let j=0;j<7;j++) for(let k=-1;k<=1;k++) {
    bloque(new T.CylinderGeometry(0.53,0.58,0.12,9).scale(1.2,1,0.69)
      .rotateY(azar()*0.12).translate(k*1.15+azar()*0.14,-0.042-0.003*j,j*0.72-0.55),0.6+azar()*0.45);
  }
  const g=mergeGeometries(piedras);
  arco.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,...superficie(g,'roca',2.1,'tunel')})));
  // Bóveda oscura que sigue el hueco del acantilado.
  const perfil=new T.Shape();
  perfil.moveTo(-2.04,0); perfil.lineTo(-2.04,2.22);
  perfil.absarc(0,2.22,2.04,Math.PI,0,true); perfil.lineTo(2.04,0);
  const sombra=new T.Mesh(new T.ShapeGeometry(perfil),new T.MeshBasicMaterial({color:0x172135}));
  sombra.position.z=-4.2; arco.add(sombra);
  // Arcos sucesivos, cada uno más oscuro hacia el fondo del túnel.
  for(let j=0;j<3;j++){
    const r=1.91-j*0.24;
    const boveda=new T.Shape();
    boveda.moveTo(-2.1,0); boveda.lineTo(-2.1,2.22);
    boveda.absarc(0,2.22,2.1,Math.PI,0,true);
    boveda.lineTo(2.1,0); boveda.lineTo(r,0);
    boveda.absarc(0,1.95,r,0,Math.PI,false); boveda.lineTo(-r,0);
    const geo=new T.ExtrudeGeometry(boveda,{depth:0.72,bevelSize:0.05,bevelThickness:0.06,bevelSegments:3});
    const anillo=new T.Mesh(geo,new T.MeshStandardMaterial({color:[0x615446,0x35303a,0x242332][j],...superficie(geo,'roca',2,'tunel')}));
    anillo.position.z=-2.11-j*0.83; arco.add(anillo);
    const paso=new T.Mesh(new T.BoxGeometry(r*2,0.1,0.86),new T.MeshStandardMaterial({color:[0x564b40,0x35323a,0x242738][j]}));
    paso.position.set(0,0.035+j*0.076,-1.45-j*0.84); arco.add(paso);
  }
  for(const s of [-1,1]){
    const copa=new T.Mesh(new T.CylinderGeometry(0.14,0.055,0.25,16),new T.MeshStandardMaterial({color:0x332823}));
    copa.position.set(s*1.56,1.48,-2.06); arco.add(copa);
    animables.push(crearFuego(arco,s*1.56,1.6,-2.06,{tam:0.36,luz:1.7,alcance:3.1,chispas:5}).animar);
  }
  const oro=new T.MeshStandardMaterial({color:0xe7a54e,metalness:0.42,roughness:0.36});
  const sello=new T.Mesh(new T.OctahedronGeometry(0.31).scale(0.69,1.36,0.46),oro);
  sello.position.set(0,4.69,0.46); arco.add(sello);
  const hojas=[];
  for(let j=0;j<26;j++){
    const a=azar()*Math.PI, x=Math.cos(a)*2.96, y=2.22+Math.sin(a)*2.96;
    const n=3+Math.floor(azar()*9);
    for(let i=0;i<n;i++){
      const hoja=new T.SphereGeometry(0.11,7,4).scale(0.72,1.25,0.38).rotateZ((i%2?1:-1)*0.8);
      hoja.translate(x+0.08*Math.sin(i*3+j),y-i*0.095,0.28+azar()*0.08);
      hojas.push(hoja);
    }
  }
  arco.add(new T.Mesh(mergeGeometries(hojas),new T.MeshStandardMaterial({color:0x52763c})));
}
