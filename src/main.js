// Arranque, multijugador y bucle del juego.
import * as THREE from 'three';
import piso from '../datos/pisos/piso1.js';
import datosIsla from '../datos/isla.js';
import { MATERIALES } from '../datos/materiales.js';
import { PUNOS, RECETAS, ARMAS, armaPorId, durabilidadDe, RECETAS_OBJETOS, municionesDe } from '../datos/recetas.js';
import { ARMADURAS, armaduraPorId, proteccionDe } from '../datos/armaduras.js';
import { HERRAMIENTAS, ARMERIA, PRECIO_AFILAR } from '../datos/tienda.js';
import { CRIATURAS } from '../datos/criaturas.js';
import { cargarTodos } from './recursos.js';
import { crearCueva } from './cueva.js';
import { crearIsla, enIsla } from './isla.js';
import piso2 from '../datos/pisos/piso2.js';
import { crearVolcan, enVolcan } from './volcan.js';
import piso3 from '../datos/pisos/piso3.js';
import { crearLaberinto, enLaberinto } from './laberinto.js';
import { crearSombras } from './sombras.js';
import { danoPorCaida, recorridoCuerda, interaccionCaldera, sueloLibreCaldera, pasoCriatura, puntoCaldera } from './caldera.js';
import { azarConSemilla } from './util.js';
import { crearNpcs } from './npcs.js';
import { crearObjetos } from './objetos.js';
import { crearJugador } from './jugador.js';
import { crearCriaturas } from './criaturas.js';
import { crearProyectiles } from './proyectiles.js';
import { crearLanzar } from './lanzar.js';
import { LANZAR_OBJETO } from '../datos/lanzar.js';
import { crearCuerdas } from './cuerdas.js';
import { CUERDA, CUERDA_LIBRE } from '../datos/cuerda.js';
import { crearBolsas, masEntera } from './bolsas.js';
import { crearMochila } from './mochila.js';
import { crearTirados } from './tirados.js';
import { MOCHILA } from '../datos/mochila.js';
import { crearRemotos } from './remotos.js';
import { crearRed } from './red.js';
import { PERSONAJES, crearAvatar } from './avatar.js';
import { crearHud } from './hud.js';
import { crearProgreso } from './progreso.js';
import { statPorId } from '../datos/progreso.js';
import { iniciarSonido, cambiarAmbiente, fijarVolumen, sfx, oyente, bucle } from './sonido.js';
import { crearOido } from './oido.js';
import { ajustes, alCambiar, CALIDADES } from './ajustes.js';
import { crearPortada } from './portada.js';
import { crearHabilidades } from './habilidades.js';
import { crearCompaneros, cargarModelos as cargarModelosCompaneros, prepararModelos as prepararCompaneros } from './companeros.js';
import { TECLA_HABILIDAD, TECLA_CAMBIAR_HECHIZO, efectoDeHechizo, TECLA_RED, TECLA_COMPANERO } from '../datos/habilidades.js';
import { ESQUIVA } from '../datos/combate.js';
import { FUEGO } from '../datos/muerte.js';

const params = new URLSearchParams(location.search);
const PRUEBA = params.has('prueba');
const SIN_RED = params.has('solo');
// Las pruebas automáticas no leen ni pisan partidas guardadas, salvo que pidan ?guardar=1.
const GUARDAR = !PRUEBA || params.has('guardar');
const hud = crearHud(piso);
const portada = crearPortada({ entrar: (op) => entrar(op), nombre: hud.nombre, guardar: GUARDAR });   // Ajustes y Créditos andan mientras carga

// ---------- escena ----------
const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: PRUEBA });
alCambiar((a) => { renderer.setPixelRatio(Math.min(devicePixelRatio, CALIDADES[a.calidad])); fijarVolumen(a.volumen, a.ambiente); });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const escena = new THREE.Scene();
const colNiebla = new THREE.Color(piso.colores.niebla);
escena.background = colNiebla;
escena.fog = new THREE.FogExp2(colNiebla, 0.05);
const camara = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 140);
// Luces de la cueva (afuera se apagan: la isla trae su sol y su cielo).
const lucesCueva = [new THREE.AmbientLight(piso.colores.ambiente, 0.55), new THREE.HemisphereLight(0x8a96c8, 0x2a2016, 0.45)];
// En el laberinto esas mismas luces cambian de color (solo color: no recompila). Ver «tinte» en datos/pisos/piso3.js.
const coloresLuz = {
  cueva: [new THREE.Color(piso.colores.ambiente), new THREE.Color(0x8a96c8), new THREE.Color(0x2a2016)],
  laberinto: [new THREE.Color(piso3.ambiente.tinte), new THREE.Color(piso3.ambiente.cielo), new THREE.Color(piso3.ambiente.suelo)],
};
const farol = new THREE.PointLight(0xffc890, 6, 7.5, 1.35);   // sin antorcha alumbra poco; con antorcha, 40 y 24 m (ver el bucle)
const vTea = new THREE.Vector3();
lucesCueva.push(farol);
escena.add(...lucesCueva);
const nieblaCueva = escena.fog;
const colHorizonte = new THREE.Color(datosIsla.colores.horizonte);
const nieblaIsla = new THREE.Fog(colHorizonte, 140, 950);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
});

// ---------- carga del mundo ----------
const urls = [
  ...new Set(Object.values(CRIATURAS).map((c) => c.modelo).filter(Boolean)),   // las hechas en código (forma) no traen modelo
  'modelos/personajes/dagger.gltf',
  'modelos/personajes/axe_1handed.gltf',
  ...['fogata', 'yunque', 'barril', 'caldero', 'estalagmitas', 'roca_musgo', 'rocas_volcanicas', 'cristales', 'calaveras', 'piedras', 'hongos', 'calas',
    'bote_remos', 'muelle', 'ancla', 'lena', 'saco', 'letrero', 'roca_costa', 'redes_boyas', 'palapa'].map((n) => `modelos/entorno/${n}.glb`),
];
await cargarTodos(urls, (f) => hud.carga(f * 0.75));
// Cada mundo en su grupo: el que no está a la vista se esconde entero (con sus luces).
const grupoCueva = new THREE.Group();
escena.add(grupoCueva);
const cueva = await crearCueva(piso, grupoCueva);
hud.carga(0.82);
// En la caldera el botín cae en su grupo, sobre su suelo y con su paso (grupoDe, alturaDe y terreno están más abajo:
// se usan recién cuando algo cae).
const objetos = await crearObjetos(grupoCueva, cueva, {
  grupoDe: (x, z) => grupoDe(x, z), alturaDe: (x, z) => alturaDe(x, z), limitarPos: (p, r, previo) => terreno.limitarPos(p, r, previo),
});
// Terreno de las criaturas: la cueva tal cual y, en la caldera (piso 2), su suelo con alturas, su grupo y un paso que no
// baja barrancos ni le avisa nada al jugador (src/caldera.js). Las del piso 2 nacen donde dice datos/pisos/piso2.js
// (tramo: { caldera: [x, z], r }). volcan y grupoCaldera se crean más abajo: esto se usa recién al jugar.
const terreno = {
  zonas: cueva.zonas,
  pasilloEn: (x, s) => cueva.pasilloEn(x, s),
  limitarPos: (p, r, previo) => (enVolcan(p) ? pasoCriatura(volcan, p, r, previo) : enLaberinto(p) ? laberinto.limitarPos(p, r) : cueva.limitarPos(p, r)),
  puntoParaCriatura: (tramo, rng, pasillo) => (tramo?.caldera ? puntoCaldera(volcan, rng, tramo) : tramo?.laberinto ? laberinto.puntoParaCriatura(tramo, rng) : cueva.puntoParaCriatura(tramo, rng, pasillo)),
  grupoDe: (x, z) => (enVolcan({ x, z }) ? grupoCaldera : enLaberinto({ x, z }) ? laberinto.grupo : null),
  altura: (x, z) => (enVolcan({ x, z }) ? volcan.altura(x, z) : 0),
  // El laberinto (piso 3): los muros tapan la vista, te siguen por los pasillos y caminan por el camino más corto.
  vista: (a, b) => (enLaberinto(a) ? laberinto.vista(a, b) : true),
  pasos: (a, b) => (enLaberinto(a) ? laberinto.pasos(a, b) : 0),
  rumbo: (a, b, r) => (enLaberinto(a) ? laberinto.rumbo(a, b, r) : null),
};
const criaturas = await crearCriaturas(grupoCueva, terreno, { ...piso, criaturas: [...piso.criaturas, ...piso2.criaturas, ...piso3.criaturas, ...piso2.criaturasNuevas] }, camara);   // las nuevas, al final: no corren el azar de las demás
criaturas.ajustes.esquivan = !PRUEBA || params.has('esquiva');   // en las pruebas la rata no esquiva, salvo ?esquiva=1
// Flechas y chispas. En la cueva chocan con la roca y las estalagmitas; en la isla solo vuelan hasta su alcance
// (isla.limitarPos avisa «el mar es muy hondo» y no sirve para esto). En La Caldera chocan con su suelo (suelo): la
// pared del volcán es suelo que sube, así que también las para.
const choquePrueba = new THREE.Vector3();
const proyectiles = crearProyectiles(escena, {
  criaturas,
  suelo: (x, z) => (enVolcan({ x, z }) ? volcan.altura(x, z) : null),
  choca: (x, z) => {
    if (enLaberinto({ x, z })) return laberinto.choca(x, z);   // los muros del laberinto paran flechas y chispas
    if (enIsla({ x, z }) || enVolcan({ x, z })) return false;
    choquePrueba.set(x, 0, z); cueva.limitarPos(choquePrueba, 0.05);
    return Math.hypot(choquePrueba.x - x, choquePrueba.z - z) > 1e-3;
  },
  alAcertar: (p, c) => acertarProyectil(p, c),
  alTerminar: (p) => caeAlSuelo(p),   // lo propio que no acertó: la flecha si no se rompió, lo lanzado con G siempre
  // Lo lanzado con G (src/lanzar.js) vuela con la misma forma que tiene en el suelo, sin el aro.
  mallaObjeto: (id) => {
    if (!MATERIALES[id]?.peso) return null;
    const g = objetos.mallaBotin(id);
    for (const o of [...g.children]) if (o.geometry?.type === 'RingGeometry') g.remove(o);
    const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    g.children.forEach((o) => o.position.sub(c));   // que gire en torno a su centro (la forma trae la base en el suelo)
    return g;
  },
});
const isla = await crearIsla(escena, datosIsla);
// Piso 2 «La Caldera» (src/volcan.js + src/caldera.js, datos/pisos/piso2.js): vive en z ≈ −700 (enVolcan: z < −350).
// Se llega por la escalera del fondo del piso 1. Ver PISO2_CALDERA.md.
const volcan = await crearVolcan(escena, piso2);
// Sombras reales del sol en la isla y la caldera (src/sombras.js). Va antes de compilar las zonas: prende la sombra de su sol.
const sombras = crearSombras(renderer, escena, camara, { isla: isla.grupo, volcan: volcan.grupo });
// Piso 3 «El Laberinto» (src/laberinto.js, datos/pisos/piso3.js): vive en z ≈ −2200. Se llega por la bajada del fondo
// de La Caldera. Sus bolsas, cofres y lo tirado van en su propio grupo (laberinto.grupo, corrido a su origen).
const laberinto = await crearLaberinto(escena, piso3);
const nieblaLaberinto = new THREE.FogExp2(new THREE.Color(piso3.ambiente.niebla), piso3.ambiente.densidad);
const colLaberinto = new THREE.Color(piso3.ambiente.niebla);
const grupoCaldera = new THREE.Group();   // bolsas y lo tirado en la caldera (en el origen: van con coordenadas del mundo)
escena.add(grupoCaldera);
const nieblaCaldera = new THREE.FogExp2(new THREE.Color(volcan.ambiente.niebla), volcan.ambiente.densidad);
const colCaldera = new THREE.Color(volcan.ambiente.niebla);
const ajustarParticulas = () => { volcan.escalaParticulas.value = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2)); };
ajustarParticulas();
addEventListener('resize', ajustarParticulas);
const grupoDe = (x, z) => (enVolcan({ x, z }) ? grupoCaldera : enLaberinto({ x, z }) ? laberinto.grupo : enIsla({ x, z }) ? isla.grupo : grupoCueva);
await objetos.agregarHallazgos(laberinto.puntosHallazgo);   // los cofres del laberinto
const alturaDe = (x, z) => (enVolcan({ x, z }) ? volcan.altura(x, z) : 0);
// Ramas de madera en los bosques de La Caldera (datos/pisos/piso2.js, recursos): se recogen con E, como las raíces.
// Con la misma semilla en todos los navegadores, así cada jugador las ve en el mismo lugar.
{
  const rngRamas = azarConSemilla(piso2.semilla + 7), puntos = [];
  for (const r of piso2.recursos || []) {
    for (const b of r.porBosque ? piso2.bosques : []) {
      for (let k = 0; k < r.porBosque; k++) {
        const q = puntoCaldera(volcan, rngRamas, { caldera: [b.x, b.z], r: b.r * 0.85, hueco: 1.2 });
        if (q) puntos.push({ tipo: r.tipo, x: q.x, z: q.z });
      }
    }
  }
  objetos.agregarNodos(puntos);
}
// Bolsas que quedan donde te desmayas (src/bolsas.js): cada una va en el mundo donde caíste.
const bolsas = await crearBolsas({ grupoDe, grupos: [grupoCueva, isla.grupo, grupoCaldera, laberinto.grupo], piso: piso.id, alturaDe });
// Lo que tiras de la mochila (src/tirados.js): queda en el mundo donde lo tiraste hasta que lo recoges con E.
const tirados = crearTirados({ mallaDe: objetos.mallaBotin, grupoDe, grupos: [grupoCueva, isla.grupo, grupoCaldera, laberinto.grupo], alturaDe });
hud.carga(0.94);
const npcs = await crearNpcs(isla.grupo, camara, datosIsla.npcs, isla.O);
const red = crearRed();
// La cuerda con gancho (src/cuerdas.js): se lanza con G, cuelga con física y con E te agarras.
const cuerdas = crearCuerdas({ volcan, grupo: grupoCaldera, red, sfx, avisar: (que) => {
  if (que === 'corta') hud.toast('Hasta aquí llega la cuerda: Espacio para soltarte', '#e5a33a');
  else hud.toast(que ? 'El gancho quedó firme: E junto a él para bajar' : 'Aquí no hay un borde: la cuerda quedó en el suelo. E para recogerla', que ? '#cfe6ff' : '#e5a33a');
} });
const remotos = crearRemotos(escena, {
  alMorder: (id, daño, x, z) => red.enviar({ t: 'mordida', para: id, daño, x, z }),
  sueloEn: (p) => (enVolcan(p) ? volcan.altura(p.x, p.z) : mundo.apoyo(p, 0.02)),   // su sombra se queda en el suelo
});
hud.carga(1);

