// Experiencia, nivel y stats del jugador local. Solo números: main.js decide cuándo se gana experiencia y
// aplica los efectos al personaje (vida, velocidad, daño…).
import { STATS, STAT_MAX, PUNTOS_POR_NIVEL, VIDA_BASE, ESTAMINA, xpParaSubir, statPorId } from '../datos/progreso.js';
import { MAGIA, hechizoPorId, COMPANEROS } from '../datos/habilidades.js';

export function crearProgreso() {
  // hechizos: los que eligió (Magia 3, 6 y 9); hechizo: el que sale con Q. companeros: los que domó (espacio de cazador).
  const e = { nivel: 1, xp: 0, puntos: 0, stats: Object.fromEntries(STATS.map((s) => [s.id, 0])), hechizos: [], hechizo: null, companeros: [] };

  // Suma experiencia y devuelve cuántos niveles subió.
  function ganarXp(n) {
    let subidas = 0;
    e.xp += n;
    while (e.xp >= xpParaSubir(e.nivel)) { e.xp -= xpParaSubir(e.nivel); e.nivel++; e.puntos += PUNTOS_POR_NIVEL; subidas++; }
    return subidas;
  }

  // Gasta un punto en un stat. Devuelve el nivel nuevo del stat, o 0 si no se pudo.
  function subir(id) {
    const s = statPorId(id);
    if (!s || s.pronto || e.puntos <= 0 || e.stats[id] >= STAT_MAX) return 0;
    e.puntos--;
    e.stats[id]++;
    return e.stats[id];
  }

  function efectos() {
    const n = (id) => e.stats[id] || 0, s = (id) => statPorId(id);
    return {
      dañoCuerpo: 1 + n('fuerza') * s('fuerza').por,
      dañoEspada: 1 + n('espada') * s('espada').por,
      dañoMagia: 1 + n('magia') * s('magia').por,
      dañoArco: 1 + n('arqueria') * s('arqueria').por,
      vidaMax: VIDA_BASE + n('vida') * s('vida').por,
      velocidad: 1 + n('velocidad') * s('velocidad').por,
      esquive: Math.min(s('esquive').max, n('esquive') * s('esquive').por),
      reduccion: Math.min(s('resistencia').max, n('resistencia') * s('resistencia').por),
      curacion: 1 + n('curacion') * s('curacion').por,
      estaminaMax: ESTAMINA.base + ESTAMINA.porNivel * (e.nivel - 1) + n('asesino') * s('asesino').por,
    };
  }

  const exportar = () => JSON.parse(JSON.stringify(e));
  const entero = (v, min, max) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)));
  function importar(p) {
    if (!p || typeof p !== 'object') return;
    e.nivel = entero(p.nivel, 1, 999);
    e.xp = entero(p.xp, 0, xpParaSubir(e.nivel) - 1);
    e.puntos = entero(p.puntos, 0, 9999);
    for (const s of STATS) e.stats[s.id] = s.pronto ? 0 : entero(p.stats?.[s.id], 0, STAT_MAX);
    // Solo hechizos que existen, sin repetir y no más de los que da su nivel de Magia.
    const cupo = MAGIA.niveles.filter((n) => e.stats[MAGIA.stat] >= n).length;
    e.hechizos = [...new Set(Array.isArray(p.hechizos) ? p.hechizos : [])].filter((id) => hechizoPorId(id)).slice(0, cupo);
    e.hechizo = e.hechizos.includes(p.hechizo) ? p.hechizo : (e.hechizos[0] ?? null);
    e.companeros = [...new Set(Array.isArray(p.companeros) ? p.companeros : [])].filter((t) => COMPANEROS[t]);
  }

  return { estado: e, ganarXp, subir, efectos, exportar, importar, xpParaSubir: () => xpParaSubir(e.nivel) };
}
