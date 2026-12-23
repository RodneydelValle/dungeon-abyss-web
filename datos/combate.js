// Combate del jugador: esquiva, bloqueo y lanzar con el bastón. Todos los números para ajustar están aquí.
// (La estamina de cada acción está en datos/progreso.js → ESTAMINA, y la de cada arma en datos/recetas.js.)

// Esquiva con Ctrl; Shift solo corre y Espacio salta (decisión del dueño, 13-12: «con ctrl, este juego será
// descargable en una ventana independiente»). En una pestaña de Chrome, Ctrl con W apretada cierra la pestaña; en la
// ventana propia del juego no pasa. Un rato fue un toque de Shift por eso.
// Pedida «más difícil y más precisa»: solo una parte de la rodada es invulnerable. Una mordida que cae fuera de esa
// ventana pega igual, aunque estés rodando.
export const ESQUIVA = {
  duracion: 0.56,                 // la rodada entera si no tocas nada, en segundos (antes 0,62: se sentía una pausa)
  movimiento: 0.48,               // los primeros segundos avanza; el resto es la recuperación (te levantas, quieto)
  salida: 0.36,                   // desde aquí, una dirección o un golpe cortan la rodada (ya pasó la ventana sin daño)
  animacion: 0.4,                 // lo que dura la animación de rodar: al cortar ya viene levantándose (con 0,48 seguía de espaldas)
  velocidad: 6.2,                 // m/s al empezar; frena hasta el final del movimiento (unos 1,5 m; antes 1,7)
  invulnerable: [0.04, 0.26],     // ventana sin daño, en segundos desde que empieza (antes toda la rodada)
  espera: 0.25,                   // después de terminar, cuánto falta para poder rodar otra vez
};

// Salto con Espacio (13-12). La altura es la misma que se supuso para armar La Sima (datos/pisos/piso4.js → salto):
// si cambia, cambiarla allá también. Solo con los pies en el suelo (sin doble salto); en el aire no se rueda ni se
// recoge. La caída se mide desde lo más alto del salto (datos/muerte.js → CAIDA: hasta 4 m no duele).
export const SALTO = {
  alto: 1.2,                      // metros que sube (con la gravedad del juego, 22 m/s², está ~0,66 s en el aire)
  estamina: 5,                    // lo que gasta cada salto (la esquiva gasta 15)
  // Más lejos y con más control (pedido del dueño, 22-12), sin subir más: corriendo cruza ~5 m (antes 3,2) y caminando ~2,5.
  impulso: 1.6,                   // × la velocidad que traías al saltar
  control: 14,                    // m/s² con que se corrige la dirección en el aire
  borde: 0.1,                     // segundos en que todavía se puede saltar después de pasarse de un borde
  guardado: 0.14,                 // si aprietas Espacio este tanto antes de tocar el suelo, salta apenas cae
};
// Cuánto se avanza (× la velocidad de caminar) mientras se da un golpe con un arma de mano (antes 0,3: se sentía clavado).
export const GOLPE = { velocidad: 0.55 };

// Bloqueo: mantener el clic derecho con cualquier arma (también a puño limpio). Solo frena lo que viene de frente.
// Cuánto frena cada arma está en datos/recetas.js (campo `bloqueo`: 0,5 = la mitad del daño).
export const BLOQUEO = {
  angulo: 130,                    // grados del frente que cubre (el personaje mira hacia donde mira la cámara)
  velocidad: 0.45,                // caminas a este tanto de lo normal, y no puedes correr
  estaminaGolpe: 6,               // estamina por cada golpe que frenas…
  estaminaPorDaño: 6,             // …más esta por cada punto de daño del golpe
  recarga: 0.35,                  // la estamina se recarga a este tanto mientras bloqueas
  roto: 0.9,                      // sin estamina para frenar el golpe: la guardia se rompe, pega entero y no
                                  // puedes volver a cubrirte en estos segundos
};

// Lanzar con el bastón: se puede caminar mientras sale el hechizo (pedido 13-12). La magia no gasta estamina.
export const LANZAR = {
  velocidad: 1,                   // × la velocidad de caminar mientras lanzas (no se puede correr)
};
