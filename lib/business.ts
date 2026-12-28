// Datos del negocio que usan el sitio, los términos y el agente de WhatsApp.
// Es la fuente única de verdad de planes y precios: si cambias una cifra
// aquí, cambia en los tres lados a la vez y no quedan contradiciéndose.
//
// Los precios se guardan como NÚMEROS, no como texto ya formateado. Antes
// eran strings ("$250.000 COP (pago único)") que la tarjeta partía por
// espacios para sacar la cifra. Eso no permitía mostrar el precio anterior
// tachado junto al vigente, y se rompía con solo cambiar la redacción.

// Colombia es UTC-5 fijo, sin horario de verano.
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

export type Plan = {
  id: string;
  name: string;
  /** En lenguaje llano, para quien no sabe qué es un "Plan Esencial". */
  tagline: string;
  /** Precio de lista, pago único. */
  setup: number;
  /** Precio de lista, mensualidad. */
  monthly: number;
  /** Precio durante la promoción. Si falta, ese cobro no lleva descuento. */
  promoSetup?: number;
  promoMonthly?: number;
  description: string;
  features: string[];
};

export const PLANS: Plan[] = [
  {
    id: "esencial",
    name: "Plan Esencial",
    tagline: "Página informativa",
    setup: 300_000,
    // Bajó de $200.000 / $150.000 en promoción el 24 de octubre de 2026,
    // por decisión de Samuel.
    monthly: 150_000,
    promoSetup: 250_000,
    promoMonthly: 100_000,
    description:
      "Para cualquier negocio que quiere un sitio informativo, profesional y llamativo, sin necesidad de reservas en línea.",
    features: [
      "Diseño profesional a la medida de tu negocio",
      "Adaptada a celular y computador",
      "4 o más secciones (inicio, servicios, nosotros, ubicación, etc.)",
      "Entrega de página en minutos",
      "Personalizado a tu gusto",
    ],
  },
  {
    id: "reservas",
    name: "Plan Reservas",
    tagline: "Página con citas automáticas",
    setup: 500_000,
    // El pago único de este plan no lleva descuento — solo la mensualidad.
    monthly: 300_000,
    promoMonthly: 250_000,
    description:
      "Para negocios que viven de las citas (barberías, peluquerías, salones de belleza): el mismo motor de reservas automático que le armamos a Quality Barber Shop.",
    features: [
      "Diseño profesional a la medida de tu negocio",
      "Adaptada a celular y computador",
      "5 o más secciones (inicio, servicios, productos, nosotros, ubicación, testimonios, etc.)",
      "Entrega de página en minutos",
      "Animaciones sutiles y agradables en la página",
      "Personalizado a tu gusto",
      "Motor de agendamiento de citas dinámico y automático",
      // 28 dic 2026: el panel es el canal 1 de la página nueva ("página web
      // con panel"); el de Quality Barber Shop ya muestra agenda, equipo y
      // ganancias.
      "Panel para ver tu agenda, tu equipo y tus ganancias",
    ],
  },
];

// ---------------------------------------------------------------------------
// Promociones por tiempo limitado
// ---------------------------------------------------------------------------
// Los descuentos viven en ventanas con fecha de inicio y de fin. Se prenden y
// se apagan solos; nadie tiene que acordarse de nada.
//
// Que se apaguen solos no es un detalle técnico. Un "descuento limitado" que
// nunca se acaba deja de ser un descuento, y el Estatuto del Consumidor
// (Ley 1480 de 2011) exige que el precio tachado sea uno que de verdad se haya
// cobrado. Entre una ventana y la siguiente el sitio cobra el precio de lista
// de verdad, y eso es justamente lo que hace cierto el precio tachado. Por eso
// las ventanas son pocas y cortas: si cubrieran casi todo el año, el precio de
// lista sería mentira y lo honesto sería bajarlo en vez de tacharlo.
//
// Hay dos clases de ventana:
//
//   VENTANAS_ANUALES    se repiten todos los años en las mismas fechas (MM-DD).
//   VENTANAS_PUNTUALES  pasan una sola vez, con año explícito (AAAA-MM-DD).
//
// PRECEDENCIA: si una puntual y una anual se solapan, gana la puntual. Es una
// regla escrita, no un efecto del orden de la lista: la puntual es la excepción
// que alguien puso a mano, así que manda sobre el calendario de siempre. Sin
// esta regla, el 20 de octubre de 2026 el nombre de la promoción cambiaría solo
// a mitad de camino sin que cambiara ni un peso del precio, y quien volviera al
// sitio vería dos promociones distintas con las mismas cifras.
//
// TODAS LAS VENTANAS DAN EL MISMO DESCUENTO. Los precios rebajados viven en
// cada plan (`promoSetup` / `promoMonthly`), no en la ventana. Si algún día una
// ventana necesita un descuento distinto al de las otras, hay que mover esos
// dos campos a la ventana y cambiar la firma de `pricingFor`.