// ---------- zonas: la isla (afuera) y la mazmorra ----------
// La zona sale de la posición: la isla vive en z ≈ +300 y la cueva en z ≤ 0. La red no necesita saber nada más.
const zonaDe = (p) => (enVolcan(p) ? 'volcan' : enLaberinto(p) ? 'laberinto' : enIsla(p) ? 'isla' : 'cueva');   // el volcán (piso 2) vive en z ≈ −700 y el laberinto (piso 3) en z ≈ −2200
let zonaActual = null;
function aplicarAmbiente(z) {
  if (z === zonaActual) return;
  zonaActual = z;
  cambiarAmbiente(z);
  const fuera = z === 'isla', caldera = z === 'volcan', lab = z === 'laberinto', abajo = z === 'cueva';
  isla.grupo.visible = fuera;
  volcan.grupo.visible = caldera; grupoCaldera.visible = caldera;
  laberinto.grupo.visible = lab;
  grupoCueva.visible = abajo;
  lucesCueva.forEach((l) => { l.visible = abajo || lab; });   // la caldera trae su sol, su cielo y sus luces; en el laberinto sigue tu antorcha
  const tonos = coloresLuz[lab ? 'laberinto' : 'cueva'];
  lucesCueva[0].color.copy(tonos[0]); lucesCueva[1].color.copy(tonos[1]); lucesCueva[1].groundColor.copy(tonos[2]);
  escena.background = fuera ? colHorizonte : caldera ? colCaldera : lab ? colLaberinto : colNiebla;
  escena.fog = fuera ? nieblaIsla : caldera ? nieblaCaldera : lab ? nieblaLaberinto : nieblaCueva;
  camara.far = fuera || caldera ? 1300 : lab ? 140 : 340;   // en el piso 1 se ve la gran caverna
  camara.updateProjectionMatrix();
  renderer.toneMappingExposure = fuera ? 1.0 : caldera ? volcan.ambiente.exposicion ?? 1.0 : lab ? piso3.ambiente.exposicion : 1.2;
  hud.titulo(fuera ? `${datosIsla.nombre} · ${datosIsla.lugar}` : caldera ? `Piso ${piso2.id} · ${piso2.nombre}` : lab ? `Piso ${piso3.id} · ${piso3.nombre}` : `Piso ${piso.id} · ${piso.nombre}`);
  if (!fuera) npcs.ocultarTodo();
}
// Piso 1: donde la cueva se abre a la gran caverna, la bruma es azul y luminosa; en los pasillos, corta y oscura. Son las
// mismas luces y la misma niebla de siempre, que cambian de a poco (datos/pisos/piso1.js → caverna.abierto y cerrado).
const vistaCueva = piso.caverna && { a: new THREE.Color(piso.caverna.abierto.niebla), c: new THREE.Color(piso.caverna.cerrado.niebla), k: 1 };
function ambienteCueva(dt) {
  if (!vistaCueva) return;
  const { abierto, cerrado } = piso.caverna, s = -jugador.pos.z, meta = Math.max(cueva.apertura(s), cueva.apertura(s + 3));   // un poco antes de llegar
  vistaCueva.k += (meta - vistaCueva.k) * Math.min(1, dt * 2.5);
  const k = vistaCueva.k;
  colNiebla.copy(vistaCueva.c).lerp(vistaCueva.a, k);   // el fondo es este mismo color
  nieblaCueva.color.copy(colNiebla);                    // la niebla guarda su propia copia
  nieblaCueva.density = cerrado.densidad + (abierto.densidad - cerrado.densidad) * k;
  const luz = cerrado.ambiente + (abierto.ambiente - cerrado.ambiente) * k;
  lucesCueva[0].intensity *= luz; lucesCueva[1].intensity *= luz;
}
// Lo que el jugador necesita del mundo: dónde aparece y con qué choca (según la zona en que esté).
// previo: dónde estaba al empezar el paso, con la altura de los pies (en el volcán decide si un paso sube o cae).
const mundo = {
  cx: cueva.cx,
  zonas: { get inicio() { return isla.zonas.inicio; } },
  limitarPos: (p, r, previo) => (enVolcan(p) ? volcan.limitarPos(p, r, previo ?? { x: p.x, y: volcan.altura(p.x, p.z), z: p.z }) : enLaberinto(p) ? laberinto.limitarPos(p, r) : enIsla(p) ? isla.limitarPos(p, r) : cueva.limitarPos(p, r)),
  limitarCamara: (p, cabeza) => {
    const q = jugador ? jugador.pos : p;
    if (enVolcan(q)) return volcan.limitarCamara(p, cabeza);
    if (enLaberinto(q)) return laberinto.limitarCamara(p, cabeza);   // se queda antes del primer muro y bajo la bóveda
    return enIsla(q) ? isla.limitarCamara(p) : cueva.limitarCamara(p, jugador?.pos);   // entre muros, la cámara se queda en tu pasillo
  },
  suelo: (p) => (enVolcan(p) ? volcan : null),   // el suelo con alturas (jugador.js cae con gravedad ahí)
  // Fuera del volcán: el tope de caja o barril donde se apoyan los pies (src/isla.js; en la cueva, el suelo en 0).
  apoyo: (p, paso) => (enIsla(p) ? isla.apoyo(p, paso) : cueva.apoyo(p)),
  pasilloEn: (x, s) => cueva.pasilloEn(x, s),   // para no apuntar a una criatura de otro pasillo (detrás de un muro)
  vista: (a, b) => (enLaberinto(a) ? laberinto.vista(a, b) : true),   // ni a una del laberinto tapada por un muro
};
let avisoBorde = 0;
isla.alBorde = (tipo) => {
  if (!jugador || tiempo < avisoBorde) return;
  avisoBorde = tiempo + 4;
  hud.toast(tipo === 'mar' ? 'El mar es muy hondo para seguir: la Compañía no presta botes.' : 'Más allá no hay nada: el campamento termina aquí.', '#cfe6ff');
};
volcan.alBorde = (tipo) => {
  if (!jugador || tiempo < avisoBorde) return;
  avisoBorde = tiempo + 4;
  hud.toast(tipo === 'agua' ? 'El agua es muy honda: todavía no se puede nadar.' : 'Muy empinado para subir por aquí.', '#cfe6ff');
};

// Compila los materiales con la luz de cada mundo mientras carga. Si no, el primer cambio de zona congela
// el juego uno o dos segundos (y en ese rato no se manda la posición a los amigos).
const modelosCompaneros = await cargarModelosCompaneros(escena);   // compañeros de Domar (src/companeros.js)
proyectiles.preparar(true); bolsas.preparar(true); tirados.preparar(true); cuerdas.preparar(true); prepararCompaneros(modelosCompaneros, true);
lienzo.style.visibility = 'hidden';   // los cuadros de prueba de abajo no se ven (detrás del panel de inicio quedaba un destello)
// Una muestra de cada criatura de la zona frente a la cámara: así sus materiales también se compilan con esa luz (las
// criaturas se crean recién al entrar al juego; sin esto, el primer esqueleto que se veía trababa el juego ~0,5 s).
const criaturasDeZona = { cueva: piso.criaturas, volcan: [...piso2.criaturas, ...piso2.criaturasNuevas], laberinto: piso3.criaturas };
const frenteCamara = new THREE.Vector3();
// Y el protagonista con su antorcha: el jugador se crea al desembarcar y, sin esto, entrar al laberinto trababa ~0,3 s.
const avMuestra = await crearAvatar(escena, ''); avMuestra.antorcha(true);
const piesMuestra = new THREE.Vector3();
for (const z of ['cueva', 'volcan', 'isla', 'laberinto']) {
  aplicarAmbiente(z);
  // El laberinto, con la cámara adentro y todo su fuego prendido (si no, con far 140 queda fuera de vista y la primera
  // entrada se traba subiendo las mallas).
  if (z === 'laberinto') {
    const q = laberinto.zonas.llegada;
    laberinto.preparar(true);
    camara.position.set(q.x, 1.8, q.z + 2.5); camara.lookAt(q.x, 1.6, q.z - 8);
  }
  const tipos = [...new Set((criaturasDeZona[z] || []).map((g) => g.tipo))];
  const muestras = await Promise.all(tipos.map((t) => criaturas.muestra(t)));
  camara.updateMatrixWorld(); camara.getWorldDirection(frenteCamara);
  muestras.forEach((m, k) => {
    m.position.copy(camara.position).addScaledVector(frenteCamara, 4);
    m.position.x += (k - (muestras.length - 1) / 2) * 1.2; m.position.y -= 1.2;
    escena.add(m);
  });
  avMuestra.colocar(piesMuestra.copy(camara.position).addScaledVector(frenteCamara, 5).setY(camara.position.y - 1.4), 0);
  try { await (renderer.compileAsync ? renderer.compileAsync(escena, camara) : renderer.compile(escena, camara)); } catch { /* se compila al dibujar */ }
  // Un cuadro de cada zona mientras carga: sube las mallas a la tarjeta y compila la pasada de sombra del sol
  // (compileAsync no la hace). Sin esto, la primera entrada a la caldera se trababa ~0,4 s.
  sombras.marcar(); renderer.render(escena, camara);
  for (const m of muestras) escena.remove(m);   // sin dispose: el programa compilado queda para las de verdad
  if (z === 'laberinto') laberinto.preparar(false);
}
avMuestra.eliminar();
lienzo.style.visibility = '';
proyectiles.preparar(false); bolsas.preparar(false); tirados.preparar(false); cuerdas.preparar(false); prepararCompaneros(modelosCompaneros, false);
// Vista del campamento mientras se elige nombre y apariencia.
aplicarAmbiente('isla');
camara.position.set(isla.O.x + 11, 3.4, isla.O.z + 11);
camara.lookAt(isla.O.x - 3, 1.6, isla.O.z - 6);

// ---------- estado ----------
let jugador = null;
const inventario = {};
const bolsa = { monedas: 0, herramientas: new Set() };   // las herramientas no pesan: van aparte de la mochila
const armadura = { hechas: new Set(), puestas: new Set() };   // ids de datos/armaduras.js: las que ya fabricó y las que lleva
const estadoArmas = {};        // id → { dur, filo }: golpes que le quedan antes de romperse y antes de perder el filo
const oidos = new Set();       // gente del campamento cuya charla ya escuchaste (después, E abre su tienda)
let pisoMax = 0;               // el piso más hondo al que llegaste (desbloquea armas de Maira)
const progreso = crearProgreso();   // nivel, experiencia, puntos y stats (datos/progreso.js)
let avisoTope = false, panelPersonaje = null;
const stats = { cazadas: 0, juntados: 0, inicio: 0 };
let modo = 'inicio';           // inicio · jugando · pausa · mesa · tienda · destino · personaje · muerto · final
let panelMesa = null, panelTienda = null;
let enlace = null;
const pendientes = [];
const despues = (t, fn) => pendientes.push({ t, fn });
const solo = () => !red.conectado || remotos.cantidad() === 0;

// ---------- experiencia, niveles y stats ----------
const pintarXp = () => hud.xp(progreso.estado, progreso.xpParaSubir());
// Lleva los stats al personaje: vida máxima, velocidad, esquive y resistencia (el daño se aplica al golpear).
function aplicarEfectos() {
  if (!jugador) return;
  const e = progreso.efectos(), est = jugador.est;
  if (e.vidaMax > est.vidaMax && est.estado !== 'muerto') est.vida += e.vidaMax - est.vidaMax;
  est.vidaMax = e.vidaMax;
  est.vida = Math.min(est.vida, est.vidaMax);
  if (e.estaminaMax > est.estaminaMax) est.estamina += e.estaminaMax - est.estaminaMax;
  est.estaminaMax = e.estaminaMax;
  est.estamina = Math.min(est.estamina, est.estaminaMax);
  Object.assign(jugador.mods, { velocidad: e.velocidad, esquive: e.esquive, reduccion: 1 - (1 - e.reduccion) * (1 - proteccionDe([...armadura.puestas])) });
  hud.vida(est.vida, est.vidaMax);
}
// Experiencia por cazar: cada criatura da la suya hasta que llegas al nivel del piso (o a su nivelTope).
function ganarXpPorCaza(tipo) {
  const d = CRIATURAS[tipo];
  if (!d?.xp) return;
  const tope = d.nivelTope ?? piso.nivel ?? 99;
  if (progreso.estado.nivel >= tope) {
    if (!avisoTope) { avisoTope = true; hud.toast(`Ya eres nivel ${tope}: las criaturas de este piso no te enseñan más. Prepárate para bajar.`, '#c9a6ff'); }
    return;
  }
  const subidas = progreso.ganarXp(d.xp);
  hud.toast(`+${d.xp} XP`, '#c9a6ff');
  if (subidas) {
    const e = progreso.estado;
    hud.toast(`¡Subiste a nivel ${e.nivel}! Tienes ${e.puntos} puntos: tecla C para repartirlos`, '#e7d2ff');
    sfx.nivel();
    aplicarEfectos();   // cada nivel sube la estamina máxima
    if (jugador?.vivo()) { jugador.est.vida = jugador.est.vidaMax; jugador.est.estamina = jugador.est.estaminaMax; jugador.est.agotado = false; hud.vida(jugador.est.vida, jugador.est.vidaMax); }
    guardarPronto();
  }
  pintarXp();
  sucio = true;
}
function subirStat(id) {
  const n = progreso.subir(id);
  if (!n) return 0;
  const s = statPorId(id);
  aplicarEfectos();
  pintarXp();
  if (s.habilidades?.[n]) hud.toast(`${s.nombre} ${n}: ${s.habilidades[n]} ${habilidades.comoUsar(id, n)}`, '#e7d2ff');
  panelPersonaje?.pintar();
  guardarPronto();
  return n;
}
function abrirPersonaje() {
  modo = 'personaje';
  if (bloqueado()) document.exitPointerLock();
  panelPersonaje = hud.abrirPersonaje({ progreso, alSubir: subirStat, alCerrar: cerrarPersonaje,
    extra: (id) => habilidades.panelStat(id) + companeros.panelStat(id) + (id === 'resistencia' && armadura.puestas.size ? `<div class="nota">Tu armadura frena además un ${Math.round(proteccionDe([...armadura.puestas]) * 100)} %.</div>` : ''), alElegir: (id) => { if (habilidades.elegir(id)) guardarPronto(); } });
}
function cerrarPersonaje() { hud.cerrarPersonaje(); panelPersonaje = null; empezar(); }

