// Los negocios que atiende el bot "Reservas CES". Cada uno tiene su propio
// sitio (su repo y su Vercel) con las herramientas en /api/canales: el bot no
// sabe nada de reservas, solo a qué sitio preguntarle.
//
// Para sumar un negocio:
// 1. Su sitio tiene que tener /api/canales (copiarlo de Quality Barber Shop).
// 2. Ponerle CANALES_SECRETO en su Vercel y la misma clave aquí, en
//    RESERVAS_SECRETOS ("slug=clave,slug=clave").
// 3. Agregarlo a esta lista con activo: true.
// 4. En su página, el botón de WhatsApp abre wa.me/<número del bot> con el
//    texto `saludo` ya escrito: así el bot sabe de qué negocio es el cliente
//    desde el primer mensaje.

export type Negocio = {
  slug: string;
  nombre: string;
  /** Qué hace, para presentarlo cuando el cliente tiene que escoger. */
  tipo: string;
  ciudad: string;
  url: string;
  /** Palabras que, dichas por el cliente, señalan este negocio. En minúscula y sin tildes. */
  alias: string[];
  /** El texto que trae el enlace wa.me de su página. */
  saludo: string;
  activo: boolean;
};

export const NEGOCIOS: Negocio[] = [
  {
    slug: "quality-barber-shop",
    nombre: "Quality Barber Shop",
    tipo: "barbería y uñas",
    ciudad: "Dosquebradas",
    url: "https://qualitybarbershop.cesagencia.co",
    alias: ["quality barber", "quality barbershop", "quality"],
    saludo: "Hola, quiero reservar en Quality Barber Shop",
    activo: true,
  },
];

export const activos = () => NEGOCIOS.filter((n) => n.activo);

export const negocioPorSlug = (slug: string | null | undefined) =>
  slug ? activos().find((n) => n.slug === slug) ?? null : null;

const plano = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * ¿El mensaje nombra un negocio? Sirve para el primer mensaje (el saludo del
 * enlace wa.me) y para cuando un cliente de dos negocios cambia de uno a otro.
 * Si nombra más de uno, no se decide: que pregunte el bot.
 */
export function negocioNombrado(texto: string): Negocio | null {
  const t = plano(texto);
  const hallados = activos().filter((n) =>
    [plano(n.nombre), ...n.alias].some((a) => new RegExp(`(^|[^a-z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(t)),
  );
  return hallados.length === 1 ? hallados[0] : null;
}

/** La clave de /api/canales de ese negocio, de RESERVAS_SECRETOS. */
export function secretoDe(slug: string): string | null {
  for (const par of (process.env.RESERVAS_SECRETOS ?? "").split(",")) {
    const i = par.indexOf("=");
    if (i > 0 && par.slice(0, i).trim() === slug) return par.slice(i + 1).trim() || null;
  }
  return null;
}