export type Ventana = {
  id: string;
  /** El nombre que ve el cliente en la franja de arriba y en la sección de planes. */
  label: string;
  /** Por qué existe. Se le pasa al agente de WhatsApp para que sepa qué decir. */
  motivo: string;
  /** Primer día en que aplica, inclusive. */
  desde: string;
  /** Último día en que aplica, inclusive. */
  hasta: string;
};

// Las fechas salen del calendario del CLIENTE, no del calendario general. Una
// barbería en diciembre está llena y sin tiempo para pensar en una página web;
// el momento de venderle es el de ANTES del pico, no el del pico.
export const VENTANAS_ANUALES: Ventana[] = [
  {
    id: "antes-de-diciembre",
    label: "Listo para diciembre",
    motivo:
      "para que la página quede lista antes de diciembre, que es el mes de más clientes para barberías y peluquerías",
    desde: "10-20",
    hasta: "11-08",
  },
  {
    id: "arranque-de-ano",
    label: "Arranque de año",
    motivo:
      "en enero los negocios vienen de su mejor mes y vuelven a tener tiempo para pensar en mejorar",
    desde: "01-08",
    hasta: "01-31",
  },
  {
    id: "antes-del-dia-de-la-madre",
    label: "Antes del Día de la Madre",
    motivo:
      "para llegar con la página lista al Día de la Madre, que es pico fuerte en peluquerías y spas",
    desde: "04-06",
    hasta: "04-26",
  },
];

export const VENTANAS_PUNTUALES: Ventana[] = [
  {
    // La promoción con la que CES abrió. Un día se corrió hasta el 8 de
    // noviembre para empalmarla con "Listo para diciembre", y el 30 de
    // septiembre de 2026 Samuel decidió devolverla al 30 de septiembre: del
    // 1 de octubre en adelante rigen los precios de lista.
    //
    // OJO: eso deja un tramo con precio normal del 1 al 19 de octubre, y el 20
    // abre sola "Listo para diciembre". Es lo que se quiere: ese tramo es el
    // que hace cierto el precio tachado de la ventana siguiente.
    id: "apertura-2026",
    label: "Descuento por apertura",
    motivo: "es la promoción con la que CES Agencia abrió",
    desde: "2026-09-10",
    hasta: "2026-09-30",
  },
];

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

// Las fechas se comparan como números (aaaammdd o mmdd) en vez de construir
// objetos Date. Así no hay aritmética de milisegundos que equivocar, el 29 de
// febrero entra solo en cualquier ventana que lo abarque, y una ventana que
// cruce el 31 de diciembre se resuelve con una sola condición.
function aNumeroCompleto(fecha: string): number {
  const [y, m, d] = fecha.split("-").map(Number);
  return y * 10000 + m * 100 + d;
}

function aNumeroMesDia(fecha: string): number {
  const [m, d] = fecha.split("-").map(Number);
  return m * 100 + d;
}

/**
 * La fecha civil colombiana, sin depender de la zona horaria del servidor.
 * Se corre el reloj 5 horas hacia atrás y se lee en UTC: Vercel corre en UTC,
 * pero no hay por qué darlo por sentado y Colombia no tiene horario de verano.
 */
function fechaEnColombia(now: Date): { completa: number; mesDia: number } {
  const t = new Date(now.getTime() - BOGOTA_OFFSET_MS);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth() + 1;
  const d = t.getUTCDate();
  return { completa: y * 10000 + m * 100 + d, mesDia: m * 100 + d };
}

