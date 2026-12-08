import type Anthropic from "@anthropic-ai/sdk";
import { secretoDe, type Negocio } from "./negocios";

// Habla con /api/canales del sitio de cada negocio. Las reglas de reservas
// viven allá; aquí solo se pasan las preguntas y las respuestas.

const TIEMPO_MAX_MS = 20_000;

// La lista de herramientas casi nunca cambia: se pide una vez por instancia
// y se guarda diez minutos.
const cache = new Map<string, { hasta: number; herramientas: Anthropic.Tool[] }>();

async function pedir(negocio: Negocio, init: RequestInit): Promise<Response> {
  const secreto = secretoDe(negocio.slug);
  if (!secreto) throw new Error(`falta la clave de ${negocio.slug} en RESERVAS_SECRETOS`);
  return fetch(`${negocio.url}/api/canales`, {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${secreto}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(TIEMPO_MAX_MS),
    cache: "no-store",
  });
}

export async function herramientasDe(negocio: Negocio): Promise<Anthropic.Tool[]> {
  const guardada = cache.get(negocio.slug);
  if (guardada && guardada.hasta > Date.now()) return guardada.herramientas;
  const r = await pedir(negocio, { method: "GET" });
  if (!r.ok) throw new Error(`${negocio.slug} /api/canales respondió ${r.status}`);
  const { herramientas } = (await r.json()) as { herramientas: Anthropic.Tool[] };
  cache.set(negocio.slug, { hasta: Date.now() + 10 * 60_000, herramientas });
  return herramientas;
}

export async function ejecutarEnSitio(
  negocio: Negocio,
  herramienta: string,
  argumentos: unknown,
  telefonoVerificado: string,
): Promise<unknown> {
  const r = await pedir(negocio, {
    method: "POST",
    body: JSON.stringify({
      herramienta,
      argumentos,
      // El número sale del mensaje de Meta, nunca de lo que escribió el modelo.
      contexto: { canal: "whatsapp", telefono_verificado: telefonoVerificado },
    }),
  });
  if (!r.ok && r.status !== 500) throw new Error(`${negocio.slug} /api/canales respondió ${r.status}`);
  return r.json();
}
