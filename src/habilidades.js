// Habilidades de nivel 3 del jugador local: la tecla Q (habilidad del arma en la mano), su recarga, el indicador
// en pantalla y el efecto del Tajo giratorio. Golpe por la espalda es pasiva: aquí solo se dice si la tiene.
// Hechizos (Magia 3, 6 y 9): Q con el bastón lanza el elegido, R lo cambia, y se eligen en el panel C.
// Los números están en datos/habilidades.js. El daño lo aplica siempre el anfitrión (criaturas.js).
import * as THREE from 'three';
import { HABILIDADES, ESPALDA, habilidadPorId, MAGIA, HECHIZOS, hechizoPorId, DOMAR } from '../datos/habilidades.js';
import { statPorId } from '../datos/progreso.js';

export function crearHabilidades({ progreso, jugador, hud, sfx, escena }) {
  const recarga = {};   // id → segundos que faltan
  const nivelDe = (stat) => progreso.estado.stats[stat] || 0;
  const tiene = (h) => nivelDe(h.stat) >= h.nivel;
  const delArmaTodas = () => HABILIDADES.filter((h) => h.familias.includes(jugador()?.arma.familia));
  // La habilidad que sale con el arma en la mano (la primera que el jugador ya tenga), o null.
  const delArma = () => delArmaTodas().find(tiene) || null;
  const espalda = () => nivelDe(ESPALDA.stat) >= ESPALDA.nivel;

  // ---------- hechizos ----------
  const est = progreso.estado;
  const cupo = () => MAGIA.niveles.filter((n) => nivelDe(MAGIA.stat) >= n).length;
  const porElegir = () => Math.max(0, cupo() - est.hechizos.length);
  const activo = () => hechizoPorId(est.hechizo) || null;
  function elegir(id) {
    if (!hechizoPorId(id) || porElegir() <= 0 || est.hechizos.includes(id)) return false;
    est.hechizos.push(id);
    if (!est.hechizo) est.hechizo = id;
    const h = hechizoPorId(id);
    hud.toast(`${h.icono} ${h.nombre}: tecla Q con el bastón en la mano${est.hechizos.length > 1 ? ' (R cambia de hechizo)' : ''}`, '#e7d2ff');
    return true;
  }
  function cambiarHechizo() {
    if (est.hechizos.length < 2) return false;
    est.hechizo = est.hechizos[(est.hechizos.indexOf(est.hechizo) + 1) % est.hechizos.length];
    const h = activo();
    hud.toast(`Hechizo: ${h.icono} ${h.nombre}`, '#e7d2ff');
    return true;
  }
  // El hechizo como golpe especial: el proyectil del hechizo con el daño y el alcance del bastón en la mano.
  function especialDe(h, baston) {
    return { ...h, arma: { ...h.arma, daño: +(baston.daño * (h.arma.dañoMult ?? 1)).toFixed(2), alcance: baston.alcance } };
  }
  function usarHechizo(j, criaturas) {
    const h = activo();
    if (!h) {
      avisar(cupo() ? 'Elige tu hechizo en el panel del personaje (tecla C, en Magia)' : `Los hechizos piden Magia ${MAGIA.niveles[0]} (tecla C)`);
      return false;
    }
    if (recarga[h.id] > 0) return false;
    if (!j.atacar(criaturas, especialDe(h, j.arma.arma))) return false;
    recarga[h.id] = h.recarga;
    return true;
  }
  // Lo que va en la tarjeta de Magia del panel C: los hechizos elegidos y, si hay cupo, los botones para elegir.
  function panelStat(statId) {
    if (statId !== MAGIA.stat || !cupo()) return '';
    const elegidos = est.hechizos.map((id) => { const h = hechizoPorId(id); return `${h.icono} ${h.nombre}${id === est.hechizo ? ' (con Q)' : ''}`; }).join(' · ');
    const botones = porElegir() > 0
      ? HECHIZOS.filter((h) => !est.hechizos.includes(h.id)).map((h) => `<button data-elegir="${h.id}" title="${h.desc}" style="font-size:12px;padding:3px 8px;margin:4px 4px 0 0">${h.icono} ${h.nombre}</button>`).join('')
      : '';
    return `<div class="hechizos" style="margin-top:6px;font-size:12px;color:#e7d2ff">`
      + (elegidos ? `<div>Tus hechizos: ${elegidos}</div>` : '')
      + (botones ? `<div style="margin-top:2px;color:#ffd98a">Elige ${est.hechizos.length ? 'otro hechizo' : 'tu hechizo'}:</div><div>${botones}</div>` : '')
      + `</div>`;
  }

  // Avisos de «te falta algo»: el mismo texto no se repite antes de 2,5 s (si aprietas Q varias veces).
  const ultimoAviso = {};
  function avisar(texto) {
    const t = performance.now();
    if (t < (ultimoAviso[texto] || 0)) return;
    ultimoAviso[texto] = t + 2500;
    hud.toast(texto, '#c9a6ff');
  }
  function usar(criaturas) {
    const j = jugador();
    if (!j) return false;
    if (j.arma.familia === 'baston') return usarHechizo(j, criaturas);
    const h = delArma();
    if (!h) {
      const pide = delArmaTodas()[0];
      if (pide) avisar(`${pide.nombre} pide ${statPorId(pide.stat).nombre} ${pide.nivel} (tecla C)`);
      return false;
    }
    if (recarga[h.id] > 0) return false;
    if (!j.atacar(criaturas, h)) return false;
    recarga[h.id] = h.recarga;
    return true;
  }

  // El golpe de una habilidad cuerpo a cuerpo, armado sobre el del arma (que ya trae su filo y sus stats).
  function armaDe(h, base) {
    const a = h.arma;
    return { ...base, daño: +(base.daño * (a.dañoMult ?? 1)).toFixed(2), alcance: base.alcance + (a.alcanceExtra || 0), empuje: a.empuje ?? base.empuje, giro: !!a.giro };
  }

  // Cómo se usa una habilidad que se acaba de ganar (para el aviso al subir el stat).
  function comoUsar(statId, nivel) {
    if (statId === ESPALDA.stat && nivel === ESPALDA.nivel) return '(siempre activa: acércate por detrás)';
    if (statId === MAGIA.stat && MAGIA.niveles.includes(nivel)) return '→ elígelo abajo, en la tarjeta de Magia';
    if (statId === DOMAR.stat && nivel === DOMAR.nivel) return '';   // el texto de Arquería ya dice las teclas (src/companeros.js)
    const h = HABILIDADES.find((x) => x.stat === statId && x.nivel === nivel);
    if (h && statPorId(statId).habilidades?.[nivel]?.includes(h.como)) return '';   // el texto del stat ya lo dice
    return h ? `(${h.como})` : '(llega más adelante)';
  }

  // ---------- efectos ----------
  // Tajo giratorio: un anillo que se abre a ras de suelo alrededor del jugador.
  const anillos = [];
  const geoAnillo = new THREE.RingGeometry(0.82, 1, 40);
  function efecto(h, pos, radio) {
    if (h.id !== 'tajo') return;
    const m = new THREE.Mesh(geoAnillo, new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.35, pos.z);
    m.scale.setScalar(0.4);
    escena.add(m);
    anillos.push({ m, t: 0, radio });
  }
  function avisarEspalda() {
    hud.toast('¡Golpe por la espalda! Doble daño', '#ff9d6b');
    sfx.golpe();
  }

  // ---------- indicador (abajo, sobre la barra de armas) ----------
  const el = document.createElement('div');
  el.id = 'habilidad';
  el.style.cssText = 'position:absolute;bottom:98px;left:50%;transform:translateX(-50%);padding:4px 12px;border-radius:9px;'
    + 'background:rgba(0,0,0,0.6);border:1px solid rgba(201,166,255,0.55);color:#ead9ff;font:600 13px system-ui,sans-serif;'
    + 'text-shadow:0 1px 2px #000;pointer-events:none;display:none;white-space:nowrap;';
  document.body.appendChild(el);
  let textoPintado = '';
  function pintar() {
    const j = jugador(), conBaston = j?.arma.familia === 'baston';
    const h = j ? (conBaston ? activo() : delArma()) : null;
    let texto = '';
    if (h) {
      const falta = recarga[h.id] || 0, nombre = conBaston ? `${h.icono} ${h.nombre}` : h.nombre;
      texto = falta > 0 ? `Q · ${nombre} · ${falta.toFixed(1)} s` : `Q · ${nombre} · lista`;
      if (conBaston && est.hechizos.length > 1) texto += ' · R cambia';
      el.style.opacity = falta > 0 ? '0.6' : '1';
    } else if (conBaston && porElegir() > 0) {
      texto = 'C · elige tu hechizo en Magia';
      el.style.opacity = '1';
    }
    if (texto === textoPintado) return;
    textoPintado = texto;
    el.textContent = texto;
    el.style.display = texto ? 'block' : 'none';
  }

  function actualizar(dt) {
    for (const id of Object.keys(recarga)) recarga[id] = Math.max(0, recarga[id] - dt);
    for (let i = anillos.length - 1; i >= 0; i--) {
      const a = anillos[i];
      a.t += dt;
      const k = Math.min(1, a.t / 0.28);
      a.m.scale.setScalar(0.4 + (a.radio - 0.4) * (1 - (1 - k) * (1 - k)));   // se abre rápido y frena
      a.m.material.opacity = 0.85 * (1 - k);
      if (k >= 1) { escena.remove(a.m); a.m.material.dispose(); anillos.splice(i, 1); }
    }
    pintar();
  }

  return { usar, armaDe, espalda, delArma, comoUsar, efecto, avisarEspalda, actualizar, recarga, habilidadPorId, elegir, cambiarHechizo, activo, panelStat, porElegir };
}
