// Jugador local en tercera persona: avatar elegido, cámara detrás del hombro, combate y estado para la red.
import * as THREE from 'three';
import { crearAvatar } from './avatar.js';
import { PUNOS, armaPorId } from '../datos/recetas.js';
import { bitsArmadura } from '../datos/armaduras.js';
import { ESTAMINA } from '../datos/progreso.js';
import { ESQUIVA, BLOQUEO, LANZAR, SALTO, GOLPE } from '../datos/combate.js';
import { CUERDA, CUERDA_LIBRE } from '../datos/cuerda.js';
import { anguloHacia, limitar } from './util.js';
import { pasoVertical, nuevoEstadoVertical, reiniciarVertical, GRAVEDAD } from './caldera.js';

const VEL_CAMINAR = 2.4, VEL_CORRER = 4.8, RADIO = 0.4;   // Shift = correr
// Animaciones de ataque que tienen par «_Andando» (torso del ataque + piernas de la caminata, src/personaje_modular.js):
// con ellas se puede caminar a velocidad normal mientras sale el golpe. Hoy, lanzar con el bastón.
const CON_ANDANDO = new Set(['Spellcast_Shoot']);
const COS_BLOQUEO = Math.cos((BLOQUEO.angulo / 2) * Math.PI / 180);

// Parte del recorrido (0-1) al deslizarse por la cuerda: acelera, sigue parejo y frena.
function avanceDeslizando(u) {
  const { partir: p, frenar: q } = CUERDA, v = 1 / (1 - (p + q) / 2);   // v = velocidad pareja, en viajes por viaje
  return u < p ? v * u * u / (2 * p) : u < 1 - q ? v * (u - p / 2) : 1 - v * (1 - u) ** 2 / (2 * q);
}
export async function crearJugador(escena, cueva, camara, personaje = 'picaro') {
  const av = await crearAvatar(escena, personaje);
  const reproducir = av.reproducir;

  const pos = new THREE.Vector3(cueva.zonas.inicio?.x ?? cueva.cx(3), 0, cueva.zonas.inicio?.z ?? -3);
  const empuje = new THREE.Vector3();
  const aire = new THREE.Vector3();   // velocidad en el plano mientras salta
  let topeAire = 0;
  let yawModelo = Math.PI;
  const est = {
    vidaMax: 12, vida: 12,
    estaminaMax: ESTAMINA.base, estamina: ESTAMINA.base, agotado: false, pausaEstamina: 0,
    estado: null, t: 0, golpeHecho: false, colaAtaque: false, indiceAnim: 0, invulnerable: 0, esperaEsquiva: 0,
    dirEsquiva: new THREE.Vector3(), velocidad: 0, nodo: null, alRecoger: null, entregado: false, dirPedida: new THREE.Vector3(),
    especial: null,   // habilidad en curso (datos/habilidades.js), o null si es el golpe normal del arma
    animAtaque: null, animEnCurso: null,   // animación del golpe en curso (y su par «_Andando» si estás caminando)
    pedirBloqueo: false, bloqueando: false, bloqueoRoto: 0, duracionHerido: 0.35,
    pideSalto: 0, sinSuelo: 0,   // salto pedido justo antes de caer · segundos sin suelo bajo los pies
    saltando: false,   // en el aire por un salto con Espacio (no por caerse de un borde)
  };
  let arma = PUNOS;
  // Lo que ponen los stats (main.js los actualiza): velocidad ×, probabilidad de esquivar sola, daño que se resta.
  const mods = { velocidad: 1, esquive: 0, reduccion: 0 };
  const desbloqueadas = new Set(['punos']);
  const cam = { yaw: 0, pitch: 0.32, dist: 4.3 };
  const camPos = new THREE.Vector3();
  let camLista = false;
  const callbacks = { alGolpear: null, alHerido: null, alMorir: null, alEsquivar: null, alBlandir: null, alEsquivarSolo: null, alSinEstamina: null, puedeAtacar: null,
    alDeslizar: null, alEsquivaJusta: null, alBloquear: null, alGuardiaRota: null, alCaer: null };
  // Piso 2 (src/caldera.js): donde el mundo tiene alturas (cueva.suelo(pos) devuelve el volcán), el jugador cae con
  // gravedad y se resbala en lo empinado. En la cueva y la isla el suelo es plano (y = 0), salvo el tope de cajas y barriles (cueva.apoyo).
  const caer = nuevoEstadoVertical();
  const previo = new THREE.Vector3();   // dónde estaba al empezar el cuadro (limitarPos del volcán lo necesita)
  let sueloY = 0;                       // altura del suelo bajo los pies (ahí va la sombra)
  let despegue = 0;                     // altura de los pies al saltar (o al bajarse de una caja caminando)
  let guion = null;                     // recorrido guiado (la cuerda): { tramos, k, t, alTerminar }
  let colgado = null;                   // colgado de una cuerda suelta (src/cuerdas.js): { toma, dif, peso, alSalir }
  let encuadre = 0, yawGuion = 0;       // cámara de la cuerda (0-1) y adónde miraba en el recorrido guiado

  const golpeActual = () => est.especial?.arma ?? arma.arma;
  const animsArma = () => [].concat(golpeActual().anim);
  const duracionAtaque = () => golpeActual().cadencia * 1.5;
  const vivo = () => est.estado !== 'muerto';

  function equipar(id) {
    if (!desbloqueadas.has(id) || !armaPorId(id)) return false;
    // A mitad de un golpe que todavía no cae no se cambia de arma (si no, un puñetazo soltaba una chispa).
    if (est.estado === 'ataque' && !est.golpeHecho) return false;
    arma = armaPorId(id);
    av.equipar(id);
    return true;
  }
  // Armadura puesta (datos/armaduras.js): se ve en el personaje y los demás la reciben con estadoRed.
  let armadura = 0;
  function vestirArmadura(lista) { armadura = bitsArmadura(lista); return av.vestirArmadura(lista); }
  // Antorcha en la mano izquierda (se ve en la cueva; afuera es de día).
  let antorcha = false;
  function llevarAntorcha(si) { antorcha = !!si; av.antorcha(antorcha); }
  const adelanteCamara = () => new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));

  // especial: una habilidad (datos/habilidades.js) en vez del golpe normal del arma. Devuelve true si el golpe empezó.
  function atacar(criaturas = [], especial = null) {
    if (!vivo() || est.estado === 'recoger' || est.estado === 'cuerda' || (est.estado === 'esquiva' && est.t < ESQUIVA.salida)) return false;   // al final de la rodada ya se puede golpear
    if (est.estado === 'ataque' && est.t < golpeActual().cadencia) { if (!especial) est.colaAtaque = true; return false; }
    // Aquí pasan también los golpes encadenados: se cobra la estamina de cada uno.
    if (!especial && callbacks.puedeAtacar?.(arma) === false) return false;   // p. ej. arco sin flechas
    const costo = especial ? especial.estamina : (arma.estamina ?? ESTAMINA.atacar);
    if (costo > 0) {   // la magia va con 0: ni frena la recarga
      if (est.estamina < costo) { callbacks.alSinEstamina?.(); return false; }
      gastarEstamina(costo, false);
    }
    est.especial = especial;
    est.bloqueando = false;
    const g = golpeActual();
    const f = adelanteCamara();
    let mejor = null;
    // Entre los muros de un tramo de pasillos no se apunta a las criaturas de otro pasillo (la roca está al medio).
    const pj = cueva.pasilloEn?.(pos.x, -pos.z) ?? null;
    const otroPasillo = (c) => { if (pj === null) return false; const pc = cueva.pasilloEn(c.pos.x, -c.pos.z); return pc !== null && pc !== pj; };
    // En la caldera (c.y = su suelo): ni la espada ni el arco apuntan a una criatura de otro peldaño.
    const otroPeldano = (c) => Math.abs((c.y ?? 0) - pos.y) > (g.proyectil ? 8 : 2.2);
    // En el laberinto, tampoco a una que está al otro lado de un muro (cueva.vista lo trae el mundo de main.js).
    const tapada = (c) => !!cueva.vista && !cueva.vista(pos, c.pos);
    // Un mímico dormido (c.disfrazada) no se apunta: sería avisar cuál cofre es. Un golpe al frente igual le llega.
    criaturas = criaturas.filter((c) => !otroPasillo(c) && !otroPeldano(c) && !tapada(c) && !c.disfrazada?.());
    if (g.proyectil) {
      // A distancia no hay mira: apunta solo a la criatura más al centro de lo que miras (y más cerca), dentro del alcance.
      let pm = Infinity;
      for (const c of criaturas) {
        if (!c.viva()) continue;
        const dx = c.pos.x - pos.x, dz = c.pos.z - pos.z, d = Math.hypot(dx, dz) || 0.01;
        const ang = Math.acos(limitar((dx * f.x + dz * f.z) / d, -1, 1));
        const puntaje = ang + (d / g.alcance) * 0.35;
        if (d < g.alcance && ang < 0.5 && puntaje < pm) { pm = puntaje; mejor = c; }
      }
    } else {
      let dm = 3.2;
      for (const c of criaturas) {
        if (!c.viva() || (c.d.vuela && c.altura > c.d.vuela.alcanzable)) continue;   // un murciélago en lo alto: no se le apunta con la espada
        const dx = c.pos.x - pos.x, dz = c.pos.z - pos.z, d = Math.hypot(dx, dz);
        if (d < dm && (dx * f.x + dz * f.z) / (d || 1) > Math.cos(1.4)) { dm = d; mejor = c; }
      }
    }
    est.objetivo = mejor;
    yawModelo = mejor ? Math.atan2(mejor.pos.x - pos.x, mejor.pos.z - pos.z) : Math.atan2(f.x, f.z);
    const anims = animsArma();
    est.indiceAnim = (est.indiceAnim + 1) % anims.length;
    const nombre = anims[est.indiceAnim];
    const real = CON_ANDANDO.has(nombre) && est.dirPedida.lengthSq() > 0.01 ? `${nombre}_Andando` : nombre;
    reproducir(real, { una: true, fundido: 0.08, velocidad: av.duracion(real) / duracionAtaque() });
    est.animAtaque = nombre; est.animEnCurso = real;
    est.estado = 'ataque'; est.t = 0; est.golpeHecho = false; est.colaAtaque = false;
    callbacks.alBlandir?.(arma);
    return true;
  }

  // Estamina: correr y esquivar la gastan; se recarga sola tras una pausa sin gastar.
  function gastarEstamina(n, agota = true) {
    est.estamina = Math.max(0, est.estamina - n);
    est.pausaEstamina = ESTAMINA.pausa;
    if (agota && est.estamina <= 0) est.agotado = true;   // solo correr deja agotado; atacar no
  }
  function recargarEstamina(dt) {
    if (est.pausaEstamina > 0) { est.pausaEstamina -= dt; return; }
    est.estamina = Math.min(est.estaminaMax, est.estamina + ESTAMINA.recarga * (est.bloqueando ? BLOQUEO.recarga : 1) * dt);
    if (est.agotado && est.estamina >= est.estaminaMax * ESTAMINA.salirAgotado) est.agotado = false;
  }

  function esquivar(dirX, dirZ) {
    if (!vivo() || est.esperaEsquiva > 0 || est.estado === 'recoger' || est.estado === 'cuerda' || !caer.enSuelo) return;   // en el aire no se rueda
    if (est.estado === 'ataque' && !est.golpeHecho) return;
    if (est.estamina < ESTAMINA.esquivar) { callbacks.alSinEstamina?.(); return; }
    gastarEstamina(ESTAMINA.esquivar);
    const d = new THREE.Vector3(dirX, 0, dirZ);
    if (d.lengthSq() < 0.01) d.set(Math.sin(yawModelo), 0, Math.cos(yawModelo));
    d.normalize();
    est.dirEsquiva.copy(d);
    yawModelo = Math.atan2(d.x, d.z);
    est.estado = 'esquiva'; est.t = 0; est.esperaEsquiva = ESQUIVA.duracion + ESQUIVA.espera; est.bloqueando = false;
    reproducir('Dodge_Forward', { una: true, fundido: 0.05, velocidad: av.duracion('Dodge_Forward') / (ESQUIVA.animacion ?? ESQUIVA.movimiento) });
    callbacks.alEsquivar?.();
  }
  // ¿Está en la ventana sin daño de la rodada? (solo una parte: lo que cae antes o después, pega)
  const enVentanaEsquiva = () => est.estado === 'esquiva' && est.t >= ESQUIVA.invulnerable[0] && est.t <= ESQUIVA.invulnerable[1];
  // Espacio (pedido 13-12): sube SALTO.alto m. Solo de pie, caminando o corriendo, con los pies en el suelo (sin doble
  // salto). Lo vertical lo hace actualizar(): pasoVertical en el volcán; en la cueva y la isla, y = 0 o el tope de una caja.
  // También sale al final de una rodada o después de pegar, un instante después de pasarse de un borde, y si se apretó
  // justo antes de tocar el suelo (SALTO en datos/combate.js).
  function puedeSaltar() {
    if (!vivo() || caer.deslizando || !(caer.enSuelo || (!est.saltando && est.sinSuelo < SALTO.borde))) return false;
    return !est.estado || (est.estado === 'esquiva' && est.t >= ESQUIVA.salida) || (est.estado === 'ataque' && est.golpeHecho && !est.especial);
  }
  function saltar(guardado = false) {
    if (colgado && guardado !== true) return saltarDeCuerda();
    if (!puedeSaltar()) { if (guardado !== true && vivo() && est.estado !== 'cuerda' && est.estado !== 'recoger') est.pideSalto = SALTO.guardado; return false; }
    est.pideSalto = 0;
    if (est.estamina < SALTO.estamina) { callbacks.alSinEstamina?.(); return false; }
    if (SALTO.estamina > 0) gastarEstamina(SALTO.estamina, false);
    // Sale con más velocidad de la que traía, hacia donde va; en el aire la conserva aunque pegue.
    topeAire = Math.max(est.estado === 'esquiva' ? VEL_CORRER * mods.velocidad : est.velocidad, VEL_CAMINAR * mods.velocidad) * SALTO.impulso;
    aire.copy(est.dirPedida).multiplyScalar(topeAire);
    est.estado = null; est.colaAtaque = false;
    caer.enSuelo = false; caer.vy = Math.sqrt(2 * GRAVEDAD * SALTO.alto); caer.desde = pos.y; despegue = pos.y;
    est.saltando = true; est.bloqueando = false;
    reproducir('Jump_Start', { una: true, fundido: 0.06 });
    callbacks.alSaltar?.();
    return true;
  }
  // Clic derecho mantenido: cubrirse con el arma en la mano (también a puño limpio).
  function bloquear(si) { est.pedirBloqueo = !!si; if (!si) est.bloqueando = false; }

  function recoger(nodo, alTerminar) {
    if (!vivo() || est.estado || !caer.enSuelo) return false;
    est.estado = 'recoger'; est.t = 0; est.nodo = nodo; est.alRecoger = alTerminar; est.entregado = false;
    yawModelo = Math.atan2(nodo.x - pos.x, nodo.z - pos.z) || yawModelo;
    reproducir('PickUp', { una: true, fundido: 0.12, velocidad: 1.4 });
    return true;
  }

  function morir() {
    est.estado = 'muerto'; est.t = 0; est.bloqueando = false;
    av.equipar('punos');
    reproducir('Death_A', { una: true, fundido: 0.1 });
    callbacks.alMorir?.();
  }

  // Devuelve true si el golpe entró (para el sonido de mordida); un golpe frenado con la guardia devuelve false.
  function recibirDano(n, desdeX, desdeZ) {
    if (!vivo() || est.invulnerable > 0) return false;
    if (enVentanaEsquiva()) { callbacks.alEsquivaJusta?.(); return false; }   // rodada a tiempo
    if (mods.esquive > 0 && Math.random() < mods.esquive) { est.invulnerable = 0.35; callbacks.alEsquivarSolo?.(); return false; }   // stat Esquive
    const dx = pos.x - desdeX, dz = pos.z - desdeZ, d = Math.hypot(dx, dz) || 1;
    let rota = false;
    if (est.bloqueando && -(dx * Math.sin(yawModelo) + dz * Math.cos(yawModelo)) / d >= COS_BLOQUEO) {
      // Viene de frente y te estás cubriendo: el arma frena parte del daño a cambio de estamina.
      const costo = BLOQUEO.estaminaGolpe + BLOQUEO.estaminaPorDaño * n;
      if (est.estamina >= costo) {
        gastarEstamina(costo, false);
        const resto = +(n * (1 - (arma.bloqueo ?? 0.5)) * (1 - mods.reduccion)).toFixed(2);
        est.vida = Math.max(0, +(est.vida - resto).toFixed(2));
        est.invulnerable = 0.35;
        empuje.set((dx / d) * 1.6, 0, (dz / d) * 1.6);
        callbacks.alBloquear?.(n, resto);
        if (est.vida <= 0) morir();
        return false;
      }
      // Sin estamina para frenarlo: la guardia se rompe, pega entero y quedas aturdido un momento.
      rota = true;
      est.bloqueando = false; est.bloqueoRoto = BLOQUEO.roto;
      est.estamina = 0; est.agotado = true; est.pausaEstamina = ESTAMINA.pausa;
      callbacks.alGuardiaRota?.();
    }
    est.vida = Math.max(0, +(est.vida - n * (1 - mods.reduccion)).toFixed(2));   // stat Resistencia
    est.invulnerable = 0.6;
    empuje.set((dx / d) * 3, 0, (dz / d) * 3);
    if (est.vida <= 0) morir();
    else if ((est.estado !== 'ataque' && est.estado !== 'cuerda') || rota) {   // colgado de la cuerda no se suelta
      // También interrumpe una rodada fuera de su ventana sin daño.
      est.estado = 'herido'; est.t = 0; est.duracionHerido = rota ? 0.8 : 0.35;
      reproducir('Hit_A', { una: true, fundido: 0.06, velocidad: rota ? 0.85 : 1.3 });
    }
    callbacks.alHerido?.(n);
    return true;
  }

  // Daño por caída (src/caldera.js): sin esquiva, guardia ni Resistencia, y sin empujón.
  function recibirCaida(n) {
    if (!vivo() || !(n > 0)) return;
    est.vida = Math.max(0, +(est.vida - n).toFixed(2));
    est.bloqueando = false;
    if (est.vida <= 0) morir();
    else if (est.estado !== 'cuerda') {
      est.estado = 'herido'; est.t = 0; est.duracionHerido = 0.5;
      reproducir('Hit_A', { una: true, fundido: 0.06, velocidad: 0.9 });
    }
  }
  // Quemadura (main.js con datos/muerte.js → FUEGO): como la caída, sin esquiva, guardia ni Resistencia, pero con un
  // empujón hacia afuera de las llamas (desde x, z) para no quedarse adentro.
  function recibirFuego(n, desdeX, desdeZ, fuerza) {
    if (!vivo() || !(n > 0)) return;
    let dx = pos.x - desdeX, dz = pos.z - desdeZ, d = Math.hypot(dx, dz);
    if (d < 0.05) { dx = -Math.sin(yawModelo); dz = -Math.cos(yawModelo); d = 1; }   // justo al medio: hacia atrás
    empuje.set((dx / d) * fuerza, 0, (dz / d) * fuerza);
    recibirCaida(n);
  }

  // La cuerda: sigue los tramos [desde, hasta, segundos] sin gravedad y de cara a `yawMirar`; al terminar queda
  // de pie donde acaba el último tramo. Mientras cuelga no ataca, no esquiva ni recoge.
  // Bajando se desliza: parte, toma velocidad y frena al llegar (datos/cuerda.js); subiendo va mano sobre mano.
  // op.k: empieza en ese tramo, ya con las manos en la cuerda. op.libre: la cámara no se corre sola.
  function seguirGuion(tramos, yawMirar, alTerminar, op = {}) {
    if (!vivo() || est.estado || !tramos?.length) return false;
    tramos[op.k ?? 0][0] = pos.clone();
    const [a,b] = tramos[1];
    guion = { tramos, k: op.k ?? 0, t: 0, libre: !!op.libre, alTerminar, cima: Math.max(a.y,b.y), camInicial: cam.yaw,
      pendiente: Math.hypot(b.x-a.x,b.z-a.z)/Math.abs(b.y-a.y), peso: 0, desliza: b.y < a.y };
    est.estado = 'cuerda'; est.t = 0; est.bloqueando = false; est.saltando = false;
    if (yawMirar !== undefined) yawModelo = yawMirar;
    reproducir('Walking_A', { fundido: 0.15 });
    return true;
  }

  // Colgarse de una cuerda suelta (src/cuerdas.js → tomar): la cuerda manda dónde estás; W sube, S se desliza, A y D
  // balancean y Espacio te suelta. alSalir(como): 'arriba' (llegó al borde), 'abajo' (pisó el suelo) o 'suelta'.
  function colgarse(toma, alSalir, desdeGuion = false) {
    if (!vivo() || est.estado) return false;
    colgado = { toma, alSalir, dif: pos.clone().sub(toma.pos), peso: desdeGuion ? 1 : 0 };
    est.estado = 'cuerda'; est.t = 0; est.bloqueando = false; est.saltando = false; est.pideSalto = 0;
    empuje.set(0, 0, 0); reiniciarVertical(caer);
    if (desdeGuion) cam.yaw = yawGuion;
    reproducir('Unarmed_Idle', { fundido: 0.16 });
    return true;
  }
  function dejarCuerda(como) {
    if (!colgado) return;
    const c = colgado; colgado = null;
    c.toma.soltar();
    if (est.estado === 'cuerda') est.estado = null;
    if (como !== 'abajo') { caer.enSuelo = false; caer.vy = 0; caer.desde = pos.y; }
    c.alSalir?.(como);
  }
  // Se suelta con el vuelo que traía la cuerda, un poco hacia afuera de la pared.
  function saltarDeCuerda() {
    if (est.estado !== 'cuerda') return false;
    const v = colgado.toma.velocidad(), yaw = colgado.toma.yaw, S = CUERDA_LIBRE.salto;
    dejarCuerda('suelta');
    aire.set(v.x - Math.sin(yaw) * S.fuera, 0, v.z - Math.cos(yaw) * S.fuera);
    topeAire = Math.max(VEL_CORRER, aire.length());
    caer.vy = S.sube + limitar(v.y, -4, 3); est.saltando = true; est.t = 0;
    reproducir('Jump_Start', { una: true, fundido: 0.06 });
    callbacks.alSaltar?.();
    return true;
  }

  function revivir() {
    dejarCuerda('suelta');
    est.vida = est.vidaMax; est.estado = null; est.t = 0; est.invulnerable = 1.5;
    est.estamina = est.estaminaMax; est.agotado = false; est.pausaEstamina = 0;
    est.bloqueando = false; est.bloqueoRoto = 0; est.saltando = false;
    guion = null; reiniciarVertical(caer);
    pos.set(cueva.zonas.inicio?.x ?? cueva.cx(3), 0, cueva.zonas.inicio?.z ?? -3);
    yawModelo = Math.PI; cam.yaw = 0; camLista = false;
    equipar(desbloqueadas.has(arma.id) ? arma.id : 'punos');
  }

  const tmp = new THREE.Vector3();
  function actualizar(dt, entrada) {
    previo.copy(pos);   // antes de cualquier movimiento (rodada y empujón incluidos)
    est.t += dt;
    est.invulnerable = Math.max(0, est.invulnerable - dt);
    est.esperaEsquiva = Math.max(0, est.esperaEsquiva - dt);
    est.bloqueoRoto = Math.max(0, est.bloqueoRoto - dt);
    est.estamina = Math.min(est.estamina, est.estaminaMax);
    // La guardia se sostiene solo de pie o caminando (no a mitad de un golpe, rodando ni aturdido).
    est.bloqueando = est.pedirBloqueo && vivo() && !est.estado && est.bloqueoRoto <= 0 && !est.saltando;

    if (colgado && est.estado !== 'cuerda') dejarCuerda('suelta');   // se desmayó colgado: cae
    if (colgado) {
      const c = colgado, d = adelanteCamara();   // A y D, según mira la cámara (d gira 90° a la derecha)
      const fin = c.toma.paso(dt, entrada.y, -d.z * entrada.x, d.x * entrada.x);
      c.dif.multiplyScalar(Math.exp(-dt * 11)); c.peso = Math.min(1, c.peso + dt * 6);
      pos.copy(c.toma.pos).add(c.dif);
      yawModelo += anguloHacia(yawModelo, c.toma.yaw) * Math.min(1, dt * 14);
      if (c.toma.post.desliza) callbacks.alDeslizar?.(Math.min(1, c.toma.vel / CUERDA.bajar));
      est.velocidad = 0; est.dirPedida.set(0, 0, 0);
      reproducir('Unarmed_Idle', { fundido: 0.16 });
      recargarEstamina(dt);
      if (fin) dejarCuerda(fin);
      if (fin === 'abajo') pos.y = Math.max(pos.y, cueva.suelo?.(pos)?.altura(pos.x, pos.z) ?? pos.y);
      sueloY = cueva.suelo?.(pos)?.altura(pos.x, pos.z) ?? 0;
      av.colocar(pos, yawModelo, true, sueloY);
      av.actualizar(dt, posturaCuerda());
      return;
    }
    if (est.estado === 'cuerda' && guion) {
      // Colgado de la cuerda: avanza por los tramos (sin gravedad ni choques) y al final queda de pie.
      const [a, b, dur] = guion.tramos[guion.k];
      guion.t += dt / dur;
      const u = Math.min(1, guion.t);
      if (guion.k === 1 && guion.desliza) {
        pos.lerpVectors(a, b, avanceDeslizando(u));
        reproducir('Unarmed_Idle', { fundido: 0.16 });
        guion.peso = 1;
        callbacks.alDeslizar?.(Math.min(1, u / CUERDA.partir, (1 - u) / CUERDA.frenar));
      } else if (guion.k === 1) {
        // Un pequeño impulso por cada agarre, sin cambiar la duración del viaje.
        const fase = u * Math.abs(b.y-a.y) * 4 * Math.PI;
        pos.lerpVectors(a,b,u - 0.32*Math.sin(fase)/(Math.abs(b.y-a.y)*4*Math.PI));
        reproducir('Unarmed_Idle', { fundido: 0.16 });
        guion.peso = 1;
      } else {
        pos.lerpVectors(a,b,u*u*(3-2*u));
        guion.peso = THREE.MathUtils.smoothstep(guion.k === 0 ? u : 1-u,0.4,1);
        reproducir('Walking_A', { fundido: 0.16 });
      }
      if (guion.t >= 1) { guion.k++; guion.t = 0; }
      if (guion.k >= guion.tramos.length) {
        const fin = guion.alTerminar;
        guion = null; est.estado = null; reiniciarVertical(caer);
        fin?.();
      }
      est.velocidad = 0; est.dirPedida.set(0, 0, 0);
      recargarEstamina(dt);
      av.colocar(pos, yawModelo, true);
      av.actualizar(dt, posturaCuerda());
      return;
    }

    const f = adelanteCamara(), r = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const dir = new THREE.Vector3().addScaledVector(f, entrada.y).addScaledVector(r, entrada.x);
    const mueve = dir.lengthSq() > 0.01;
    if (mueve) dir.normalize();
    est.dirPedida.copy(dir);

    let vel = 0;
    if (est.estado === 'ataque') {
      const dur = duracionAtaque();
      if (!est.golpeHecho && est.t >= golpeActual().golpeEn * dur) { est.golpeHecho = true; callbacks.alGolpear?.(pos, yawModelo, golpeActual(), est.objetivo, est.especial); }
      if (CON_ANDANDO.has(est.animAtaque)) {
        // Lanzar con el bastón: se camina a velocidad normal (sin correr) y las piernas pasan a la caminata sin
        // cortar el gesto (el clip «_Andando» parte en el mismo punto del lanzamiento).
        vel = mueve ? VEL_CAMINAR * mods.velocidad * LANZAR.velocidad : 0;
        const quiere = mueve ? `${est.animAtaque}_Andando` : est.animAtaque;
        if (quiere !== est.animEnCurso) {
          const a = av.accion, frac = a ? Math.min(1, a.time / a.getClip().duration) : 0, d = av.duracion(quiere);
          reproducir(quiere, { una: true, fundido: 0.12, velocidad: d / dur, tiempo: frac * d });
          est.animEnCurso = quiere;
        }
      } else vel = mueve ? VEL_CAMINAR * mods.velocidad * GOLPE.velocidad : 0;
      if (est.t >= golpeActual().cadencia) {
        if (est.colaAtaque) { est.estado = null; atacar(entrada.criaturas); }
        else if (mueve || est.t >= dur) { est.estado = null; }
      }
    } else if (est.estado === 'esquiva') {
      // Avanza frenando durante `movimiento`; el resto es la recuperación (quieto y sin ventana de invulnerabilidad).
      if (est.t < ESQUIVA.movimiento) {
        tmp.copy(est.dirEsquiva).multiplyScalar(ESQUIVA.velocidad * Math.max(0.15, 1 - est.t / ESQUIVA.movimiento));
        pos.addScaledVector(tmp, dt);
      }
      // Pasada la ventana sin daño, apretar una dirección corta el final y sigues caminando o corriendo en este mismo
      // cuadro (pedido 13-12: «se pausa después para poder seguir caminando»).
      if (est.t >= ESQUIVA.duracion || (mueve && est.t >= ESQUIVA.salida)) est.estado = null;
    } else if (est.estado === 'recoger') {
      if (!est.entregado && est.t >= 0.5) { est.entregado = true; est.alRecoger?.(est.nodo); }
      if (est.t >= 0.92) est.estado = null;
    } else if (est.estado === 'herido') {
      if (est.t >= est.duracionHerido) est.estado = null;
    }

    let gasto = false;
    if (!est.estado) {
      const bloquea = est.bloqueando;
      const corre = mueve && entrada.correr && !est.agotado && !bloquea;
      if (corre) { gastarEstamina(ESTAMINA.correr * dt); gasto = true; }
      vel = mueve ? (corre ? VEL_CORRER : VEL_CAMINAR) * mods.velocidad * (bloquea ? BLOQUEO.velocidad : 1) : 0;
      const armado = arma.id !== 'punos';
      if (est.saltando) { if (caer.vy < 0) reproducir('Jump_Loop', { fundido: 0.2 }); }   // subiendo sigue Jump_Start
      else if (!caer.enSuelo && !caer.deslizando && caer.vy < -4) reproducir('Jump_Loop', { fundido: 0.15 });   // cayendo
      else if (bloquea) reproducir(mueve ? 'Block_Andando' : 'Block', { fundido: 0.12, velocidad: mueve ? BLOQUEO.velocidad * mods.velocidad : 1 });   // el clip ya trae el paso de 0,85 s
      else if (!mueve) reproducir(armado ? 'Idle' : 'Unarmed_Idle', { fundido: 0.2 });
      else if (corre) reproducir('Running_A', { fundido: 0.15, velocidad: 1.05 });
      else reproducir('Walking_A', { fundido: 0.2, velocidad: 1.25 });
    }
    if (!gasto && vivo()) recargarEstamina(dt);
    if (est.bloqueando) yawModelo += anguloHacia(yawModelo, Math.atan2(f.x, f.z)) * Math.min(1, dt * 12);   // la guardia mira adonde mira la cámara
    else if (mueve && vel > 0 && est.estado !== 'ataque') yawModelo += anguloHacia(yawModelo, Math.atan2(dir.x, dir.z)) * Math.min(1, dt * 12);
    if (est.saltando) {
      if (est.estado === 'herido' || !vivo()) aire.multiplyScalar(Math.exp(-dt * 7));
      else if (mueve) { tmp.copy(dir).multiplyScalar(topeAire).sub(aire); aire.addScaledVector(tmp, Math.min(1, SALTO.control * dt / (tmp.length() || 1))); }
      else aire.multiplyScalar(Math.exp(-dt * 1.5));
      pos.addScaledVector(aire, dt);
      vel = Math.min(vel, topeAire);
    } else pos.addScaledVector(dir, vel * dt);
    est.velocidad = vel;
    pos.addScaledVector(empuje, dt);
    empuje.multiplyScalar(Math.exp(-dt * 8));
    cueva.limitarPos(pos, RADIO, previo);
    if (!caer.enSuelo && pos.y > caer.desde) caer.desde = pos.y;   // una caída se mide desde lo más alto (como en La Sima)
    const suelo = cueva.suelo?.(pos);
    if (suelo) {
      const metros = pasoVertical(suelo, pos, caer, dt, (q, de) => cueva.limitarPos(q, RADIO, de));
      if (metros > 0) callbacks.alCaer?.(metros);
    } else {   // suelo plano (cueva, isla): la arena, o el tope de una caja o un barril (cueva.apoyo → src/isla.js)
      const piso = cueva.apoyo?.(pos) ?? 0;
      if (caer.enSuelo && pos.y - piso > 0.02) { caer.enSuelo = false; caer.vy = 0; caer.desde = pos.y; despegue = pos.y; }   // se bajó caminando
      if (caer.enSuelo) pos.y = piso;
      else {
        caer.vy -= GRAVEDAD * dt;
        pos.y += caer.vy * dt;
        // Bajando, aterriza en lo que tenga debajo (hasta un PASO más arriba: se alcanza a agarrar el borde).
        // Subiendo, trepa: si los pies acaban de pasar el tope de algo más alto que donde saltó, queda parado ahí.
        // Sin esto, caminando hacia una caja el salto te pasaba por encima y caías al otro lado.
        if (caer.vy <= 0 ? pos.y <= piso : piso > despegue + 0.1 && pos.y >= piso && pos.y - piso < 0.15) { pos.y = piso; reiniciarVertical(caer); }
      }
    }
    if (est.saltando && caer.enSuelo) est.saltando = false;
    est.sinSuelo = caer.enSuelo ? 0 : est.sinSuelo + dt;
    if (est.pideSalto > 0) { est.pideSalto -= dt; if (caer.enSuelo) saltar(true); }
    // La sombra va en el suelo de abajo (la arena, la caja o la ladera del volcán), no a la altura de los pies.
    sueloY = suelo ? suelo.altura(pos.x, pos.z) : (cueva.apoyo?.(pos, 0.02) ?? 0);

    av.colocar(pos, yawModelo, !(est.invulnerable > 0 && est.estado !== 'muerto' && Math.floor(est.invulnerable * 14) % 2 === 1), sueloY);
    av.actualizar(dt);
  }

  function moverCamaraRaton(dx, dy) {
    cam.yaw -= dx * 0.0024;
    cam.pitch = limitar(cam.pitch + dy * 0.002, -0.3, 1.05);
  }

  const objetivo = new THREE.Vector3(), deseada = new THREE.Vector3();
  function actualizarCamara(dt) {
    // Encuadre de tres cuartos. El ratón sigue libre y se recupera la vista al soltar.
    let yaw = cam.yaw, mezcla = 0;
    if (guion && !guion.libre && est.estado === 'cuerda') {
      const atras = yawModelo + Math.PI;
      const lado = anguloHacia(atras,guion.camInicial) > 0 ? 1 : -1;
      mezcla = guion.k === 1 ? 1 : THREE.MathUtils.smoothstep(guion.k === 0 ? guion.t : 1-guion.t,0,1);
      yaw += mezcla * anguloHacia(guion.camInicial,atras + lado*1.12);
      yawGuion = yaw;
    }
    // En la cuerda suelta la cámara es libre: solo cambia de a poco el encuadre.
    encuadre = guion && !guion.libre ? mezcla : encuadre + ((colgado ? 1 : 0) - encuadre) * (1 - Math.exp(-dt * 6));
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const hombro = 0.55*(1-encuadre), distancia = cam.dist-(colgado || guion?.libre ? 0.5 : 1.25)*encuadre;
    objetivo.set(pos.x + rx*hombro, pos.y + 1.5-0.48*encuadre, pos.z + rz*hombro);
    const pitch = cam.pitch-0.17*encuadre;
    deseada.set(objetivo.x - rz*distancia*Math.cos(pitch), objetivo.y + distancia*Math.sin(pitch), objetivo.z + rx*distancia*Math.cos(pitch));
    cueva.limitarCamara(deseada, objetivo);   // objetivo = la cabeza: en el volcán, la cámara no se mete en la roca
    if (!camLista) { camPos.copy(deseada); camLista = true; }
    else camPos.lerp(deseada, 1 - Math.exp(-dt * 16));
    camara.position.copy(camPos);
    camara.lookAt(objetivo);
  }

  // Teletransporte (entrar o salir de la mazmorra): la cámara salta con el jugador en vez de cruzar el mapa.
  function saltarA(x, z, yawCamara) {
    dejarCuerda('suelta');
    const s = cueva.suelo?.({ x, y: 0, z });
    pos.set(x, s ? s.altura(x, z) : 0, z);   // parado en el suelo: viajar no cuenta como caída
    guion = null; reiniciarVertical(caer); est.saltando = false;
    if (est.estado === 'cuerda') est.estado = null;
    if (yawCamara !== undefined) { cam.yaw = yawCamara; yawModelo = yawCamara + Math.PI; }
    camLista = false;
  }

  function posturaCuerda() {
    if (colgado) { const p = colgado.toma.post; return { resto: p.resto, pendiente: +p.pendiente.toFixed(3), lado: +p.lado.toFixed(3), peso: colgado.peso, desliza: p.desliza, c: p.c, s: p.s }; }
    if (!guion || est.estado !== 'cuerda') return null;
    const resto = guion.cima-pos.y;
    return { resto: +resto.toFixed(3), pendiente: guion.pendiente, peso: guion.peso, desliza: guion.desliza ? 1 : 0 };
  }

  // Lo que se manda a los demás jugadores ~15 veces por segundo.
  function estadoRed() {
    const g = av.registro;
    return { t: 'yo', armadura: armadura || undefined, cuerda: posturaCuerda() ?? undefined, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), yaw: +yawModelo.toFixed(2), anim: g.anim, n: g.n, una: g.una, vel: g.vel, arma: arma.id, luz: antorcha ? 1 : 0, vida: +est.vida.toFixed(1), max: est.vidaMax, muerto: !vivo() };
  }

  return {
    pos, cam, est, callbacks, desbloqueadas, RADIO, personaje, saltarA, av, mods,
    get arma() { return arma; },
    get yaw() { return yawModelo; },
    get antorcha() { return antorcha; },
    vivo, equipar, vestirArmadura, llevarAntorcha, atacar, esquivar, saltar, bloquear, recoger, recibirDano, revivir, actualizar, moverCamaraRaton, actualizarCamara, estadoRed,
    enVentanaEsquiva, recibirCaida, recibirFuego, seguirGuion, colgarse, get colgado() { return colgado?.toma ?? null; },
    get sueloY() { return sueloY; },   // altura del suelo bajo los pies (la sombra; las pruebas)
    get caida() { return caer; },
    animaciones: () => av.nombres(),
    pesos: () => av.pesos(),
  };
}
