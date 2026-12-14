// Criaturas del piso. Dos modos:
//  - anfitrión: las simula (deambulan, persiguen al jugador más cercano, muerden por turnos) y manda fotos del estado.
//  - espejo (invitados): solo las dibujan, siguiendo las fotos que manda el anfitrión.
// Si el anfitrión se va, el nuevo anfitrión sigue simulando desde donde estaban.
import * as THREE from 'three';
import { copia, crearAnimador } from './recursos.js';
import { CRIATURAS, ATURDIDO } from '../datos/criaturas.js';
import { azarConSemilla, anguloHacia } from './util.js';
import { VISTA, ESPALDA } from '../datos/habilidades.js';
import { volar, alcanzable } from './vuelo.js';
import { crearReaparicion } from './reaparicion.js';
import { formaCriatura } from './formas_criaturas.js';

const MAX_ATACANTES = 2;   // por jugador
// 'huye' va al final: la foto de red manda el número del estado.
const ESTADOS = ['quieto', 'deambula', 'persigue', 'ataca', 'acecha', 'herida', 'muerta', 'huye'];
const MAX_DESNIVEL = 2.2;  // más diferencia de altura que esto (m): no se muerden, no se pegan ni se empujan
const DESNIVEL_VER = 6;    // más que esto (un saliente sobre el fondo): ni se ven

