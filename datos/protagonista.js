// El protagonista (pedido del dueño, 22-12: «haz este personaje para el juego, que al entrar esté él, y personalizable»).
// Es un modelo propio de pocos polígonos hecho en código (src/protagonista.js) sobre el mismo esqueleto de los demás, así
// usa todas las animaciones. Aquí está lo que se puede elegir. Nada de esto cambia los stats.
// Los nuevos van SIEMPRE al final de cada lista: el número queda en las partidas guardadas.
export const PIELES_P = [
  { nombre: 'Muy clara', color: '#ffd2b4' }, { nombre: 'Clara', color: '#eb9f6e' }, { nombre: 'Trigueña', color: '#d08a5a' }, { nombre: 'Morena clara', color: '#bd8354' },
  { nombre: 'Morena', color: '#935f3c' }, { nombre: 'Oscura', color: '#6e462e' }, { nombre: 'Muy oscura', color: '#4e3222' }, { nombre: 'Ceniza', color: '#b4c0b6' },
];
// Tela de la túnica, con su ribete y el pantalón que le hace juego.
export const TUNICAS = [
  { nombre: 'Gris carbón', color: '#454150', ribete: '#6f6b79', pantalon: '#2e272c' },
  { nombre: 'Azul noche', color: '#2f4368', ribete: '#7f93b8', pantalon: '#22283a' },
  { nombre: 'Verde bosque', color: '#3c5638', ribete: '#93a16a', pantalon: '#2b2d24' },
  { nombre: 'Vino', color: '#5c2a38', ribete: '#a97c78', pantalon: '#2e2226' },
  { nombre: 'Arena', color: '#9c8156', ribete: '#d8c294', pantalon: '#4a3a2c' },
  { nombre: 'Hueso', color: '#c6bca8', ribete: '#8c8274', pantalon: '#4c453f' },
  { nombre: 'Negro', color: '#28252b', ribete: '#56525c', pantalon: '#1b191d' },
  { nombre: 'Morado', color: '#4d3a70', ribete: '#9b86c0', pantalon: '#2a2436' },
];
// Bufanda y capa.
export const PANOS = [
  { nombre: 'Carmesí', color: '#74222d' }, { nombre: 'Azul', color: '#2a5cae' }, { nombre: 'Verde', color: '#2f7a4a' }, { nombre: 'Mostaza', color: '#d29a28' },
  { nombre: 'Morado', color: '#6c3aa6' }, { nombre: 'Blanco', color: '#ddd6ca' }, { nombre: 'Negro', color: '#2a262c' }, { nombre: 'Naranjo', color: '#d4622a' },
];
export const CUEROS = [
  { nombre: 'Café', color: '#643f31', oscuro: '#3c2a28' }, { nombre: 'Negro', color: '#3d363a', oscuro: '#221e22' }, { nombre: 'Miel', color: '#a8703a', oscuro: '#6a4226' },
  { nombre: 'Rojizo', color: '#8a3c2a', oscuro: '#54241c' }, { nombre: 'Gris', color: '#6c6662', oscuro: '#423e3c' },
];
export const METALES = [
  { nombre: 'Acero', color: '#6d6976', hebilla: '#cf962f' }, { nombre: 'Hierro', color: '#5a5660', hebilla: '#9a968e' }, { nombre: 'Bronce', color: '#a06a3c', hebilla: '#d8a85c' },
  { nombre: 'Dorado', color: '#c89a3a', hebilla: '#f0cf6a' }, { nombre: 'Plata', color: '#c4c8d2', hebilla: '#e6e6ea' },
];
export const PEINADOS_P = [
  { nombre: 'Rebelde' }, { nombre: 'Corto de puntas' }, { nombre: 'Hacia atrás' }, { nombre: 'Melena' }, { nombre: 'Largo suelto' },
  { nombre: 'Cola de caballo' }, { nombre: 'Dos coletas' }, { nombre: 'Cresta' }, { nombre: 'Rapado' }, { nombre: 'Calvo' },
];
// La cara de reposo. En el juego cambia sola: pestañea, se enoja al atacar y le duele al recibir un golpe.
export const EXPRESIONES = [
  { nombre: 'Neutral' }, { nombre: 'Feliz' }, { nombre: 'Sorpresa' }, { nombre: 'Enojo' }, { nombre: 'Triste' }, { nombre: 'Decidido' },
];
export const DETALLES = [
  { nombre: 'Nada' }, { nombre: 'Cicatriz en la ceja' }, { nombre: 'Cicatriz en la mejilla' }, { nombre: 'Pecas' }, { nombre: 'Pintura de guerra' }, { nombre: 'Barba corta' }, { nombre: 'Parche' },
];
// Lo que se pone y se saca. El orden es el del código guardado (un bit cada una). armadura: no se elige, se fabrica en la
// mesa (datos/armaduras.js).
export const PIEZAS_P = [
  { id: 'bufanda', nombre: 'Bufanda' }, { id: 'hombreras', nombre: 'Hombreras', armadura: true }, { id: 'brazales', nombre: 'Brazales', armadura: true }, { id: 'guantes', nombre: 'Guantes' },
  { id: 'rodilleras', nombre: 'Rodilleras', armadura: true }, { id: 'capa', nombre: 'Capa' }, { id: 'mochila', nombre: 'Mochila' }, { id: 'farol', nombre: 'Farol' },
];
export function protagonistaPorDefecto(sexo = 'h') {
  return {
    estilo: 'protagonista', sexo, piel: 1, ojos: 0, peinado: sexo === 'm' ? 5 : 0, colorPelo: 1, expresion: 5, detalle: 0,
    tunica: 0, pano: 0, cuero: 0, metal: 0, piezas: Object.fromEntries(PIEZAS_P.map((p) => [p.id, !p.armadura])), pielLibre: '', ojosLibre: '',
  };
}
