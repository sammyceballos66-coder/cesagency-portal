import { after } from "next/server";
import { responder } from "@/lib/reservas/agente";
import { guardarConversacion, leerConversacion, primeraVez } from "@/lib/reservas/conversaciones";
import { enviarTexto, firmaDeMetaValida, mensajesDelAviso, type MensajeEntrante } from "@/lib/reservas/meta";
import { superaElLimite } from "@/lib/rate-limit";

// Webhook del número de WhatsApp "Reservas CES" (Cloud API de Meta). Ver
// lib/reservas/ y la sección del bot en AGENTS.md.
//
// Meta espera un 200 rápido: si tardamos, reintenta el mismo aviso. Por eso se
// contesta de una y el mensaje se atiende después con after() (Claude y las
// herramientas del sitio pueden tardar varios segundos).

export const dynamic = "force-dynamic";
// after() corre hasta este tope.
export const maxDuration = 60;

const MAX_CUERPO = 256 * 1024;

// GET: Meta lo llama una vez al registrar el webhook, para comprobar que es nuestro.
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const esperado = process.env.WHATSAPP_RESERVAS_VERIFICAR;
  if (esperado && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === esperado) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("No", { status: 403 });
}

export async function POST(request: Request) {
  const secreto = process.env.WHATSAPP_RESERVAS_APP_SECRET;
  const numeroId = process.env.WHATSAPP_RESERVAS_NUMERO_ID;
  if (!secreto || !numeroId) {
    console.error("[reservas] falta WHATSAPP_RESERVAS_APP_SECRET o WHATSAPP_RESERVAS_NUMERO_ID: bot apagado");
    return new Response("Apagado", { status: 503 });
  }

  const cuerpo = await request.text();
  if (cuerpo.length > MAX_CUERPO) return new Response("Muy grande", { status: 413 });
  if (!firmaDeMetaValida(cuerpo, request.headers.get("x-hub-signature-256"), secreto)) {
    console.error("[reservas] firma de Meta ausente o inválida");
    return new Response("Firma inválida", { status: 401 });
  }

  let mensajes: MensajeEntrante[];
  try {
    mensajes = mensajesDelAviso(JSON.parse(cuerpo), numeroId);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  if (mensajes.length > 0) after(() => Promise.all(mensajes.map(atender)));
  return new Response("ok", { status: 200 });
}

async function atender(m: MensajeEntrante): Promise<void> {
  try {
    if (!(await primeraVez(m.id))) return;

    // El mismo freno que el agente de ventas: 20 mensajes cada 10 minutos por número.
    if (superaElLimite(`reservas:${m.de}`, 20, 10 * 60_000).bloqueado) return;

    if (!m.texto) {
      await enviarTexto(m.de, "Por ahora solo entiendo mensajes de texto. ¿Me escribes lo que necesitas?");
      return;
    }

    const conversacion = await leerConversacion(m.de);
    const salida = await responder({
      telefono: m.de,
      nombreWhatsapp: m.nombre,
      negocioSlug: conversacion.negocio,
      historial: conversacion.mensajes,
      texto: m.texto,
    });
    await enviarTexto(m.de, salida.respuesta);
    await guardarConversacion(m.de, salida.negocioSlug, salida.historial, m.nombre);
  } catch (e) {
    console.error(`[reservas] no se pudo atender el mensaje ${m.id}:`, e instanceof Error ? e.message : e);
    await enviarTexto(m.de, "Disculpa, tuve un problema. Intenta de nuevo en un momento.").catch(() => {});
  }
}
