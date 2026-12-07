import { createHmac, timingSafeEqual } from "node:crypto";
import { supabase } from "./supabase";
import { ESTADOS_EN_COLA, esDiaHabil, esRestaurante, inicioTandaDe, sePuedeLlamar, type Prospecto } from "./llamadas";

// La parte de las llamadas que habla con ElevenLabs y con Supabase. Solo
// server-side. Ver lib/llamadas.ts para las reglas.
//
// VARIABLES (Vercel):
//  - ELEVENLABS_API_KEY: llave de la cuenta de ElevenLabs, solo con permiso
//    de agentes. La crea Samuel en ElevenLabs; nunca va al navegador.
//  - ELEVENLABS_AGENTE_LLAMADAS: id del agente que llama (agent_...).
//  - ELEVENLABS_NUMERO_LLAMADAS: id del número de Twilio importado en
//    ElevenLabs (phnum_...). Sin número no se llama a nadie.
//  - ELEVENLABS_WEBHOOK_SECRETO: el secreto que da ElevenLabs al crear el
//    webhook de después de la llamada.
//  - LLAMADAS_ACTIVAS=si: el interruptor. Sin eso la tanda diaria no sale
//    aunque todo lo demás esté listo, para poder apagarlo sin tocar código.
//  - LLAMADAS_POR_DIA: cuántos negocios por tanda (10 si no se pone).

const API = "https://api.elevenlabs.io/v1";

export function configLlamadas() {
  const faltan = [
    !process.env.ELEVENLABS_API_KEY && "ELEVENLABS_API_KEY",
    !process.env.ELEVENLABS_AGENTE_LLAMADAS && "ELEVENLABS_AGENTE_LLAMADAS",
    !process.env.ELEVENLABS_NUMERO_LLAMADAS && "ELEVENLABS_NUMERO_LLAMADAS",
    !process.env.ELEVENLABS_WEBHOOK_SECRETO && "ELEVENLABS_WEBHOOK_SECRETO",
  ].filter(Boolean) as string[];
  return {
    faltan,
    activas: process.env.LLAMADAS_ACTIVAS === "si",
    porDia: Math.min(Math.max(Number(process.env.LLAMADAS_POR_DIA) || 10, 1), 30),
  };
}

// ---- firma del webhook -----------------------------------------------------

/**
 * Comprueba la cabecera ElevenLabs-Signature ("t=<unix>,v0=<hex>"): HMAC-SHA256
 * de "<t>.<cuerpo crudo>" con el secreto del webhook, y que no tenga más de
 * 30 minutos. Sin esto cualquiera podría marcar prospectos como "no le
 * interesa" o meter texto en el panel.
 */
export function firmaValida(cuerpo: string, cabecera: string | null, secreto: string): boolean {
  if (!cabecera) return false;
  const partes = Object.fromEntries(
    cabecera.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(partes.t);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 30 * 60) return false;
  const esperada = createHmac("sha256", secreto).update(`${partes.t}.${cuerpo}`).digest();
  const recibida = Buffer.from(String(partes.v0 ?? ""), "hex");
  return recibida.length === esperada.length && timingSafeEqual(esperada, recibida);
}

// ---- tanda del día -----------------------------------------------------------

export type ResultadoTanda =
  | { ok: true; llamados: number; tanda: string | null; mensaje: string }
  | { ok: false; mensaje: string };

/**
 * Arma la tanda: los que les toca llamada hoy, restaurantes primero (tienen
 * que terminar antes de las 11:30), y dentro de cada grupo los de más
 * opiniones en Google. La manda a ElevenLabs para que llame de a uno.
 *
 * `manual` = la pidió Samuel desde el panel: igual respeta el horario.
 */