// Mochila en espacios (src/mochila.js): la cantidad sigue en `inventario`; ella guarda el orden y deja tirar al suelo.
// Son 20 espacios, uno por tipo de objeto (datos/mochila.js). Un tipo nuevo sin espacio libre no entra: no se recoge,
// y si llega igual (fabricado, comprado o desde tu bolsa) cae al suelo a tu lado.
const mochilaUI = crearMochila({ inv: inventario, alTirar: (id, n) => tirarDeMochila(id, n), alCambio: () => { sucio = true; }, alSobra: (id) => noCabe(id),
  alLanzar: (id) => lanzar.marcar(id), marcadoLanzar: () => lanzar.marcado() });   // botón «Lanzar con G»
// Lanzar con G (src/lanzar.js): lo marcado en la mochila, o una piedra.
const lanzar = crearLanzar({
  jugador: () => jugador, inventario, criaturas, proyectiles, red, hud, sfx, alCambio: () => { pintarMochila(); sucio = true; },
  dondeNo: (p, id) => (enIsla(p) ? 'En la isla no se lanza nada: guárdalo para la cueva' : id === 'cuerda' && !enVolcan(p) ? `La cuerda se usa en ${piso2.nombre}: aquí no hay bordes por donde bajar` : null),
  alLanzarCuerda: (pos, yaw) => cuerdas.lanzar(pos, yaw),   // en la caldera sí: lo lanzado cae sobre su suelo
});
let avisoLlena = -99;
function cabeEnMochila(id, siempreAvisar = false) {   // siempreAvisar: con E (el botín que pasa cerca avisa cada 3 s)
  if (mochilaUI.cabe(id)) return true;
  if (siempreAvisar || tiempo > avisoLlena) {
    avisoLlena = tiempo + MOCHILA.avisoLlena;
    hud.toast(`Mochila llena (${MOCHILA.ranuras} de ${MOCHILA.ranuras}): ${MATERIALES[id].nombre.toLowerCase()} no entra. Tira algo con Tab`, '#e5a33a');
  }
  return false;
}
function noCabe(id) {
  const n = inventario[id] || 0;
  if (!n || !jugador?.vivo()) return;   // sin jugador (o desmayado) queda guardado en inventario hasta que haya espacio
  inventario[id] = 0;
  const l = lugarParaSoltar();
  soltarEnMundo(id, n, jugador.pos.x, jugador.pos.z, l.x, l.z);
  hud.toast(`No cabe en la mochila: ${MATERIALES[id].nombre} × ${n} quedó en el suelo`, '#e5a33a');
  sucio = true;
}
const pintarMochila = () => { hud.mochila(inventario, bolsa, mochilaUI); panelMesa?.pintar(); panelTienda?.pintar(); pintarArmas(); };
// Lo tirado cae delante tuyo (hacia donde mira la cámara), en un lugar libre; si no hay, a tus pies.
function lugarParaSoltar() {
  const p = jugador.pos, yaw = jugador.cam.yaw, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const azar = (Math.random() - 0.5) * 0.45;   // un poco al azar: dos materiales distintos no quedan uno encima del otro
  for (const d of [1, 0.5, 0.2]) {
    const f = MOCHILA.distancia * d + azar * 0.5, l = MOCHILA.lado * d + azar;
    const x = p.x + dx * f - dz * l, z = p.z + dz * f + dx * l;   // (-dz, dx) apunta a tu derecha
    if (enVolcan(p)) { if (sueloLibreCaldera(volcan, x, z, p.y)) return { x, z }; continue; }   // ni al agua ni barranco abajo
    if (enLaberinto(p)) { choquePrueba.set(x, 0, z); laberinto.limitarPos(choquePrueba, 0.2); if (Math.hypot(choquePrueba.x - x, choquePrueba.z - z) < 1e-3) return { x, z }; continue; }
    if (enIsla(p)) {
      // libre de cajas y barriles, y en arena plana (contra el acantilado la arena sube y taparía el montón)
      const lx = x - isla.O.x, lz = z - isla.O.z;
      if (Math.abs(isla.altura(lx, lz)) < 0.1 && !isla.obstaculos.some((o) => Math.hypot(lx - o.x, lz - o.z) < o.r + 0.2)) return { x, z };
      continue;
    }
    choquePrueba.set(x, 0, z); cueva.limitarPos(choquePrueba, 0.2);
    if (Math.hypot(choquePrueba.x - x, choquePrueba.z - z) < 1e-3) return { x, z };
  }
  return { x: p.x, z: p.z };
}
function tirarDeMochila(id, n) {
  const k = Math.min(Math.floor(n), inventario[id] || 0);
  if (!jugador || !jugador.vivo() || !(k > 0)) return 0;
  inventario[id] -= k;
  const l = lugarParaSoltar();
  soltarEnMundo(id, k, jugador.pos.x, jugador.pos.z, l.x, l.z);
  hud.toast(`Tiraste al suelo: ${MATERIALES[id].nombre} × ${k}`, '#d8c6a4');
  sfx.recoger();
  pintarMochila();
  sucio = true;
  return k;
}
// Recoger del suelo no cuenta como material juntado (stats.juntados): alguien ya lo había juntado.
function recogerTirado(t) {
  if (!tirados.lista.includes(t) || esperandoTirar.has(t.tid) || !cabeEnMochila(t.id, true)) return;   // recién tirado: espera al anfitrión
  if (soloMios.has(t.tid)) { soloMios.delete(t.tid); tirados.sacar(t); recibirTirado(t.id, t.n); return; }
  if (red.soyAnfitrion) tomarComoAnfitrion(t.tid, miIdRed());
  else red.enviar({ t: 'tomar', para: 'anfitrion', tid: t.tid });   // llega con 'tomado' si nadie se lo llevó antes
}
function recibirTirado(id, n) {
  inventario[id] = (inventario[id] || 0) + n;   // si mientras tanto se llenó la mochila, pintarMochila lo deja en el suelo
  hud.toast(`Recogiste: ${MATERIALES[id].nombre} × ${n}`, MATERIALES[id].color);
  sfx.recoger();
  pintarMochila();
  sucio = true;
}
// ---- lo tirado con amigos (pedido 13-12: que los demás lo vean y lo puedan recoger) ----
// Manda el anfitrión, así nada se duplica: tirar le pide que ponga el montón (él lo junta con otro igual cerca y se
// lo muestra a todos) y recoger le pide el montón (si dos lo piden a la vez, se lo lleva el primero). Al que llega
// tarde le manda la lista. Solo o sin conexión, este navegador es su propio anfitrión.
// El invitado ve lo que tira al instante (un montón provisorio) y el anfitrión lo confirma. Si no responde en 2,5 s
// (por ejemplo, otra pestaña abierta con una versión vieja del juego, 13-12), el montón queda solo para él: nunca se pierde.
let cuentaTirados = 0;
const miIdRed = () => red.id ?? 'local';
const esperandoTirar = new Map();   // tid provisorio → reloj de espera
const soloMios = new Set();         // montones que el anfitrión nunca confirmó: los ve y los recoge solo este navegador
function soltarEnMundo(id, n, x0, z0, x, z) {
  const m = { id, n, x0: +x0.toFixed(2), z0: +z0.toFixed(2), x: +x.toFixed(2), z: +z.toFixed(2) };
  if (red.soyAnfitrion) return ponerComoAnfitrion(m);
  const pid = `${miIdRed()}-p${++cuentaTirados}`;
  tirados.poner({ ...m, tid: pid });   // sin juntarlo con otro: eso lo decide el anfitrión
  esperandoTirar.set(pid, setTimeout(() => { if (esperandoTirar.delete(pid) && tirados.porTid(pid)) soloMios.add(pid); }, 2500));
  red.enviar({ t: 'soltar', para: 'anfitrion', pid, ...m });
}
function ponerComoAnfitrion(m) {
  const t = tirados.soltar(m.id, m.n, m.x0, m.z0, m.x, m.z, `${miIdRed()}-${++cuentaTirados}`);
  red.enviar({ t: 'tirado', tid: t.tid, id: t.id, n: t.n, x: +t.x.toFixed(2), z: +t.z.toFixed(2), x0: m.x0, z0: m.z0, pid: m.pid });
}
// Lo que dice el anfitrión de un montón. Si es la respuesta a lo que tiré yo, el provisorio pasa a ser el de verdad
// (o se va, si el anfitrión lo juntó con otro montón igual).
function aplicarTirado(m) {
  const prov = m.pid && esperandoTirar.has(m.pid) ? tirados.porTid(m.pid) : null;
  if (m.pid && esperandoTirar.has(m.pid)) { clearTimeout(esperandoTirar.get(m.pid)); esperandoTirar.delete(m.pid); }
  if (prov) { if (tirados.porTid(m.tid)) tirados.sacar(prov); else prov.tid = m.tid; }
  tirados.poner(m);
}
function tomarComoAnfitrion(tid, por) {
  const t = tirados.porTid(tid);
  if (!t) {   // ya se lo llevó otro, o aquí se borró antes (cada PC cuenta sus 10 min): que el que lo pidió también lo borre
    if (por !== miIdRed()) red.enviar({ t: 'tomado', para: por, tid, por: null });
    return;
  }
  tirados.sacar(t);
  red.enviar({ t: 'tomado', tid, por, id: t.id, n: t.n });
  if (por === miIdRed()) recibirTirado(t.id, t.n);
}
const cantidadValida = (m) => !!MATERIALES[m?.id] && Number.isInteger(m.n) && m.n > 0 && m.n <= 9999;
const tiradoValido = (m) => cantidadValida(m) && Number.isFinite(m.x) && Number.isFinite(m.z);
red.on('soltar', (m) => { if (red.soyAnfitrion && tiradoValido(m) && Number.isFinite(m.x0) && Number.isFinite(m.z0)) ponerComoAnfitrion({ ...m, pid: typeof m.pid === 'string' ? m.pid.slice(0, 40) : undefined }); });
red.on('tirado', (m) => { if (tiradoValido(m) && m.tid) aplicarTirado(m); });
red.on('tomar', (m) => { if (red.soyAnfitrion && m.tid) tomarComoAnfitrion(m.tid, m.de); });
red.on('tomado', (m) => { const t = tirados.porTid(m.tid); if (t) tirados.sacar(t); if (m.por === red.id && cantidadValida(m)) recibirTirado(m.id, m.n); });
red.on('entra', (m) => { if (red.soyAnfitrion && tirados.lista.length) red.enviar({ t: 'tirados', para: m.id, lista: tirados.exportar() }); });
red.on('tirados', (m) => { for (const e of Array.isArray(m.lista) ? m.lista.slice(0, 500) : []) if (tiradoValido(e) && e.tid) tirados.poner(e); });
const pintarArmas = () => { if (jugador) hud.armas(jugador.arma.id, jugador.desbloqueadas, estadoArmas, inventario, lanzar.queLanza()); };

// propio: algo tuyo que vuelves a recoger (flecha, lo lanzado con G): no suma a los materiales juntados.
function agregar(id, n = 1, propio = false) {
  const cabia = mochilaUI.cabe(id);   // si no cabe, pintarMochila lo deja en el suelo y avisa «No cabe»
  inventario[id] = (inventario[id] || 0) + n;
  if (!propio) stats.juntados += n;
  if (cabia) hud.toast(`+${n} ${MATERIALES[id].nombre}`, MATERIALES[id].color);
  pintarMochila();
  sucio = true;
}

// Un arma nueva (fabricada o comprada) llega con toda su durabilidad y su filo, y se equipa sola.
function darArma(id) {
  const a = armaPorId(id);
  jugador.desbloqueadas.add(id);
  estadoArmas[id] = { dur: durabilidadDe(a), filo: a.filo || 0 };
  jugador.equipar(id);
  pintarArmas();
  guardarPronto();
}

function fabricar(id) {
  const r = RECETAS.find((x) => x.id === id);
  if (!r || !jugador) return false;
  if (jugador.desbloqueadas.has(id)) { jugador.equipar(id); pintarArmas(); return true; }
  if (!bolsa.herramientas.has('martillo')) { hud.toast('Sin martillo no se puede fabricar: lo vende Tobías', '#e5a33a'); return false; }
  if (!Object.entries(r.ingredientes).every(([m, n]) => (inventario[m] || 0) >= n)) return false;
  for (const [m, n] of Object.entries(r.ingredientes)) inventario[m] -= n;
  darArma(id);
  hud.toast(`Fabricaste: ${r.nombre}`, '#ffd27a');
  sfx.fabricar();
  pintarMochila();
  return true;
}

// ---------- armadura (datos/armaduras.js): se fabrica en la mesa con martillo; ya hecha, el mismo botón la saca y la pone ----------
function ponerArmadura() { jugador.vestirArmadura([...armadura.puestas]); aplicarEfectos(); }
function fabricarArmadura(id) {
  const a = armaduraPorId(id);
  if (!a || !jugador) return false;
  if (armadura.hechas.has(id)) {
    if (!armadura.puestas.delete(id)) armadura.puestas.add(id);
  } else {
    if (!bolsa.herramientas.has('martillo')) { hud.toast('Sin martillo no se puede fabricar: lo vende Tobías', '#e5a33a'); return false; }
    if (!Object.entries(a.ingredientes).every(([m, n]) => (inventario[m] || 0) >= n)) return false;
    for (const [m, n] of Object.entries(a.ingredientes)) inventario[m] -= n;
    armadura.hechas.add(id); armadura.puestas.add(id);
    hud.toast(`Fabricaste: ${a.nombre}. Frena un ${Math.round(a.protege * 100)} % del daño`, '#ffd27a');
    sfx.fabricar();
    pintarMochila();
  }
  ponerArmadura();
  guardarPronto();
  return true;
}

