
// Efectos grabados y sintetizados. Se activan con el primer clic.
let ctx = null, maestro = null, bufRuido = null;

// Inicio en segundos para saltar el silencio de cada grabación.
const muestras = {
  rata: { archivo: 'rat', inicio: 0.53 },
  murcielago: { archivo: 'bat', inicio: 1.21 },
  flecha: { archivo: 'flecha', inicio: 0.52 },
  espada: { archivo: 'espada', inicio: 1.84 },
  punos: { archivo: 'puño', inicio: 1.21 },
};

async function cargarMuestra(muestra) {
  try {
    const respuesta = await fetch(`datos/sonidos/${muestra.archivo}.mp3`);
    if (!respuesta.ok) throw new Error(respuesta.statusText);
    muestra.buffer = await ctx.decodeAudioData(await respuesta.arrayBuffer());
  } catch (error) {
    console.warn('No se pudo cargar el sonido', muestra.archivo, error);
  }
}

function reproducirMuestra(tipo) {
  const muestra = muestras[tipo];
  if (!muestra?.buffer) return false;
  const fuente = ctx.createBufferSource();
  fuente.buffer = muestra.buffer;
  fuente.connect(maestro);
  fuente.start(0, muestra.inicio);
  return true;
}

// Ambiente en bucle por zona.
const pistas = { isla: 'datos/sonidos/playa.mp3', cueva: 'datos/sonidos/dungeon.mp3' };
let audioAmbiente = null;

// Volumen de Ajustes (0 a 1): el general baja todo; el de ambiente, solo el bucle de la zona.
let general = 1, ambiente = 1;
export function fijarVolumen(g, a) {
  general = g; ambiente = a;
  if (maestro) maestro.gain.value = 0.55 * general;
  if (audioAmbiente) audioAmbiente.volume = 0.22 * general * ambiente;
}

function sincronizarAmbiente() {
  if (audioAmbiente?.paused) {
    audioAmbiente.play().catch(() => {});
  }
}

export function cambiarAmbiente(zona) {
  const pista = pistas[zona];
  if (!pista) {
    audioAmbiente?.pause();
    audioAmbiente = null;
    return;
  }

  if (!audioAmbiente) {
    audioAmbiente = new Audio();
    audioAmbiente.loop = true;
    audioAmbiente.volume = 0.22 * general * ambiente;
    audioAmbiente.preload = 'auto';
  }
  if (audioAmbiente.getAttribute('src') !== pista) {
    audioAmbiente.pause();
    audioAmbiente.src = pista;
  }
  sincronizarAmbiente();
}

export function iniciarSonido() {
  // Si el contexto ya existe, igualmente intentamos reactivar el ambiente.
  if (ctx) {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    sincronizarAmbiente();
    return;
  }

  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    maestro = ctx.createGain();
    maestro.gain.value = 0.55 * general;
    maestro.connect(ctx.destination);
    Object.values(muestras).forEach(cargarMuestra);

    bufRuido = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = bufRuido.getChannelData(0);

    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
  } catch {
    ctx = null;
  }

  // Reintenta iniciar el MP3 desde la interacción del usuario.
  sincronizarAmbiente();
}

function tono({ f0, f1 = f0, dur = 0.15, tipo = 'sine', vol = 0.25, ataque = 0.004, retraso = 0 }) {
  if (!ctx) return;

  const t = ctx.currentTime + retraso;
  const o = ctx.createOscillator(), g = ctx.createGain();

  o.type = tipo;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);

  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  o.connect(g);
  g.connect(maestro);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function ruido({ dur = 0.12, f0 = 1000, f1 = f0, q = 1, vol = 0.3, tipo = 'bandpass', retraso = 0 }) {
  if (!ctx) return;

  const t = ctx.currentTime + retraso;
  const s = ctx.createBufferSource();
  s.buffer = bufRuido;

  const fl = ctx.createBiquadFilter();
  fl.type = tipo;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t);
  fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  s.connect(fl);
  fl.connect(g);
  g.connect(maestro);

  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

