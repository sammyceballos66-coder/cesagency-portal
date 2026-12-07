import Link from "next/link";
import { redirect } from "next/navigation";
import { haySesion } from "@/lib/admin-sesion";
import { supabase } from "@/lib/supabase";
import { configLlamadas } from "@/lib/elevenlabs-llamadas";
import {
  ETIQUETA_ESTADO,
  enlaceWhatsApp,
  mensajeMuestra,
  mensajeSinRespuesta,
  whatsappDe,
  type Estado,
  type Prospecto,
} from "@/lib/llamadas";
import { accionSalir } from "../acciones";
import { accionCambiar, accionTandaAhora } from "./acciones";

// Lo que antes era el Excel de Emiliano: qué pasó con cada negocio que llamó
// el agente y qué le toca a Samuel. Arriba lo que necesita una mano (mandar
// la muestra, devolver la llamada), abajo lo que ya está cerrado.

export const dynamic = "force-dynamic";

const GRUPOS: { estados: Estado[]; titulo: string; nota?: string; abierto: boolean }[] = [
  { estados: ["pidio_muestra"], titulo: "Pidieron muestra", nota: "Prepárales la muestra y mándales el WhatsApp.", abierto: true },
  { estados: ["interesado"], titulo: "Quieren hablar con CES", nota: "Llámalos tú o escríbeles hoy.", abierto: true },
  { estados: ["sin_respuesta"], titulo: "Nunca contestaron", nota: "Tres intentos sin nadie. Queda el WhatsApp.", abierto: true },
  { estados: ["en_cola"], titulo: "Llamando ahora", abierto: true },
  { estados: ["pendiente", "volver_a_llamar", "no_contesto"], titulo: "En la fila", nota: "El agente los llama solo cuando les toca.", abierto: false },
  { estados: ["whatsapp_enviado"], titulo: "Ya se les escribió", abierto: false },
  { estados: ["no_interesado"], titulo: "No les interesa", nota: "No se vuelven a llamar.", abierto: false },
  { estados: ["numero_malo", "pausado"], titulo: "Número malo o pausados", abierto: false },
];

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-CO", {
        timeZone: "America/Bogota",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(iso))
    : null;

export default async function Llamadas({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string; ok?: string }>;
}) {
  if (!(await haySesion())) redirect("/admin/entrar");

  const { aviso, ok } = await searchParams;
  const cfg = configLlamadas();
  const { data, error } = await supabase
    .from("prospectos_llamadas")
    .select("*")
    .order("ultima_llamada", { ascending: false, nullsFirst: false })
    .order("opiniones", { ascending: false, nullsFirst: false });
  const prospectos = (data ?? []) as Prospecto[];

  return (
    <>
      <header className="bg-navy text-white">
        <div className="max-w-[640px] mx-auto px-5 pt-6 pb-5 flex items-end justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-white/60">CES · Privado</div>
            <h1 className="text-[22px] font-bold">Llamadas</h1>
          </div>
          <div className="flex items-center gap-4 text-[13px]">
            <Link href="/admin/tarjetas" className="text-white/70 hover:text-white underline underline-offset-4">
              Tarjetas
            </Link>
            <form action={accionSalir}>
              <button type="submit" className="text-white/70 hover:text-white underline underline-offset-4">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-[640px] mx-auto px-5 py-6 space-y-6">
        {aviso && (
          <p
            role="status"
            className={`rounded-[12px] border p-4 text-[14.5px] ${ok === "1" ? "bg-white border-line text-ink" : "bg-white border-accent-red/40 text-accent-red"}`}
          >
            {aviso}
          </p>
        )}

        <section className="rounded-[16px] bg-white border border-line p-4 space-y-3">
          <div className="text-[14px] text-ink-muted leading-[1.6]">
            {cfg.faltan.length ? (
              <>Falta configurar en Vercel: <strong className="text-ink">{cfg.faltan.join(", ")}</strong>.</>
            ) : cfg.activas ? (
              <>Automáticas <strong className="text-ink">prendidas</strong>: de lunes a viernes, hasta {cfg.porDia} llamadas desde las 9:00.</>
            ) : (
              <>Automáticas <strong className="text-ink">apagadas</strong> (LLAMADAS_ACTIVAS). Puedes lanzar una tanda a mano.</>
            )}
          </div>
          <form action={accionTandaAhora}>
            <button
              type="submit"
              disabled={cfg.faltan.length > 0}
              className="w-full rounded-full bg-navy text-white font-semibold py-3 text-[15px] disabled:opacity-40"
            >
              Llamar tanda ahora
            </button>
          </form>
          <p className="text-[12.5px] text-ink-muted">
            Respeta el horario: solo días hábiles, restaurantes hasta las 11:15 y los demás hasta las 12:45.
          </p>
        </section>

        {error ? (
          <p role="alert" className="rounded-[12px] bg-white border border-line p-4 text-[15px] text-accent-red">
            No se pudieron leer los prospectos. Si es la primera vez, falta correr supabase/llamadas.sql en Supabase.
          </p>
        ) : (
          GRUPOS.map((g) => {
            const filas = prospectos.filter((p) => g.estados.includes(p.estado));
            if (filas.length === 0) return null;
            return (
              <details key={g.titulo} open={g.abierto} className="group">
                <summary className="cursor-pointer list-none flex items-baseline justify-between gap-3 py-1">
                  <h2 className="text-[17px] font-bold text-ink">{g.titulo}</h2>
                  <span className="text-[13px] text-ink-muted">{filas.length}</span>
                </summary>
                {g.nota && <p className="text-[13px] text-ink-muted mb-3">{g.nota}</p>}
                <ul className="space-y-3 mt-2">
                  {filas.map((p) => (
                    <Tarjeta key={p.id} p={p} />
                  ))}
                </ul>
              </details>
            );
          })
        )}
      </main>
    </>
  );
}