// ---------- objetos que se usan (poción de vida, venda): se fabrican en la mesa sin martillo y se usan con 7 y 8 ----------
// Lo que cura cada uno está en datos/materiales.js (campo usar). La venda cura de a poco (vendaActiva).
let vendaActiva = null, proximoObjeto = 0;
function fabricarObjeto(id) {
  const r = RECETAS_OBJETOS.find((x) => x.id === id);
  if (!r || !jugador) return false;
  if (!Object.entries(r.ingredientes).every(([m, n]) => (inventario[m] || 0) >= n)) return false;
  // Mochila llena: solo si ya llevas de este objeto o si algún ingrediente se acaba y deja su espacio libre.
  const libera = Object.entries(r.ingredientes).some(([m, n]) => inventario[m] === n);
  if (!libera && !cabeEnMochila(id, true)) return false;
  for (const [m, n] of Object.entries(r.ingredientes)) inventario[m] -= n;
  inventario[id] = (inventario[id] || 0) + (r.cantidad || 1);
  hud.toast(`Fabricaste: ${MATERIALES[id].nombre}${(r.cantidad || 1) > 1 ? ` × ${r.cantidad}` : ''}`, '#ffd27a');
  sfx.fabricar();
  pintarMochila();
  guardarPronto();
  return true;
}
function curar(n) {
  const est = jugador.est;
  est.vida = Math.min(est.vidaMax, est.vida + n);   // sin redondear: la venda suma de a centésimas por cuadro
  hud.vida(est.vida, est.vidaMax);
}
function usarObjeto(id) {
  const m = MATERIALES[id], u = m?.usar;
  if (!u || !jugador?.vivo()) return false;
  if (!(inventario[id] > 0)) { hud.toast(`No tienes ${m.nombre.toLowerCase()}: ${u.falta}`, '#e5a33a'); return false; }
  if (jugador.est.vida >= jugador.est.vidaMax) { hud.toast('Tienes la vida llena', '#e5a33a'); return false; }
  if (u.en > 0 && vendaActiva) { hud.toast(`Ya tienes una ${m.nombre.toLowerCase()} puesta`, '#e5a33a'); return false; }   // si no, la segunda tira lo que quedaba de la primera
  if (tiempo < proximoObjeto) return false;   // uno a la vez (si no, una tecla apretada gasta varios)
  proximoObjeto = tiempo + 0.8;
  inventario[id]--;
  if (u.en > 0) vendaActiva = { porSeg: u.cura / u.en, resta: u.cura };
  else curar(u.cura);
  hud.toast(`Usaste: ${m.nombre}`, m.color);
  sfx.curar(id);
  pintarMochila();
  sucio = true;
  return true;
}

// ---------- desgaste: cada golpe que acierta gasta el arma; sin filo pega la mitad; a 0 se rompe ----------
function dañoEfectivo(id, arma) {
  const a = armaPorId(id), e = estadoArmas[id];
  return a?.filo && e && e.filo <= 0 ? { ...arma, daño: Math.max(1, Math.round(arma.daño / 2)) } : arma;
}
function gastarArma(id) {
  const a = armaPorId(id), e = estadoArmas[id];
  if (!jugador || id === 'punos' || !a || !e || !jugador.desbloqueadas.has(id)) return;
  e.dur--;
  if (a.filo && e.filo > 0) { e.filo--; if (e.filo === 0) hud.toast(`${a.nombre} perdió el filo: afílala en la mesa o con Maira`, '#e5a33a'); }
  if (e.dur === Math.floor(durabilidadDe(a) * 0.2)) hud.toast(`${a.nombre} está por romperse`, '#e5a33a');
  if (e.dur <= 0) romperArma(id);
  pintarArmas();
  sucio = true;
}
function romperArma(id) {
  const a = armaPorId(id);
  jugador.desbloqueadas.delete(id);
  delete estadoArmas[id];
  if (jugador.arma.id === id) jugador.equipar('punos');
  hud.toast(`¡Se rompió tu ${a.nombre}!`, '#e57a6a');
  sfx.romper();
  pintarArmas();
  guardarPronto();
}
// En la mesa (1 piedra, con martillo) o con Maira (cobra PRECIO_AFILAR).
function afilar(id, conMaira = false) {
  const a = armaPorId(id), e = estadoArmas[id];
  if (!a?.filo || !e || e.filo >= a.filo) return false;
  if (conMaira) {
    if (bolsa.monedas < PRECIO_AFILAR) return false;
    bolsa.monedas -= PRECIO_AFILAR;
  } else {
    if (!bolsa.herramientas.has('martillo') || (inventario.piedra || 0) < 1) return false;
    inventario.piedra--;
  }
  e.filo = a.filo;
  hud.toast(`${a.nombre} quedó afilada`, '#ffd27a');
  sfx.afilar();
  pintarMochila();
  pintarArmas();
  guardarPronto();
  return true;
}

// ---------- comercio: núcleos por monedas; monedas por herramientas y armas ----------
function venderNucleos() {
  let total = 0;
  for (const [id, m] of Object.entries(MATERIALES)) if (m.nucleo && inventario[id] > 0) { total += inventario[id] * m.valor; inventario[id] = 0; }
  if (!total) return 0;
  bolsa.monedas += total;
  hud.toast(`+${total} monedas`, '#ffd27a');
  sfx.monedas();
  pintarMochila();
  guardarPronto();
  return total;
}
function comprarHerramienta(id) {
  const h = HERRAMIENTAS[id];
  if (!h || bolsa.herramientas.has(id) || bolsa.monedas < h.precio) return false;
  bolsa.monedas -= h.precio;
  bolsa.herramientas.add(id);
  hud.toast(`Compraste: ${h.nombre} ${h.icono}`, '#ffd27a');
  sfx.monedas();
  pintarMochila();
  guardarPronto();
  return true;
}
const armeriaAbierta = (it) => it.piso <= Math.max(1, pisoMax);
function comprarArma(id) {
  const it = ARMERIA.find((x) => x.id === id), a = armaPorId(id);
  if (!jugador || !it || !a || it.pronto || !armeriaAbierta(it) || jugador.desbloqueadas.has(id) || bolsa.monedas < it.precio) return false;
  bolsa.monedas -= it.precio;
  darArma(id);
  hud.toast(`Compraste: ${a.nombre}`, '#ffd27a');
  sfx.monedas();
  pintarMochila();
  return true;
}
// Munición (flechas): se compra de a paquetes y va a la mochila.
function comprarMunicion(id) {
  const it = ARMERIA.find((x) => x.id === id);
  if (!it?.municion || it.pronto || !armeriaAbierta(it) || bolsa.monedas < it.precio) return false;
  if (!cabeEnMochila(it.municion, true)) return false;   // mochila llena y sin flechas: no se cobra
  bolsa.monedas -= it.precio;
  inventario[it.municion] = (inventario[it.municion] || 0) + it.cantidad;
  hud.toast(`Compraste: ${it.nombre}`, '#ffd27a');
  sfx.monedas();
  pintarMochila();
  guardarPronto();
  return true;
}
const MONEDA = '<i class="moneda"></i>';   // moneda dibujada con CSS (el emoji de moneda no existe en Windows 10)
const faltan = (precio) => `Te faltan ${precio - bolsa.monedas} ${MONEDA}`;

function tiendaHerramientas() {
  const nucleos = Object.entries(MATERIALES).filter(([, m]) => m.nucleo);
  return {
    titulo: 'Puesto de Tobías',
    sub: 'Compra núcleos al contado. Las herramientas se pagan una vez, duran para siempre y no pesan en la mochila.',
    tarjetas: () => {
      const total = nucleos.reduce((t, [id, m]) => t + (inventario[id] || 0) * m.valor, 0);
      return [
        { titulo: 'Vender núcleos', icono: '🔸', texto: nucleos.map(([id, m]) => `${m.nombre}: ${m.valor} monedas cada uno · tienes ${inventario[id] || 0}`).join('<br>'),
          detalle: total ? `Te paga ${total} monedas` : 'No traes núcleos: toda criatura de la Hondura suelta uno.',
          botones: [{ texto: total ? `Vender todo (+${total} ${MONEDA})` : 'Nada que vender', accion: 'vender', id: 'todo', activo: total > 0 }] },
        ...Object.entries(HERRAMIENTAS).map(([id, h]) => {
          const tiene = bolsa.herramientas.has(id);
          return { titulo: h.nombre, icono: h.icono, texto: h.desc, detalle: tiene ? 'Ya la tienes' : `${h.precio} monedas`, hecha: tiene,
            botones: [{ texto: tiene ? 'Ya la tienes' : bolsa.monedas >= h.precio ? `Comprar (${h.precio} ${MONEDA})` : faltan(h.precio), accion: 'comprar', id, activo: !tiene && bolsa.monedas >= h.precio }] };
        }),
      ];
    },
    pie: () => `Tienes ${MONEDA} <b>${bolsa.monedas}</b> monedas`,
    alAccion: (acc, id) => (acc === 'vender' ? venderNucleos() : comprarHerramienta(id)),
  };
}

function tiendaArmas() {
  return {
    titulo: 'Armería de Maira',
    sub: 'Lo básico para empezar. Mientras más hondo llegues, mejores cosas le traen los barcos.',
    tarjetas: () => {
      const abiertas = [], cerradas = [];
      for (const it of ARMERIA) {
        const a = armaPorId(it.id);
        const nombre = a?.nombre || it.nombre;
        if (!armeriaAbierta(it)) { cerradas.push({ titulo: nombre, icono: it.icono || '🗡️', texto: `Se desbloquea cuando llegues al piso ${it.piso}.`, apagada: true }); continue; }
        if (it.municion && !it.pronto) {
          const n = inventario[it.municion] || 0, alcanza = bolsa.monedas >= it.precio;
          abiertas.push({ titulo: it.nombre, icono: it.icono, texto: it.desc, detalle: `Tienes ${n} · ${it.precio} monedas`,
            botones: [{ texto: alcanza ? `Comprar ${it.cantidad} (${it.precio} ${MONEDA})` : faltan(it.precio), accion: 'municion', id: it.id, activo: alcanza }] });
          continue;
        }
        if (it.pronto || !a) { cerradas.push({ titulo: nombre, icono: it.icono || '🗡️', texto: it.desc || '', detalle: `${it.precio} monedas`, apagada: true, botones: [{ texto: 'Llega en el próximo barco', accion: 'nada', id: it.id, activo: false }] }); continue; }
        const tiene = jugador.desbloqueadas.has(it.id);
        const lejos = !!a.arma.proyectil;
        abiertas.push({ titulo: nombre, icono: it.icono || '🗡️', texto: a.desc, hecha: tiene,
          detalle: `Daño ${a.arma.daño}${lejos ? ` · alcance ${a.arma.alcance} m` : ''} · aguanta ${durabilidadDe(a)} ${lejos ? 'aciertos' : 'golpes'}${a.filo ? ` · filo ${a.filo}` : ''} · ${it.precio} monedas`,
          botones: [{ texto: tiene ? `Ya la tienes · tecla ${a.tecla}` : bolsa.monedas >= it.precio ? `Comprar (${it.precio} ${MONEDA})` : faltan(it.precio), accion: 'comprar', id: it.id, activo: !tiene && bolsa.monedas >= it.precio }] });
      }
      const conFilo = [...jugador.desbloqueadas].map(armaPorId).filter((a) => a?.filo);
      const afilado = { titulo: 'Afilar', icono: '🔪', texto: `Maira deja el filo como nuevo por ${PRECIO_AFILAR} monedas. Sin filo, un arma pega la mitad.`,
        detalle: conFilo.length ? conFilo.map((a) => `${a.nombre}: filo ${estadoArmas[a.id]?.filo ?? 0}/${a.filo}`).join('<br>') : 'No tienes armas con filo.',
        botones: conFilo.map((a) => {
          const e = estadoArmas[a.id], lleno = !e || e.filo >= a.filo;
          return { texto: lleno ? `${a.nombre}: afilada` : `Afilar ${a.nombre} (${PRECIO_AFILAR} ${MONEDA})`, accion: 'afilar', id: a.id, activo: !lleno && bolsa.monedas >= PRECIO_AFILAR };
        }) };
      return [...abiertas, afilado, ...cerradas];
    },
    pie: () => `Tienes ${MONEDA} <b>${bolsa.monedas}</b> monedas`,
    alAccion: (acc, id) => (acc === 'comprar' ? comprarArma(id) : acc === 'municion' ? comprarMunicion(id) : acc === 'afilar' ? afilar(id, true) : false),
  };
}

// ---------- guardado: en el servidor (partidas/<nombre>.json) y en este navegador ----------
let sucio = false, relojGuardar = 0;
let guardadoActivo = GUARDAR;   // se apaga si ya hay alguien conectado con tu mismo nombre
const claveLocal = () => `mazmorra_partida:${miNombre.toLowerCase()}`;
function partidaActual() {
  const inv = { ...inventario }, puestas = cuerdas.mias();
  if (puestas) inv.cuerda = (inv.cuerda || 0) + puestas;   // las cuerdas que dejaste puestas vuelven contigo al cargar
  return {
    version: 1, nombre: miNombre, guardado: Date.now(), monedas: bolsa.monedas, inventario: inv, herramientas: [...bolsa.herramientas],
    armadura: { hechas: [...armadura.hechas], puestas: [...armadura.puestas] },
    armas: JSON.parse(JSON.stringify(estadoArmas)), arma: jugador?.arma.id || 'punos', pisoMax, oidos: [...oidos],
    stats: { cazadas: stats.cazadas, juntados: stats.juntados }, progreso: progreso.exportar(),
    bolsas: bolsas.exportar(),
    lanzar: lanzar.exportar(),   // lo marcado para G (null = la piedra)
    mochila: mochilaUI.exportar(),   // orden de los espacios (la cantidad va en inventario)
  };
}
function guardar() {
  if (!guardadoActivo || !jugador) return;
  sucio = false;
  const p = partidaActual();
  try { localStorage.setItem(claveLocal(), JSON.stringify(p)); } catch { /* sin espacio */ }
  red.enviar({ t: 'guardar', datos: p });
}
function guardarPronto() { sucio = true; relojGuardar = Math.max(relojGuardar, 19); }   // dentro de ~1 s
function leerLocal() { try { return JSON.parse(localStorage.getItem(claveLocal()) || 'null'); } catch { return null; } }
const entero = (v, min, max) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)));
function cargarPartida(p) {
  if (!p || p.version !== 1) return false;
  for (const [id, n] of Object.entries(p.inventario || {})) if (MATERIALES[id]) { const k = entero(n, 0, 9999); if (k) inventario[id] = k; }
  bolsa.monedas = entero(p.monedas, 0, 999999);
  for (const h of p.herramientas || []) if (HERRAMIENTAS[h]) bolsa.herramientas.add(h);
  for (const [id, e] of Object.entries(p.armas || {})) {
    const a = armaPorId(id);
    if (!a || id === 'punos' || !e) continue;
    jugador.desbloqueadas.add(id);
    estadoArmas[id] = { dur: entero(e.dur, 1, durabilidadDe(a)), filo: entero(e.filo, 0, a.filo || 0) };
  }
  for (const a of ARMADURAS) if (p.armadura?.hechas?.includes(a.id)) { armadura.hechas.add(a.id); if (p.armadura.puestas?.includes(a.id)) armadura.puestas.add(a.id); }
  if (armadura.puestas.size) jugador.vestirArmadura([...armadura.puestas]);   // lo que protege lo pone aplicarEfectos, después de cargar
  pisoMax = entero(p.pisoMax, 0, 99);
  for (const id of p.oidos || []) oidos.add(String(id));
  stats.cazadas = entero(p.stats?.cazadas, 0, 1e7);
  stats.juntados = entero(p.stats?.juntados, 0, 1e7);
  progreso.importar(p.progreso);   // partidas viejas sin progreso: quedan en nivel 1
  bolsas.importar(p.bolsas);       // partidas viejas: sin bolsas
  lanzar.importar(p.lanzar);
  mochilaUI.importar(p.mochila);   // partidas viejas: los espacios se llenan en el orden de siempre
  jugador.equipar(p.arma);
  return true;
}
addEventListener('pagehide', () => { if (sucio) guardar(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && sucio) guardar(); });

