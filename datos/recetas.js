// Armas: las que se fabrican en la mesa de trabajo (RECETAS) y las que vende Maira (ARMAS_TIENDA).
// arma: daño por golpe, alcance en metros, cadencia = segundos entre golpes, empuje = cuánto retrocede la criatura,
// anim = animaciones del personaje (KayKit), se alternan golpe a golpe, golpeEn = en qué fracción de la animación cae el golpe.
// material: decide cuántos golpes aguanta antes de romperse (tabla DURABILIDAD). Un arma rota desaparece:
//   hay que fabricarla o comprarla de nuevo.
// filo: golpes que aguanta afilada (solo las que cortan o pinchan). Sin filo pega la mitad (mínimo 1).
//   Se afila en la mesa (1 piedra, con martillo) o con Maira (PRECIO_AFILAR en datos/tienda.js).
// tecla: número con que se equipa (1 = puños). familia: qué stat la mejora (espada = stat Espada; todas las de mano, Fuerza).
// proyectil (arco y bastón): { tipo: 'flecha' | 'chispa', vel en m/s, municion: material que gasta cada tiro, o una
//   lista: gasta el primero que tengas (municionesDe)}.
//   alcance = hasta dónde vuela y a qué distancia apunta solo. durabilidad: aciertos que aguanta (si no, la de su material).
// estamina: lo que gasta cada golpe (si falta, ESTAMINA.atacar de datos/progreso.js). Sin estamina suficiente el golpe no sale.
//   La magia no gasta estamina (regla del dueño, 13-12): el bastón va con 0.
// bloqueo: cuánto del daño frena el arma al cubrirte con el clic derecho (0,5 = la mitad). Lo demás está en datos/combate.js.

// Golpes que aguanta cada material. La madera se rompe rápido; el acero aguanta diez veces más.
export const DURABILIDAD = { madera: 50, raiz: 70, hueso: 120, hierro: 300, acero: 600 };

export const PUNOS = {
  id: 'punos', nombre: 'Puños', tecla: '1', familia: 'punos', estamina: 3, bloqueo: 0.4,
  arma: { daño: 1, alcance: 1.25, cadencia: 0.6, empuje: 0.9, anim: ['Unarmed_Melee_Attack_Punch_A', 'Unarmed_Melee_Attack_Punch_B'], golpeEn: 0.32 },
};

export const RECETAS = [
  {
    id: 'garrote', nombre: 'Garrote de raíz', tecla: '2', tipo: 'arma', familia: 'maza', material: 'raiz', filo: 0, estamina: 5, bloqueo: 0.7,
    desc: 'Raíz gruesa con una piedra amarrada en la punta. Lento, pero empuja lejos. No tiene filo que se gaste.',
    ingredientes: { raiz: 2, piedra: 1, piel: 1 },
    arma: { daño: 3, alcance: 1.75, cadencia: 0.9, empuje: 2.4, anim: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal'], golpeEn: 0.42 },
  },
  {
    id: 'daga', nombre: 'Daga de colmillo', tecla: '3', tipo: 'arma', familia: 'espada', material: 'hueso', filo: 30, estamina: 3, bloqueo: 0.5,
    desc: 'Dos colmillos amarrados con cola de rata. Rápida, para varias ratas.',
    ingredientes: { colmillo: 2, cola: 1, raiz: 1 },
    arma: { daño: 2, alcance: 1.45, cadencia: 0.42, empuje: 0.7, anim: ['1H_Melee_Attack_Stab', '1H_Melee_Attack_Slice_Horizontal'], golpeEn: 0.36 },
  },
];

// Se compran a Maira (precio y piso en datos/tienda.js). Mismo formato que una receta, sin ingredientes.
export const ARMAS_TIENDA = [
  {
    id: 'espada_madera', nombre: 'Espada de madera', tecla: '4', tipo: 'arma', familia: 'espada', material: 'madera', filo: 25, estamina: 4, bloqueo: 0.75,
    desc: 'Tabla dura tallada con canto. Pega como el garrote y más rápido, pero se rompe pronto.',
    arma: { daño: 3, alcance: 1.7, cadencia: 0.62, empuje: 1.3, anim: ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal'], golpeEn: 0.4 },
  },
  {
    id: 'arco_corto', nombre: 'Arco corto', tecla: '5', tipo: 'arma', familia: 'arco', material: 'madera', durabilidad: 150, filo: 0, estamina: 4, bloqueo: 0.45,
    desc: 'Pega de lejos y apunta solo a la criatura que tengas al frente. Cada tiro gasta una flecha.',
    arma: { daño: 2, alcance: 20, cadencia: 0.8, empuje: 0.5, anim: ['1H_Ranged_Shoot'], golpeEn: 0.42,
            proyectil: { tipo: 'flecha', vel: 26, municion: ['flecha_madera', 'flecha_pluma', 'flecha'] } },   // primero las de madera, al final las compradas
  },
  {
    id: 'baston_aprendiz', nombre: 'Bastón de aprendiz', tecla: '6', tipo: 'arma', familia: 'baston', material: 'madera', durabilidad: 200, filo: 0, estamina: 0, bloqueo: 0.6,
    desc: 'Lanza el hechizo básico, una chispa que sale del cristal y que cualquiera puede usar. No gasta flechas ni estamina, y se lanza caminando. Magia sube su daño.',
    // Spellcast_Shoot: el bastón apunta al frente con las dos manos (src/avatar.js lo orienta) y la chispa nace en el cristal.
    arma: { daño: 1.5, alcance: 16, cadencia: 0.95, empuje: 0.9, anim: ['Spellcast_Shoot'], golpeEn: 0.45,
            proyectil: { tipo: 'chispa', vel: 13 } },
  },
];

// Objetos que se fabrican en la mesa (no son armas): qué piden y cuántos salen. No hace falta martillo.
// Lo que hace cada uno (cura, tecla) está en su línea de materiales.js (campo usar).
export const RECETAS_OBJETOS = [
  { id: 'pocion_vida', ingredientes: { flor: 1, hongo: 1 }, cantidad: 1,
    desc: 'Se machaca la flor con el hongo y se cuela. Cura de una vez.' },
  { id: 'venda', ingredientes: { piel: 1 }, cantidad: 1,
    desc: 'Una tira de piel de rata limpia. Cura de a poco: úsala antes de que la pelea se ponga fea.' },
  { id: 'cuerda', ingredientes: { cola: 4, colmillo: 3 }, cantidad: 1,
    desc: 'Colas trenzadas y tres colmillos amarrados de gancho. Doce metros: se lanza con G hacia un borde y se recoge.' },
  { id: 'flecha_madera', ingredientes: { raiz: 1 }, cantidad: 5,
    desc: 'Una raíz recta da cinco astas aguzadas. Se rompen más que las de piedra, pero salen gratis.' },
  { id: 'flecha_pluma', ingredientes: { madera: 1, pluma: 1 }, cantidad: 3,
    desc: 'Madera de La Caldera con pluma de perdiz. Salen tres, y casi nunca se rompen.' },
];

// Todas las armas que se pueden tener (para equipar con los números y para la barra de abajo).
export const ARMAS = [...RECETAS, ...ARMAS_TIENDA];
// Las municiones que gasta un arma, en el orden en que las gasta ([] si no gasta).
export const municionesDe = (a) => [].concat(a?.proyectil?.municion ?? []);
export const armaPorId = (id) => (id === 'punos' ? PUNOS : ARMAS.find((a) => a.id === id));
export const durabilidadDe = (a) => a.durabilidad ?? DURABILIDAD[a.material] ?? 50;
