import { createHmac, timingSafeEqual } from "node:crypto";

// WhatsApp Cloud API de Meta: el número "Reservas CES" vive en el portafolio
// verificado del papá de Samuel (junto a aicontador bot y Lenansa).
//
// Variables (las pega Samuel en Vercel, nunca van en el código):
//   WHATSAPP_RESERVAS_NUMERO_ID   Phone number ID del número (no es el número)
//   WHATSAPP_RESERVAS_TOKEN       token permanente de un usuario del sistema
//   WHATSAPP_RESERVAS_APP_SECRET  App Secret de la app de Meta (firma los avisos)
//   WHATSAPP_RESERVAS_VERIFICAR   texto cualquiera; el mismo se pone en Meta al
//                                 registrar el webhook
//   WHATSAPP_GRAPH_VERSION        opcional, p. ej. "v23.0"

const VERSION = () => process.env.WHATSAPP_GRAPH_VERSION || "v23.0";

/**
 * Meta firma cada aviso con el App Secret (cabecera X-Hub-Signature-256,
 * "sha256=<hex>" del cuerpo crudo). Sin esto cualquiera podría mandarnos
 * mensajes "de" cualquier número y el bot le mostraría sus citas.
 */
export function firmaDeMetaValida(cuerpo: string, cabecera: string | null, secreto: string): boolean {
  if (!cabecera?.startsWith("sha256=")) return false;
  const esperada = createHmac("sha256", secreto).update(cuerpo, "utf8").digest();
  const dada = Buffer.from(cabecera.slice(7), "hex");
  return dada.length === esperada.length && timingSafeEqual(dada, esperada);
}

export type MensajeEntrante = {
  id: string;
  de: string; // 573001234567
  nombre?: string;
  tipo: string;
  texto?: string;
};

type Aviso = {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: {
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
        }[];
      };
    }[];
  }[];
};

/** Los mensajes de un aviso de Meta que van a NUESTRO número. Los estados (entregado, leído) no traen messages. */
export function mensajesDelAviso(aviso: Aviso, numeroId: string): MensajeEntrante[] {
  const salida: MensajeEntrante[] = [];
  for (const entrada of aviso.entry ?? []) {
    for (const cambio of entrada.changes ?? []) {
      const v = cambio.value;
      // El portafolio tiene otros números (aicontador, Lenansa): si el webhook
      // de la app los trae, no son nuestros.
      if (!v || v.metadata?.phone_number_id !== numeroId) continue;
      for (const m of v.messages ?? []) {
        if (!m.id || !m.from || !/^\d{8,15}$/.test(m.from)) continue;
        const texto =
          m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
        salida.push({
          id: m.id,
          de: m.from,
          nombre: v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name,
          tipo: m.type ?? "desconocido",
          texto: texto?.slice(0, 1500),
        });
      }
    }
  }
  return salida;
}

/** Responde por WhatsApp. Dentro de las 24 h desde el último mensaje del cliente no hace falta plantilla. */
export async function enviarTexto(para: string, texto: string): Promise<boolean> {
  const numeroId = process.env.WHATSAPP_RESERVAS_NUMERO_ID;
  const token = process.env.WHATSAPP_RESERVAS_TOKEN;
  if (!numeroId || !token) {
    console.error("[reservas] faltan WHATSAPP_RESERVAS_NUMERO_ID o WHATSAPP_RESERVAS_TOKEN");
    return false;
  }
  const r = await fetch(`https://graph.facebook.com/${VERSION()}/${numeroId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: para,
      type: "text",
      text: { body: texto, preview_url: false },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) {
    console.error(`[reservas] Meta no aceptó el envío (${r.status}):`, (await r.text()).slice(0, 300));
    return false;
  }
  return true;
}