function Tarjeta({ p }: { p: Prospecto }) {
  const wa = whatsappDe(p.telefono, p.whatsapp);
  const texto = p.estado === "sin_respuesta" ? mensajeSinRespuesta(p) : mensajeMuestra(p);
  const tocaEscribir = ["pidio_muestra", "interesado", "sin_respuesta"].includes(p.estado);
  const enFila = ["pendiente", "no_contesto", "volver_a_llamar", "en_cola"].includes(p.estado);

  return (
    <li className="rounded-[14px] bg-white border border-line p-4 space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-semibold text-ink text-[15.5px]">{p.negocio}</div>
        <span className="shrink-0 text-[11.5px] text-ink-muted">{ETIQUETA_ESTADO[p.estado]}</span>
      </div>
      <div className="text-[13px] text-ink-muted">
        {[p.tipo, p.ciudad, p.opiniones ? `${p.opiniones} opiniones` : null].filter(Boolean).join(" · ")}
        {" · "}
        <a href={`tel:${p.telefono}`} className="underline underline-offset-2">
          {p.telefono.replace("+57", "")}
        </a>
      </div>
      {(p.contacto || p.mejor_momento) && (
        <div className="text-[13px] text-ink">
          {p.contacto && <>Habló con <strong>{p.contacto}</strong>. </>}
          {p.mejor_momento && <>Mejor momento: {p.mejor_momento}.</>}
        </div>
      )}
      {p.ultimo_resumen && <p className="text-[13.5px] leading-[1.55] text-ink">{p.ultimo_resumen}</p>}
      <div className="text-[12px] text-ink-muted">
        {p.intentos > 0 && <>Intentos: {p.intentos}. </>}
        {p.ultima_llamada && <>Última: {fecha(p.ultima_llamada)}. </>}
        {enFila && p.proxima_llamada && <>Próxima: {fecha(p.proxima_llamada)}.</>}
        {p.nota_previa && <span className="block mt-1">Nota: {p.nota_previa}</span>}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {tocaEscribir && wa && (
          <a
            href={enlaceWhatsApp(wa, texto)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-[#1f9d55] text-white font-semibold text-[13.5px] px-4 py-2"
          >
            Abrir WhatsApp con el mensaje
          </a>
        )}
        {tocaEscribir && !wa && (
          <span className="text-[12.5px] text-ink-muted self-center">Es un fijo: no tiene WhatsApp. Llámalos tú.</span>
        )}
        {tocaEscribir && <Boton id={p.id} cambio="escrito" texto="Ya le escribí" />}
        {enFila && p.estado !== "en_cola" && <Boton id={p.id} cambio="pausar" texto="Pausar" />}
        {!enFila && p.estado !== "no_interesado" && <Boton id={p.id} cambio="reencolar" texto="Volver a llamar" />}
        {p.estado !== "no_interesado" && p.estado !== "en_cola" && (
          <Boton id={p.id} cambio="no_llamar" texto="No llamar más" />
        )}
      </div>
    </li>
  );
}

function Boton({ id, cambio, texto }: { id: number; cambio: string; texto: string }) {
  return (
    <form action={accionCambiar}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="cambio" value={cambio} />
      <button
        type="submit"
        className="rounded-full border border-line-strong text-ink text-[13px] font-semibold px-3.5 py-2 hover:bg-blue/5"
      >
        {texto}
      </button>
    </form>
  );
}