// Un error de dedo en una fecha revienta el build, no la página en producción:
// esto corre al importar el módulo, así que `npm run build` falla, Vercel
// cancela el despliegue y el sitio que ya está en línea se queda como estaba.
// Es a propósito — fallar ruidosamente y temprano en vez de servir una promo
// que no se prende nunca sin que nadie se entere.
function revisarVentana(v: Ventana, conAno: boolean): void {
  const formato = conAno ? "AAAA-MM-DD" : "MM-DD";
  for (const campo of ["desde", "hasta"] as const) {
    const valor = v[campo];
    const trozos = valor.split("-").map(Number);
    const mes = conAno ? trozos[1] : trozos[0];
    const dia = conAno ? trozos[2] : trozos[1];
    const bien =
      trozos.length === (conAno ? 3 : 2) &&
      trozos.every((n) => Number.isInteger(n)) &&
      mes >= 1 &&
      mes <= 12 &&
      dia >= 1 &&
      dia <= 31;
    if (!bien) {
      throw new Error(
        `Ventana de promoción "${v.id}": ${campo} = "${valor}" no es una fecha válida. Se espera ${formato}.`,
      );
    }
  }
}

VENTANAS_ANUALES.forEach((v) => revisarVentana(v, false));
VENTANAS_PUNTUALES.forEach((v) => revisarVentana(v, true));

/**
 * La ventana vigente en este momento, o `null` si no hay descuento.
 *
 * Es la ÚNICA función que mira el reloj. Antes había dos (una decía si había
 * promo y otra daba la fecha de fin) y con varias ventanas eso se vuelve una
 * carrera: a las 23:59:59 del último día la primera podía decir que sí y la
 * segunda, medio segundo después, devolver la fecha de otra ventana. Una sola
 * llamada, un solo resultado, y de ahí sale todo lo demás.
 */
export function promoVigente(now: Date = new Date()): Ventana | null {
  const hoy = fechaEnColombia(now);

  for (const v of VENTANAS_PUNTUALES) {
    if (hoy.completa >= aNumeroCompleto(v.desde) && hoy.completa <= aNumeroCompleto(v.hasta)) {
      return v;
    }
  }

  for (const v of VENTANAS_ANUALES) {
    const desde = aNumeroMesDia(v.desde);
    const hasta = aNumeroMesDia(v.hasta);
    // Si `desde` es mayor que `hasta`, la ventana cruza el 31 de diciembre y
    // está viva en los dos extremos del año.
    const viva =
      desde <= hasta
        ? hoy.mesDia >= desde && hoy.mesDia <= hasta
        : hoy.mesDia >= desde || hoy.mesDia <= hasta;
    if (viva) return v;
  }

  return null;
}

/** "8 de noviembre", para decirle al cliente hasta cuándo tiene. */
export function fechaLarga(fecha: string): string {
  const trozos = fecha.split("-").map(Number);
  const [m, d] = trozos.length === 3 ? [trozos[1], trozos[2]] : [trozos[0], trozos[1]];
  return `${d} de ${MESES[m - 1]}`;
}

/**
 * Lo que necesitan los componentes, ya listo para cruzar del servidor al
 * navegador. Los componentes NO importan las ventanas: reciben esto como prop
 * desde `app/page.tsx`, que lo resuelve una sola vez. Si cada componente
 * mirara el reloj por su cuenta, el HTML del servidor y el del navegador
 * podrían no coincidir justo en el minuto en que abre o cierra una ventana.
 */
export type PromoActiva = {
  label: string;
  motivo: string;
  /** Ya formateada: "8 de noviembre". */
  hasta: string;
};

export function promoParaLaPagina(now: Date = new Date()): PromoActiva | null {
  const v = promoVigente(now);
  if (!v) return null;
  return { label: v.label, motivo: v.motivo, hasta: fechaLarga(v.hasta) };
}

// ---------------------------------------------------------------------------
// Precios
// ---------------------------------------------------------------------------