// Botín: el anfitrión lo sortea; cada jugador recibe su propia copia (nadie le quita el botín a otro).
function procesarMuerte(m) {
  sfx.muerteRata(m.tipo, m);
  if (m.por === red.id || (!red.conectado && m.por == null) || (!red.conectado && m.por === 'local')) { stats.cazadas++; ganarXpPorCaza(m.tipo || 'rata'); }
  despues(0.8, () => { for (const [mat, n] of m.botin) objetos.soltarBotin(mat, n, m.x, m.z); });
}
criaturas.callbacks.alMorir = (c, por) => {
  const botin = [];
  for (const b of c.d.botin) if (Math.random() < b.prob) botin.push([b.material, b.min + Math.floor(Math.random() * (b.max - b.min + 1))]);
  const m = { t: 'muerte', id: c.id, tipo: c.tipo, x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), botin, por: por ?? red.id ?? 'local' };
  red.enviar(m);
  procesarMuerte(m);
};
criaturas.callbacks.alChillar = (c) => sfx.chillido(c.tipo, c.pos);
criaturas.callbacks.alMorder = (c, j) => { if (j === jugador) { sfx.mordida(c.tipo); companeros.mordido(c.id); } };

// ---------- habilidades de nivel 3 (src/habilidades.js): tecla Q; Golpe por la espalda es pasiva ----------
const habilidades = crearHabilidades({ progreso, jugador: () => jugador, hud, sfx, escena });
// El golpe por la espalda lo decide el anfitrión; si fue de un invitado, se lo avisa.
criaturas.callbacks.alEspalda = (c, de) => {
  if (de === (red.id ?? 'local')) habilidades.avisarEspalda();
  else if (de) red.enviar({ t: 'espalda', para: de });
};
// ---------- compañeros (src/companeros.js): Domar = Arquería 3; F lanza la red, Z llama o guarda al compañero ----------
const companeros = crearCompaneros({
  escena, modelos: modelosCompaneros, progreso, jugador: () => jugador, miId: () => red.id ?? 'local', criaturas, red, hud, sfx, bolsa,
  limitarPos: mundo.limitarPos, retirar: (c) => criaturas.retirar(c), alCambio: () => guardarPronto(),
});

// ---------- a distancia: arco y bastón ----------
// Quien dispara decide si su proyectil acierta (con las criaturas que ve); el daño lo aplica el anfitrión.
// hechizo: el hechizo de Magia que va en el proyectil (datos/habilidades.js), o null si es la chispa o una flecha.
function disparar(pos, yaw, armaBase, objetivo, hechizo = null) {
  const a = jugador.arma, pr = armaBase.proyectil, ef = progreso.efectos();
  const municion = municionQueSale(armaBase);
  if (pr.municion) {
    if (!municion) return;
    inventario[municion]--;
    pintarMochila();
    sucio = true;
  }
  // La magia sale del cristal del bastón (pedido 13-12); la flecha, medio metro al frente a la altura de la mano.
  const cristal = a.familia === 'baston' ? jugador.av.puntaBaston() : null;
  const x0 = cristal ? cristal.x : pos.x, z0 = cristal ? cristal.z : pos.z;
  let dx = Math.sin(yaw), dz = Math.cos(yaw), distBlanco = armaBase.alcance, yBlanco;
  if (objetivo?.viva()) { ({ dx, dz } = proyectiles.apuntar(x0, z0, objetivo, pr.vel)); distBlanco = Math.hypot(dx, dz); }   // se adelanta si la criatura se mueve
  if (objetivo?.viva() && objetivo.d.vuela) yBlanco = +(objetivo.altura + 0.25).toFixed(2);   // un murciélago: la flecha sube hacia él
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const mult = a.familia === 'arco' ? ef.dañoArco : a.familia === 'baston' ? ef.dañoMagia : 1;
  const d = cristal
    ? { tipo: pr.tipo, x: x0, z: z0, y: cristal.y, dx, dz, vel: pr.vel, alcance: armaBase.alcance, distBlanco, yBlanco }
    : { tipo: pr.tipo, x: pos.x + dx * 0.5, z: pos.z + dz * 0.5, dx, dz, vel: pr.vel, alcance: armaBase.alcance, distBlanco, yBlanco };
  proyectiles.disparar({ ...d, mio: true, daño: +(armaBase.daño * mult).toFixed(2), empuje: armaBase.empuje, aid: a.id, hechizo, municion: municion ?? undefined });
  if (pr.tipo === 'flecha') sfx.flecha(); else sfx.chispa();
  if (red.conectado) red.enviar({ t: 'disparo', tipo: d.tipo, x: +d.x.toFixed(2), z: +d.z.toFixed(2), y: d.y !== undefined ? +d.y.toFixed(2) : undefined, dx: +dx.toFixed(3), dz: +dz.toFixed(3), vel: d.vel, alcance: d.alcance, distBlanco: +distBlanco.toFixed(2), yBlanco });
}
// Lo que vuela y no se rompe queda en el suelo para recogerlo, pegue o no (pedido 13-12): la flecha según su `rompe`
// (datos/materiales.js: las de punta de piedra, 1 de cada 3 se rompe), lo lanzado con G siempre. Lo ve solo quien lo tiró.
function caeAlSuelo(p) {
  if (enIsla(p)) return;   // el botín se acomoda con la roca de la cueva o con el suelo de la caldera
  if (enVolcan(p) && ['agua', 'pared'].includes(volcan.lugar(p))) return;   // en la caldera: lo que cae al lago se hunde
  const id = p.tipo === 'objeto' ? p.mat : p.municion, m = MATERIALES[id];
  if (m && Math.random() < 1 - (m.rompe ?? 0)) objetos.soltarBotin(id, 1, p.x, p.z, true);
}
// La flecha que sale ahora: la primera de la lista del arma que te quede (datos/recetas.js: primero las de madera).
function municionQueSale(armaBase) { return municionesDe(armaBase).find((m) => (inventario[m] || 0) > 0) ?? null; }
function acertarProyectil(p, c) {
  const golpe = { daño: p.daño, empuje: p.empuje, dx: p.dx, dz: p.dz, ...efectoDeHechizo(p.hechizo) };
  if (red.soyAnfitrion) { if (criaturas.dañar(c, golpe, red.id ?? 'local')) { sfx.golpe(c.tipo); gastarArma(p.aid); } }
  else red.enviar({ t: 'flechazo', para: 'anfitrion', cid: c.id, x: +p.x.toFixed(2), z: +p.z.toFixed(2), daño: golpe.daño, empuje: golpe.empuje, dx: +p.dx.toFixed(3), dz: +p.dz.toFixed(3), aid: p.aid, hechizo: p.hechizo ?? undefined });
  caeAlSuelo(p);
}
let avisoMunicion = 0;

// ---------- desmayo: la mochila, las armas y las monedas quedan en una bolsa donde caíste (src/bolsas.js) ----------
// Las herramientas de Tobías, el nivel y los stats se quedan contigo. Se guarda al tiro: si cierras la pestaña en la
// pantalla del desmayo, ni se pierde ni se duplica nada.
function soltarTodo() {
  const c = { monedas: bolsa.monedas, inventario: { ...inventario }, armas: {}, arma: jugador.arma.id };
  for (const id of jugador.desbloqueadas) if (id !== 'punos' && estadoArmas[id]) c.armas[id] = { ...estadoArmas[id] };
  const b = bolsas.soltar(c, jugador.pos.x, jugador.pos.z);
  if (!b) return null;   // no llevabas nada
  for (const id of Object.keys(inventario)) delete inventario[id];
  bolsa.monedas = 0;
  for (const id of Object.keys(c.armas)) { jugador.desbloqueadas.delete(id); delete estadoArmas[id]; }
  jugador.equipar('punos');
  pintarMochila();
  guardar();
  return b;
}
// Las armas vuelven con el desgaste que tenían (morir no las repara).
function recogerBolsa(b) {
  if (!bolsas.sacar(b)) return;   // ya la habías recogido
  bolsa.monedas += b.monedas;
  for (const [id, n] of Object.entries(b.inventario)) inventario[id] = (inventario[id] || 0) + n;
  for (const [id, e] of Object.entries(b.armas)) {
    // Si mientras tanto compraste o fabricaste la misma arma, te quedas con la más entera.
    estadoArmas[id] = { ...masEntera(jugador.desbloqueadas.has(id) ? estadoArmas[id] : null, e) };
    jugador.desbloqueadas.add(id);
  }
  if (b.arma && jugador.arma.id === 'punos') jugador.equipar(b.arma);
  hud.toast(`Recuperaste tu bolsa: ${bolsas.resumen(b)}`, '#ffd27a');
  sfx.monedas();
  pintarMochila();
  guardar();
}

// Un golpe que dio en algo: el del arma (si es de mano; un flechazo ya sonó al salir) más el del impacto. Las armas de mano
// y los puños no suenan al aire (pedido del dueño, 22-12).
function suenaGolpe(aid, tipo) {   // tipo = la criatura que recibió el golpe: suena a carne, hueso o madera
  const a = armaPorId(aid);
  if (a && !a.arma.proyectil) sfx.ataque(a.familia);
  sfx.golpe(tipo);
}
function prepararJugador() {
  jugador.callbacks.puedeAtacar = (a) => {
    if (!municionesDe(a.arma).length || municionQueSale(a.arma)) return true;
    if (tiempo > avisoMunicion) { avisoMunicion = tiempo + 2.5; hud.toast('Sin flechas: Maira vende de piedra; las de madera se hacen en la mesa con una raíz', '#e5a33a'); }
    return false;
  };
  // especial: la habilidad en curso (Tajo giratorio), o null si es el golpe normal del arma.
  jugador.callbacks.alGolpear = (pos, yaw, armaBase, objetivo, especial) => {
    if (especial?.lanzar) { lanzar.soltar(pos, yaw, armaBase, objetivo, especial); return; }   // G: sale de la mano lo lanzado
    if (armaBase.proyectil) { disparar(pos, yaw, armaBase, objetivo, especial?.id ?? null); return; }   // especial con proyectil = un hechizo
    const id = jugador.arma.id, ef = progreso.efectos(), base = dañoEfectivo(id, especial ? jugador.arma.arma : armaBase);
    let arma = { ...base, daño: +(base.daño * ef.dañoCuerpo * (jugador.arma.familia === 'espada' ? ef.dañoEspada : 1)).toFixed(2) };
    if (especial) { arma = habilidades.armaDe(especial, arma); habilidades.efecto(especial, pos, arma.alcance); }
    if (habilidades.espalda()) arma.espalda = true;
    const veces = especial?.desgaste ?? 1;   // golpes que le cuesta al arma
    if (red.soyAnfitrion) { if (criaturas.golpear(pos, yaw, arma, red.id ?? 'local') > 0) { suenaGolpe(id, criaturas.golpeado); for (let i = 0; i < veces; i++) gastarArma(id); } }
    else red.enviar({ t: 'golpe', para: 'anfitrion', x: +pos.x.toFixed(2), z: +pos.z.toFixed(2), yaw: +yaw.toFixed(3), arma: { daño: arma.daño, alcance: arma.alcance, empuje: arma.empuje, giro: arma.giro ? 1 : 0, espalda: arma.espalda ? 1 : 0 }, aid: id, veces });
  };
  jugador.callbacks.alBlandir = (a) => { if (a.arma.proyectil) sfx.blandir(); };   // al aire, solo el arco y el bastón
  let roce = 0;
  jugador.callbacks.alDeslizar = (fuerza) => { if (tiempo > roce) { roce = tiempo + 0.09; sfx.roce(fuerza); } };   // bajando por la cuerda
  jugador.callbacks.alEsquivar = () => sfx.esquiva();
  jugador.callbacks.alEsquivarSolo = () => { sfx.esquiva(); hud.toast('¡Esquivaste!', '#bfe8ff'); };
  jugador.callbacks.alSinEstamina = () => hud.sinEstamina();
  jugador.callbacks.alHerido = () => { hud.dano(); sfx.herido(); hud.vida(jugador.est.vida, jugador.est.vidaMax); };
  // Combate (datos/combate.js): rodada en su ventana justa, golpe frenado con la guardia y guardia rota.
  jugador.callbacks.alEsquivaJusta = () => { sfx.esquivaJusta(); hud.toast('¡Justo a tiempo!', '#bfe8ff'); };
  jugador.callbacks.alBloquear = (n, resto) => { sfx.bloqueo(); if (resto > 0) hud.vida(jugador.est.vida, jugador.est.vidaMax); };
  jugador.callbacks.alGuardiaRota = () => { sfx.guardiaRota(); hud.toast('¡Guardia rota! Sin estamina para cubrirte', '#e5a33a'); };
  // Piso 2: daño por caída (datos/muerte.js → CAIDA). Hasta 4 m no duele.
  jugador.callbacks.alCaer = (metros) => {
    const n = danoPorCaida(metros);
    if (!(n > 0)) return;
    jugador.recibirCaida(n);
    hud.dano(); sfx.herido(); hud.vida(jugador.est.vida, jugador.est.vidaMax);
    if (jugador.vivo()) hud.toast(`Caída de ${metros.toFixed(1)} m: −${n} de vida`, '#e5a33a');
  };
  jugador.callbacks.alMorir = () => {
    sfx.morir();
    const b = soltarTodo();
    despues(1.6, () => { modo = 'muerto'; hud.pantalla('pantalla-muerte', true); });
    despues(4.6, () => {
      jugador.revivir(); hud.vida(jugador.est.vida, jugador.est.vidaMax); hud.pantalla('pantalla-muerte', false); modo = 'jugando';
      if (b) hud.toast(`Tu bolsa quedó donde caíste (${bolsas.resumen(b)}): búscala por su columna de luz`, '#ffc95a');
    });
  };
  aplicarEfectos();
  pintarMochila();
  pintarArmas();
  pintarXp();
}