// cueva: el terreno donde viven. En la cueva basta la cueva; para el piso 2, main.js pasa un «terreno» que además
// trae grupoDe(x, z) (en qué grupo va cada una), altura(x, z) (su suelo) y un limitarPos(p, r, previo) para cada piso.
export async function crearCriaturas(escena, cueva, piso, camara) {
  const rng = azarConSemilla(piso.semilla + 5);
  const lista = [];
  const porId = new Map();
  const medidas = {};
  const callbacks = { alMorir: null, alChillar: null, alMorder: null, alEspalda: null };
  const limiteCamp = cueva.zonas.finCampamento + 0.6;
  let anfitrion = true, siguienteId = 1;
  const creando = new Set();

  async function medir(tipo) {
    if (medidas[tipo]) return medidas[tipo];
    const d = CRIATURAS[tipo];
    const { escena: m } = d.forma ? formaCriatura(d.forma) : await copia(d.modelo);
    m.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(m, true);
    const tam = caja.getSize(new THREE.Vector3());
    const escala = d.largo / Math.max(tam.x, tam.z);
    medidas[tipo] = { escala, caja, largoAxis: tam.x > tam.z ? 'x' : 'z', alto: tam.y * escala };
    return medidas[tipo];
  }

  const geoBarra = new THREE.PlaneGeometry(0.8, 0.08);
  const geoRelleno = new THREE.PlaneGeometry(0.8, 0.08); geoRelleno.translate(0.4, 0, 0);

  async function crear(tipo, x, z, id = null) {
    const d = CRIATURAS[tipo];
    const med = await medir(tipo);
    const { escena: m, animaciones } = d.forma ? formaCriatura(d.forma) : await copia(d.modelo);   // forma: hecha en código
    const mats = [];
    m.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        o.material = o.material.clone();
        if (o.material.name === 'Grey') o.material.color = new THREE.Color('#6b5b50');
        if (d.colores?.[o.material.name]) o.material.color = new THREE.Color(d.colores[o.material.name]);
        o.material.roughness = 0.85; o.material.metalness = 0;
        mats.push(o.material);
      }
    });
    m.scale.multiplyScalar(med.escala);
    const c0 = med.caja.getCenter(new THREE.Vector3());
    m.position.set(-c0.x * med.escala, -med.caja.min.y * med.escala, -c0.z * med.escala);
    const cuerpo = new THREE.Group(); cuerpo.add(m);
    cuerpo.rotation.y = (med.largoAxis === 'x' ? Math.PI / 2 : 0) + (d.giro || 0);
    const g = new THREE.Group(); g.add(cuerpo);
    g.rotation.order = 'YXZ';   // primero mira hacia donde va; el tambaleo de un golpe la inclina sobre su propio eje
    (cueva.grupoDe?.(x, z) ?? escena).add(g);   // en la caldera va en su grupo (si no, se escondería con la cueva)

    const sombra = new THREE.Mesh(new THREE.CircleGeometry(d.largo * 0.38, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2; sombra.position.y = 0.025; sombra.scale.set(0.7, 1.3, 1);
    sombra.userData.sombraRedonda = true;   // en la caldera se apaga: ahí la sombra es real (src/sombras.js)
    g.add(sombra);

    const barra = new THREE.Group();
    const fondo = new THREE.Mesh(geoBarra, new THREE.MeshBasicMaterial({ color: 0x220a0a, depthTest: false, transparent: true, opacity: 0.8 }));
    const relleno = new THREE.Mesh(geoRelleno, new THREE.MeshBasicMaterial({ color: 0xe0453a, depthTest: false }));
    relleno.position.set(-0.4, 0, 0.001);
    barra.add(fondo, relleno); fondo.renderOrder = 10; relleno.renderOrder = 11;
    barra.position.y = med.alto + 0.45; barra.visible = false;
    g.add(barra);

    const anim = crearAnimador(m, animaciones);
    const c = {
      id: id ?? siguienteId++, tipo, d, g, anim, mats, barra, relleno,
      pos: new THREE.Vector3(x, 0, z), yaw: rng() * Math.PI * 2, vida: d.vida,
      estado: 'quieto', t: 0, espera: 0.5 + rng() * 2.5, casa: { x, z }, objetivo: null, presa: null,
      empuje: new THREE.Vector3(), golpeHecho: false, verBarra: 0, flash: 0, chillo: false, golpes: 0, ultimoGolpe: null,
      red: null, estadoVisto: 'quieto', golpesVistos: 0,
      // golpes recibidos (aturdir): calma = segundos sin morder; firme = segundos en que los golpes no la frenan;
      // cadena = golpes encadenados; desdeGolpe = segundos desde el último.
      calma: 0, firme: 0, cadena: 0, desdeGolpe: 99,
      // vuelo (src/vuelo.js): cuerpo sube y baja dentro de g; altura = metros sobre el suelo (0 si camina)
      cuerpo, sombra, barraY: med.alto + 0.45, altura: d.vuela ? (d.vuela.alto ?? 0) : 0, aleteo: rng() * 10,
      // y: altura del suelo donde está (0 en la cueva); hundido: lo que se hunde al morir (antes de desaparecer).
      y: cueva.altura?.(x, z) ?? 0, hundido: 0,
      viva() { return this.vida > 0; },
    };
    if (id !== null) siguienteId = Math.max(siguienteId, id + 1);
    anim.reproducir(d.anim.quieto);
    lista.push(c); porId.set(c.id, c);
    return c;
  }

  function quitar(c) {
    c.g.parent?.remove(c.g);
    const i = lista.indexOf(c); if (i >= 0) lista.splice(i, 1);
    porId.delete(c.id);
    reaparicion.seFue(c);
  }

  // Aparición según el piso y reaparición de cada una en su lugar (solo el anfitrión): src/reaparicion.js.
  const reaparicion = crearReaparicion({ piso, cueva, rng, crear: (tipo, x, z) => crear(tipo, x, z) });
  const poblar = () => reaparicion.poblar();

  // El golpe la frena (datos/criaturas.js → ATURDIDO): corta la mordida que venía, la deja tambaleando y sin morder un
  // rato, y no le acorta la pausa que ya llevaba después de morder. Tras varios golpes encadenados se planta.
  function aturdir(c) {
    if (c.firme > 0) return;
    const A = ATURDIDO;
    c.cadena = c.desdeGolpe < A.ventana ? c.cadena + 1 : 1;
    c.desdeGolpe = 0;
    const pausa = c.estado === 'acecha' ? c.d.espera - c.t : c.estado === 'ataca' && c.golpeHecho ? c.d.espera : 0;
    c.calma = Math.max(c.calma, A.sinMorder, pausa);
    if (c.cadena >= A.seguidos) { c.firme = A.firme; c.cadena = 0; }
    c.estado = 'herida'; c.t = 0;
    if (c.d.anim.golpeado) c.anim.reproducir(c.d.anim.golpeado, { una: true, fundido: 0.05 });
  }

  // ÚNICO camino del daño (golpes, y más adelante flechas, hechizos, quemaduras y compañeros): así toda muerte
  // suelta botín, cuenta la caza y da experiencia a quien corresponde. dx, dz: dirección del empuje (normalizada).
  // espalda: el golpe viene de alguien con Golpe por la espalda (Asesino 3); vale doble si la criatura todavía no se
  // fijó en nadie (quieta o paseando). aturde = false: el golpe no la deja «herida» (para daños que se repiten).
  // quema = { daño, cada, veces } (Bola de fuego) y congela = segundos quieta (Misil de hielo): datos/habilidades.js.
  function dañar(c, { daño, empuje = 0, dx = 0, dz = 0, espalda = false, aturde = true, quema = null, congela = 0 }, deQuien = null) {
    if (!c.viva()) return false;
    const porEspalda = espalda && (c.estado === 'quieto' || c.estado === 'deambula');
    if (porEspalda) daño *= ESPALDA.mult;
    c.vida = +(c.vida - daño).toFixed(2);
    c.golpes++;
    c.ultimoGolpe = deQuien;
    if (empuje) c.empuje.set(dx * empuje * 2.6, 0, dz * empuje * 2.6);
    c.flash = 0.16; c.verBarra = 4;
    if (porEspalda) callbacks.alEspalda?.(c, deQuien);
    if (quema) c.quema = { daño: quema.daño, cada: quema.cada, veces: quema.veces, t: 0, de: deQuien };
    if (congela) c.congelada = Math.max(c.congelada || 0, congela);
    if (c.vida <= 0) {
      c.vida = 0; c.estado = 'muerta'; c.t = 0; c.quema = null; c.congelada = 0;
      c.anim.reproducir(c.d.anim.muere, { una: true, fundido: 0.08 });
      callbacks.alMorir?.(c, deQuien);
    } else if (aturde) aturdir(c);
    return true;
  }

  // Un golpe cuerpo a cuerpo de un jugador (el local o, en el anfitrión, el de un invitado): todo lo que esté al frente,
  // o todo lo que esté alrededor si arma.giro (Tajo giratorio).
  function golpear(posJ, yawJ, arma, deQuien = null) {
    let aciertos = 0;
    const fx = Math.sin(yawJ), fz = Math.cos(yawJ);
    for (const c of [...lista]) {
      if (!c.viva() || !alcanzable(c)) continue;   // un murciélago en lo alto no se alcanza con la espada
      if (Number.isFinite(posJ.y) && Math.abs(posJ.y - c.y) > MAX_DESNIVEL) continue;   // en otro peldaño de la caldera
      const dx = c.pos.x - posJ.x, dz = c.pos.z - posJ.z, dist = Math.hypot(dx, dz) || 0.01;
      if (dist > arma.alcance + c.d.radio) continue;
      if (!arma.giro && (dx * fx + dz * fz) / dist < Math.cos(1.15) && dist > 0.7) continue;
      if (dañar(c, { daño: arma.daño, empuje: arma.empuje, dx: dx / dist, dz: dz / dist, espalda: !!arma.espalda }, deQuien)) aciertos++;
    }
    return aciertos;
  }

  // Percepción: ve hacia adelante (un cono de VISTA.angulo grados) hasta su visión, y oye a quien esté muy cerca.
  // Así uno se puede acercar por detrás (para el Golpe por la espalda).
  // En los tramos de pasillos, un muro de roca separa: no ve ni oye a quien está en otro pasillo.
  // En la caldera, alguien en un saliente muy por encima (o muy por debajo) tampoco cuenta.
  const separados = (c, j) => {
    if (Math.abs((j.pos.y || 0) - c.y) > DESNIVEL_VER) return true;
    const a = cueva.pasilloEn?.(c.pos.x, -c.pos.z) ?? null, b = cueva.pasilloEn?.(j.pos.x, -j.pos.z) ?? null;
    return a !== null && b !== null && a !== b;
  };
  const desnivel = (c, j) => Math.abs((j.pos.y || 0) - c.y);
  function nota(c, j, dist) {
    if (separados(c, j)) return false;
    if (dist < (c.d.oido ?? VISTA.oido)) return true;
    if (dist >= c.d.vision) return false;
    const cono = Math.cos(((c.d.angulo ?? VISTA.angulo) / 2) * Math.PI / 180);
    return ((j.pos.x - c.pos.x) * Math.sin(c.yaw) + (j.pos.z - c.pos.z) * Math.cos(c.yaw)) / (dist || 1) > cono;
  }

  function moverHacia(c, x, z, vel, dt) {
    const dx = x - c.pos.x, dz = z - c.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    const avance = Math.min(d, vel * dt);
    c.pos.x += Math.sin(c.yaw) * avance; c.pos.z += Math.cos(c.yaw) * avance;
    return d;
  }

  const enCampamento = (p) => -p.z < limiteCamp - 0.4;
  function presaMasCercana(c, jugadores, rango, soloSiNota = false) {
    let mejor = null, dm = rango;
    for (const j of jugadores) {
      if (!j.vivo() || enCampamento(j.pos) || separados(c, j)) continue;
      const d = Math.hypot(j.pos.x - c.pos.x, j.pos.z - c.pos.z);
      if (d < dm && (!soloSiNota || nota(c, j, d))) { dm = d; mejor = j; }
    }
    return mejor;
  }

  // Quemadura (solo el anfitrión): pierde vida cada tanto, sin quedar aturdida. La muerte cuenta para quien la quemó.
  function quemar(c, dt) {
    const q = c.quema;
    if (!q || !c.viva()) { c.quema = null; return; }
    q.t += dt;
    while (q.t >= q.cada && q.veces > 0 && c.viva()) { q.t -= q.cada; q.veces--; dañar(c, { daño: q.daño, aturde: false }, q.de); }
    if (q.veces <= 0) c.quema = null;
  }
  // 1 = quemándose, 2 = congelada (va en la foto para que los invitados la vean igual).
  const fxDe = (c) => (anfitrion ? (c.quema ? 1 : 0) | (c.congelada > 0 ? 2 : 0) : (c.red?.fx || 0));

  // Las que huyen (d.huye: la perdiz) nunca atacan: se alejan de quien las asustó y se asientan más allá.
  function huir(c, j) {
    const base = j ? Math.atan2(c.pos.x - j.pos.x, c.pos.z - j.pos.z) : rng() * Math.PI * 2;
    const a = base + (rng() - 0.5) * 0.9, d = 14 + rng() * 9;
    c.objetivo = { x: c.pos.x + Math.sin(a) * d, z: c.pos.z + Math.cos(a) * d };
    c.estado = 'huye'; c.t = 0;
  }

  // ---------- modo anfitrión ----------
  function simular(c, dt, jugadores) {
    const previo = { x: c.pos.x, y: c.y, z: c.pos.z };   // de dónde parte este paso (el suelo de la caldera lo necesita)
    quemar(c, dt);
    // Congelada: no piensa, no se mueve, no muerde y no la empujan; el reloj de su estado también se detiene.
    const helada = c.congelada > 0;
    if (helada) { c.congelada = Math.max(0, c.congelada - dt); c.empuje.set(0, 0, 0); } else c.t += dt;
    if (!helada) { c.calma = Math.max(0, c.calma - dt); c.firme = Math.max(0, c.firme - dt); c.desdeGolpe += dt; }
    const d = c.d;
    // Tranquila: su presa es el jugador más cercano de los que ve u oye (con amigos, uno a su espalda no tapa al de enfrente).
    // Alerta: re-elige presa cada tanto (o si la actual ya no sirve).
    if (c.estado === 'quieto' || c.estado === 'deambula') {
      c.presa = presaMasCercana(c, jugadores, d.vision, true);
    } else if (!c.presa ||!c.presa.vivo() || enCampamento(c.presa.pos) || !jugadores.includes(c.presa) || (c.t > 0.5 && c.estado === 'persigue' && Math.random() < dt * 2)) {
      c.presa = presaMasCercana(c, jugadores, c.estado === 'persigue' || c.estado === 'acecha' ? d.vision * 1.7 : d.vision);
    }
    const j = c.presa;
    const dx = j ? j.pos.x - c.pos.x : 0, dz = j ? j.pos.z - c.pos.z : 0, dist = j ? Math.hypot(dx, dz) : Infinity;
    const avisar = () => { if (!c.chillo) { c.chillo = true; callbacks.alChillar?.(c); } };

    if (!helada) switch (c.estado) {
      case 'quieto':
        c.anim.reproducir(d.anim.quieto);
        if (j && nota(c, j, dist)) { if (d.huye) huir(c, j); else { c.estado = 'persigue'; c.t = 0; avisar(); } break; }
        if (c.t > c.espera) {
          const a = rng() * Math.PI * 2, r = 1 + rng() * 3.5;
          c.objetivo = { x: c.casa.x + Math.cos(a) * r, z: c.casa.z + Math.sin(a) * r };
          c.estado = 'deambula'; c.t = 0;
        }
        break;
      case 'deambula': {
        c.anim.reproducir(d.anim.camina, { velocidad: 1.2 });
        const rest = moverHacia(c, c.objetivo.x, c.objetivo.z, d.velocidad.camina, dt);
        if (j && nota(c, j, dist)) { if (d.huye) huir(c, j); else { c.estado = 'persigue'; c.t = 0; avisar(); } }
        else if (rest < 0.3 || c.t > 6) { c.estado = 'quieto'; c.t = 0; c.espera = 1 + rng() * 3; }
        break;
      }
      case 'huye': {
        c.anim.reproducir(d.anim.corre, { velocidad: 1 });
        if (!c.objetivo) huir(c, j);
        const rest = moverHacia(c, c.objetivo.x, c.objetivo.z, d.velocidad.corre, dt);
        if (rest < 0.6 || c.t > 6) { c.estado = 'quieto'; c.t = 0; c.espera = 1.5 + rng() * 2.5; }
        break;
      }
      case 'persigue': {
        if (d.huye) { huir(c, j); break; }   // (un anfitrión nuevo puede heredar una en 'persigue')
        if (!j) { c.estado = 'quieto'; c.t = 0; c.espera = 1; c.chillo = false; break; }
        const atacando = lista.reduce((n, o) => n + (o !== c && o.estado === 'ataca' && o.presa === j ? 1 : 0), 0);
        const esperaTurno = atacando >= MAX_ATACANTES || c.calma > 0;   // o le acaban de pegar: te rodea sin morder
        const radio = esperaTurno ? 2.4 : d.alcance * 0.8;
        // Las que vuelan vuelven a subir antes de la siguiente picada (src/vuelo.js).
        const arriba = !d.vuela || c.altura >= d.vuela.persigue - 0.3;
        if (!esperaTurno && arriba && dist <= d.alcance) { c.estado = 'ataca'; c.t = 0; c.golpeHecho = false; c.anim.reproducir(d.anim.ataca, { una: true, fundido: 0.06 }); break; }
        if (esperaTurno && dist < 2.8) {
          c.anim.reproducir(d.anim.camina, { velocidad: 1.0 });
          const ang = Math.atan2(-dx, -dz) + (c.id % 2 ? 1 : -1) * 0.6 * dt;
          moverHacia(c, j.pos.x + Math.sin(ang) * radio, j.pos.z + Math.cos(ang) * radio, d.velocidad.camina * 1.3, dt);
          c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
        } else {
          c.anim.reproducir(d.anim.corre, { velocidad: 1.1 });
          moverHacia(c, j.pos.x - (dx / dist) * radio, j.pos.z - (dz / dist) * radio, d.velocidad.corre, dt);
        }
        break;
      }
      case 'ataca': {
        if (j) c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
        const dur = c.anim.duracion(d.anim.ataca);
        if (!c.golpeHecho && c.t >= dur * d.golpeEn) {
          c.golpeHecho = true;
          const frente = j ? (dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) / (dist || 1) : 0;
          if (j && dist <= d.alcance + 0.55 && frente > 0.4 && desnivel(c, j) < MAX_DESNIVEL) { if (j.recibirDano(d.daño, c.pos.x, c.pos.z)) callbacks.alMorder?.(c, j); }
        }
        if (c.t >= dur) { c.estado = 'acecha'; c.t = 0; }
        break;
      }
      case 'acecha':
        c.anim.reproducir(d.anim.quieto, { fundido: 0.1 });
        if (j && dist < d.alcance * 0.7) { c.pos.x -= (dx / (dist || 1)) * 1.2 * dt; c.pos.z -= (dz / (dist || 1)) * 1.2 * dt; }
        if (j) c.yaw += anguloHacia(c.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
        if (c.t >= d.espera) { c.estado = j ? 'persigue' : 'quieto'; c.t = 0; }
        break;
      case 'herida':
        if (!d.anim.golpeado) c.anim.reproducir(d.anim.quieto, { fundido: 0.05 });   // (la de golpe la puso aturdir)
        if (c.t >= ATURDIDO.herida) { if (d.huye) huir(c, j); else { c.estado = j ? 'persigue' : 'quieto'; c.t = 0; c.chillo = true; } }
        break;
      case 'muerta':
        if (c.t > 6.5) c.hundido -= dt * 0.35;
        break;
    }

    c.pos.addScaledVector(c.empuje, dt);
    c.empuje.multiplyScalar(Math.exp(-dt * 7));

    if (c.estado !== 'muerta') {
      for (const o of lista) {
        if (o === c || !o.viva() || !o.d.vuela !== !c.d.vuela) continue;   // las que vuelan pasan por encima de las que caminan
        const ox = c.pos.x - o.pos.x, oz = c.pos.z - o.pos.z, od = Math.hypot(ox, oz), m = c.d.radio + o.d.radio;
        if (od < m && od > 1e-4) { const k = (m - od) * 0.5; c.pos.x += (ox / od) * k; c.pos.z += (oz / od) * k; }
      }
      for (const p of jugadores) {
        if (desnivel(c, p) > MAX_DESNIVEL) continue;
        const px = p.pos.x - c.pos.x, pz = p.pos.z - c.pos.z, pd = Math.hypot(px, pz), m = c.d.radio + p.RADIO;
        if (pd < m && pd > 1e-4) { c.pos.x -= (px / pd) * (m - pd); c.pos.z -= (pz / pd) * (m - pd); }
      }
      cueva.limitarPos(c.pos, c.d.radio, previo);   // la cueva no usa «previo»; la caldera sí (src/caldera.js)
      if (-c.pos.z < limiteCamp) c.pos.z = -limiteCamp;
    }
  }

  // ---------- modo espejo ----------
  function seguirFoto(c, dt) {
    c.t += dt;
    const r = c.red;
    if (!r) return;
    const k = 1 - Math.exp(-dt * 12);
    const antes = c.pos.clone();
    c.pos.x += (r.x - c.pos.x) * k; c.pos.z += (r.z - c.pos.z) * k;
    c.yaw += anguloHacia(c.yaw, r.yaw) * k;
    const rapidez = antes.distanceTo(c.pos) / Math.max(dt, 1e-3);
    c.vida = r.vida;
    if (r.golpes !== c.golpesVistos) { if (r.golpes > c.golpesVistos) { c.flash = 0.16; c.verBarra = 4; } c.golpesVistos = r.golpes; }
    const d = c.d;
    if (r.estado !== c.estadoVisto) {
      c.estadoVisto = r.estado; c.t = 0;
      if (r.estado === 'ataca') c.anim.reproducir(d.anim.ataca, { una: true, fundido: 0.06 });
      if (r.estado === 'muerta') c.anim.reproducir(d.anim.muere, { una: true, fundido: 0.08 });
      if (r.estado === 'herida' && d.anim.golpeado) c.anim.reproducir(d.anim.golpeado, { una: true, fundido: 0.05 });
    }
    c.estado = r.estado;
    if (r.estado === 'muerta') { if (c.t > 6.5) c.hundido -= dt * 0.35; }
    else if (r.estado !== 'ataca' && !(r.estado === 'herida' && d.anim.golpeado)) {
      if (rapidez > 2.2) c.anim.reproducir(d.anim.corre, { velocidad: 1.1 });
      else if (rapidez > 0.3) c.anim.reproducir(d.anim.camina, { velocidad: 1.2 });
      else c.anim.reproducir(d.anim.quieto, { fundido: 0.15 });
    }
  }

  function dibujar(c, dt) {
    c.y = cueva.altura ? cueva.altura(c.pos.x, c.pos.z) : 0;
    c.g.position.set(c.pos.x, c.y + c.hundido, c.pos.z);
    c.g.rotation.y = c.yaw;
    // Sin animación de golpe (la rata): se echa para atrás un momento al recibirlo.
    c.g.rotation.x = c.estado === 'herida' && !c.d.anim.golpeado && c.t < 0.35 ? -Math.sin((c.t / 0.35) * Math.PI) * 0.2 : 0;
    c.flash = Math.max(0, c.flash - dt);
    // Color: rojo al recibir un golpe; si no, azul hielo si está congelada y naranja que late si se quema.
    const fx = c.viva() ? fxDe(c) : 0;
    volar(c, dt, !!(fx & 2));   // congelada: tampoco sube ni baja
    const late = 0.7 + 0.3 * Math.sin(performance.now() / 90);   // entre 0,4 y 1
    const [r, g, b] = c.flash > 0 ? [0.9, 0.15, 0.1] : fx & 2 ? [0.25, 0.55, 0.95] : fx & 1 ? [0.85 * late, 0.32 * late, 0.04] : [0, 0, 0];
    for (const mt of c.mats) mt.emissive.setRGB(r, g, b);
    c.verBarra = Math.max(0, c.verBarra - dt);
    c.barra.visible = c.verBarra > 0 && c.viva();
    if (c.barra.visible) {
      c.relleno.scale.x = Math.max(0.001, c.vida / c.d.vida);
      c.barra.quaternion.copy(camara.quaternion).premultiply(c.g.quaternion.clone().invert());
    }
    if (c.g.parent?.visible !== false) c.anim.actualizar(fx & 2 ? 0 : dt);   // congelada: se detiene; en otro piso (grupo escondido), no se anima
  }

  function actualizar(dt, jugadores) {
    for (let i = lista.length - 1; i >= 0; i--) {
      const c = lista[i];
      if (anfitrion) simular(c, dt, jugadores); else seguirFoto(c, dt);
      dibujar(c, dt);
      if (anfitrion && c.estado === 'muerta' && c.t > 10) quitar(c);
    }
    if (anfitrion) reaparicion.actualizar(dt, jugadores);
  }

  // Foto compacta del estado, para los invitados.
  function foto() {
    return lista.map((c) => [c.id, c.tipo, +c.pos.x.toFixed(2), +c.pos.z.toFixed(2), +c.yaw.toFixed(2), ESTADOS.indexOf(c.estado), +c.vida.toFixed(2), c.golpes, fxDe(c)]);
  }
  function aplicarFoto(f) {
    const vistos = new Set();
    for (const [id, tipo, x, z, yaw, e, vida, golpes, fx = 0] of f) {
      vistos.add(id);
      const c = porId.get(id);
      const datos = { x, z, yaw, estado: ESTADOS[e] || 'quieto', vida, golpes, fx };
      if (c) { c.red = datos; continue; }
      if (creando.has(id) || !CRIATURAS[tipo]) continue;
      creando.add(id);
      crear(tipo, x, z, id).then((n) => { n.red = datos; n.yaw = yaw; n.golpesVistos = golpes; n.vida = vida; creando.delete(id); });
    }
    for (const c of [...lista]) if (!vistos.has(c.id)) quitar(c);
  }

  function serAnfitrion(si) {
    if (si === anfitrion) return;
    anfitrion = si;
    if (si) {
      for (const c of lista) {
        // El espejo no recibe el destino de paseo: se hereda uno en el sitio (si no, 'deambula' lee null).
        c.casa = { x: c.pos.x, z: c.pos.z }; c.objetivo = { x: c.pos.x, z: c.pos.z }; c.t = 0; c.presa = null; c.empuje.set(0, 0, 0);
        if (c.estado === 'ataca' || c.estado === 'herida') c.estado = 'acecha';
        c.quema = null; c.congelada = 0;   // el espejo no trae los números de la quemadura
        siguienteId = Math.max(siguienteId, c.id + 1);
      }
    }
    reaparicion.cambio(si, lista);   // el anfitrión nuevo hereda las criaturas y los lugares vacíos esperan su tiempo
  }

  return {
    lista, callbacks, golpear, dañar, actualizar, poblar, foto, aplicarFoto, serAnfitrion, crear, reaparicion,
    buscar: (id) => porId.get(id),
    // Saca una criatura viva del juego sin que muera (sin botín ni experiencia): la que atrapa la red de Domar.
    // Su lugar vuelve a llenarse como si hubiera muerto (src/reaparicion.js). Los invitados la dejan de ver en la foto.
    retirar: (c) => { if (porId.get(c?.id) === c) quitar(c); },
    get esAnfitrion() { return anfitrion; },
    vivas: () => lista.filter((c) => c.viva()),
  };
}
