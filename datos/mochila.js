// Mochila en espacios (Tab) y lo que se tira al suelo (src/mochila.js y src/tirados.js).
// Pedido del dueño (13-12): una cuadrícula de 20 espacios, uno por cada tipo de objeto. En un espacio cabe cualquier
// cantidad de ese objeto. Con los 20 ocupados, un objeto de otro tipo no entra: se queda en el suelo.
export const MOCHILA = {
  ranuras: 20,        // espacios (tipos de objeto distintos que puedes llevar)
  columnas: 5,        // 5 × 4
  recoger: 1.6,       // metros para recoger con E lo que tiraste
  juntar: 0.6,        // si tiras el mismo material a menos de esto de un montón tuyo, se suma a ese montón
  duraEnSuelo: 600,   // segundos que dura en el suelo lo que tiras (no se guarda con la partida)
  distancia: 0.75,    // metros delante tuyo donde cae…
  lado: 0.55,         // …y hacia tu derecha (si cae justo delante, tu cuerpo lo tapa desde la cámara)
  avisoLlena: 3,      // segundos entre avisos de «mochila llena»
};