// ---------- multijugador ----------
let miNombre = 'Aventurero';
function pintarJugadores() {
  const filas = [];
  if (jugador) filas.push({ nombre: `${miNombre} (tú)`, anf: red.soyAnfitrion });
  for (const [id, d] of remotos.info) filas.push({ nombre: d.nombre, anf: red.anfitrion === id });
  hud.jugadores(red.conectado ? filas : []);
}
red.on('entra', (m) => { remotos.conocer(m.id, m); hud.toast(`${m.nombre} llegó a la isla`, '#9fd8ff'); pintarJugadores(); });
red.on('sale', (m) => { const n = remotos.info.get(m.id)?.nombre; remotos.quitar(m.id); companeros.quitarRemota(m.id); if (n) hud.toast(`${n} salió`, '#9fd8ff'); pintarJugadores(); });
red.on('yo', (m) => { remotos.recibir(m.de, m); companeros.remota(m.de, m.mascota); });
red.on('ratas', (m) => { if (!red.soyAnfitrion) criaturas.aplicarFoto(m.l); });
red.on('golpe', (m) => {
  if (!red.soyAnfitrion || !m.arma) return;
  const a = m.arma, arma = { daño: Math.min(20, Math.max(0, +a.daño || 0)), alcance: Math.min(3.5, Math.max(0, +a.alcance || 0)), empuje: Math.min(3, Math.max(0, +a.empuje || 0)), giro: !!a.giro, espalda: !!a.espalda };
  if (criaturas.golpear({ x: m.x, z: m.z }, m.yaw, arma, m.de) > 0) red.enviar({ t: 'acierto', para: m.de, aid: m.aid, veces: m.veces, tipo: criaturas.golpeado });
});
red.on('acierto', (m) => { suenaGolpe(m.aid, m.tipo); for (let i = 0; i < Math.min(3, Math.max(1, m.veces || 1)); i++) gastarArma(m.aid); });
red.on('espalda', () => habilidades.avisarEspalda());
// Disparos: los demás dibujan una copia que solo se ve; el anfitrión aplica el daño de los aciertos de los invitados.
red.on('disparo', (m) => zonaDe(m) === zonaActual && proyectiles.disparar({ tipo: m.tipo, x: m.x, z: m.z, y: m.y, dx: m.dx, dz: m.dz, vel: m.vel, alcance: m.alcance, distBlanco: m.distBlanco, yBlanco: m.yBlanco, mat: m.mat, arco: m.arco, mio: false }));
red.on('flechazo', (m) => {
  if (!red.soyAnfitrion) return;
  const c = criaturas.buscar(m.cid);
  if (!c?.viva() || Math.hypot(c.pos.x - m.x, c.pos.z - m.z) > 2.5) return;   // muy lejos de donde dice que pegó
  const golpe = { daño: Math.min(20, Math.max(0, +m.daño || 0)), empuje: Math.min(3, Math.max(0, +m.empuje || 0)), dx: +m.dx || 0, dz: +m.dz || 0 };
  // Un hechizo: el invitado solo dice cuál; la quemadura, el congelado y el empuje salen de los datos del anfitrión.
  if (m.hechizo) Object.assign(golpe, efectoDeHechizo(String(m.hechizo)));
  if (criaturas.dañar(c, golpe, m.de)) red.enviar({ t: 'acierto', para: m.de, aid: m.aid, tipo: c.tipo });
});
red.on('mordida', (m) => { if (jugador?.recibirDano(m.daño, m.x, m.z)) { sfx.mordida(); companeros.mordido(null, m.x, m.z); } });
// Domar: el anfitrión decide la captura con la red y aplica la mordida del compañero de un invitado.
red.on('domar', (m) => { if (red.soyAnfitrion) companeros.alPedirCaptura(m); });
red.on('domado', (m) => companeros.resultado(m.r, m.tipo));
red.on('mordisco', (m) => { if (red.soyAnfitrion) companeros.alMordisco(m); });
red.on('muerte', (m) => procesarMuerte(m));
red.on('enlace', (m) => { enlace = m.enlace; hud.enlace(enlace); });
red.on('anfitrion', () => {
  criaturas.serAnfitrion(red.soyAnfitrion);
  if (red.soyAnfitrion && jugador) hud.toast('Ahora eres el anfitrión: las ratas corren en tu PC', '#ffd27a');
  pintarJugadores();
});
red.on('desconectado', () => {
  for (const id of [...remotos.info.keys()]) { remotos.quitar(id); companeros.quitarRemota(id); }
  criaturas.serAnfitrion(true);
  hud.toast('Se perdió la conexión: sigues jugando solo', '#e57a6a');
  pintarJugadores();
});

// El enlace para invitar (lo abre JUGAR_CON_AMIGOS.bat; tarda unos segundos en aparecer).
async function leerEnlace() {
  if (location.hostname.endsWith('github.io')) return;   // GitHub Pages: sin servidor ni enlace
  try { const e = await (await fetch('/estado', { cache: 'no-store' })).json(); if (e.enlace !== enlace) { enlace = e.enlace; hud.enlace(enlace); } } catch { /* sin servidor */ }
}
leerEnlace();
const relojEnlace = setInterval(() => { if (!enlace && (modo === 'inicio' || modo === 'pausa')) leerEnlace(); }, 3000);

// ---------- entrar ----------
const teclas = new Set();
const bloqueado = () => document.pointerLockElement === lienzo;
function tomarRaton() {
  try { const p = lienzo.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* otro clic lo toma */ }
}
// (13-12) Ctrl esquiva, Espacio salta y Shift corre: lo decidió el dueño porque el juego será descargable en una ventana
// propia. En una pestaña de Chrome, Ctrl con W apretada cierra la pestaña (no se puede frenar); pagehide guarda antes.

// op.nueva: parte de cero aunque ese nombre ya tenga una partida (la portada pregunta antes) y la reemplaza.
async function entrar(op = {}) {
  if (jugador) return empezar();
  const nombre = op.nombre || hud.nombre();
  miNombre = nombre;
  const personaje = op.personaje || hud.aspecto();
  hud.guardarPerfil(nombre, personaje);
  hud.entrando(true);
  iniciarSonido();
  jugador = await crearJugador(escena, mundo, camara, personaje);
  prepararJugador();
  const b = SIN_RED ? null : await red.conectar(nombre, personaje);
  if (b?.lleno) hud.toast(`La cueva está llena (${b.max} de ${b.max}): juegas solo`, '#e57a6a');
  if (b && !b.lleno) {
    for (const j of b.jugadores) if (j.id !== red.id) remotos.conocer(j.id, j);
    if (b.enlace) { enlace = b.enlace; hud.enlace(enlace); }
  }
  if (b?.nombreOcupado) {
    guardadoActivo = false;
    hud.toast(`Ya hay alguien jugando como «${miNombre}»: esta vez tu avance no se guarda. Usa otro nombre.`, '#e57a6a');
  }
  // La partida más nueva entre la del servidor y la de este navegador.
  if (guardadoActivo) {
    const p = op.nueva ? null : [b?.partida, leerLocal()].filter((x) => x?.version === 1).sort((x, y) => (y.guardado || 0) - (x.guardado || 0))[0];
    if (op.nueva) guardarPronto();
    if (cargarPartida(p)) hud.toast(`Partida de ${miNombre} cargada: nivel ${progreso.estado.nivel}, ${bolsa.monedas} monedas`, '#9fd8ff');
    aplicarEfectos();
    jugador.est.vida = jugador.est.vidaMax;
    hud.vida(jugador.est.vida, jugador.est.vidaMax);
    pintarMochila();
    pintarArmas();
    pintarXp();
  }
  criaturas.serAnfitrion(red.soyAnfitrion);
  if (red.soyAnfitrion) await criaturas.poblar();
  pintarJugadores();
  empezar();
}

function empezar() {
  iniciarSonido();
  hud.pantalla('pantalla-inicio', false);
  hud.pantalla('pantalla-pausa', false);
  if (modo === 'inicio') stats.inicio = performance.now();
  modo = 'jugando';
  document.activeElement?.blur?.();   // que Espacio (saltar) no apriete el último botón que se usó
  if (!PRUEBA) tomarRaton();
}
document.getElementById('boton-seguir').onclick = () => { hud.pantalla('pantalla-final', false); empezar(); };
document.addEventListener('pointerlockchange', () => {
  if (!bloqueado()) jugador?.bloquear(false);
  if (!bloqueado() && modo === 'jugando' && !PRUEBA) { modo = 'pausa'; hud.pantalla('pantalla-pausa', true); }
});
document.getElementById('pausa-seguir').onclick = empezar;

// Clic izquierdo ataca; clic derecho MANTENIDO te cubre con el arma en la mano (datos/combate.js → BLOQUEO).
lienzo.addEventListener('mousedown', (e) => {
  if (modo !== 'jugando' || (e.button !== 0 && e.button !== 2)) return;
  if (!bloqueado() && !PRUEBA) { tomarRaton(); return; }
  if (e.button === 2) jugador.bloquear(true);
  else jugador.atacar(criaturas.lista);
});
addEventListener('mouseup', (e) => { if (e.button === 2) jugador?.bloquear(false); });
lienzo.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { if (modo === 'jugando' && bloqueado()) jugador.moverCamaraRaton(e.movementX * ajustes.sensibilidad, e.movementY * ajustes.sensibilidad * (ajustes.invertirY ? -1 : 1)); });

function abrirMesa() {
  modo = 'mesa';
  if (bloqueado()) document.exitPointerLock();
  panelMesa = hud.abrirMesa({
    inv: inventario, desbloqueadas: jugador.desbloqueadas, estado: estadoArmas, martillo: () => bolsa.herramientas.has('martillo'),
    armadura, alArmadura: (id) => fabricarArmadura(id), alFabricar: (id) => fabricar(id), alFabricarObjeto: (id) => fabricarObjeto(id), alAfilar: (id) => afilar(id), alCerrar: cerrarMesa,
  });
}
function cerrarMesa() { hud.cerrarMesa(); panelMesa = null; empezar(); }

// Tiendas: la primera vez se escucha la charla; al terminarla (y desde entonces con E) se abre la tienda.
function abrirTienda(n) {
  modo = 'tienda';
  if (bloqueado()) document.exitPointerLock();
  npcs.terminar(n);
  hud.aviso(null);
  const d = n.d.tienda === 'armas' ? tiendaArmas() : tiendaHerramientas();
  d.alCerrar = cerrarTienda;
  d.alCharla = () => { cerrarTienda(); npcs.hablar(n, tiempo); };
  panelTienda = hud.abrirTienda(d);
}
function cerrarTienda() { hud.cerrarTienda(); panelTienda = null; empezar(); }
const nombreCorto = (n) => n.d.nombre.split(',')[0];

function interactuable() {
  if (!jugador || !jugador.vivo() || jugador.est.estado) return null;
  const p = jugador.pos, z = cueva.zonas, cerca = (q, r) => q && Math.hypot(p.x - q.x, p.z - q.z) < r;
  const bo = bolsas.cercana(p.x, p.z);
  if (bo) return { tipo: 'bolsa', bolsa: bo, texto: `Recoger tu bolsa (${bolsas.resumen(bo)})` };
  const ti = tirados.cercano(p.x, p.z);   // lo que tiraste de la mochila
  if (ti) return { tipo: 'tirado', tirado: ti, texto: `Recoger ${MATERIALES[ti.id].nombre.toLowerCase()} × ${ti.n}` };
  if (enVolcan(p)) {
    const cu = cuerdas.cercana(p, jugador.caida.enSuelo);   // también en el aire: de un salto te agarras
    if (cu) return { tipo: 'cuerda_libre', ...cu, texto: textoCuerda(cu) };
    if (!jugador.caida.enSuelo) return null;   // en el aire, nada más
    const ic = interaccionCaldera(volcan, p, `piso ${piso.id}`);   // la cuerda, la boca de vuelta y la bajada (src/caldera.js)
    if (ic) return ic;
    const n = objetos.masCercano(p.x, p.z, 1.8, p.y);   // las ramas de madera de los bosques
    return n ? { tipo: 'nodo', nodo: n, texto: n.texto } : null;
  }
  if (enLaberinto(p)) {
    const L = laberinto.zonas;
    if (cerca(L.subida, 2.0)) return { tipo: 'subir_caldera', texto: `Subir a ${piso2.nombre} · piso ${piso2.id}` };
    if (cerca(L.puerta, 2.0)) return { tipo: 'puerta_trabada', texto: 'Puerta de hierro trabada' };
    const a = laberinto.antorchaCercana(p.x, p.z, 2.3);
    if (a && !a.prendida) return { tipo: 'tea', antorcha: a, texto: bolsa.herramientas.has('antorcha') ? 'Prender la antorcha del muro' : 'Antorcha apagada (necesitas una antorcha)' };
    const n = objetos.masCercano(p.x, p.z, 1.8);   // los cofres
    return n ? { tipo: 'nodo', nodo: n, texto: n.texto } : null;
  }
  if (enIsla(p)) {
    const n = npcs.enCharla() || npcs.cercano(p.x, p.z);
    if (n) {
      if (n.linea < 0 && n.d.tienda && oidos.has(n.d.id)) return { tipo: 'tienda', npc: n, texto: n.d.tienda === 'armas' ? `Ver las armas de ${nombreCorto(n)}` : `Comerciar con ${nombreCorto(n)}` };
      return { tipo: 'npc', npc: n, texto: n.linea >= 0 ? null : `Hablar con ${n.d.nombre}` };
    }
    if (cerca(isla.zonas.mesa, 2.4)) return { tipo: 'mesa', texto: 'Mesa de trabajo (fabricar)' };
    if (cerca(isla.zonas.entrada, 3.0)) return { tipo: 'entrar', texto: destinosAbiertos().length > 1 ? `Bajar a ${datosIsla.mazmorra} (elegir piso)` : `Bajar a ${datosIsla.mazmorra} · piso ${piso.id}` };
    return null;
  }
  if (cerca(z.salida, 2.4)) return { tipo: 'salir', texto: 'Salir a la playa' };
  if (z.mesa && Math.hypot(p.x - z.mesa.x, p.z - z.mesa.z) < 2.3) return { tipo: 'mesa', texto: 'Mesa de trabajo (fabricar)' };
  if (Math.hypot(p.x - z.escalera.x, p.z - z.escalera.z) < 2.8) return { tipo: 'escalera', texto: `Bajar al ${piso.siguiente.nombre}` };
  const n = objetos.masCercano(p.x, p.z, 1.8);
  if (n && n.tipo === 'piedra' && !bolsa.herramientas.has('picota')) return { tipo: 'nodo', nodo: n, texto: 'Piedra (necesitas una picota)' };
  return n ? { tipo: 'nodo', nodo: n, texto: n.texto } : null;
}

