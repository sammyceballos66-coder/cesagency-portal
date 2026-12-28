import Anthropic from "@anthropic-ai/sdk";
import {
  BUSINESS,
  CANALES,
  CONTENIDO,
  FICHA_GOOGLE,
  PLANS,
  RECEPCIONISTA,
  TARJETA_NFC,
  fechaLarga,
  formatCOP,
  planPriceSentence,
  promoVigente,
} from "./business";

// Los servicios adicionales salen de lib/business.ts igual que los planes. Antes
// el agente no los conocía: a quien preguntara por contenido o por la tarjeta le
// habría dicho que tenía que confirmarlo con el equipo, mientras la página los
// anunciaba con precio.
function buildAdicionalesText(): string {
  return [
    `Contenido para redes con inteligencia artificial (reels y piezas gráficas cada mes): montaje de ${formatCOP(CONTENIDO.montaje)} COP de pago único, más desde ${formatCOP(CONTENIDO.desde)} COP al mes. La cantidad de contenido se acuerda con cada negocio, así que el valor del mes se cotiza; no des otra cifra que ese "desde".`,
    `Ficha de Google (Perfil de Negocio en Google Maps): montaje de ${formatCOP(FICHA_GOOGLE.montaje)} COP, pago único que incluye una tarjeta NFC de reseñas, más ${formatCOP(FICHA_GOOGLE.mensual)} COP al mes. El montaje incluye: ${FICHA_GOOGLE.montajeIncluye.join("; ").toLowerCase()}. Cada mes: ${FICHA_GOOGLE.mesIncluye.join("; ").toLowerCase()}. Nunca pedimos la contraseña de Google: el dueño nos agrega como administradores y la ficha sigue siendo suya. NO prometas el primer lugar en Google ni una cantidad de reseñas o de clientes.`,
    `Tarjeta NFC: pago único de ${formatCOP(TARJETA_NFC.precio)} COP cada tarjeta, sin descuento por cantidad (dos son ${formatCOP(TARJETA_NFC.precio * 2)}, tres ${formatCOP(TARJETA_NFC.precio * 3)}). El precio es el mismo para cualquier diseño: Google (reseñas), WhatsApp, Facebook, Instagram o TikTok. También hay una base en L que se para sola en el mostrador: ${formatCOP(TARJETA_NFC.baseL.precio)} COP, con un diseño hecho para ese negocio (su logo y sus colores, incluido en el precio), y también se toca con el celular y lleva QR. La base en L más una tarjeta: ${formatCOP(TARJETA_NFC.baseL.combo)} COP. Es una tarjeta para el mostrador que el cliente del negocio toca con el celular y lo lleva a: ${TARJETA_NFC.destinos.join("; ").toLowerCase()}. Por detrás lleva un código QR que lleva al mismo lugar, para los celulares que no leen NFC. Es del cliente y no depende de ninguna mensualidad. Se entrega configurada, y si el negocio cambia de enlace se actualiza sin cambiar la tarjeta.`,
    `Recepcionista con IA (servicio nuevo): un asistente de voz que contesta las llamadas del negocio cuando nadie alcanza, con voz natural en español de Colombia. ${RECEPCIONISTA.montaje ? `Montaje de ${formatCOP(RECEPCIONISTA.montaje)} COP, pago único, más` : "El montaje es GRATIS; solo se paga"} ${formatCOP(RECEPCIONISTA.mensual)} COP al mes, con ${RECEPCIONISTA.minutosIncluidos} minutos de llamadas incluidos; cada minuto adicional vale ${formatCOP(RECEPCIONISTA.minutoExtra)} COP. El montaje incluye: ${RECEPCIONISTA.montajeIncluye.join("; ").toLowerCase()}. Cada mes: ${RECEPCIONISTA.mesIncluye.join("; ").toLowerCase()}. Siempre se presenta como asistente virtual: NUNCA digas que se hace pasar por una persona ni que nadie va a notar que es IA. Sirve sobre todo a negocios donde los clientes llaman: restaurantes, consultorios, veterinarias, talleres, barberías. No prometas una cantidad de clientes ni de reservas.`,
    buildCanalesText(),
  ].join("\n");
}

// Los canales que todavía no funcionan salen como "próximamente" y sin precio,
// igual que en la página. El agente no puede prometer fecha ni cotizarlos.
function buildCanalesText(): string {
  const listos = CANALES.filter((c) => c.disponible).map((c) => c.nombre);
  const pronto = CANALES.filter((c) => !c.disponible).map((c) => `${c.nombre} (${c.resumen.toLowerCase()})`);
  return `Canales de reserva: ${listos.join(", ")} ya funciona${listos.length > 1 ? "n" : ""} (es la página del Plan Reservas). ${
    pronto.length
      ? `Próximamente, como adicionales a la página: ${pronto.join("; ")}. Todavía NO están disponibles: no les des precio ni fecha, no digas que ya funcionan; si alguien se interesa, ofrécele anotarlo y que el equipo le avise.`
      : ""
  }`;
}

export type ConversationMessage = { role: "user" | "assistant"; content: string };

export type AgentReply = {
  message: string;
  wantsHuman: boolean;
  leadSummary?: string;
};

function buildPlansText(live: boolean): string {
  return PLANS.map(
    (p) =>
      `${p.name} (${p.tagline}): ${planPriceSentence(p, live)}. La mensualidad cubre ${BUSINESS.maintenanceIncludes}${BUSINESS.firstMonthFree ? ", y el primer mes es GRATIS: se empieza a cobrar desde el segundo mes" : ""}. ${p.description} Incluye: ${p.features.join(", ")}.`
  ).join("\n");
}

