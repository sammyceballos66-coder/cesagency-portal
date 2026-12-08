import { supabase } from "@/lib/supabase";
import type { Turno } from "./agente";

// Tablas en supabase/reservas-bot.sql.

export type Conversacion = { negocio: string | null; mensajes: Turno[] };

export async function leerConversacion(telefono: string): Promise<Conversacion> {
  const { data, error } = await supabase
    .from("reservas_conversaciones")
    .select("negocio, mensajes")
    .eq("telefono", telefono)
    .maybeSingle();
  // Si la lectura falla, se contesta sin contexto antes que dejar a la persona sin respuesta.
  if (error) console.error(`[reservas] no se leyó la conversación de ${telefono}:`, error.message);
  return { negocio: data?.negocio ?? null, mensajes: (data?.mensajes as Turno[] | null) ?? [] };
}

export async function guardarConversacion(
  telefono: string,
  negocio: string | null,
  mensajes: Turno[],
  nombreWhatsapp?: string,
): Promise<void> {
  const { error } = await supabase.from("reservas_conversaciones").upsert(
    {
      telefono,
      negocio,
      mensajes,
      nombre_whatsapp: nombreWhatsapp?.slice(0, 80) ?? null,
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "telefono" },
  );
  if (error) console.error(`[reservas] no se guardó la conversación de ${telefono}:`, error.message);
}

/** true si es la primera vez que vemos este mensaje. Meta reintenta: así no se responde (ni se reserva) dos veces. */
export async function primeraVez(idMensaje: string): Promise<boolean> {
  const { error } = await supabase.from("reservas_mensajes_vistos").insert({ id: idMensaje });
  if (!error) return true;
  if (error.code === "23505") return false;
  // Si la tabla falla por otra cosa, se atiende igual: peor es no contestar.
  console.error("[reservas] no se pudo anotar el mensaje:", error.message);
  return true;
}
