// Llamadas en frío con el agente de voz de CES (6 dic 2026).
//
// Reemplaza el trabajo de Emiliano con el Excel: un agente de ElevenLabs
// llama a los prospectos de la tabla `prospectos_llamadas`, y cuando cuelga,
// ElevenLabs avisa a /api/llamadas/webhook con lo que pasó. Aquí vive todo lo
// que no depende de ElevenLabs ni de Supabase: cuándo se puede llamar, cuándo
// se reintenta y qué mensaje se manda por WhatsApp.
//
// REGLAS QUE NO SE NEGOCIAN (Samuel, nov-dic 2026, y Ley 2300 de 2023):
//  - Solo de lunes a viernes, sin festivos, y solo en la mañana: a nadie
//    después de la 1 p. m. y a los restaurantes antes de las 11:30, que es
//    cuando empiezan a llenarse.
//  - El agente siempre dice que es una asistente virtual.
//  - Quien dice que no, no se vuelve a llamar.
//  - Máximo MAX_INTENTOS intentos sin hablar con nadie; después queda para
//    un WhatsApp a mano.

export const ESTADOS = [
  "pendiente",
  "en_cola",
  "no_contesto",
  "volver_a_llamar",
  "pidio_muestra",
  "interesado",
  "whatsapp_enviado",
  "no_interesado",
  "sin_respuesta",
  "numero_malo",
  "pausado",
] as const;
export type Estado = (typeof ESTADOS)[number];

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  pendiente: "Sin llamar",
  en_cola: "En cola",
  no_contesto: "No contestó",
  volver_a_llamar: "Volver a llamar",
  pidio_muestra: "Pidió muestra",
  interesado: "Quiere hablar con CES",
  whatsapp_enviado: "Ya se le escribió",
  no_interesado: "No le interesa",
  sin_respuesta: "Nunca contestó",
  numero_malo: "Número malo",
  pausado: "Pausado",
};

/** Los que el agente vuelve a llamar solo cuando les toca. */
export const ESTADOS_EN_COLA: Estado[] = ["pendiente", "no_contesto", "volver_a_llamar"];

export type Prospecto = {
  id: number;
  negocio: string;
  tipo: string;
  ciudad: string | null;
  direccion: string | null;
  telefono: string;
  opiniones: number | null;
  calificacion: number | null;
  oferta: string | null;
  nota_previa: string | null;
  estado: Estado;
  intentos: number;
  proxima_llamada: string | null;
  ultima_llamada: string | null;
  contacto: string | null;
  whatsapp: string | null;
  mejor_momento: string | null;
  ultimo_resumen: string | null;
  tanda: string | null;
};

export const MAX_INTENTOS = 3;

// ---- horario -------------------------------------------------------------

// Colombia es UTC-5 todo el año (sin horario de verano).
const OFFSET_COL_MS = 5 * 60 * 60 * 1000;

/** Hora de inicio de la tanda diaria, en hora de Colombia. */
export const HORA_TANDA = { h: 9, m: 0 };

// Festivos de Colombia (Ley Emiliani ya aplicada). Hay que agregar los de
// 2028 antes de que se acabe 2027, o el agente llamaría en festivo.
const FESTIVOS = new Set([
  "2026-12-08", "2026-12-25",
  "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26",
  "2027-05-01", "2027-05-10", "2027-05-31", "2027-06-07", "2027-07-05",
  "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01",
  "2027-11-15", "2027-12-08", "2027-12-25",
]);

/** Fecha de Colombia (AAAA-MM-DD) y día de la semana (0 = domingo) de un instante. */
function enColombia(d: Date) {
  const c = new Date(d.getTime() - OFFSET_COL_MS);
  return { fecha: c.toISOString().slice(0, 10), dia: c.getUTCDay(), hora: c.getUTCHours(), min: c.getUTCMinutes() };
}

export function esDiaHabil(d: Date): boolean {
  const { fecha, dia } = enColombia(d);
  return dia >= 1 && dia <= 5 && !FESTIVOS.has(fecha);
}

/** El instante de las 9:00 a. m. de Colombia del día de `d`. */
export function inicioTandaDe(d: Date): Date {
  const { fecha } = enColombia(d);
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + OFFSET_COL_MS + (HORA_TANDA.h * 60 + HORA_TANDA.m) * 60_000);
}

/** 9:00 a. m. del siguiente día hábil después de `d`. */
export function siguienteDiaHabil(d: Date): Date {
  let x = inicioTandaDe(d);
  do {
    x = new Date(x.getTime() + 24 * 60 * 60 * 1000);
  } while (!esDiaHabil(x));
  return x;
}

/** Si en este momento se puede llamar a este tipo de negocio. */
export function sePuedeLlamar(tipo: string, ahora = new Date()): boolean {
  if (!esDiaHabil(ahora)) return false;
  const { hora, min } = enColombia(ahora);
  const minutos = hora * 60 + min;
  const limite = esRestaurante(tipo) ? 11 * 60 + 15 : 12 * 60 + 45;
  return minutos >= 9 * 60 && minutos <= limite;
}