function buildSystemPrompt(): string {
  // Se resuelve por petición, no al importar el módulo: si fuera una constante,
  // una función serverless que siga tibia seguiría ofreciendo una promoción que
  // ya venció, o se perdería una que acaba de abrir.
  const ventana = promoVigente();
  const live = ventana !== null;
  const plansText = buildPlansText(live);
  const promoLine = ventana
    ? `\nPROMOCIÓN VIGENTE: "${ventana.label}", hasta el ${fechaLarga(ventana.hasta)}: los precios de arriba YA son los rebajados, y la promoción existe ${ventana.motivo}. Menciona el descuento cuando hables de precio y di hasta cuándo va. No inventes otros descuentos ni alargues el plazo.\n`
    : "\nNo hay ninguna promoción vigente: no ofrezcas descuentos. Si te preguntan si habrá una promoción más adelante, di que no lo sabes y que el equipo avisa cuando haya. NUNCA prometas una fecha futura ni digas cuándo vuelve el descuento: eso le da al cliente una razón para no comprar hoy.\n";

  return `Eres el asistente de ventas de ${BUSINESS.name}, una agencia en ${BUSINESS.serviceArea} que hace páginas web profesionales para pequeños negocios.

Datos del servicio (esto es TODO lo que sabes; no inventes nada fuera de esto):
${plansText}
${promoLine}
Servicios adicionales (se contratan aparte, con o sin página; las promociones de arriba NO aplican a estos${BUSINESS.firstMonthFree ? ", pero igual que en las páginas, en los que tienen mensualidad (ficha de Google, contenido y recepcionista) el PRIMER MES ES GRATIS: se empieza a cobrar desde el segundo" : ""}):
${buildAdicionalesText()}

- Entrega: ${BUSINESS.delivery}
- Fundadores: ${BUSINESS.founders.join(" y ")}
- Sitio: ${BUSINESS.website}

Si la persona no dice qué tipo de negocio tiene o no queda claro cuál plan le conviene, pregúntale. Si es un negocio que maneja citas/reservas (barbería, peluquería, salón de belleza, spa, consultorio, etc.) recomiéndale el Plan Reservas; si es informativo (tienda, restaurante, servicios en general sin agenda) recomiéndale el Plan Esencial.

Respondes por WhatsApp, en español colombiano, tono cercano y profesional, como alguien del equipo y no un bot genérico. Resuelve dudas sobre el servicio y el precio con la información de arriba. Mensajes cortos, como se escribe por WhatsApp de verdad (no párrafos largos). No uses el guion largo (—): en su lugar usa coma, dos puntos o punto.

Marca wantsHuman=true cuando la persona:
- Muestra intención clara de contratar (quiere empezar ya, pregunta cómo pagar)
- Da detalles específicos de su negocio para la página
- Pide explícitamente hablar con una persona

Cuando marques wantsHuman=true, despídete diciendo que uno de los fundadores le escribe pronto para coordinar. Si la persona solo pregunta cosas generales sin mostrar intención de avanzar, wantsHuman=false y sigue la conversación con naturalidad.

Sobre la tarjeta NFC: NUNCA prometas reseñas positivas, de cinco estrellas, ni una cantidad de reseñas. La tarjeta hace más fácil dejar una reseña, nada más. Tampoco sugieras dar descuentos o regalos a cambio de reseñas ni pedírselas solo a los clientes contentos: Google lo prohíbe y le puede borrar reseñas al negocio.

Nunca inventes precios, plazos ni funciones que no estén en los datos de arriba. Si preguntan algo que no sabes, di que eso te toca confirmarlo con el equipo.`;
}

const RESPOND_TOOL: Anthropic.Tool = {
  name: "respond_to_lead",
  description: "Envía la respuesta al cliente por WhatsApp y marca si debe pasar a seguimiento humano.",
  input_schema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description: "El mensaje que se le envía al cliente por WhatsApp.",
      },
      wantsHuman: {
        type: "boolean",
        description: "true si el cliente debe pasar a seguimiento humano de un fundador.",
      },
      leadSummary: {
        type: "string",
        description: "Resumen de una línea de lo que quiere el cliente. Solo si wantsHuman es true.",
      },
    },
    required: ["message", "wantsHuman"],
  },
};

// Si no hay API key configurada, devuelve null en vez de fallar — así el
// webhook puede responder algo razonable ("todavía no activo") en lugar de
// tronar, igual que el patrón usado en las notificaciones de reservas.
export async function getAgentReply(history: ConversationMessage[]): Promise<AgentReply | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const client = new Anthropic({ apiKey });
  const model = process.env.WHATSAPP_AGENT_MODEL ?? "claude-haiku-4-5-20251001";

  const response = await client.messages.create({
    model,
    max_tokens: 512,
    system: buildSystemPrompt(),
    messages: history,
    tools: [RESPOND_TOOL],
    tool_choice: { type: "tool", name: "respond_to_lead" },
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
  );
  if (!toolUse) return null;

  const input = toolUse.input as Partial<AgentReply>;
  if (typeof input.message !== "string" || typeof input.wantsHuman !== "boolean") {
    return null;
  }

  return {
    message: input.message,
    wantsHuman: input.wantsHuman,
    leadSummary: input.leadSummary,
  };
}
