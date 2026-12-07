"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { haySesion } from "@/lib/admin-sesion";
import { supabase } from "@/lib/supabase";
import { lanzarTanda } from "@/lib/elevenlabs-llamadas";

// Igual que en /admin/tarjetas: cada acción revisa la sesión ella misma.

export async function accionTandaAhora(): Promise<void> {
  if (!(await haySesion())) redirect("/admin/entrar");
  const r = await lanzarTanda({ manual: true });
  revalidatePath("/admin/llamadas");
  redirect(`/admin/llamadas?aviso=${encodeURIComponent(r.mensaje)}&ok=${r.ok ? 1 : 0}`);
}

// Lo que Samuel puede hacer a mano con un prospecto. Cada uno dice a qué
// estado pasa y si vuelve a la cola de llamadas.
const CAMBIOS = {
  // Le mandó el WhatsApp con la muestra o el de "los hemos llamado".
  escrito: { estado: "whatsapp_enviado", proxima_llamada: null },
  // Sacarlo de la cola sin decidir nada todavía.
  pausar: { estado: "pausado", proxima_llamada: null },
  // Volver a llamarlo desde cero en la próxima tanda.
  reencolar: { estado: "pendiente", proxima_llamada: null, intentos: 0 },
  // Dijo que no por otro lado (WhatsApp, en persona): no se llama más.
  no_llamar: { estado: "no_interesado", proxima_llamada: null },
} as const;

export async function accionCambiar(datos: FormData): Promise<void> {
  if (!(await haySesion())) redirect("/admin/entrar");
  const id = Number(datos.get("id"));
  const cambio = String(datos.get("cambio")) as keyof typeof CAMBIOS;
  if (!Number.isInteger(id) || id < 1 || !(cambio in CAMBIOS)) return;

  await supabase
    .from("prospectos_llamadas")
    .update({ ...CAMBIOS[cambio], tanda: null, actualizado_en: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/admin/llamadas");
}
