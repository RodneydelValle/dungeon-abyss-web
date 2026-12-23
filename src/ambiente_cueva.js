import * as T from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crearFuego, chispaRedonda } from './fuego.js';
import { azarConSemilla } from './util.js';
import { superficie } from './texturas.js';

// Costras de calcita: bases anchas, estrías verticales y puntas erosionadas.
export function calcita(ancho,alto,fondo,tinte=null) {
  const piezas=[];
  for(let j=0;j<6;j++){
    const altura=alto*[1,0.64,0.33,0.46,0.23,0.31][j];
    const r=Math.min(ancho,fondo)*(j===0?0.19:0.115);
    const piedra=new T.CylinderGeometry(0.012,r,altura,22,16);
    const p=piedra.attributes.position;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)/altura+0.5, a=Math.atan2(p.getZ(i),p.getX(i));
      const k=(1+0.1*Math.sin(7*a+y)+0.07*Math.cos(4*a-3*y))*
        (0.64+0.64*Math.exp(-9*y)+0.085*Math.sin(19*y+j)+0.28*y);
      p.setXYZ(i,p.getX(i)*k+r*y*0.24*Math.sin(j+3*y),p.getY(i),p.getZ(i)*k);
    }
    piedra.translate(j?Math.cos(j*2.51)*ancho*0.32:0,altura/2,j?Math.sin(j*2.51)*fondo*0.32:0);
    piezas.push(piedra);
  }
  const geo=mergeGeometries(piezas);
  geo.computeVertexNormals();
  const color=new T.Color(0x827568);
  if(tinte) color.lerp(new T.Color(tinte.color), tinte.mezcla*0.7);
  return new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:0.64,...superficie(geo,'roca',1.2,'tunel')}));
}

// Compartir normales en las uniones sin borrar la variación de color ni el brillo horneado de la piedra.
export function suavizar(geo) {
  const posiciones=new T.BufferGeometry();
  posiciones.setAttribute('position',geo.attributes.position);
  const unida=mergeVertices(posiciones);
  unida.computeVertexNormals();
  const n=unida.attributes.normal, c=geo.attributes.color, b=geo.attributes.brillo;
  const stride=b?7:4;
  const suma=new Float32Array(n.count*stride);
  const normal=new T.BufferAttribute(new Float32Array(c.count*3),3);
  for(let i=0;i<c.count;i++){
    const k=unida.index.getX(i), o=stride*k;
    normal.copyAt(i,n,k);
    suma[o]+=c.getX(i); suma[o+1]+=c.getY(i); suma[o+2]+=c.getZ(i); suma[o+3]++;
    if(b){ suma[o+4]+=b.getX(i); suma[o+5]+=b.getY(i); suma[o+6]+=b.getZ(i); }
  }
  for(let i=0;i<c.count;i++){
    const o=stride*unida.index.getX(i), m=suma[o+3];
    c.setXYZ(i,suma[o]/m,suma[o+1]/m,suma[o+2]/m);
    if(b) b.setXYZ(i,suma[o+4]/m,suma[o+5]/m,suma[o+6]/m);
  }
  c.needsUpdate=true;
  if(b) b.needsUpdate=true;
  geo.setAttribute('normal',normal);
}

// Dónde va cada antorcha de pared: s, centro del pasillo y a qué lado (-1 izquierda, 1 derecha).
export function sitiosTeas(rangos,pasillos,hw) {
  const sitios=[];
  rangos.forEach(([a,b],i)=>{
    const P=pasillos[i];
    const inicio=P?P.s0:a, fin=P?P.s1:b;
    const n=Math.max(1,Math.round((fin-inicio)/9));
    for(const [k,centro] of (P?.centros??[0]).entries()){
      for(let j=0;j<n;j++){
        const s=inicio+(j+0.5)*(fin-inicio)/n;
        sitios.push({s,centro,lado:(i+j+k)%2?1:-1});
        if(i===0 || (!P && hw(s)>5)) sitios.push({s,centro,lado:(i+j+k)%2?-1:1});
      }
    }
  });
  return sitios;
}