// "bar" suelto, no dentro de "Barbería": así se le cortaban las llamadas a
// las barberías a las 11:15 y pasaban delante en la fila.
export const esRestaurante = (tipo: string) => /restaurante|caf[eé]|gastrobar|\bbar\b/i.test(tipo);

// ---- teléfonos ------------------------------------------------------------

/**
 * Pasa un teléfono del Excel a E.164 colombiano. Acepta celulares ("310 431
 * 7535"), fijos nuevos ("(606) 3563258") y fijos viejos de 7 cifras con el
 * indicativo pegado ("63563258" → Eje Cafetero, 606). Devuelve null si no
 * se puede marcar con seguridad.
 */
export function aE164(crudo: string): string | null {
  let d = crudo.replace(/\D/g, "");
  if (d.startsWith("57") && d.length === 12) d = d.slice(2);
  if (/^3\d{9}$/.test(d)) return `+57${d}`;
  if (/^60\d{8}$/.test(d)) return `+57${d}`;
  if (/^6\d{7}$/.test(d)) return `+5760${d}`; // "6 3563258" del Eje → 606 3563258
  return null;
}

/** El número para wa.me, solo si es celular (los fijos no tienen WhatsApp). */
export function whatsappDe(telefonoE164: string, dicho?: string | null): string | null {
  const desdeAgente = dicho ? aE164(dicho) : null;
  const n = desdeAgente ?? telefonoE164;
  return /^\+573\d{9}$/.test(n) ? n.slice(1) : null;
}

// ---- resultado de una llamada --------------------------------------------

// Lo que el agente anota al colgar (campo "resultado" de la recolección de
// datos en ElevenLabs). Si cambias estos valores, cámbialos también allá.
export const RESULTADOS = [
  "pidio_muestra",
  "interesado",
  "no_interesado",
  "no_estaba_encargado",
  "buzon",
  "colgo",
  "numero_equivocado",
  "otro",
] as const;
export type Resultado = (typeof RESULTADOS)[number];

export function normalizarResultado(valor: unknown): Resultado {
  const v = String(valor ?? "").trim().toLowerCase();
  return (RESULTADOS as readonly string[]).includes(v) ? (v as Resultado) : "otro";
}

/** Qué pasa con el prospecto después de una llamada. */
export function siguientePaso(
  resultado: Resultado | "fallo_llamada",
  intentosAntes: number,
  ahora = new Date(),
): { estado: Estado; proxima_llamada: string | null; intentos: number } {
  const intentos = intentosAntes + 1;
  const reintento = (estado: Estado) =>
    intentos >= MAX_INTENTOS
      ? { estado: "sin_respuesta" as Estado, proxima_llamada: null, intentos }
      : { estado, proxima_llamada: siguienteDiaHabil(ahora).toISOString(), intentos };

  switch (resultado) {
    case "pidio_muestra":
      return { estado: "pidio_muestra", proxima_llamada: null, intentos };
    case "interesado":
      return { estado: "interesado", proxima_llamada: null, intentos };
    case "no_interesado":
      return { estado: "no_interesado", proxima_llamada: null, intentos };
    case "numero_equivocado":
      return { estado: "numero_malo", proxima_llamada: null, intentos };
    case "no_estaba_encargado":
      return reintento("volver_a_llamar");
    default:
      // buzón, colgó al instante, no contestó, ocupado: se intenta otro día.
      return reintento("no_contesto");
  }
}

// ---- WhatsApp -------------------------------------------------------------

/** El mensaje que Samuel manda con un toque a quien pidió la muestra. */
export function mensajeMuestra(p: Pick<Prospecto, "negocio" | "tipo" | "contacto">): string {
  const saludo = p.contacto ? `Hola, ${p.contacto.split(" ")[0]}.` : "Hola, buenos días.";
  const que = esRestaurante(p.tipo)
    ? "una muestra de la página con su carta y de la recepcionista virtual que toma las reservas por teléfono"
    : "una muestra de la página donde sus clientes reservan la cita solos, y de la base para el mostrador que abre la ventana para dejarles una reseña en Google";
  return [
    `${saludo} Le escribe Samuel, de CES Agencia, de Pereira. Hace un rato nuestra asistente virtual les llamó y nos pidieron ${que} para ${p.negocio}.`,
    "",
    "Se la preparamos con su nombre y se la mandamos por aquí en uno o dos días. ¿Hay algo que quieran que tenga sí o sí?",
  ].join("\n");
}

/** Mensaje para quien nunca contestó, después de MAX_INTENTOS. */
export function mensajeSinRespuesta(p: Pick<Prospecto, "negocio" | "tipo">): string {
  const que = esRestaurante(p.tipo)
    ? "una recepcionista virtual que contesta las llamadas cuando ustedes están ocupados y toma las reservas"
    : "páginas web donde sus clientes agendan la cita solos, y tarjetas para el mostrador que abren la ventana para dejar una reseña en Google";
  return `Buenos días, le escribe Samuel de CES Agencia, de Pereira. Los hemos intentado llamar estos días. Hacemos ${que}. Si quiere, les preparo una muestra gratis con el nombre de ${p.negocio}. Si no les interesa, me dicen y no les vuelvo a escribir.`;
}

export const enlaceWhatsApp = (numero: string, texto: string) =>
  `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