// La cuerda con gancho: E te agarra (desde el gancho, para bajar; desde la cuerda, para subir) y, si es tuya, E apretada
// la recoge. Mientras cuelgas, los controles van en el aviso de abajo.
let esperaE = null;   // E apretada junto a tu cuerda: { cuerda, t }
function textoCuerda({ cuerda: c, donde }) {
  if (esperaE) return 'Recogiendo la cuerda…';
  if (!c.cuelga) return 'Recoger la cuerda';
  return `${donde === 'gancho' ? 'Bajar por la cuerda' : 'Agarrarse de la cuerda'}${c.mia ? ' · mantén apretada para recogerla' : ''}`;
}
function recogerCuerda(c) {
  if (!cabeEnMochila('cuerda', true)) return;
  const hacer = () => { if (cuerdas.recoger(c)) { sfx.recoger(); agregar('cuerda', 1, true); } };
  if (!jugador.recoger({ x: jugador.pos.x + Math.sin(jugador.yaw), z: jugador.pos.z + Math.cos(jugador.yaw) }, hacer)) return;
}
function usarCuerda({ cuerda: c, donde, s }) {
  if (!c.cuelga) { recogerCuerda(c); return; }
  const e = cuerdas.entradas(c);
  const alSalir = (como) => {
    if (como !== 'arriba') return;
    const p = jugador.pos;   // llegó al borde: termina de subir y queda en suelo firme
    if (!c.viva) return;
    jugador.seguirGuion([null, [null, e.borde, Math.max(0.3, (e.borde.y - p.y) / CUERDA.subir)], [e.borde, e.firme, 0.7]], undefined, null, { k: 1, libre: true });
  };
  if (donde === 'cuerda') { const t = cuerdas.tomar(c, s); if (!jugador.colgarse(t, alSalir)) t.soltar(); return; }
  const abajo = e.borde.clone(); abajo.y -= CUERDA_LIBRE.mano + 0.25;
  jugador.seguirGuion([[null, e.borde, 0.7], [e.borde, abajo, 0.6]], Math.atan2(-c.dir.x, -c.dir.z), () => {
    if (!c.viva) return;
    const t = cuerdas.tomar(c, c.borde + 0.3); if (!jugador.colgarse(t, alSalir, true)) t.soltar();
  });
}

function usar() {
  const it = interactuable();
  if (!it) return;
  if (it.tipo === 'npc') {
    if (!npcs.hablar(it.npc, tiempo)) {
      hud.aviso(null);
      if (it.npc.d.tienda) { if (!oidos.has(it.npc.d.id)) { oidos.add(it.npc.d.id); guardarPronto(); } abrirTienda(it.npc); }
    }
  } else if (it.tipo === 'tienda') abrirTienda(it.npc);
  else if (it.tipo === 'entrar') abrirPuerta();   // con más de un piso abierto, pregunta a cuál bajar
  else if (it.tipo === 'salir') viajar('isla');
  else if (it.tipo === 'mesa') abrirMesa();
  else if (it.tipo === 'bolsa') jugador.recoger(it.bolsa, recogerBolsa);
  else if (it.tipo === 'tirado') { if (cabeEnMochila(it.tirado.id, true)) jugador.recoger(it.tirado, recogerTirado); }
  else if (it.tipo === 'escalera') viajar('volcan');   // al piso 2: sales al saliente de La Caldera
  else if (it.tipo === 'subir_piso1') viajar('piso1');
  else if (it.tipo === 'cuerda_libre') usarCuerda(it);
  else if (it.tipo === 'cuerda') {
    const r = recorridoCuerda(volcan, it.que);
    if (jugador.seguirGuion(r.tramos, r.yaw, () => hud.toast(it.que === 'bajar' ? 'Estás en la terraza: la rampa baja hacia el este.' : 'De vuelta en el saliente.', '#cfe6ff'))) {
      hud.toast(it.que === 'bajar' ? 'Bajando por la cuerda…' : 'Subiendo por la cuerda…', '#cfe6ff');
    }
  } else if (it.tipo === 'bajada_piso3') viajar('laberinto');
  else if (it.tipo === 'subir_caldera') viajar('bajada');   // a la boca de la bajada, en el fondo de La Caldera
  else if (it.tipo === 'puerta_trabada') hud.toast('La puerta no se mueve: está trabada desde el otro lado. (El piso 4 todavía se está construyendo.)', '#ffd9a8');
  else if (it.tipo === 'tea') {
    if (!bolsa.herramientas.has('antorcha')) hud.toast('Para prenderla necesitas una antorcha: la vende Tobías en el campamento.', '#e5a33a');
    else if (laberinto.prender(it.antorcha)) { sfx.chispa(); hud.toast('La antorcha prende: ahora alumbra este pasillo.', '#ffd9a8'); }
  }
  else if (it.tipo === 'nodo' && it.nodo.hallazgo) abrirHallazgo(it.nodo);
  else if (it.tipo === 'nodo') {
    if (it.nodo.tipo === 'piedra' && !bolsa.herramientas.has('picota')) { hud.toast('La piedra no se suelta con las manos: necesitas una picota (la vende Tobías)', '#e5a33a'); return; }
    if (!cabeEnMochila(it.nodo.tipo, true)) return;   // mochila llena y es un tipo que no llevas
    jugador.recoger(it.nodo, (n) => { const k = objetos.usarNodo(n); if (k) { agregar(n.tipo, k); sfx.recoger(n.tipo); } });
  }
}

// Cofres y flechas clavadas (datos/hallazgos.js): lo que dan va a la mochila. Con la mochila llena y sin espacio para
// eso, no se abre (avisa). El gesto es el de recoger.
function abrirHallazgo(n) {
  if (!Object.keys(n.hallazgo.da).every((id) => cabeEnMochila(id, true))) return;
  jugador.recoger(n, (q) => {
    const botin = objetos.abrirHallazgo(q);
    if (!botin) return;
    for (const [id, k] of botin) if (k > 0) agregar(id, k);   // «[0, 1]»: a veces no trae de eso
    if (q.hallazgo.modelo === 'cofre') sfx.cofre(); else sfx.recoger();
  });
}

// Entrar o salir de la mazmorra: fundido a negro y la cámara salta con el jugador.
function viajar(destino, inmediato = false) {
  const hacer = () => {
    if (destino === 'cueva') { const q = cueva.zonas.inicio; jugador.saltarA(q.x, q.z + 0.6, -0.5); jugador.cam.pitch = 0.16; if (pisoMax < 1) { pisoMax = 1; guardarPronto(); } }
    else if (destino === 'volcan') {
      // Al saliente, mirando hacia el centro de la caldera. Tu compañero domado espera en su espacio (todavía no
      // sabe andar por las lomas del volcán).
      const q = volcan.zonas.inicio, O = volcan.O;
      jugador.saltarA(q.x, q.z, Math.atan2(-(O.x - q.x), -(O.z - q.z)));
      companeros.guardar(false);
      if (pisoMax < 2) { pisoMax = 2; guardarPronto(); }
      hud.toast(`${piso2.nombre}: la primera bajada es solo con la cuerda (E junto a la estaca).`, '#cfe6ff');
    } else if (destino === 'laberinto') {
      // Al pie de la escalera de la sala de entrada, mirando al norte (hacia adentro). Tu compañero espera, como en La Caldera.
      const q = laberinto.zonas.llegada;
      jugador.saltarA(q.x, q.z, 0);
      companeros.guardar(false);
      if (pisoMax < 3) { pisoMax = 3; guardarPronto(); }
      hud.toast(`${piso3.nombre}: las antorchas apagadas de los muros se prenden con la tuya (E).`, '#ffd9a8');
    } else if (destino === 'bajada') {
      // De vuelta en La Caldera, en la boca de la bajada, mirando hacia el centro del cráter.
      const q = volcan.zonas.bajada, O = volcan.O;
      jugador.saltarA(q.x, q.z, Math.atan2(-(O.x - q.x), -(O.z - q.z)));
    } else if (destino === 'piso1') { const q = cueva.zonas.escalera; jugador.saltarA(q.x, q.z + 2.2, Math.PI); }   // junto a la escalera, mirando al campamento
    else { const q = isla.zonas.entrada; jugador.saltarA(q.x, q.z + 2.4, Math.PI); }
    aplicarAmbiente(zonaDe(jugador.pos));
    sfx.bajar();
  };
  if (inmediato || PRUEBA) hacer(); else hud.fundido(hacer);
}

// La puerta de la mazmorra en la isla (pedido 14-12): si ya llegaste más abajo del piso 1, pregunta a qué piso bajar.
// Cada piso queda abierto desde que llegas a él (pisoMax, que se guarda con la partida).
const DESTINOS = [
  { piso: 1, viaje: 'cueva', titulo: `Piso 1 · ${piso.nombre}`, texto: 'La entrada de la cueva, junto al campamento.' },
  { piso: 2, viaje: 'volcan', titulo: `Piso 2 · ${piso2.nombre}`, texto: 'El saliente sobre el cráter, junto a la cuerda.' },
  { piso: 3, viaje: 'laberinto', titulo: `Piso 3 · ${piso3.nombre}`, texto: 'La sala de entrada, al pie de la escalera.' },
];
const destinosAbiertos = () => DESTINOS.filter((d) => d.piso <= Math.max(1, pisoMax));
let destinosVista = [];
function abrirPuerta() {
  destinosVista = destinosAbiertos();
  if (destinosVista.length < 2) { viajar('cueva'); return; }
  modo = 'destino';
  if (bloqueado()) document.exitPointerLock();
  hud.aviso(null);
  hud.abrirDestino(destinosVista, elegirDestino, cerrarPuerta);
}
function cerrarPuerta() { hud.cerrarDestino(); empezar(); }
function elegirDestino(i) {
  const d = destinosVista[i];
  if (!d) return;
  cerrarPuerta();
  viajar(d.viaje);
}

addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (modo === 'destino') {
    if (e.code === 'Escape' || e.code === 'KeyE') cerrarPuerta();
    const n = /^Digit([1-9])$/.exec(e.code);
    if (n) elegirDestino(+n[1] - 1);
    return;
  }
  if (modo === 'tienda') {
    if (e.code === 'Escape' || e.code === 'KeyE') cerrarTienda();
    return;
  }
  if (modo === 'personaje') {
    if (e.code === 'Escape' || e.code === 'KeyC') cerrarPersonaje();
    return;
  }
  if (modo === 'mesa') {
    if (e.code === 'Escape' || e.code === 'KeyE') cerrarMesa();
    const r = RECETAS.find((x) => `Digit${x.tecla}` === e.code);
    if (r) { fabricar(r.id); panelMesa?.pintar(); }
    const ro = RECETAS_OBJETOS.find((x) => MATERIALES[x.id].usar && `Digit${MATERIALES[x.id].usar.tecla}` === e.code);   // las flechas de madera, solo con clic
    if (ro) { fabricarObjeto(ro.id); panelMesa?.pintar(); }
    return;
  }
  if (modo === 'mochila') {
    if (e.code === 'Escape' || e.code === 'Tab') cerrarMochila();
    return;
  }
  if (modo !== 'jugando') return;
  // Jugando, Ctrl + letra no hace lo del navegador (Ctrl+S guardar, Ctrl+D favoritos…). Ctrl+W/T/N no se pueden
  // frenar en una pestaña; en la ventana propia del juego, sí.
  if (e.ctrlKey || e.code === 'Space') e.preventDefault();   // Espacio tampoco aprieta un botón que haya quedado elegido
  teclas.add(e.code);
  if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.repeat) { const d = jugador.est.dirPedida; jugador.esquivar(d.x, d.z); }
  if (e.code === 'Space' && !e.repeat) jugador.saltar();
  if (e.code === 'KeyE') {
    const it = interactuable();
    if (it?.tipo !== 'cuerda_libre') usar();
    else if (!e.repeat) { if (it.cuerda.mia && it.cuerda.cuelga && jugador.caida.enSuelo) esperaE = { cuerda: it.cuerda, t: 0 }; else usarCuerda(it); }
  }
  if (e.code === 'KeyC') { abrirPersonaje(); return; }
  if (e.code === 'Tab') { abrirMochila(); return; }
  if (e.code === TECLA_HABILIDAD) habilidades.usar(criaturas.lista);
  if (e.code === TECLA_CAMBIAR_HECHIZO && habilidades.cambiarHechizo()) guardarPronto();
  if (e.code === TECLA_RED) companeros.lanzarRed();
  if (e.code === LANZAR_OBJETO.tecla && !e.repeat) lanzar.lanzar();   // G lanza lo marcado en la mochila, o una piedra
  if (e.code === TECLA_COMPANERO) {
    if (enVolcan(jugador.pos)) hud.toast('Tu compañero todavía no baja a la caldera: espera en tu espacio de cazador.', '#bff0c0');
    else if (enLaberinto(jugador.pos)) hud.toast('Tu compañero todavía no baja al laberinto: espera en tu espacio de cazador.', '#bff0c0');
    else companeros.alternar();
  }
  const arma = [PUNOS, ...ARMAS].find((a) => `Digit${a.tecla}` === e.code);
  if (arma && jugador.equipar(arma.id)) pintarArmas();
  const objeto = Object.keys(MATERIALES).find((id) => MATERIALES[id].usar && `Digit${MATERIALES[id].usar.tecla}` === e.code);
  if (objeto) usarObjeto(objeto);
});
addEventListener('keyup', (e) => {
  if (e.code === 'Space' && modo === 'jugando') e.preventDefault();   // un botón elegido se aprieta al soltar Espacio
  teclas.delete(e.code);
  if (e.code === 'KeyE' && esperaE) { esperaE = null; const it = modo === 'jugando' ? interactuable() : null; if (it?.tipo === 'cuerda_libre') usarCuerda(it); }
});
addEventListener('blur', () => { esperaE = null; teclas.clear(); jugador?.bloquear(false); });

