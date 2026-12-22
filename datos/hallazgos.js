// Hallazgos de la cueva (pedido 13-12): cofres y flechas de madera clavadas en la roca. Se abren o se sacan con E.
// Dónde va cada uno lo dice cada piso (`hallazgos` en datos/pisos/). Se ubican después del decorado, con su propio azar,
// así agregar uno no mueve las flores, las estalagmitas ni nada de lo que ya estaba.
//   da: material → [mínimo, máximo] que te llevas · recarga: segundos hasta que vuelve a tener (como las criaturas)
//   queda: el objeto sigue ahí vacío (el cofre queda abierto); sin queda, desaparece hasta la recarga
//   modelo: 'cofre' = el cofre de Sculta con la tapa que se abre (sin modelo: flechas clavadas en el muro)
//   Un 0 en la cantidad («[0, 1]») es que a veces no trae de eso.
export const HALLAZGOS = {
  cofre: {
    nombre: 'Cofre', texto: 'Abrir el cofre', modelo: 'cofre', da: { flecha_madera: [3, 6] }, recarga: 300, queda: true,
  },
  // Los cofres del piso 3, El Laberinto (src/laberinto.js los pone al fondo de los callejones más lejanos).
  cofre_laberinto: {
    nombre: 'Cofre', texto: 'Abrir el cofre', modelo: 'cofre', da: { flecha_pluma: [2, 5], venda: [1, 2], pocion_vida: [0, 1] }, recarga: 600, queda: true,
  },
  flechas_muro: {
    nombre: 'Flechas clavadas', texto: 'Sacar las flechas clavadas en la roca', da: { flecha_madera: [2, 3] }, recarga: 300,
  },
};
