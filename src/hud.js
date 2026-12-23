// Interfaz en HTML sobre el juego: vida, mochila, armas, avisos, mesa de trabajo y pantallas.
import { leerPerfil, guardarPerfil as guardar } from './perfil.js';
import { MATERIALES } from '../datos/materiales.js';
import { PUNOS, RECETAS, ARMAS, armaPorId, durabilidadDe, RECETAS_OBJETOS } from '../datos/recetas.js';
import { ARMADURAS } from '../datos/armaduras.js';
import { HERRAMIENTAS } from '../datos/tienda.js';
import { STATS, STAT_MAX } from '../datos/progreso.js';

const $ = (id) => document.getElementById(id);
const TINTE_MUNICION = { flecha_madera: '#e7b06a', flecha_pluma: '#f4efe4', flecha: '#cfc9bd' };   // en la barra: madera dorada, emplumada blanca, piedra gris

export function crearHud(piso) {
  $('piso-nombre').textContent = `PISO ${piso.id} · ${piso.nombre.toUpperCase()}`;
  let ultimoAviso = null;

  function vida(v, max) {
    $('vida-relleno').style.width = `${(v / max) * 100}%`;
    const f = (n) => (Number.isInteger(n) ? n : n.toFixed(1));
    $('vida-texto').textContent = `${f(v)} / ${max}`;
    $('vida').classList.toggle('baja', v <= max * 0.3);
  }

  // bolsa: { monedas, herramientas: Set } — las herramientas no pesan: van aparte, arriba.
  // espacios: la mochila en espacios (src/mochila.js); si está, ella pinta la cuadrícula en vez de la lista.
  function mochila(inv, bolsa, espacios) {
    if (bolsa) {
      const herr = Object.entries(HERRAMIENTAS).filter(([id]) => bolsa.herramientas.has(id))
        .map(([, h]) => `<span title="${h.nombre}: ${h.desc}">${h.icono}</span>`).join('');
      $('bolsa').innerHTML = `<span class="monedas"><i class="moneda"></i> <b>${bolsa.monedas}</b> monedas</span><span class="herr">${herr}</span>`;
    }
    if (espacios) { espacios.pintar(); return; }
    const ul = $('mochila-lista');
    const ids = Object.keys(MATERIALES).filter((id) => inv[id] > 0);
    ul.innerHTML = ids.length
      ? ids.map((id) => `<li title="${MATERIALES[id].desc}"><span class="ico">${MATERIALES[id].icono}</span><span class="nom">${MATERIALES[id].nombre}</span><b>${inv[id]}</b></li>`).join('')
      : '<li class="vacia">Vacía. Caza ratas y recoge lo que brille.</li>';
  }

  // estado: { [id]: { dur, filo } } — barra verde = lo que le queda antes de romperse; «sin filo» en rojo.
  // lanza: lo que sale con G ahora (src/lanzar.js), o null si no tienes nada para lanzar.
  function armas(actual, desbloqueadas, estado = {}, inv = {}, lanza = null) {
    const todas = [PUNOS, ...ARMAS];
    $('armas').innerHTML = todas.map((a) => {
      const tiene = desbloqueadas.has(a.id);
      const e = estado[a.id];
      let extra = '';
      if (tiene && e) {
        const f = Math.max(0, e.dur / durabilidadDe(a));
        extra = `<div class="desgaste"><i style="width:${Math.round(f * 100)}%;background:${f > 0.3 ? '#7fcf6a' : '#e5a33a'}"></i></div>`;
        if (a.filo && e.filo <= 0) extra += '<div class="sinfilo">sin filo</div>';
        // Flechas: cuántas quedan de cada tipo que gasta (madera en dorado, piedra en gris), en el orden en que las gasta.
        const muns = [].concat(a.arma.proyectil?.municion ?? []), con = muns.filter((m) => inv[m] > 0);
        if (muns.length) extra += `<div class="municion ${con.length ? '' : 'vacia'}" title="${muns.map((m) => `${MATERIALES[m].nombre}: ${inv[m] || 0}`).join(' · ')}">➶ ${con.length ? con.map((m) => `<span style="color:${TINTE_MUNICION[m] || 'inherit'}">${inv[m]}</span>`).join(' + ') : 0}</div>`;
      }
      return `<div class="ranura ${a.id === actual ? 'activa' : ''} ${tiene ? '' : 'bloqueada'}"><span class="tecla">${a.tecla}</span>${tiene ? a.nombre : '???'}${extra}</div>`;
    }).join('');
    // Objetos que se usan (7 poción, 8 venda) y lo que lanzas con G: aparte, abajo a la derecha.
    const g = lanza ? MATERIALES[lanza] : null;
    $('objetos').innerHTML = `<div class="ranura objeto lanzar ${g ? '' : 'bloqueada'}" title="Lanzar con G: marca un material en la mochila (Tab); si no, va una piedra"><span class="tecla">G</span>${g ? `${g.icono} ${g.nombre}` : 'Lanzar'}<div class="municion ${g ? '' : 'vacia'}">× ${g ? inv[lanza] || 0 : 0}</div></div>`
      + Object.entries(MATERIALES).filter(([, m]) => m.usar).map(([id, m]) => {
      const n = inv[id] || 0;
      return `<div class="ranura objeto ${n > 0 ? '' : 'bloqueada'}" title="${m.desc}"><span class="tecla">${m.usar.tecla}</span>${m.icono} ${m.nombre}<div class="municion ${n > 0 ? '' : 'vacia'}">× ${n}</div></div>`;
    }).join('');
  }

  function aviso(texto, tecla = 'E') {
    if (texto === ultimoAviso) return;
    ultimoAviso = texto;
    const el = $('aviso');
    el.innerHTML = texto ? `${tecla ? `<span class="tecla">${tecla}</span> ` : ''}${texto}` : '';
    el.classList.toggle('visible', !!texto);
  }

  function toast(texto, color = '#f0d9a0') {
    const el = document.createElement('div');
    el.className = 'toast';
    el.style.color = color;
    el.textContent = texto;
    $('avisos-botin').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function descanso(si) { $('descanso').classList.toggle('visible', si); }

  function dano() {
    const el = $('flash-dano');
    el.classList.remove('activo'); void el.offsetWidth; el.classList.add('activo');
  }

  // Mesa de trabajo. c = { inv, desbloqueadas, estado, armadura: { hechas, puestas }, martillo(), alArmadura(id), alFabricar(id), alFabricarObjeto(id), alAfilar(id), alCerrar() }
  function abrirMesa(c) {
    const panel = $('panel-mesa');
    const pintar = () => {
      const martillo = c.martillo();
      $('mesa-nota').innerHTML = martillo ? '' : '🔨 Sin martillo no puedes fabricar armas ni armadura, ni afilar (la poción y la venda sí). Tobías vende uno en su puesto (10 monedas).';
      const tarjetas = RECETAS.map((r) => {
        const tiene = c.desbloqueadas.has(r.id);
        const alcanza = Object.entries(r.ingredientes).every(([m, n]) => (c.inv[m] || 0) >= n);
        const ing = Object.entries(r.ingredientes).map(([m, n]) => {
          const ok = (c.inv[m] || 0) >= n;
          return `<li class="${ok ? 'ok' : 'falta'}">${MATERIALES[m].icono} ${MATERIALES[m].nombre} <b>${c.inv[m] || 0}/${n}</b></li>`;
        }).join('');
        const a = r.arma;
        const boton = tiene ? `Ya la tienes · tecla ${r.tecla}` : !martillo ? 'Necesitas martillo' : alcanza ? `Fabricar (tecla ${r.tecla})` : 'Faltan materiales';
        return `<div class="receta ${tiene ? 'hecha' : ''}">
          <h3>${r.nombre}</h3>
          <p>${r.desc}</p>
          <div class="stats">Daño ${a.daño} · Alcance ${a.alcance} m · ${a.cadencia < 0.6 ? 'Rápida' : 'Lenta'} · aguanta ${durabilidadDe(r)} golpes${r.filo ? ` · filo ${r.filo}` : ''}</div>
          <ul>${ing}</ul>
          <button data-fab="${r.id}" ${tiene || (martillo && alcanza) ? '' : 'disabled'}>${boton}</button>
        </div>`;
      });
      // Armadura: se hace una vez; después el botón la saca y la vuelve a poner.
      for (const r of ARMADURAS) {
        const tiene = c.armadura.hechas.has(r.id), puesta = c.armadura.puestas.has(r.id), alcanza = Object.entries(r.ingredientes).every(([m, n]) => (c.inv[m] || 0) >= n);
        const ing = Object.entries(r.ingredientes).map(([m, n]) => `<li class="${(c.inv[m] || 0) >= n ? 'ok' : 'falta'}">${MATERIALES[m].icono} ${MATERIALES[m].nombre} <b>${c.inv[m] || 0}/${n}</b></li>`).join('');
        tarjetas.push(`<div class="receta ${tiene ? 'hecha' : ''}">
          <h3>${r.nombre}</h3>
          <p>${r.desc}</p>
          <div class="stats">Armadura · frena ${Math.round(r.protege * 100)} % del daño${tiene ? puesta ? ' · la llevas puesta' : ' · guardada' : ''}</div>
          ${tiene ? '' : `<ul>${ing}</ul>`}
          <button data-arm="${r.id}" ${tiene || (martillo && alcanza) ? '' : 'disabled'}>${tiene ? (puesta ? 'Sacármela' : 'Ponérmela') : !martillo ? 'Necesitas martillo' : alcanza ? 'Fabricar' : 'Faltan materiales'}</button>
        </div>`);
      }
      // Objetos (pociones, vendas, flechas de madera): no piden martillo; se pueden hacer varios.
      for (const r of RECETAS_OBJETOS) {
        const m = MATERIALES[r.id], alcanza = Object.entries(r.ingredientes).every(([q, n]) => (c.inv[q] || 0) >= n);
        const ing = Object.entries(r.ingredientes).map(([q, n]) => `<li class="${(c.inv[q] || 0) >= n ? 'ok' : 'falta'}">${MATERIALES[q].icono} ${MATERIALES[q].nombre} <b>${c.inv[q] || 0}/${n}</b></li>`).join('');
        tarjetas.push(`<div class="receta">
          <h3>${m.icono} ${m.nombre}</h3>
          <p>${r.desc}</p>
          <div class="stats">${m.usar ? `Cura ${m.usar.cura}${m.usar.en ? ` en ${m.usar.en} s` : ' de una vez'} · se usa con la tecla ${m.usar.tecla}` : `Salen ${r.cantidad || 1}${m.municion ? ` · para el arco${[].concat(armaPorId('arco_corto')?.arma?.proyectil?.municion ?? [])[0] === r.id ? ', que las gasta primero' : ''}` : ''}`} · tienes ${c.inv[r.id] || 0}</div>
          <ul>${ing}</ul>
          <button data-obj="${r.id}" ${alcanza ? '' : 'disabled'}>${alcanza ? (m.usar ? `Fabricar (tecla ${m.usar.tecla})` : `Fabricar ${r.cantidad || 1}`) : 'Faltan materiales'}</button>
        </div>`);
      }
      // Afilar: una fila por arma con filo que tengas.
      const conFilo = [...c.desbloqueadas].map(armaPorId).filter((a) => a && a.filo);
      const piedras = c.inv.piedra || 0;
      const filas = conFilo.length ? conFilo.map((a) => {
        const e = c.estado[a.id] || { filo: a.filo };
        const lleno = e.filo >= a.filo;
        return `<li class="${e.filo > 0 ? 'ok' : 'falta'}">${a.nombre} <b>filo ${e.filo}/${a.filo}</b>
          <button class="chico" data-afilar="${a.id}" ${martillo && piedras >= 1 && !lleno ? '' : 'disabled'}>${lleno ? 'Afilada' : 'Afilar'}</button></li>`;
      }).join('') : '<li>No tienes armas con filo.</li>';
      tarjetas.push(`<div class="receta">
          <h3>Afilar</h3>
          <p>Una piedra y un martillo devuelven el filo. Sin filo, el arma pega la mitad.</p>
          <div class="stats">Cuesta 1 piedra · tienes ${piedras}</div>
          <ul class="afilar">${filas}</ul>
        </div>`);
      $('mesa-recetas').innerHTML = tarjetas.join('');
      $('mesa-recetas').querySelectorAll('button[data-fab]').forEach((b) => { b.onclick = () => { c.alFabricar(b.dataset.fab); pintar(); }; });
      $('mesa-recetas').querySelectorAll('button[data-arm]').forEach((b) => { b.onclick = () => { c.alArmadura(b.dataset.arm); pintar(); }; });
      $('mesa-recetas').querySelectorAll('button[data-obj]').forEach((b) => { b.onclick = () => { c.alFabricarObjeto(b.dataset.obj); pintar(); }; });
      $('mesa-recetas').querySelectorAll('button[data-afilar]').forEach((b) => { b.onclick = () => { c.alAfilar(b.dataset.afilar); pintar(); }; });
    };
    pintar();
    panel.classList.remove('oculto');
    $('mesa-cerrar').onclick = () => c.alCerrar();
    return { pintar };
  }
  function cerrarMesa() { $('panel-mesa').classList.add('oculto'); }

  // Tienda de un NPC. d = { titulo, sub, tarjetas() → [{ titulo, icono, texto, detalle, hecha, botones: [{ texto, accion, id, activo }] }],
  //                         pie() → html, alAccion(accion, id), alCerrar() }
  function abrirTienda(d) {
    const pintar = () => {
      $('tienda-titulo').textContent = d.titulo;
      $('tienda-sub').textContent = d.sub;
      $('tienda-cosas').innerHTML = d.tarjetas().map((t) => `<div class="receta ${t.hecha ? 'hecha' : ''} ${t.apagada ? 'apagada' : ''}">
          <h3>${t.icono ? `${t.icono} ` : ''}${t.titulo}</h3>
          <p>${t.texto}</p>
          ${t.detalle ? `<div class="stats">${t.detalle}</div>` : ''}
          ${(t.botones || []).map((b) => `<button data-accion="${b.accion}" data-id="${b.id}" ${b.activo ? '' : 'disabled'}>${b.texto}</button>`).join('')}
        </div>`).join('');
      $('tienda-pie').innerHTML = d.pie();
      $('tienda-cosas').querySelectorAll('button').forEach((b) => { b.onclick = () => { d.alAccion(b.dataset.accion, b.dataset.id); pintar(); }; });
    };
    pintar();
    $('panel-tienda').classList.remove('oculto');
    $('tienda-cerrar').onclick = () => d.alCerrar();
    $('tienda-charla').onclick = () => d.alCharla?.();
    return { pintar };
  }
  function cerrarTienda() { $('panel-tienda').classList.add('oculto'); }

  // La puerta de la mazmorra: un botón por piso desbloqueado. pisos = [{ titulo, texto }]; alElegir(i) con el índice.
  function abrirDestino(pisos, alElegir, alCerrar) {
    const caja = $('destino-pisos');
    caja.innerHTML = pisos.map((p, i) => `<button data-i="${i}"><span class="tecla">${i + 1}</span><span>${p.titulo}<small>${p.texto}</small></span></button>`).join('');
    caja.querySelectorAll('button').forEach((b) => { b.onclick = () => alElegir(+b.dataset.i); });
    $('destino-cerrar').onclick = () => alCerrar();
    $('panel-destino').classList.remove('oculto');
  }
  function cerrarDestino() { $('panel-destino').classList.add('oculto'); }

  // Barra de experiencia y aviso de puntos sin repartir.
  // Barra de estamina: solo se toca el DOM cuando cambia lo que se ve.
  let estaminaVista = '';
  function estamina(v, max, agotado) {
    const clave = `${Math.round(v)}/${max}/${agotado}`;
    if (clave === estaminaVista) return;
    estaminaVista = clave;
    $('estamina-relleno').style.width = `${(v / max) * 100}%`;
    $('estamina-texto').textContent = `${Math.round(v)} / ${max}`;
    $('estamina').classList.toggle('agotado', agotado);
  }
  function sinEstamina() {
    const b = $('estamina');
    b.classList.remove('falta'); void b.offsetWidth; b.classList.add('falta');
  }
  function xp(e, paraSubir) {
    $('xp-relleno').style.width = `${Math.min(100, (e.xp / paraSubir) * 100)}%`;
    $('xp-texto').textContent = `Nivel ${e.nivel} · ${e.xp} / ${paraSubir} XP`;
    $('puntos').innerHTML = e.puntos > 0 ? `<span class="tecla">C</span> ${e.puntos} ${e.puntos === 1 ? 'punto' : 'puntos'} para repartir` : '';
  }

  // Panel del personaje (tecla C): nivel, puntos y stats con sus efectos y habilidades.
  function abrirPersonaje(c) {
    const pintar = () => {
      const e = c.progreso.estado, req = c.progreso.xpParaSubir();
      $('pj-sub').innerHTML = `Nivel <b>${e.nivel}</b> · ${e.xp} / ${req} XP · Estamina ${c.progreso.efectos().estaminaMax} · ${e.puntos > 0 ? `<b class="hay">${e.puntos} ${e.puntos === 1 ? 'punto' : 'puntos'} para repartir</b>` : 'sin puntos: sube de nivel cazando'}`;
      $('pj-stats').innerHTML = STATS.map((s) => {
        const n = e.stats[s.id] || 0;
        const hab = Object.entries(s.habilidades || {}).map(([k, t]) => `<li class="${n >= +k ? 'ok' : ''}">${n >= +k ? '✔' : '◇'} Nivel ${k}: ${t}</li>`).join('');
        const puede = !s.pronto && e.puntos > 0 && n < STAT_MAX;
        return `<div class="stat ${s.pronto ? 'apagada' : ''}">
          <div class="cab"><span class="ico">${s.icono}</span><span class="nom">${s.nombre}</span><b class="niv">${s.pronto ? '—' : n}</b>${s.pronto ? '' : `<button data-stat="${s.id}" ${puede ? '' : 'disabled'}>+1</button>`}</div>
          <p>${s.efecto(n, s)}</p>
          ${!s.pronto && n < STAT_MAX ? `<p class="prox">Siguiente: ${s.efecto(n + 1, s)}</p>` : ''}
          ${hab ? `<ul>${hab}</ul>` : ''}
          ${c.extra?.(s.id) || ''}
        </div>`;
      }).join('');
      $('pj-stats').querySelectorAll('button[data-stat]').forEach((b) => { b.onclick = () => { c.alSubir(b.dataset.stat); pintar(); }; });
      // c.extra: lo que agrega src/habilidades.js a una tarjeta (p. ej. elegir el hechizo en Magia).
      $('pj-stats').querySelectorAll('button[data-elegir]').forEach((b) => { b.onclick = () => { c.alElegir?.(b.dataset.elegir); pintar(); }; });
    };
    pintar();
    $('panel-personaje').classList.remove('oculto');
    $('pj-cerrar').onclick = () => c.alCerrar();
    return { pintar };
  }
  function cerrarPersonaje() { $('panel-personaje').classList.add('oculto'); }
  // Mochila con Tab (13-12): ventana al centro; cerrada no ocupa pantalla (queda el letrero «Tab Mochila»).
  function abrirMochila(si) {
    $('mochila').classList.toggle('oculto', !si);
    $('mochila').classList.toggle('abierta', !!si);
    $('mochila-tecla').classList.toggle('oculto', !!si);
  }

  function pantalla(id, si) { $(id).classList.toggle('oculto', !si); }
  function carga(f) { $('carga-relleno').style.width = `${Math.round(f * 100)}%`; }

  // ---- entrada: nombre y apariencia (no hay clases: la apariencia no cambia nada del juego) ----
  const perfil = leerPerfil();
  let aspectoElegido = perfil.personaje;
  $('nombre').value = perfil.nombre || '';
  // Apariencia: el creador (src/creador.js) se carga recién al abrirlo. aspectoElegido es un código 'a…'
  // (protagonista) o 'q…' (clásico), ver datos/apariencia.js. Sin elegir nada, entra el protagonista.
  let creador = null;
  function listo() {
    $('aspectos').innerHTML = '<button id="boton-personalizar">Personalizar tu personaje</button>';
    const boton = $('boton-personalizar');
    boton.onclick = async () => {
      boton.disabled = true; boton.textContent = 'Abriendo…';
      try {
        if (!creador) { const { crearCreador } = await import('./creador.js'); creador = await crearCreador(document.body); }
        await creador.abrir(aspectoElegido, { alListo(codigo) { aspectoElegido = codigo; guardarPerfil($('nombre').value.trim(), codigo); } });
      } finally { boton.disabled = false; boton.textContent = 'Personalizar tu personaje'; }
    };
    $('carga').classList.add('oculto');
    $('boton-empezar').disabled = false;
    $('boton-empezar').textContent = 'Desembarcar';
  }
  const nombre = () => ($('nombre').value.trim() || 'Aventurero').slice(0, 18);
  const aspecto = () => aspectoElegido;
  const guardarPerfil = (n, p) => guardar({ nombre: n, personaje: p });
  function entrando(si) { $('boton-empezar').disabled = si; if (si) $('boton-empezar').textContent = 'Desembarcando…'; }
  function titulo(texto) {
    $('piso-nombre').textContent = texto.toUpperCase();
    $('zona-pausa').textContent = texto;
  }
  // Fundido a negro: oscurece, hace el cambio (teletransporte) y vuelve a aclarar.
  function fundido(fn) {
    $('fundido').classList.add('negro');
    setTimeout(() => { fn(); setTimeout(() => $('fundido').classList.remove('negro'), 80); }, 300);
  }

  // ---- multijugador ----
  function jugadores(filas) {
    $('jugadores').innerHTML = filas.length > 1 || filas.some((f) => !f.nombre.endsWith('(tú)'))
      ? filas.map((f) => `<div>${f.anf ? '👑' : '•'} ${f.nombre}</div>`).join('') : '';
  }
  function enlace(url) {
    for (const id of ['invitar', 'invitar-pausa']) {
      const caja = $(id);
      if (!caja) continue;
      caja.innerHTML = url
        ? `<div class="inv-tit">Enlace para invitar amigos (hasta 4 en la cueva)</div><div class="inv-fila"><input readonly value="${url}"><button class="copiar">Copiar</button></div><div class="inv-nota">Cambia cada vez que abres JUGAR_CON_AMIGOS.bat.</div>`
        : '<div class="inv-nota">Para jugar con amigos por internet, abre <b>JUGAR_CON_AMIGOS.bat</b>.</div>';
      const b = caja.querySelector('.copiar');
      if (b) b.onclick = async (e) => { e.stopPropagation(); try { await navigator.clipboard.writeText(url); } catch { caja.querySelector('input').select(); document.execCommand('copy'); } b.textContent = '¡Copiado!'; setTimeout(() => { b.textContent = 'Copiar'; }, 1500); };
    }
  }
  enlace(null);

  return { vida, estamina, sinEstamina, mochila, armas, aviso, toast, descanso, dano, abrirMesa, cerrarMesa, abrirTienda, cerrarTienda, abrirDestino, cerrarDestino, xp, abrirPersonaje, cerrarPersonaje, abrirMochila, pantalla, carga, listo, nombre, aspecto, guardarPerfil, entrando, jugadores, enlace, titulo, fundido };
}