// Mochila con Tab (pedido 13-12): ventana aparte; jugando solo, el mundo espera mientras está abierta (como la C).
function abrirMochila() {
  sfx.mochila();
  modo = 'mochila';   // antes de soltar el ratón: si no, soltarlo abre la pausa
  jugador?.bloquear(false);
  if (bloqueado()) document.exitPointerLock();
  pintarMochila();
  hud.abrirMochila(true);
}
function cerrarMochila() { mochilaUI.cancelar(); hud.abrirMochila(false); empezar(); }

const entrada = () => {
  const t = (c) => teclas.has(c);
  return {
    x: (t('KeyD') || t('ArrowRight') ? 1 : 0) - (t('KeyA') || t('ArrowLeft') ? 1 : 0),
    y: (t('KeyW') || t('ArrowUp') ? 1 : 0) - (t('KeyS') || t('ArrowDown') ? 1 : 0),
    correr: t('ShiftLeft') || t('ShiftRight'),   // Shift mantenido corre (esquivar es Ctrl)
    criaturas: criaturas.lista,
  };
};
const quieto = { x: 0, y: 0, correr: false, criaturas: [] };
const oido = crearOido({ sfx, oyente, bucle, cueva, isla, volcan, laberinto, criaturas });   // pasos, criaturas y sonidos del lugar

// ---------- bucle ----------
let tiempo = 0, acumDescanso = 0, proxGota = 2, relojYo = 0, relojRatas = 0;
let esperaFuego = 0, sinDescanso = 0;   // fuego (datos/muerte.js → FUEGO): próxima quemada y rato sin curarse
// Las llamas en que está metido el jugador (pies bajo su alto y el centro dentro de su radio), o null.
function llamasEn(p) {
  const lista = enIsla(p) ? isla.fuegos : (cueva.fuegos ?? []);
  return lista.find((f) => p.y < f.alto && Math.hypot(p.x - f.x, p.z - f.z) < f.r) ?? null;
}

function paso(dt) {
  tiempo += dt;
  if (jugador) { relojGuardar += dt; if (relojGuardar >= 20) { relojGuardar = 0; if (sucio) guardar(); } }
  for (let i = pendientes.length - 1; i >= 0; i--) { pendientes[i].t -= dt; if (pendientes[i].t <= 0) { const f = pendientes[i].fn; pendientes.splice(i, 1); f(); } }
  // Solo se congela el mundo jugando solo; con amigos sigue andando aunque abras la mesa o pauses.
  if (jugador) tirados.actualizar(dt, tiempo);   // también con la mochila abierta: se ve caer lo que tiras
  const mundoActivo = jugador && (solo() ? modo === 'jugando' || modo === 'muerto' : true);
  if (mundoActivo) {
    jugador.actualizar(dt, modo === 'jugando' ? entrada() : quieto);
    remotos.actualizar(dt, (q) => zonaDe(q) === zonaActual);
    if (zonaActual === 'volcan') cuerdas.actualizar(dt, remotos.mapa.values());
    if (esperaE && (esperaE.t += dt) >= CUERDA_LIBRE.mantener) { const c = esperaE.cuerda; esperaE = null; if (c.viva && jugador.vivo() && !jugador.est.estado) recogerCuerda(c); }
    criaturas.actualizar(dt, [jugador, ...remotos.vivos()]);
    proyectiles.actualizar(dt);
    habilidades.actualizar(dt);
    companeros.actualizar(dt, (q) => zonaDe(q) === zonaActual);
    objetos.actualizar(dt, tiempo, jugador, agregar, cabeEnMochila);   // el botín que no cabe se queda en el suelo
    bolsas.actualizar(dt, tiempo);
    if (vendaActiva) {   // la venda devuelve su vida de a poco; se corta si te desmayas o ya estás lleno
      if (!jugador.vivo() || jugador.est.vida >= jugador.est.vidaMax) vendaActiva = null;
      else { const k = Math.min(vendaActiva.resta, vendaActiva.porSeg * dt); curar(k); vendaActiva.resta -= k; if (vendaActiva.resta <= 1e-6) { vendaActiva = null; jugador.est.vida = +jugador.est.vida.toFixed(2); hud.vida(jugador.est.vida, jugador.est.vidaMax); } }
    }
    // Metido en las llamas: quema al entrar y cada FUEGO.cada s mientras sigas adentro (el empujón te saca).
    const llamas = jugador.vivo() ? llamasEn(jugador.pos) : null;
    esperaFuego = Math.max(0, esperaFuego - dt); sinDescanso = Math.max(0, sinDescanso - dt);
    if (llamas && esperaFuego <= 0) {
      esperaFuego = FUEGO.cada; sinDescanso = FUEGO.sinDescanso; acumDescanso = 0;
      jugador.recibirFuego(FUEGO.daño, llamas.x, llamas.z, FUEGO.empuje);
      hud.dano(); sfx.herido(); hud.vida(jugador.est.vida, jugador.est.vidaMax);
      if (jugador.vivo()) hud.toast(`¡Te quemas! −${FUEGO.daño} de vida`, '#ff8a3a');
    }
    const f = enIsla(jugador.pos) ? isla.zonas.fogata : cueva.zonas.fogata;
    const curando = f && jugador.vivo() && sinDescanso <= 0 && Math.hypot(jugador.pos.x - f.x, jugador.pos.z - f.z) < 3.3 && jugador.est.vida < jugador.est.vidaMax;
    hud.descanso(!!curando);
    hud.estamina(jugador.est.estamina, jugador.est.estaminaMax, jugador.est.agotado);
    if (curando) { acumDescanso += dt * progreso.efectos().curacion; if (acumDescanso > 0.7) { acumDescanso = 0; jugador.est.vida = Math.min(jugador.est.vidaMax, Math.floor(jugador.est.vida) + 1); hud.vida(jugador.est.vida, jugador.est.vidaMax); } }
    const it = modo === 'jugando' ? interactuable() : null;
    if (jugador.colgado) hud.aviso('<span class="tecla">W</span> sube · <span class="tecla">S</span> baja · <span class="tecla">A</span> <span class="tecla">D</span> balancean · <span class="tecla">Espacio</span> te suelta', null);
    else hud.aviso(it?.texto || null);
    objetos.resaltar(it?.tipo === 'nodo' ? it.nodo : null, tiempo);
    proxGota -= dt;
    if (proxGota <= 0) { if (zonaActual === 'cueva' || zonaActual === 'laberinto') sfx.gota(); proxGota = 1.5 + Math.random() * 4; }
    // red: mi estado ~15 veces por segundo; las ratas (si soy anfitrión) ~12 veces por segundo
    if (red.conectado) {
      relojYo += dt; relojRatas += dt;
      if (relojYo >= 1 / 15) { relojYo = 0; red.enviar({ ...jugador.estadoRed(), mascota: companeros.estadoRed() }); }
      if (red.soyAnfitrion && relojRatas >= 1 / 12) { relojRatas = 0; if (remotos.cantidad()) red.enviar({ t: 'ratas', l: criaturas.foto() }); }
    }
  }
  if (jugador) { aplicarAmbiente(zonaDe(jugador.pos)); oido.actualizar(dt, zonaActual, jugador, mundoActivo); }
  if (zonaActual === 'cueva') cueva.actualizar(tiempo, dt, jugador?.pos);
  if (zonaActual === 'volcan') volcan.actualizar(tiempo, dt, jugador ? [jugador.pos] : []);   // cascada, nubes, fumarolas y motas de luz
  if (zonaActual === 'laberinto') laberinto.actualizar(tiempo, dt, jugador ? jugador.pos : null);   // fuego y las luces que pasan a las antorchas
  if (zonaActual === 'isla') { isla.actualizar(tiempo, dt, jugador ? [jugador.pos, ...remotos.vivos().filter((r) => enIsla(r.pos)).map((r) => r.pos)] : []); npcs.actualizar(dt, tiempo, jugador && modo !== 'inicio' ? jugador.pos : null, zonaActual === 'isla' && !!jugador); }
  if (jugador) {
    // La antorcha: se ve en la mano dentro de la cueva y alumbra más lejos (con un parpadeo de llama).
    const conLuz = bolsa.herramientas.has('antorcha');
    const bajoTierra = zonaActual === 'cueva' || zonaActual === 'laberinto';
    if (jugador.antorcha !== (conLuz && bajoTierra)) jugador.llevarAntorcha(conLuz && bajoTierra);
    // Pedido 13-12: la antorcha alumbra bastante más (antes 22 de intensidad y 15 m) y parpadea como llama.
    // Es la MISMA luz de siempre (sumar luces en juego recompila los materiales y congela un momento).
    farol.intensity = conLuz ? 40 * (0.88 + 0.08 * Math.sin(tiempo * 13.1) * Math.sin(tiempo * 7.7) + 0.04 * Math.sin(tiempo * 29.3)) : 6;
    farol.distance = conLuz ? 24 : 7.5;
    farol.decay = conLuz ? 1.15 : 1.35;
    if (zonaActual === 'laberinto') {
      lucesCueva[0].intensity = conLuz ? 0.62 : 0.4;   // sin antorcha, hasta el fondo de la cueva se ve más negro
      lucesCueva[1].intensity = conLuz ? 0.5 : 0.32;
      lucesCueva[0].intensity *= piso3.ambiente.luzAmbiente;
      lucesCueva[1].intensity *= piso3.ambiente.luzAmbiente;
      farol.intensity *= piso3.ambiente.farol;
    } else {
      lucesCueva[0].intensity = conLuz ? 0.72 : 0.58;   // sin antorcha, hasta el fondo de la cueva se ve más negro
      lucesCueva[1].intensity = conLuz ? 0.71 : 0.62;
      if (zonaActual === 'cueva') ambienteCueva(dt);
    }
    jugador.actualizarCamara(dt);
    farol.position.set(jugador.pos.x * 0.7 + camara.position.x * 0.3, 2.3, jugador.pos.z * 0.7 + camara.position.z * 0.3);
    if (jugador.antorcha) {
      // Con la antorcha en la mano, la luz se corre hacia la llama: las sombras y el parpadeo salen de ahí.
      jugador.av.tea.getWorldPosition(vTea);
      farol.position.set((farol.position.x + vTea.x) / 2, Math.max(2.4, vTea.y + 0.6), (farol.position.z + vTea.z) / 2);   // un poco más alta: más baja encandilaba al personaje
    }
  } else farol.position.set(camara.position.x, 2.3, camara.position.z - 2);
  sombras.actualizar(dt, zonaActual, jugador?.pos ?? null);   // el cuadrado con sombra sigue al jugador
}

// Con la pestaña visible manda requestAnimationFrame; oculta, un reloj en un Worker (el navegador frena los otros).
let ultimo = performance.now();
function avanzar() { const ahora = performance.now(); const dt = Math.min((ahora - ultimo) / 1000, 0.1); ultimo = ahora; paso(dt); }
let congelado = false;   // solo pruebas: detiene el reloj para sacar una captura exacta
function cuadro() {
  if (!document.hidden && !congelado) { avanzar(); renderer.render(escena, camara); }
  requestAnimationFrame(cuadro);
}
try {
  const tic = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50);'], { type: 'text/javascript' })));
  tic.onmessage = () => { if (document.hidden) avanzar(); };
} catch { /* sin worker: el mundo se frena con la pestaña oculta */ }

hud.listo(PERSONAJES);
portada.listo();
requestAnimationFrame(cuadro);

// ---------- ayudas para pruebas automáticas ----------
window.__juego = {
  listo: true, escena, criaturas, cueva, isla, npcs, objetos, inventario, stats, camara, renderer, red, remotos, viajar, farol,
  volcan, interactuable,   // piso 2 (probar_caldera.mjs)
  laberinto,   // piso 3 (probar_laberinto.mjs)
  sombras,   // sombras del sol (probar_sombras.mjs)
  bolsa, bolsas, estadoArmas, oidos, venderNucleos, comprarHerramienta, comprarArma, afilar, guardar, partidaActual, abrirTienda, cerrarTienda,
  get pisoMax() { return pisoMax; },
  get guardadoActivo() { return guardadoActivo; },
  progreso, subirStat, abrirPersonaje, cerrarPersonaje, proyectiles, comprarMunicion,
  get panelPersonaje() { return panelPersonaje; },
  get panelTienda() { return panelTienda; },
  get zona() { return zonaActual; },
  irIsla: (x, z, yaw) => jugador.saltarA(isla.O.x + x, isla.O.z + z, yaw),
  get jugador() { return jugador; },
  get modo() { return modo; },
  congelar: (si) => { congelado = !!si; },
  abrirPuerta, elegirDestino, cerrarPuerta, get destinos() { return destinosAbiertos().map((d) => d.viaje); },   // la puerta de la isla
  entrar, empezar, usar, fabricar, fabricarArmadura, armadura, fabricarObjeto, usarObjeto, abrirMesa, cerrarMesa, teclas,
  dar: (id, n) => agregar(id, n),
  ir: (s, dx = 0) => { jugador.saltarA(cueva.cx(s) + dx, -s); },
  mirar: (yaw, pitch) => { jugador.cam.yaw = yaw; if (pitch !== undefined) jugador.cam.pitch = pitch; },
  atacar: () => jugador.atacar(criaturas.lista),
  lanzar,   // lanzar con G (probar_lanzar.mjs)
  cuerdas, oido,   // la cuerda con gancho (probar_cuerda.mjs) y lo que suena solo (probar_sonidos.mjs)
  bloquear: (si) => jugador.bloquear(si), abrirMochila, cerrarMochila,   // combate y mochila (probar_combate.mjs)
  mochila: mochilaUI, tirados, tirarDeMochila, recogerTirado,   // mochila en espacios (probar_mochila.mjs)
  habilidades, usarHabilidad: () => habilidades.usar(criaturas.lista),
  companeros, lanzarRed: () => companeros.lanzarRed(), alternarCompanero: () => companeros.alternar(),
  avanzar: (seg, pasoDt = 1 / 60) => { for (let t = 0; t < seg; t += pasoDt) paso(pasoDt); renderer.render(escena, camara); },
};