export const sfx = {
  blandir: () => ruido({ dur: 0.16, f0: 1800, f1: 400, q: 2, vol: 0.12 }),

  golpe: () => {
    tono({ f0: 150, f1: 55, dur: 0.14, vol: 0.4 });
    ruido({ dur: 0.07, f0: 900, f1: 300, q: 0.8, vol: 0.35, tipo: 'lowpass' });
  },

  ataque: (familia) => {
    if (familia === 'punos' || familia === 'espada') reproducirMuestra(familia);
  },

  chillido: (tipo) => {
    if (reproducirMuestra(tipo)) return;
    tono({ f0: 1500, f1: 2300, dur: 0.12, tipo: 'sawtooth', vol: 0.05 });
    tono({ f0: 2200, f1: 1300, dur: 0.16, tipo: 'sawtooth', vol: 0.05, retraso: 0.11 });
  },

  muerteRata: (tipo) => {
    if (!reproducirMuestra(tipo)) tono({ f0: 1900, f1: 500, dur: 0.4, tipo: 'sawtooth', vol: 0.06 });
  },

  mordida: () => {
    ruido({ dur: 0.08, f0: 2500, f1: 1200, q: 3, vol: 0.25 });
    tono({ f0: 220, f1: 90, dur: 0.12, vol: 0.25 });
  },

  herido: () => tono({ f0: 320, f1: 130, dur: 0.22, tipo: 'triangle', vol: 0.25 }),

  recoger: () => {
    tono({ f0: 660, dur: 0.07, tipo: 'triangle', vol: 0.15 });
    tono({ f0: 990, dur: 0.1, tipo: 'triangle', vol: 0.15, retraso: 0.07 });
  },

  curar: () => {
    [0, 0.09, 0.18].forEach((r, k) =>
      tono({ f0: 520 + k * 190, f1: 700 + k * 190, dur: 0.16, tipo: 'sine', vol: 0.12, retraso: r })
    );
  },

  fabricar: () => {
    [0, 0.28, 0.56].forEach((r) => {
      tono({ f0: 1250, f1: 1180, dur: 0.5, tipo: 'triangle', vol: 0.18, retraso: r });
      tono({ f0: 2630, f1: 2500, dur: 0.3, vol: 0.06, retraso: r });
      ruido({ dur: 0.05, f0: 4000, q: 1, vol: 0.2, retraso: r });
    });
  },

  esquiva: () => ruido({ dur: 0.22, f0: 600, f1: 2000, q: 1.2, vol: 0.1 }),

  morir: () => tono({ f0: 300, f1: 60, dur: 1.2, tipo: 'triangle', vol: 0.3 }),

  gota: () => {
    const f = 900 + Math.random() * 700;
    tono({ f0: f * 1.6, f1: f, dur: 0.09, vol: 0.05 });
  },

  monedas: () => {
    [0, 0.07, 0.15].forEach((r, k) => {
      tono({ f0: 2100 + k * 380, dur: 0.09, tipo: 'triangle', vol: 0.12, retraso: r });
      tono({ f0: 4300 + k * 500, dur: 0.05, vol: 0.04, retraso: r });
    });
  },

  afilar: () => {
    [0, 0.26].forEach((r) =>
      ruido({ dur: 0.22, f0: 2600, f1: 6200, q: 4, vol: 0.16, retraso: r })
    );
  },

  romper: () => {
    ruido({ dur: 0.18, f0: 1400, f1: 300, q: 1.5, vol: 0.4 });
    tono({ f0: 240, f1: 70, dur: 0.3, tipo: 'triangle', vol: 0.3 });
    ruido({ dur: 0.1, f0: 3000, q: 2, vol: 0.18, retraso: 0.08 });
  },

  flecha: () => {
    if (reproducirMuestra('flecha')) return;
    tono({ f0: 330, f1: 140, dur: 0.12, tipo: 'triangle', vol: 0.22 });
    ruido({ dur: 0.18, f0: 3200, f1: 900, q: 1.5, vol: 0.08, retraso: 0.02 });
  },

  cofre: () => {
    ruido({ dur: 0.32, f0: 260, f1: 520, q: 6, vol: 0.18, tipo: 'bandpass' });
    [0, 0.08, 0.17].forEach((r, k) =>
      tono({ f0: 880 + k * 330, dur: 0.12, tipo: 'triangle', vol: 0.12, retraso: 0.3 + r })
    );
  },

  lanzar: () => {
    ruido({ dur: 0.24, f0: 500, f1: 1500, q: 1.1, vol: 0.13 });
    tono({ f0: 180, f1: 110, dur: 0.09, tipo: 'triangle', vol: 0.12 });
  },

  chispa: () => {
    tono({ f0: 900, f1: 2400, dur: 0.18, vol: 0.1 });
    tono({ f0: 1800, f1: 3600, dur: 0.14, vol: 0.05, retraso: 0.04 });
    ruido({ dur: 0.2, f0: 5000, f1: 2000, q: 2, vol: 0.05 });
  },

  nivel: () => {
    [523, 659, 784, 1047].forEach((f, k) => {
      tono({ f0: f, dur: 0.22, tipo: 'triangle', vol: 0.16, retraso: k * 0.09 });
      tono({ f0: f * 2, dur: 0.15, vol: 0.04, retraso: k * 0.09 });
    });
  },

  bajar: () => {
    [0, 0.15, 0.3, 0.45].forEach((r, k) =>
      ruido({ dur: 0.1, f0: 500 - k * 80, q: 1, vol: 0.2, tipo: 'lowpass', retraso: r })
    );
  },

  // Combate: golpe frenado con la guardia, guardia rota y rodada justo a tiempo.
  bloqueo: () => {
    tono({ f0: 420, f1: 300, dur: 0.12, tipo: 'square', vol: 0.08 });
    ruido({ dur: 0.09, f0: 1600, f1: 700, q: 1.4, vol: 0.3 });
  },

  guardiaRota: () => {
    ruido({ dur: 0.25, f0: 900, f1: 200, q: 0.9, vol: 0.4, tipo: 'lowpass' });
    tono({ f0: 260, f1: 90, dur: 0.35, tipo: 'sawtooth', vol: 0.12 });
  },

  esquivaJusta: () => {
    ruido({ dur: 0.18, f0: 1200, f1: 4200, q: 1.5, vol: 0.12 });
    tono({ f0: 1320, dur: 0.12, tipo: 'triangle', vol: 0.08, retraso: 0.03 });
  },
};
