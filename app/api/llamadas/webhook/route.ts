import { supabase } from "@/lib/supabase";
import { firmaValida } from "@/lib/elevenlabs-llamadas";
import { aE164, normalizarResultado, siguientePaso, type Prospecto } from "@/lib/llamadas";
import { textoSeguro } from "@/lib/twilio-envio";

// ElevenLabs llama aquí cuando termina cada llamada del agente de ventas
// (post_call_transcription) o cuando la llamada ni siquiera entró
// (call_initiation_failure: ocupado, no contestó). Ver lib/llamadas.ts.
//
// Todo lo que viene en el resumen lo dijo un desconocido por teléfono: se
// recorta y se limpia con textoSeguro() antes de guardarlo, igual que los
// mensajes de WhatsApp.

const MAX_CUERPO = 512 * 1024; // las transcripciones largas pesan; más que esto no es nuestro

type DatoRecogido = { value?: unknown };

export async function POST(request: Request) {
  const secreto = process.env.ELEVENLABS_WEBHOOK_SECRETO;
  if (!secreto) {
    console.error("[llamadas] falta ELEVENLABS_WEBHOOK_SECRETO: se rechazan todos los avisos");
    return new Response("No configurado", { status: 503 });
  }

  const cuerpo = await request.text();
  if (cuerpo.length > MAX_CUERPO) return new Response("Muy grande", { status: 413 });
  if (!firmaValida(cuerpo, request.headers.get("elevenlabs-signature"), secreto)) {
    console.error("[llamadas] firma de ElevenLabs ausente o inválida");
    return new Response("Firma inválida", { status: 401 });
  }

  let evento: { type?: string; data?: Record<string, unknown> };
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  const data = evento.data ?? {};

  // Solo nos importa el agente de ventas: el webhook puede ser del espacio de
  // trabajo entero, y las demos de las recepcionistas también terminan llamadas.
  const agente = process.env.ELEVENLABS_AGENTE_LLAMADAS;
  // Si el aviso no trae agent_id (puede pasar en las fallas de llamada), no se
  // descarta: fallaLlamada() igual solo toca un prospecto si el número marcado
  // está en la tabla.
  if (agente && data.agent_id && data.agent_id !== agente) return Response.json({ ignorado: "otro agente" });

  if (evento.type === "post_call_transcription") return terminoLlamada(data);
  if (evento.type === "call_initiation_failure") return fallaLlamada(data);
  return Response.json({ ignorado: evento.type ?? "sin tipo" });
}

async function buscarProspecto(filtro: { id?: number; telefono?: string }): Promise<Prospecto | null> {
  let q = supabase.from("prospectos_llamadas").select("*").limit(1);
  if (filtro.id) q = q.eq("id", filtro.id);
  else if (filtro.telefono) q = q.eq("telefono", filtro.telefono);
  else return null;
  const { data } = await q.maybeSingle();
  return (data as Prospecto) ?? null;
}

async function terminoLlamada(data: Record<string, unknown>) {
  const conversationId = String(data.conversation_id ?? "");
  const inicio = (data.conversation_initiation_client_data ?? {}) as { dynamic_variables?: Record<string, unknown> };
  const id = Number(data.user_id ?? inicio.dynamic_variables?.prospecto_id);
  const p = Number.isInteger(id) && id > 0 ? await buscarProspecto({ id }) : null;
  if (!p) {
    // Una prueba desde el panel de ElevenLabs no trae prospecto: no es error.
    return Response.json({ ignorado: "sin prospecto" });
  }

  const analisis = (data.analysis ?? {}) as {
    transcript_summary?: string;
    data_collection_results?: Record<string, DatoRecogido>;
  };
  const datos = analisis.data_collection_results ?? {};
  const valor = (k: string) => {
    const v = datos[k]?.value;
    return v === null || v === undefined ? null : String(v);
  };

  const resultado = normalizarResultado(valor("resultado"));
  const meta = (data.metadata ?? {}) as { call_duration_secs?: number };
  const resumen = textoSeguro(analisis.transcript_summary ?? "", 600);
  const contacto = textoSeguro(valor("nombre_contacto") ?? "", 60) || null;
  const mejorMomento = textoSeguro(valor("mejor_momento") ?? "", 80) || null;
  const whatsappDicho = valor("whatsapp_muestra");
  const whatsapp = whatsappDicho ? aE164(whatsappDicho)?.slice(1) ?? null : null;

  // Si el aviso llega dos veces, la segunda choca con el conversation_id
  // único y no se cuenta otro intento.
  const { error: errorRegistro } = await supabase.from("llamadas").insert({
    prospecto_id: p.id,
    conversation_id: conversationId || null,
    duracion_seg: typeof meta.call_duration_secs === "number" ? Math.round(meta.call_duration_secs) : null,
    resultado,
    resumen,
    datos: Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, textoSeguro(String(v?.value ?? ""), 200)])),
  });
  if (errorRegistro?.code === "23505") return Response.json({ repetido: true });
  if (errorRegistro) console.error("[llamadas] no se guardó el registro", errorRegistro.message);

  const paso = siguientePaso(resultado, p.intentos);
  const { error } = await supabase
    .from("prospectos_llamadas")
    .update({
      ...paso,
      tanda: null,
      ultima_llamada: new Date().toISOString(),
      ultimo_resumen: resumen || null,
      contacto: contacto ?? p.contacto,
      mejor_momento: mejorMomento ?? p.mejor_momento,
      whatsapp: whatsapp ?? p.whatsapp,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", p.id);
  if (error) {
    console.error("[llamadas] no se actualizó el prospecto", p.id, error.message);
    return new Response("Error guardando", { status: 500 });
  }
  return Response.json({ ok: true, estado: paso.estado });
}

async function fallaLlamada(data: Record<string, unknown>) {
  // Este aviso no trae el prospecto: se reconoce por el número marcado.
  const meta = (data.metadata ?? {}) as { body?: Record<string, unknown> };
  const marcado = aE164(String(meta.body?.To ?? meta.body?.to_number ?? ""));
  const p = marcado ? await buscarProspecto({ telefono: marcado }) : null;
  if (!p) return Response.json({ ignorado: "número desconocido" });

  const conversationId = String(data.conversation_id ?? "");
  const { error: errorRegistro } = await supabase.from("llamadas").insert({
    prospecto_id: p.id,
    conversation_id: conversationId || null,
    resultado: `no_entro:${String(data.failure_reason ?? "unknown").slice(0, 20)}`,
  });
  if (errorRegistro?.code === "23505") return Response.json({ repetido: true });

  const paso = siguientePaso("fallo_llamada", p.intentos);
  await supabase
    .from("prospectos_llamadas")
    .update({ ...paso, tanda: null, ultima_llamada: new Date().toISOString(), actualizado_en: new Date().toISOString() })
    .eq("id", p.id);
  return Response.json({ ok: true, estado: paso.estado });
}
