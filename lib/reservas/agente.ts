import Anthropic from "@anthropic-ai/sdk";
import { activos, negocioNombrado, negocioPorSlug, type Negocio } from "./negocios";
import { ejecutarEnSitio, herramientasDe } from "./sitio";

// El cerebro del bot "Reservas CES". Por cada mensaje que llega:
// 1. Decide con qué negocio está hablando la persona.
// 2. Le da a Claude las herramientas del sitio de ese negocio (/api/canales)
//    y deja que pregunte horas, reserve, etc.
// 3. Devuelve el texto que se le manda por WhatsApp.
//
// Entre un mensaje y otro solo se guarda el TEXTO de la conversación, no las
// llamadas a herramientas ni el razonamiento: es más barato, la fila no crece
// sin control, y las horas libres de hace diez minutos ya pueden no servir
// (que las vuelva a consultar es lo correcto).

export type Turno = { role: "user" | "assistant"; content: string };

export type Entrada = {
  telefono: string; // el de Meta, verificado
  nombreWhatsapp?: string;
  negocioSlug: string | null;
  historial: Turno[];
  texto: string;
};

export type Salida = { respuesta: string; negocioSlug: string | null; historial: Turno[] };

/** Llamada al modelo. Se puede cambiar en las pruebas por una falsa. */
export type Modelo = (
  params: Anthropic.Beta.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Beta.BetaMessage>;

const MAX_VUELTAS = 8; // llamadas a herramientas por mensaje; una reserva usa 3 o 4
const TURNOS_AL_MODELO = 20;
const TURNOS_GUARDADOS = 40;

const modeloReal: Modelo = (params) => new Anthropic().beta.messages.create(params);

function instrucciones(negocio: Negocio | null): string {
  const lista = activos()
    .map((n) => `- ${n.nombre} (${n.tipo}, ${n.ciudad}), id "${n.slug}"`)
    .join("\n");
  const base = `Eres "Reservas CES", el asistente virtual de WhatsApp que toma citas para los negocios que trabajan con CES Agencia (Pereira y Dosquebradas, Colombia).

Cómo hablas:
- Español colombiano, de "tú", amable y al grano. Es WhatsApp: mensajes cortos, una o dos ideas por mensaje.
- Nada de títulos ni tablas. Si necesitas resaltar algo, usa *así* (un asterisco), que es como WhatsApp pone negrita.
- Si te preguntan si eres una persona, di la verdad: eres un asistente virtual.

Lo que haces y lo que no:
- Solo ayudas con citas y preguntas del negocio: servicios, precios, horarios, reservar y consultar citas. Si te piden otra cosa, explica amablemente que solo atiendes reservas.
- Nunca inventes precios, horas, servicios ni nombres: todo sale de las herramientas. Si una herramienta no lo dice, no lo sabes.
- Antes de reservar, resume servicio, día, hora, con quién y precio, y espera a que la persona diga que sí.
- Para reservar necesitas nombre completo y correo (por ahí le llega la confirmación y el recordatorio). El celular ya lo tienes: es el número desde el que escribe, salvo que reserve para otra persona.
- Si la persona no tiene preferencia de barbero o manicurista, usa "cualquiera".
- Las horas se ofrecen pocas a la vez (tres o cuatro cercanas a lo que pidió), no la lista entera.
- Por aquí NO se cancela ni se cambia una cita: dale el WhatsApp de quien la atiende para que hable con esa persona.
- Nunca muestres datos de otras personas.
- Si quien escribe es del equipo del negocio (la herramienta negocio lo dice en quien_escribe), puedes mostrarle su agenda con mi_agenda.
- Si una herramienta falla, dilo sencillo y ofrece intentarlo de nuevo o escribirle al negocio.`;

  if (negocio) {
    return `${base}

Ahora estás atendiendo a clientes de *${negocio.nombre}* (${negocio.tipo}, ${negocio.ciudad}). Llama a la herramienta negocio al empezar una conversación para saber la fecha de hoy y quién escribe.${
      activos().length > 1
        ? `\nSi la persona dice que quiere reservar en otro negocio, usa cambiar_negocio. Negocios disponibles:\n${lista}`
        : ""
    }`;
  }
  return `${base}

Todavía no sabes con qué negocio quiere reservar la persona. Saluda y pregúntale cuál, de estos:
${lista}
Cuando lo diga, usa elegir_negocio. No ofrezcas horas ni precios antes de eso.`;
}

function herramientaDeNegocio(nombre: "elegir_negocio" | "cambiar_negocio"): Anthropic.Beta.BetaTool {
  return {
    name: nombre,
    description:
      nombre === "elegir_negocio"
        ? "Fija con qué negocio quiere reservar la persona. Después tendrás sus herramientas."
        : "Cambia al negocio que la persona acaba de pedir.",
    input_schema: {
      type: "object",
      properties: { negocio: { type: "string", enum: activos().map((n) => n.slug) } },
      required: ["negocio"],
    },
  };
}

function aWhatsapp(texto: string): string {
  return texto
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/^#+\s*/gm, "")
    .trim()
    .slice(0, 4000);
}

function recortar(turnos: Turno[], max: number): Turno[] {
  const r = turnos.slice(-max);
  // La conversación que va al modelo tiene que empezar con la persona.
  while (r.length && r[0].role !== "user") r.shift();
  return r;
}

function hoyEnColombia(): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date());
}

