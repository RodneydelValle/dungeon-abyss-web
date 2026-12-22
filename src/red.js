// Conexión con el servidor del juego (WebSocket /ws). Si no hay servidor, el juego sigue solo.
export function crearRed() {
  let ws = null, id = null, anfitrion = null, conectado = false;
  const oyentes = {};
  const on = (t, fn) => { (oyentes[t] ||= []).push(fn); };
  const emitir = (t, m) => (oyentes[t] || []).forEach((fn) => fn(m));

  function conectar(nombre, personaje, espera = 3000) {
    if (location.hostname.endsWith('github.io')) return Promise.resolve(null);   // GitHub Pages: no hay servidor, se juega solo
    return new Promise((ok) => {
      let resuelto = false;
      const fin = (v) => { if (!resuelto) { resuelto = true; ok(v); } };
      try {
        ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      } catch { return fin(null); }
      const reloj = setTimeout(() => fin(null), espera);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hola', nombre, personaje }));
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'bienvenida') { id = m.id; anfitrion = m.anfitrion; conectado = true; clearTimeout(reloj); fin(m); }
        else if (m.t === 'lleno') { clearTimeout(reloj); fin({ lleno: true, max: m.max }); }
        else if (m.t === 'anfitrion') anfitrion = m.id;
        emitir(m.t, m);
      };
      ws.onclose = () => { const habia = conectado; conectado = false; clearTimeout(reloj); fin(null); if (habia) emitir('desconectado', {}); };
      ws.onerror = () => { /* onclose se encarga */ };
    });
  }

  function enviar(m) { if (conectado && ws.readyState === 1) ws.send(JSON.stringify(m)); }

  return {
    on, conectar, enviar,
    get id() { return id; },
    get conectado() { return conectado; },
    // Sin conexión, este navegador manda en su propio mundo.
    get soyAnfitrion() { return !conectado || anfitrion === id; },
    get anfitrion() { return anfitrion; },
  };
}
