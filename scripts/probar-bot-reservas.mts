// Simulación del bot "Reservas CES" sin Meta ni Claude: un modelo de mentira
// pide las herramientas en orden y se comprueba que todo el camino funciona
// contra el sitio de Quality corriendo en local con CANALES_SECRETO.
// Uso: npx tsx --env-file=.env.local scripts/probar-bot-reservas.mts
import { createHmac } from "node:crypto";
import { responder, type Modelo } from "../lib/reservas/agente";
import { NEGOCIOS, negocioNombrado } from "../lib/reservas/negocios";
import { firmaDeMetaValida, mensajesDelAviso } from "../lib/reservas/meta";

process.env.RESERVAS_SECRETOS = "quality-barber-shop=prueba-local";
NEGOCIOS[0].url = "http://localhost:3105";

const ok = (cond: unknown, msg: string) => { console.log(cond ? "✔" : "✘", msg); if (!cond) process.exitCode = 1; };

// --- Meta ---
const cuerpo = JSON.stringify({ entry: [{ changes: [{ value: {
  metadata: { phone_number_id: "111" },
  contacts: [{ wa_id: "573000000000", profile: { name: "Prueba" } }],
  messages: [{ id: "wamid.A", from: "573000000000", type: "text", text: { body: "Hola, quiero reservar en Quality Barber Shop" } }],
} }, { value: { metadata: { phone_number_id: "999" }, messages: [{ id: "wamid.B", from: "573111111111", type: "text", text: { body: "otro número" } }] } }] }] });
const firma = "sha256=" + createHmac("sha256", "secreto").update(cuerpo).digest("hex");
ok(firmaDeMetaValida(cuerpo, firma, "secreto"), "firma de Meta válida");
ok(!firmaDeMetaValida(cuerpo + " ", firma, "secreto"), "cuerpo alterado se rechaza");
ok(!firmaDeMetaValida(cuerpo, null, "secreto"), "sin firma se rechaza");
const ms = mensajesDelAviso(JSON.parse(cuerpo), "111");
ok(ms.length === 1 && ms[0].nombre === "Prueba", "solo los mensajes de nuestro número");
ok(negocioNombrado(ms[0].texto!)?.slug === "quality-barber-shop", "reconoce el negocio en el saludo");
ok(negocioNombrado("hola buenas") === null, "un saludo suelto no elige negocio");

// --- Conversación con modelo de mentira ---
let pedidos: any[] = [];
const llamadas: string[] = [];
const fingido: Modelo = async (p) => {
  pedidos.push(p);
  const ultimo = p.messages.at(-1)!;
  const resultados = Array.isArray(ultimo.content) ? (ultimo.content as any[]).filter((b) => b.type === "tool_result") : [];
  const leer = (i: number) => JSON.parse((resultados[i] ?? {}).content ?? "{}");
  const paso = llamadas.length;
  const usar = (name: string, input: object) => {
    llamadas.push(name);
    return { id: "m", type: "message", role: "assistant", model: "x", stop_reason: "tool_use", stop_sequence: null,
      usage: {} as any, content: [{ type: "tool_use", id: `t${paso}`, name, input }] } as any;
  };
  const hablar = (text: string) => ({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn",
    stop_sequence: null, usage: {} as any, content: [{ type: "text", text }] } as any);

  if (paso === 0) return usar("negocio", {});
  if (paso === 1) return usar("servicios", {});
  if (paso === 2) {
    const s = leer(0).datos.flatMap((c: any) => c.servicios).find((x: any) => x.id.startsWith("corte"));
    (globalThis as any).servicio = s.id;
    return usar("horas_libres", { fecha: "2027-03-09", servicio_ids: [s.id], barbero_id: "cualquiera" });
  }
  if (paso === 3) {
    const horas = leer(0).datos.horas;
    (globalThis as any).hora = horas.at(-1);
    return usar("reservar", { fecha: "2027-03-09", hora: horas.at(-1), servicio_ids: [(globalThis as any).servicio],
      barbero_id: "cualquiera", nombre: "Prueba CES (borrar)", correo: "prueba@example.com" });
  }
  const r = leer(0);
  (globalThis as any).reserva = r;
  return hablar(`**Listo**, quedaste con ${r.datos?.con} a las ${r.datos?.hora}.`);
};

const salida = await responder({ telefono: "573000000000", nombreWhatsapp: "Prueba", negocioSlug: null, historial: [],
  texto: "Hola, quiero reservar en Quality Barber Shop" }, fingido);
ok(llamadas.join(",") === "negocio,servicios,horas_libres,reservar", `herramientas en orden: ${llamadas.join(",")}`);
ok((globalThis as any).reserva?.ok === true, `reserva creada: ${JSON.stringify((globalThis as any).reserva?.datos ?? (globalThis as any).reserva).slice(0, 160)}`);
ok(salida.respuesta.startsWith("*Listo*"), `negrita convertida a WhatsApp: ${salida.respuesta}`);
ok(salida.negocioSlug === "quality-barber-shop" && salida.historial.length === 2, "guarda negocio y solo el texto");
ok(pedidos[0].tools.some((t: any) => t.name === "reservar"), "las herramientas vienen del sitio");
ok(!JSON.stringify(pedidos[0].system).includes("prueba-local"), "la clave no viaja al modelo");

// mis_citas con el número verificado (sin correo)
llamadas.length = 0; pedidos = [];
const otro: Modelo = async (p) => {
  const ultimo = p.messages.at(-1)!;
  if (!Array.isArray(ultimo.content)) {
    llamadas.push("mis_citas");
    return { id: "m", type: "message", role: "assistant", model: "x", stop_reason: "tool_use", stop_sequence: null, usage: {} as any,
      content: [{ type: "tool_use", id: "c1", name: "mis_citas", input: { telefono: "3999999999" } }] } as any;
  }
  const r = JSON.parse((ultimo.content as any[])[0].content);
  return { id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", stop_sequence: null, usage: {} as any,
    content: [{ type: "text", text: `Tienes ${r.datos.length} cita(s).` }] } as any;
};
const s2 = await responder({ telefono: "573000000000", negocioSlug: "quality-barber-shop", historial: salida.historial, texto: "¿qué citas tengo?" }, otro);
ok(s2.respuesta === "Tienes 1 cita(s).", `mis_citas usa el número de Meta, no el que escribió el modelo: ${s2.respuesta}`);

// limpiar
const { supabase } = await import("../lib/supabase");
const { data: b } = await supabase.from("businesses").select("id").eq("slug", "quality-barber-shop").single();
const { data } = await supabase.from("bookings").delete().eq("business_id", b!.id).eq("phone", "3000000000").select("id");
console.log("citas de prueba borradas:", data?.length);