export async function responder(entrada: Entrada, modelo: Modelo = modeloReal): Promise<Salida> {
  // El negocio: el que nombra este mensaje, si nombra uno; si no, el de la
  // conversación; y si CES tiene uno solo, ese.
  let negocio = negocioNombrado(entrada.texto) ?? negocioPorSlug(entrada.negocioSlug);
  if (!negocio && activos().length === 1) negocio = activos()[0];

  const mensajes: Anthropic.Beta.BetaMessageParam[] = [
    ...recortar(entrada.historial, TURNOS_AL_MODELO),
    { role: "user", content: entrada.texto },
  ];

  let respuesta = "";
  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const herramientas: Anthropic.Beta.BetaTool[] = negocio
      ? [
          ...((await herramientasDe(negocio)) as Anthropic.Beta.BetaTool[]),
          ...(activos().length > 1 ? [herramientaDeNegocio("cambiar_negocio")] : []),
        ]
      : [herramientaDeNegocio("elegir_negocio")];

    const r = await modelo({
      model: process.env.RESERVAS_MODELO || "claude-opus-5-5",
      max_tokens: 8000,
      // Una conversación de reservas no pide pensar mucho: esfuerzo bajo es
      // más rápido y más barato, y es lo recomendado para chat.
      output_config: { effort: "low" },
      // Si el modelo principal se niega por un falso positivo de seguridad,
      // la API repite la misma petición con otro modelo en la misma llamada.
      betas: ["server-side-fallback-2026-06-01"],
      fallbacks: [{ model: "claude-opus-4-8" }],
      system: [
        // Lo fijo primero y en caché; la fecha va aparte para no romperla.
        { type: "text", text: instrucciones(negocio), cache_control: { type: "ephemeral" } },
        {
          type: "text",
          text: `Ahora en Colombia: ${hoyEnColombia()}. Nombre de perfil de WhatsApp de quien escribe: ${
            entrada.nombreWhatsapp?.slice(0, 60) || "(no lo muestra)"
          } (puede no ser su nombre real: pregúntalo antes de reservar).`,
        },
      ],
      tools: herramientas,
      messages: mensajes,
    });

    const texto = r.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (r.stop_reason === "refusal") {
      respuesta = "Disculpa, eso no lo puedo atender por aquí. ¿Te ayudo con una cita?";
      break;
    }
    if (r.stop_reason !== "tool_use") {
      respuesta = texto;
      break;
    }

    // Todas las herramientas que pidió, a la vez, y todos los resultados en un
    // solo mensaje (así lo espera la API).
    const usos = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    mensajes.push({ role: "assistant", content: r.content as Anthropic.Beta.BetaContentBlockParam[] });
    const resultados = await Promise.all(
      usos.map(async (uso): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        try {
          if (uso.name === "elegir_negocio" || uso.name === "cambiar_negocio") {
            const elegido = negocioPorSlug((uso.input as { negocio?: string }).negocio);
            if (!elegido) return { type: "tool_result", tool_use_id: uso.id, content: "Ese negocio no existe.", is_error: true };
            negocio = elegido;
            return {
              type: "tool_result",
              tool_use_id: uso.id,
              content: `Listo: ahora atiendes a clientes de ${elegido.nombre}. Ya tienes sus herramientas; empieza por negocio.`,
            };
          }
          if (!negocio) {
            return { type: "tool_result", tool_use_id: uso.id, content: "Primero elige el negocio.", is_error: true };
          }
          const resultado = (await ejecutarEnSitio(negocio, uso.name, uso.input, entrada.telefono)) as { ok?: boolean };
          return {
            type: "tool_result",
            tool_use_id: uso.id,
            content: JSON.stringify(resultado).slice(0, 20_000),
            is_error: resultado?.ok === false,
          };
        } catch (e) {
          console.error(`[reservas] ${uso.name} falló:`, e instanceof Error ? e.message : e);
          return {
            type: "tool_result",
            tool_use_id: uso.id,
            content: "No se pudo consultar el sistema de reservas en este momento.",
            is_error: true,
          };
        }
      }),
    );
    mensajes.push({ role: "user", content: resultados });
    respuesta = texto; // por si se acaban las vueltas
  }

  respuesta = aWhatsapp(respuesta) || "Disculpa, se me enredó algo. ¿Me lo repites, por favor?";
  return {
    respuesta,
    negocioSlug: negocio?.slug ?? null,
    historial: recortar(
      [...entrada.historial, { role: "user", content: entrada.texto }, { role: "assistant", content: respuesta }],
      TURNOS_GUARDADOS,
    ),
  };
}