export async function lanzarTanda({ manual }: { manual: boolean }): Promise<ResultadoTanda> {
  const cfg = configLlamadas();
  if (cfg.faltan.length) return { ok: false, mensaje: `Falta configurar: ${cfg.faltan.join(", ")}` };
  if (!manual && !cfg.activas) return { ok: false, mensaje: "Las llamadas automáticas están apagadas (LLAMADAS_ACTIVAS)." };

  const ahora = new Date();
  // Un festivo o un fin de semana no se programa nada para otro día: la tanda
  // de mañana la arma el cron de mañana, con la cola al día.
  if (!esDiaHabil(ahora)) return { ok: true, llamados: 0, tanda: null, mensaje: "Hoy no es día hábil: no se llama." };

  // Lo que quedó "en cola" de una tanda vieja y nunca recibió webhook (se
  // cayó algo en ElevenLabs): vuelve a la fila para no quedarse ahí para siempre.
  const hace12h = new Date(ahora.getTime() - 12 * 60 * 60 * 1000).toISOString();
  await supabase
    .from("prospectos_llamadas")
    .update({ estado: "no_contesto", tanda: null, proxima_llamada: ahora.toISOString() })
    .eq("estado", "en_cola")
    .lt("actualizado_en", hace12h);

  const { data, error } = await supabase
    .from("prospectos_llamadas")
    .select("*")
    .in("estado", ESTADOS_EN_COLA)
    .or(`proxima_llamada.is.null,proxima_llamada.lte.${ahora.toISOString()}`)
    .order("opiniones", { ascending: false, nullsFirst: false })
    .limit(200);
  if (error) return { ok: false, mensaje: `Supabase: ${error.message}` };

  // Antes de la hora de la tanda se programa para las 9; después, ya mismo.
  const inicio = inicioTandaDe(ahora);
  const sale = ahora < inicio ? inicio : ahora;

  const candidatos = (data as Prospecto[])
    .filter((p) => sePuedeLlamar(p.tipo, sale))
    .sort((a, b) => Number(esRestaurante(b.tipo)) - Number(esRestaurante(a.tipo)))
    .slice(0, cfg.porDia);

  if (candidatos.length === 0) {
    return { ok: true, llamados: 0, tanda: null, mensaje: "Hoy no hay a quién llamar en este horario." };
  }

  const res = await fetch(`${API}/convai/batch-calling/submit`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      call_name: `CES ${sale.toISOString().slice(0, 10)} (${candidatos.length})`,
      agent_id: process.env.ELEVENLABS_AGENTE_LLAMADAS,
      agent_phone_number_id: process.env.ELEVENLABS_NUMERO_LLAMADAS,
      scheduled_time_unix: Math.floor(sale.getTime() / 1000),
      timezone: "America/Bogota",
      // De a una: así el orden se respeta y los restaurantes terminan primero.
      target_concurrency_limit: 1,
      telephony_call_config: { ringing_timeout_secs: 30 },
      recipients: candidatos.map((p) => ({
        id: String(p.id),
        phone_number: p.telefono,
        conversation_initiation_client_data: {
          user_id: String(p.id),
          dynamic_variables: {
            prospecto_id: String(p.id),
            negocio: p.negocio,
            tipo: p.tipo,
            ciudad: p.ciudad ?? "Pereira",
            opiniones: p.opiniones ? String(p.opiniones) : "muchas",
            oferta: p.oferta ?? "",
            ya_llamamos: p.intentos > 0 ? "si" : "no",
          },
        },
      })),
    }),
  });

  if (!res.ok) {
    const texto = (await res.text()).slice(0, 300);
    console.error("[llamadas] ElevenLabs rechazó la tanda", res.status, texto);
    return { ok: false, mensaje: `ElevenLabs respondió ${res.status}: ${texto}` };
  }
  const tanda = (await res.json()) as { id?: string };

  await supabase
    .from("prospectos_llamadas")
    .update({ estado: "en_cola", tanda: tanda.id ?? null, actualizado_en: ahora.toISOString() })
    .in("id", candidatos.map((p) => p.id));

  return {
    ok: true,
    llamados: candidatos.length,
    tanda: tanda.id ?? null,
    mensaje: `Tanda enviada: ${candidatos.length} llamadas desde las ${horaCol(sale)}.`,
  };
}

function horaCol(d: Date): string {
  return new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit" }).format(d);
}