// Se formatea a mano en vez de con Intl/toLocaleString a propósito: esas dos
// pueden dar resultados distintos en el servidor y en el navegador según los
// datos de locale disponibles, y eso rompe la hidratación de React.
function conPuntos(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatCOP(n: number): string {
  return `$${conPuntos(n)}`;
}

export type PlanPricing = {
  /** Lo que se cobra hoy. */
  setup: number;
  monthly: number;
  /** El precio normal, para tacharlo cuando hay descuento. */
  setupList: number;
  monthlyList: number;
  setupDiscounted: boolean;
  monthlyDiscounted: boolean;
  anyDiscount: boolean;
};

/**
 * `live` se pasa como argumento en vez de calcularse aquí adentro para que
 * el servidor decida una sola vez y los componentes de cliente reciban el
 * mismo valor. Si cada uno mirara el reloj por su cuenta, el HTML del
 * servidor y el del navegador podrían no coincidir.
 */
export function pricingFor(plan: Plan, live: boolean): PlanPricing {
  const setupDiscounted = live && plan.promoSetup !== undefined && plan.promoSetup < plan.setup;
  const monthlyDiscounted =
    live && plan.promoMonthly !== undefined && plan.promoMonthly < plan.monthly;

  return {
    setup: setupDiscounted ? plan.promoSetup! : plan.setup,
    monthly: monthlyDiscounted ? plan.promoMonthly! : plan.monthly,
    setupList: plan.setup,
    monthlyList: plan.monthly,
    setupDiscounted,
    monthlyDiscounted,
    anyDiscount: setupDiscounted || monthlyDiscounted,
  };
}

/** Una línea con el precio del plan, para los términos y para el agente. */
export function planPriceSentence(plan: Plan, live: boolean): string {
  const p = pricingFor(plan, live);
  const setup = p.setupDiscounted
    ? `${formatCOP(p.setup)} COP de pago único (antes ${formatCOP(p.setupList)})`
    : `${formatCOP(p.setup)} COP de pago único`;
  const monthly = p.monthlyDiscounted
    ? `${formatCOP(p.monthly)} COP/mes (antes ${formatCOP(p.monthlyList)})`
    : `${formatCOP(p.monthly)} COP/mes`;
  return `${setup} más ${monthly}`;
}

export const BUSINESS = {
  name: "CES Agencia",
  founders: ["Samuel Ceballos", "Emmanuel Castañeda"],
  serviceArea: "Pereira y Dosquebradas",
  website: "https://cesagencia.co",
  maintenanceIncludes: "dominio, actualizaciones y modificaciones",
  // Gancho comercial: el mantenimiento mensual arranca a cobrarse hasta el
  // segundo mes — el primero después del pago inicial es gratis. Desde el 27
  // de octubre de 2026 aplica a TODOS los servicios con mensualidad (ficha de
  // Google, contenido y recepcionista), no solo a las páginas: pedido de Samuel.
  firstMonthFree: true,
  delivery: "lista en minutos una vez el cliente da la información de su negocio",
};

// ---------------------------------------------------------------------------
// Servicio adicional: contenido para redes
// ---------------------------------------------------------------------------
// No es un plan más: no tiene precio cerrado porque lo que se produce cada mes
// se acuerda con cada negocio. Por eso va aparte de PLANS y no dentro.
//
// `desde` es el precio de arranque que se publica, NO el piso real. El piso
// que Samuel acepta negociando es más bajo y se queda fuera del código a
// propósito: publicar el piso es regalarlo antes de sentarse a hablar.
//
// El paquete exacto que recibe cada cliente tampoco se publica. Lo que paga
// uno por su volumen no es lo que va a pagar otro, y poner una cifra al lado
// de un paquete concreto haría que todos esperen ese paquete por ese precio.
//
// Desde el 27 de octubre de 2026 (Samuel): montaje de $500.000 de pago único
// y mensualidad desde $350.000. Antes no había montaje y la mensualidad era
// desde $550.000. El montaje cubre arrancar: revisar las cuentas, definir la
// línea gráfica y dejar listo el primer lote.
export const CONTENIDO = {
  /** Pago único al arrancar. */
  montaje: 500_000,
  desde: 350_000,
  cliente: {
    nombre: "Todo Renault Pereira",
    // Como se describen ellos en su propio sitio, no como suena mejor.
    que: "repuestos Renault y multimarca en Pereira",
    web: "https://todorenaultpereira.com",
    // OJO CON LA MARCA: ellos autorizaron que se les nombre como cliente. Su
    // logo (public/cliente-todo-renault-pereira.webp) se muestra por decisión
    // de Samuel, octubre de 2026. Ese logo trae el rombo de Renault, que es
    // del fabricante y no del cliente; si algún día hay reclamo, se quita el
    // logo y queda solo el nombre, que es lo que había antes.
    //
    // El enlace está APAGADO a propósito — cambiar `mostrarRedes` a true lo
    // enciende. Verificado el 12 de septiembre de 2026: la cuenta es real y
    // es de ellos, pero tiene 67 publicaciones y 33 seguidores. Mandar a un
    // prospecto ahí justo después de prometerle "visibilidad y clientes desde
    // las redes" argumenta en contra de la venta: ve cuatro meses de trabajo
    // sin audiencia. La afirmación "les hacemos el contenido" es cierta y se
    // sostiene sola sin el enlace. Se enciende cuando la cuenta tenga tracción.
    mostrarRedes: false,
    instagram: "https://www.instagram.com/todorenault.pereira/",
    // Sin verificar: TikTok no deja ver el perfil sin sesión, así que no se
    // enlaza algo que no se pudo comprobar que exista.
    tiktok: "",
    // facebook.com/todorenault.pereira redirige a /autopartesfrancia10, que
    // es un PERFIL PERSONAL, no una página de negocio. No se enlaza.
    facebook: "",
  },
};

// ---------------------------------------------------------------------------
// Servicio adicional: tarjeta NFC
// ---------------------------------------------------------------------------
// Una tarjeta que el cliente del negocio toca con el celular y lo lleva a un
// enlace: la ficha de reseñas en Google, el WhatsApp o las redes del negocio.
// Se vende como PAGO ÚNICO, aparte de las páginas y del contenido.
//
// Desde octubre de 2026 la tarjeta NO apunta directo al destino: lleva un
// enlace de CES con su número (cesagencia.co/r/7), y la tabla `tarjetas_nfc`
// dice a dónde manda. Así se imprimen en lote antes de venderlas y se
// configuran en plena venta (ver lib/tarjetas.ts).
//
// Lo que eso obliga: la tarjeta es del cliente y la pagó una vez, así que su
// enlace se queda activo SIEMPRE, tenga o no otro servicio con CES y pague o
// no mensualidad. Nunca se libera la tarjeta de alguien por falta de pago. Así
// lo prometen los términos y las preguntas frecuentes.
//
// Ya hay quien la vende en Colombia con envío a todo el país a $60.000 lista
// (septiembre de 2026). La ventaja de CES no es el precio sino que se la
// configuramos al dueño en persona.
//
// OJO CON LAS RESEÑAS: Google permite estas tarjetas, pero prohíbe filtrar a
// quién se le pide la reseña (preguntar "¿quedaste contento?" y mandar a
// Google solo a los felices) y dar cualquier cosa a cambio de una reseña. Por
// eso el copy dice "dejar una reseña", nunca "reseñas positivas".
export const TARJETA_NFC = {
  /**
   * Una tarjeta pequeña, de cualquiera de los cinco diseños. Se cobra por
   * unidad, sin descuento por cantidad: dos son $60.000, tres $90.000.
   * Samuel, 3 de diciembre de 2026: bajó de $50.000, y se quitó el precio de
   * "dos del mismo diseño por $80.000" que había desde octubre.
   */
  precio: 30_000,
  /**
   * Base en L para el mostrador (3 dic 2026). A diferencia de las tarjetas,
   * NO usa los cinco diseños: se diseña para cada negocio (logo, colores),
   * y el diseño va incluido. Lleva la zona para acercar el celular y un QR,
   * igual que las tarjetas, y pasa por el mismo desvío /r/<número>.
   */
  baseL: {
    precio: 70_000,
    /** Base en L + una tarjeta pequeña. Debe quedar por debajo de la suma. */
    combo: 90_000,
  },
  destinos: [
    "Dejar una reseña en Google",
    "Escribirle al negocio por WhatsApp",
    "Seguir sus redes: Instagram, TikTok o Facebook",
    "Abrir la página web del negocio",
  ],
};

// ---------------------------------------------------------------------------
// Servicio adicional: ficha de Google (Perfil de Negocio)
// ---------------------------------------------------------------------------
// Lanzado el 5 de octubre de 2026. Cuando alguien busca "barbería cerca de mí"
// lo primero que ve es la ficha de Google, no la página, y la mayoría de
// negocios la tiene abandonada. Combina con la tarjeta NFC: la tarjeta trae
// las reseñas y nosotros las respondemos.
//
// Precios de Samuel. Referencia del mercado (octubre de 2026): Labweb, agencia
// colombiana, cobra $800.000 de montaje con tarjeta NFC y $600.000 al mes; las
// agencias de SEO local de Bogotá y Medellín, $600.000 a $1.500.000 al mes. Se
// puso muy por debajo a propósito para que sea fácil decir que sí. Desde el 24
// de octubre de 2026 cuesta lo mismo al mes que la página informativa
// ($150.000).
//
// El montaje INCLUYE una tarjeta NFC de reseñas, del diseño de Google. No se
// cobra aparte ni se descuenta del precio de la tarjeta suelta.
//
// Reglas que no se negocian, y que dicen los términos y el agente:
// - Nunca se pide la contraseña: el dueño agrega a CES como administrador de
//   su perfil desde su cuenta, y la ficha sigue siendo suya.
// - No se compran, inventan ni filtran reseñas. Se responden todas, también
//   las malas.
// - No se promete salir de primeros en Google: eso no lo controla nadie.
export const FICHA_GOOGLE = {
  /** Pago único. Incluye una tarjeta NFC de reseñas. Bajó de $250.000 el 27 de octubre de 2026 (Samuel). */
  montaje: 200_000,
  mensual: 150_000,
  montajeIncluye: [
    "Reclamar y verificar tu ficha, o crearla si no existe",
    "Categorías, descripción y servicios con precios",
    "Horarios, fotos y botón de WhatsApp o de reservas",
    "3 publicaciones para arrancar",
    "Una tarjeta NFC de reseñas para el mostrador",
  ],
  mesIncluye: [
    "Una publicación cada semana",
    "Respuesta a todas las reseñas, también las malas",
    "Horarios de festivos, fotos y servicios al día",
    "Reporte mensual: llamadas, rutas pedidas y visitas a tu ficha",
  ],
};

// ---------------------------------------------------------------------------
// Servicio adicional: recepcionista de llamadas con IA
// ---------------------------------------------------------------------------
// Anunciado el 27 de octubre de 2026, después de una demo en ElevenLabs
// (restaurante inventado "Casa Guadua") que Samuel probó por voz y le sonó
// natural. Contesta las llamadas que el negocio no alcanza: toma reservas,
// responde horarios y precios que el negocio le dio, y toma recados.
//
// Los precios los propuso Claude con Samuel, para arrancar en Pereira y
// Dosquebradas. El costo para CES es variable: unos $0,10 a $0,20 dólares por
// minuto de llamada (voz + IA + línea) más el número colombiano en Twilio
// (unos $14 dólares al mes). Por eso la mensualidad trae un tope de minutos y
// el minuto extra se cobra: una llamada larga no puede comerse la ganancia.
// Con 200 minutos al costo más alto, CES gasta unos $220.000; con la
// mensualidad de $300.000 le quedan unos $80.000 en el peor caso (más con
// llamadas cortas). Si con los primeros clientes el costo real sale distinto,
// se ajusta aquí.
//
// Regla que no se negocia: suena natural, pero SIEMPRE dice que es la
// asistente virtual del negocio. Nunca se hace pasar por persona (engaño al
// consumidor, y la Ley 1581 obliga a avisar quién procesa la llamada).
//
// El montaje es GRATIS desde el 27 de octubre de 2026, por decisión de
// Samuel: a CES le cuesta horas de trabajo, no plata, y quitarlo elimina la
// excusa de "déjame pensarlo". Al principio la mensualidad iba por adelantado
// desde el primer mes, pero el mismo día Samuel pidió que TODOS los servicios
// con mensualidad tengan el primer mes gratis, como las páginas (ver
// BUSINESS.firstMonthFree). Ojo: aquí el primer mes sí le cuesta a CES (número
// y minutos), así que un cliente que se va al segundo mes es pérdida.
export const RECEPCIONISTA = {
  /**
   * Pago único. Fue gratis unas horas el 27 de octubre de 2026; con el primer
   * mes gratis Samuel lo volvió a poner en $400.000 y bajó la mensualidad a
   * $300.000. El montaje cubre el primer mes, que sí le cuesta a CES. Si vuelve
   * a ser 0, las vistas dicen "Gratis" solas.
   */
  montaje: 400_000,
  mensual: 300_000,
  /** Minutos de llamada incluidos en la mensualidad. */
  minutosIncluidos: 200,
  /** Cada minuto que pase del tope. */
  minutoExtra: 1_200,
  montajeIncluye: [
    "Guion a la medida: horarios, servicios, precios y preguntas frecuentes",
    "Voz natural en español de Colombia, escogida contigo",
    "Número de teléfono colombiano y desvío de tus llamadas",
    "Toma de reservas o citas con todos los datos",
    "Una semana de pruebas y ajustes antes de arrancar",
  ],
  mesIncluye: [
    "Hasta 200 minutos de llamadas, todos los días y a cualquier hora",
    "Cada reserva o recado te llega con nombre, teléfono y detalle",
    "Cambios al guion cuando cambien tus horarios o precios",
  ],
};

// El único cliente en producción hoy. Se nombra aquí para que la sección que
// lo muestra no invente nada y para no repetir el dato en varios archivos.
export const SHOWCASE = {
  clientName: "Quality Barber Shop",
  city: "Dosquebradas",
  url: "https://qualitybarbershop.cesagencia.co",
  planId: "reservas",
};

// Número de WhatsApp de la agencia (el que reciben los clientes). Se llena
// en build time desde la variable de entorno pública — ver .env.example.
export const AGENCY_WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "";

export function whatsAppLink(prefillText: string): string {
  if (!AGENCY_WHATSAPP_NUMBER) return "#registro";
  return `https://wa.me/${AGENCY_WHATSAPP_NUMBER}?text=${encodeURIComponent(prefillText)}`;
}

// Lo que se puede escoger en el formulario "Regístrate". Hasta el 10 de
// octubre de 2026 solo salían los dos planes de página; Samuel pidió que
// salieran los cuatro servicios y que se pudiera marcar más de uno. Se guardan
// juntos en `plan_id` separados por coma ("esencial,tarjeta-nfc"): la columna
// es texto, así que entra sin migración. "No sé todavía" existe para que nadie
// marque un servicio al azar solo por poder enviar, y no se combina con otros.
export const OPCIONES_REGISTRO = [
  ...PLANS.map((p) => ({ id: p.id, nombre: p.id === "esencial" ? "Página informativa" : "Página con reservas", detalle: p.name })),
  { id: "ficha-google", nombre: "Ficha de Google", detalle: "Que te encuentren en Maps" },
  { id: "contenido", nombre: "Contenido para redes", detalle: "Reels y publicaciones" },
  { id: "tarjeta-nfc", nombre: "Tarjeta NFC", detalle: "Reseñas con un toque" },
  { id: "recepcionista", nombre: "Recepcionista con IA", detalle: "Contesta tus llamadas" },
  { id: "no-se", nombre: "No sé todavía", detalle: "Asesórenme" },
];

/**
 * Precio que se le mostró a quien se registra, por servicio. Solo los planes
 * de página tienen ventanas de promoción; los demás valen lo mismo siempre.
 * Contenido guarda el "desde" como mensualidad, porque el precio real se
 * acuerda con cada negocio.
 */
export function precioDeRegistro(
  id: string,
  ventanaViva: boolean,
): { setup: number | null; monthly: number | null; conPromo: boolean } | null {
  const plan = PLANS.find((p) => p.id === id);
  if (plan) {
    const p = pricingFor(plan, ventanaViva);
    return { setup: p.setup, monthly: p.monthly, conPromo: true };
  }
  if (id === "ficha-google") return { setup: FICHA_GOOGLE.montaje, monthly: FICHA_GOOGLE.mensual, conPromo: false };
  if (id === "contenido") return { setup: CONTENIDO.montaje, monthly: CONTENIDO.desde, conPromo: false };
  if (id === "tarjeta-nfc") return { setup: TARJETA_NFC.precio, monthly: null, conPromo: false };
  if (id === "recepcionista") return { setup: RECEPCIONISTA.montaje || null, monthly: RECEPCIONISTA.mensual, conPromo: false };
  if (id === "no-se") return { setup: null, monthly: null, conPromo: false };
  return null;
}

/**
 * Lo mismo para varios servicios a la vez: suma lo que se le mostró. El
 * detalle de cada uno se puede reconstruir con los ids, `promo_id` y la fecha.
 * Devuelve null si alguno no existe.
 */
export function precioDeVarios(ids: string[], ventanaViva: boolean) {
  let setup: number | null = null;
  let monthly: number | null = null;
  let conPromo = false;
  for (const id of ids) {
    const p = precioDeRegistro(id, ventanaViva);
    if (!p) return null;
    if (p.setup !== null) setup = (setup ?? 0) + p.setup;
    if (p.monthly !== null) monthly = (monthly ?? 0) + p.monthly;
    conPromo ||= p.conPromo;
  }
  return { setup, monthly, conPromo };
}

// Los dos números que se publican en el pie de página (10 oct 2026, pedido
// de Samuel): el de CES y el personal de Emmanuel, que es quien atiende. Los
// botones grandes van solo al de CES, para que las conversaciones entren por
// un lado; aquí se dan los dos para quien prefiera escribirle a una persona.
export const CONTACTOS_WHATSAPP = [
  { nombre: "CES Agencia", numero: AGENCY_WHATSAPP_NUMBER || "573127780076" },
  { nombre: "Emmanuel", numero: "573117331386" },
];

/** "573127780076" → "312 778 0076" */
export function formatoCelular(numero: string): string {
  const local = numero.replace(/^57/, "");
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

// ---------------------------------------------------------------------------
// Los tres canales de reserva (28 dic 2026)
// ---------------------------------------------------------------------------
// Por dónde le reservan los clientes al negocio. Todos caen en la misma agenda
// y el mismo panel de la página: la página es la base y los otros dos se
// conectan a ella (por /api/canales de cada sitio, ver AGENTS.md).
//
// `disponible: false` pinta "Próximamente" y NO muestra precio. Así están el
// conector de ChatGPT y el bot de WhatsApp con panel: el 28 de diciembre de
// 2026 ninguno de los dos funciona todavía (el conector no existe y el bot
// "Reservas CES" sigue apagado esperando a Meta, sin panel de chats). Cuando
// uno esté listo y Samuel dé el precio, se cambia aquí y la página y el agente
// de ventas lo dicen solos. No prometas una fecha: anunciarla le da al cliente
// una razón para esperar, y si se corre, se pierde credibilidad.
export type Canal = {
  id: "web" | "chatgpt" | "whatsapp";
  nombre: string;
  /** Una línea: qué es. */
  resumen: string;
  /** Lo que gana el dueño del negocio. */
  detalle: string;
  /** Para quién sirve, dicho sin adornos (incluye el límite si lo hay). */
  paraQuien: string;
  disponible: boolean;
  /** "base" = el canal principal; "adicional" = se suma a la página. */
  tipo: "base" | "adicional";
};

export const CANALES: Canal[] = [
  {
    id: "web",
    nombre: "Página web con panel",
    resumen: "Tu página con citas automáticas y un panel para manejar el negocio.",
    detalle:
      "Tus clientes escogen servicio, profesional y hora en menos de un minuto. Tú ves tu agenda, tu equipo y tus ganancias en un solo panel.",
    paraQuien: "La base para cualquier negocio que vive de citas. Los otros dos canales se conectan a ella.",
    disponible: true,
    tipo: "base",
  },
  {
    id: "chatgpt",
    nombre: "Conector para ChatGPT",
    resumen: "Tu negocio dentro de ChatGPT.",
    detalle:
      "Tu cliente escribe «resérvame un corte el sábado» y dentro del chat le aparece una tarjeta con tus servicios y tus horas libres. Toca una y la cita cae en tu agenda.",
    paraQuien:
      "Para negocios cuyos clientes ya usan ChatGPT. El cliente tiene que activar tu conector una vez. No reemplaza a la página: se suma a ella.",
    disponible: false,
    tipo: "adicional",
  },
  {
    id: "whatsapp",
    nombre: "Bot de WhatsApp con panel",
    resumen: "Un bot que contesta y agenda por WhatsApp a cualquier hora.",
    detalle:
      "Responde y reserva mientras tú atiendes. En tu panel ves cada conversación y puedes tomar el chat tú mismo cuando quieras.",
    paraQuien: "Para negocios que reciben muchos mensajes por WhatsApp. Solo atiende temas de tu negocio: citas, horarios y servicios.",
    disponible: false,
    tipo: "adicional",
  },
];