// teasMarco: antorchas puestas en un poste (src/mina.js), que miran hacia la entrada: [{ x, y, z }].
export function ambienteCueva(escena,roca,rangos,pasillos,cx,hw,{ apertura=null, antorchas=[], luzAntorcha=null, copas=[], teasMarco=[] }={}) {
  const teas=[], rayo=new T.Raycaster();
  const hierro=new T.MeshStandardMaterial({color:0x514039,metalness:0.42,roughness:0.56});
  const soporte=mergeGeometries([
    new T.CylinderGeometry(0.13,0.09,0.12,16).rotateZ(Math.PI/2).translate(-0.54,-0.38,0),
    new T.CylinderGeometry(0.045,0.05,0.57,12).rotateZ(-Math.PI/2).translate(-0.27,-0.38,0),
    new T.CylinderGeometry(0.075,0.042,0.58,12).translate(0,-0.35,0),
    new T.CylinderGeometry(0.155,0.074,0.21,16).translate(0,-0.1,0),
    new T.TorusGeometry(0.151,0.019,6,16).rotateX(Math.PI/2).toNonIndexed(),
  ].map(g=>g.index?g.toNonIndexed():g));
  roca.updateWorldMatrix(true,false);
  function colocar(s,centro,lado) {
    // En los tramos abiertos hacia la gran caverna no hay pared derecha (ahí van las antorchas de la baranda).
    if(lado>0 && apertura?.(s)>0.05) return;
    rayo.set(new T.Vector3(cx(s)+centro,1.72,-s),new T.Vector3(lado,0,0));
    const pared=rayo.intersectObject(roca,false)[0];
    if(!pared || pared.distance<1.05) return;
    const x=pared.point.x-lado*0.54;
    if(copas.some(h=>Math.hypot(x-h.x,-s-h.z)<h.r+0.35 && 2.1>h.y0-0.5 && 2.1<h.y1+0.4)) return;
    poner(x,2.1,-s,lado>0?Math.PI:0,s,-lado*0.28);
  }
  function poner(x,y,z,giro,s,offset) {
    const g=new T.Group();
    g.position.set(x,y,z);
    g.rotation.y=giro;
    g.add(new T.Mesh(soporte,hierro));
    const fuego=crearFuego(g,0,0,0,{tam:0.52,luz:0,chispas:9});
    const halo=new T.Sprite(new T.SpriteMaterial({map:chispaRedonda(),color:0xff7427,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
    halo.position.set(0,0.24,0); halo.scale.setScalar(2.2); g.add(halo);
    escena.add(g);
    teas.push({g,halo,fuego,pos:g.position,offset,dy:0.24,fuerza:15,alcance:10,s,d:0,brillo:1});
  }
  for(const q of sitiosTeas(rangos,pasillos,hw)) colocar(q.s,q.centro,q.lado);
  for(const q of teasMarco) poner(q.x,q.y,q.z,-Math.PI/2,-q.z,0);
  // Las antorchas de la baranda de la cornisa comparten el mismo pool de luces dinámicas para alumbrar al jugador.
  for(const q of antorchas){
    teas.push({pos:new T.Vector3(q.x-0.3,q.y+0.1,q.z),offset:0,dy:0,fuerza:luzAntorcha?.fuerza??20,alcance:luzAntorcha?.alcance??11,s:-q.z,d:0,brillo:1});
  }
  // Cantidad de luces constante para no recompilar los materiales al cambiar de tramo.
  const luces=Array.from({length:4},()=>{
    const l=new T.PointLight(luzAntorcha?.color??0xff9c50,0,luzAntorcha?.alcance??11,1.35);
    escena.add(l);
    return l;
  });
  const azar=azarConSemilla(318), polvo=new T.BufferGeometry();
  const motas=new Float32Array(420*3);
  for(let i=0;i<motas.length;i+=3){
    motas[i]=azar()*17-8.5; motas[i+1]=azar()*5; motas[i+2]=azar()*36-18;
  }
  polvo.setAttribute('position',new T.BufferAttribute(motas,3));
  const nube=new T.Points(polvo,new T.PointsMaterial({map:chispaRedonda(),color:0xffddb0,size:0.038,
    transparent:true,opacity:0.37,depthWrite:false,blending:T.AdditiveBlending}));
  escena.add(nube);
  let centroZ=0;
  return Object.assign((t,dt,pos)=>{
    if(!pos) return;
    for(const tea of teas){
      tea.d=tea.pos.distanceTo(pos);
      if(tea.g){
        tea.g.visible=tea.d<32;
        if(!tea.g.visible) continue;
        tea.fuego.animar(t,dt);
      }
      tea.brillo=1+0.09*Math.sin(t*9+tea.s)+0.055*Math.sin(t*17+tea.s*2);
      if(tea.halo) tea.halo.material.opacity=0.44*tea.brillo;
    }
    teas.sort((a,b)=>a.d-b.d);
    const limite=Math.min(18,teas[luces.length]?.d??18);
    luces.forEach((l,i)=>{
      const tea=teas[i];
      if(!tea){ l.intensity=0; return; }
      l.position.set(tea.pos.x+tea.offset,tea.pos.y+tea.dy,tea.pos.z);
      l.distance=tea.alcance;
      l.intensity=tea.fuerza*tea.brillo*T.MathUtils.smoothstep(limite-tea.d,0,3);
    });
    // Reciclar las motas por detrás del jugador al avanzar.
    for(let i=0;i<motas.length;i+=3){
      motas[i+1]=(motas[i+1]+dt*(0.045+0.025*Math.sin(t+i)))%5;
      motas[i+2]=T.MathUtils.euclideanModulo(motas[i+2]+centroZ-pos.z+18,36)-18;
    }
    centroZ=pos.z;
    nube.position.set(0.28*Math.sin(t*0.44),0,centroZ);
    polvo.attributes.position.needsUpdate=true;
  },{ teas:teas.map((q)=>q.pos) });   // dónde hay fuego (src/oido.js)
}
