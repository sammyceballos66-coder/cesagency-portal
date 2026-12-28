import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Mismo proyecto de Supabase compartido de CES Agencia que usa
// quality-barber-shop-web (ver ese repo/lib/supabase.ts). Aquí se usa para
// la tabla `registrations` (prospectos del formulario de la página), que no
// va particionada por business_id porque es a nivel de la agencia, no de un
// cliente ya existente. Llave "secret" — solo importar desde server-side.
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
const FALTAN = "Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en las variables de entorno";

// En producción, sin las variables el build revienta al importar (así Vercel
// cancela el despliegue y el sitio en línea se queda como estaba). En las
// vistas previas de Vercel y en local no hay llaves: ahí el cliente se crea
// recién al usarlo, para que la vista previa de un cambio de diseño se pueda
// construir. Lo que toque la base en una vista previa falla en ese momento,
// no en el build. (28 dic 2026)
if ((!supabaseUrl || !supabaseSecretKey) && process.env.VERCEL_ENV === "production") {
  throw new Error(FALTAN);
}

let cliente: SupabaseClient | null = null;

function obtenerCliente(): SupabaseClient {
  if (!cliente) {
    if (!supabaseUrl || !supabaseSecretKey) throw new Error(FALTAN);
    cliente = createClient(supabaseUrl, supabaseSecretKey, {
      auth: { persistSession: false },
    });
  }
  return cliente;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_destino, propiedad) {
    const c = obtenerCliente();
    const valor = Reflect.get(c, propiedad, c);
    return typeof valor === "function" ? valor.bind(c) : valor;
  },
});
