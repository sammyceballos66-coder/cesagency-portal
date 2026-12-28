"use client";

import { useRef, useState, type ReactNode } from "react";
import { gsap, useGSAP, ScrollTrigger, prefersReducedMotion } from "@/lib/gsap";
import { CANALES, whatsAppLink, type Canal } from "@/lib/business";

// Los tres canales de reserva (28 dic 2026): la sección que abre la portada
// nueva, justo después del inicio y sobre el mismo fondo oscuro.
//
// En computador el celular de la izquierda se queda quieto (position: sticky)
// y cambia de pantalla según el canal que esté a la altura del centro de la
// pantalla. Es sticky de CSS y no un pin de ScrollTrigger a propósito: el pin
// mete un espaciador y recalcula alturas, y este proyecto tiene historial de
// bugs que solo salen en WebKit móvil. ScrollTrigger solo dice cuál bloque
// está activo. En celular no hay sticky: cada bloque lleva su pantalla encima.
//
// Las pantallas están dibujadas en código y usan "Tu negocio", no un cliente
// real: dos de los tres canales todavía no existen, y mostrarlos con el nombre
// de Quality Barber Shop haría creer que ya los usa. Sin logos de OpenAI ni de
// WhatsApp (son marcas de ellos), sin cifras inventadas, y el bot se presenta
// como asistente virtual, igual que en todos los servicios de CES.

const MENSAJE_INTERES: Record<Canal["id"], string> = {
  web: "Hola, quiero una página con reservas y panel para mi negocio",
  chatgpt: "Hola, me interesa el conector de ChatGPT para mi negocio. Avísenme cuando esté listo",
  whatsapp: "Hola, me interesa el bot de WhatsApp con panel para mi negocio. Avísenme cuando esté listo",
};

export function Canales() {
  const scope = useRef<HTMLElement>(null);
  const [activo, setActivo] = useState(0);

  useGSAP(
    () => {
      // Esto no es animación: decide qué pantalla se ve. Corre también con
      // movimiento reducido (el cambio de pantalla ahí es instantáneo).
      // El disparador es el texto y no el bloque entero: el bloque mide 70vh
      // con el texto centrado, y con el bloque la pantalla cambiaba cuando el
      // texto del canal anterior todavía estaba en el centro.
      gsap.utils.toArray<HTMLElement>(".canal-texto").forEach((texto, i) => {
        ScrollTrigger.create({
          trigger: texto,
          start: "top 62%",
          onEnter: () => setActivo(i),
          onLeaveBack: () => setActivo(Math.max(0, i - 1)),
        });
      });

      if (prefersReducedMotion()) return;
      gsap.from(".canal-intro > *", {
        opacity: 0,
        y: 24,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: { trigger: ".canal-intro", start: "top 80%" },
      });
      gsap.utils.toArray<HTMLElement>(".canal-texto").forEach((t) => {
        gsap.from(t, {
          opacity: 0,
          y: 30,
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: { trigger: t, start: "top 78%" },
        });
      });
    },
    { scope },
  );

  return (
    <section id="canales" ref={scope} className="relative pt-[48px] pb-[72px] md:pt-[64px] md:pb-[96px]">
      <div className="max-w-[1180px] mx-auto px-7">
        <div className="canal-intro max-w-[720px] mb-12 lg:mb-4">
          <div className="eyebrow eyebrow--noche mb-5">Los 3 canales</div>
          <h2 className="text-[clamp(32px,5vw,58px)] font-bold leading-[1.02] tracking-[-0.03em] text-white mb-5 text-balance">
            Tres canales, <span className="marker-oro">una sola agenda</span>
          </h2>
          <p className="text-[17px] leading-[1.65] text-white/60 max-w-[54ch] text-pretty">
            Una cita que entra por cualquiera aparece en tu panel y no se cruza
            con otra. La página es la base; los otros dos se le suman.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-16">
          {/* Celular fijo (solo computador). */}
          <div className="hidden lg:block">
            <div className="sticky top-[12vh] h-[76vh] flex items-center justify-center">
              <div className="relative">
                <Brillo />
                <Telefono>
                  {PANTALLAS.map((Pantalla, i) => (
                    <div
                      key={i}
                      aria-hidden={activo !== i}
                      className={`canal-pantalla absolute inset-0 transition-[opacity,transform] duration-500 ease-out ${
                        activo === i ? "opacity-100 scale-100" : "opacity-0 scale-[0.97] pointer-events-none"
                      }`}
                    >
                      <Pantalla />
                    </div>
                  ))}
                </Telefono>
                {/* Índice 01 · 02 · 03 al costado del celular. */}
                <ol className="absolute -right-14 top-1/2 -translate-y-1/2 flex flex-col gap-3 list-none" aria-hidden="true">
                  {CANALES.map((c, i) => (
                    <li
                      key={c.id}
                      className={`font-display text-[12px] font-bold tabular-nums transition-colors duration-300 ${
                        activo === i ? "text-gold-soft" : "text-white/25"
                      }`}
                    >
                      0{i + 1}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          {/* Los tres bloques de texto. */}
          <div className="flex flex-col gap-16 lg:gap-0">
            {CANALES.map((canal, i) => {
              const Pantalla = PANTALLAS[i];
              return (
                <article key={canal.id} className="canal-bloque lg:min-h-[70vh] flex flex-col justify-center">
                  {/* En celular, la pantalla va encima de su texto. */}
                  <div className="lg:hidden mb-9 flex justify-center">
                    <div className="relative">
                      <Brillo />
                      <Telefono chico>
                        <Pantalla />
                      </Telefono>
                    </div>
                  </div>

                  <div className="canal-texto">
                    <div className="flex items-center gap-3 mb-5">
                      <span className="font-display text-[13px] font-bold text-white/35 tabular-nums">0{i + 1}</span>
                      <span className="h-px w-8 bg-white/15" aria-hidden="true" />
                      {canal.disponible ? (
                        <span className="listo">{canal.tipo === "base" ? "Disponible · la base" : "Disponible"}</span>
                      ) : (
                        <span className="pronto">Próximamente · adicional</span>
                      )}
                    </div>

                    <h3 className="text-[clamp(26px,3.2vw,38px)] font-bold leading-[1.08] text-white mb-4 text-balance">
                      {canal.nombre}
                    </h3>
                    <p className="text-[18px] leading-[1.55] text-white/85 mb-4 max-w-[44ch] text-pretty">{canal.resumen}</p>
                    <p className="text-[15.5px] leading-[1.7] text-white/60 mb-6 max-w-[48ch] text-pretty">{canal.detalle}</p>

                    <div className="border-l-2 border-gold/50 pl-4 mb-8 max-w-[48ch]">
                      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-soft/90 mb-1.5">
                        Para quién
                      </div>
                      <p className="text-[14px] leading-[1.6] text-white/60">{canal.paraQuien}</p>
                    </div>

                    {canal.disponible ? (
                      <a href="#planes" className="btn-gold">
                        Ver el Plan Reservas
                      </a>
                    ) : (
                      <a
                        href={whatsAppLink(MENSAJE_INTERES[canal.id])}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost btn-ghost--dark"
                      >
                        Avísame cuando esté
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---- piezas ------------------------------------------------------------ */

function Brillo() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-[-12%] rounded-full blur-3xl"
      style={{
        background:
          "radial-gradient(circle at 50% 35%, rgba(240,180,41,0.20), transparent 60%), radial-gradient(circle at 40% 80%, rgba(51,85,214,0.22), transparent 60%)",
      }}
    />
  );
}

function Telefono({ children, chico = false }: { children: ReactNode; chico?: boolean }) {
  return (
    <div
      className={`relative ${chico ? "w-[268px]" : "w-[300px]"} aspect-[9/19] rounded-[46px] bg-[#05060a] p-[10px] shadow-[0_50px_100px_-30px_rgba(0,0,0,0.9),inset_0_0_0_1.5px_rgba(255,255,255,0.1)]`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[37px] bg-[#0d0f16]">
        {children}
        <div aria-hidden="true" className="absolute left-1/2 top-[10px] z-20 h-[24px] w-[88px] -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}

function Barra({ titulo, sub, color }: { titulo: string; sub: string; color: string }) {
  return (
    <div className="flex items-center gap-2.5 px-4 pt-[46px] pb-3 border-b border-white/8" style={{ background: color }}>
      <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-gold-soft to-gold grid place-items-center font-display text-[13px] font-bold text-[#1b1300]">
        TN
      </div>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-white leading-tight truncate">{titulo}</div>
        <div className="text-[10.5px] text-white/55 leading-tight truncate">{sub}</div>
      </div>
    </div>
  );
}

/** 01 · La página con reservas y el aviso en el panel. */
function PantallaWeb() {
  const horas = ["9:00", "10:30", "2:00", "4:30"];
  return (
    <div className="flex h-full flex-col bg-[#0d0f16] text-white">
      <Barra titulo="Tu negocio" sub="tunegocio.cesagencia.co" color="#0d0f16" />
      <div className="flex-1 px-4 pt-4">
        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-gold-soft mb-2">Reserva tu cita</div>
        <div className="font-display text-[19px] font-bold leading-tight mb-4">Escoge servicio y hora</div>
        <div className="flex flex-col gap-2 mb-4">
          {["Corte clásico", "Corte y barba", "Barba"].map((s, i) => (
            <div
              key={s}
              className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-[12px] ${
                i === 0 ? "border-gold/60 bg-gold/10" : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <span>{s}</span>
              <span className={`h-3.5 w-3.5 rounded-full border ${i === 0 ? "border-gold bg-gold" : "border-white/30"}`} />
            </div>
          ))}
        </div>
        <div className="text-[11px] text-white/50 mb-2">Hoy</div>
        <div className="grid grid-cols-4 gap-1.5 mb-5">
          {horas.map((h) => (
            <div
              key={h}
              className={`rounded-lg py-2 text-center text-[11px] font-semibold ${
                h === "4:30" ? "bg-gold text-[#1b1300]" : "bg-white/[0.06] text-white/80"
              }`}
            >
              {h}
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-white py-3 text-center text-[12.5px] font-bold text-[#0d0f16]">Confirmar cita</div>
      </div>
      <AvisoPanel titulo="Nueva cita en tu panel" detalle="Corte clásico · Hoy, 4:30 p. m." />
    </div>
  );
}

/** 02 · ChatGPT con la tarjeta del negocio dentro del chat. */
function PantallaChatGPT() {
  return (
    <div className="flex h-full flex-col bg-[#171717] text-white">
      <div className="px-4 pt-[46px] pb-3 text-center border-b border-white/8">
        <div className="text-[13px] font-semibold">ChatGPT</div>
        <div className="text-[10px] text-white/45">Conector de Tu negocio activado</div>
      </div>
      <div className="flex-1 flex flex-col gap-3 px-3.5 pt-4">
        <div className="self-end max-w-[82%] rounded-2xl rounded-br-md bg-[#2f2f2f] px-3 py-2 text-[12px] leading-snug">
          Resérvame un corte el sábado en la tarde
        </div>
        <div className="text-[12px] leading-snug text-white/85 pr-6">Claro. Estas son las horas libres:</div>
        {/* La tarjeta con la cara del negocio. */}
        <div className="rounded-2xl border border-white/10 bg-[#0d0f16] p-3">
          <div className="flex items-center gap-2 mb-3">
            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-gold-soft to-gold grid place-items-center font-display text-[11px] font-bold text-[#1b1300]">
              TN
            </div>
            <div>
              <div className="text-[12px] font-semibold leading-tight">Tu negocio</div>
              <div className="text-[10px] text-white/50 leading-tight">Corte clásico · sábado</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 mb-2.5">
            {["2:00", "3:30", "5:00"].map((h) => (
              <div
                key={h}
                className={`rounded-lg py-1.5 text-center text-[11px] font-semibold ${
                  h === "3:30" ? "bg-gold text-[#1b1300]" : "bg-white/[0.07] text-white/80"
                }`}
              >
                {h}
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-white py-2 text-center text-[11.5px] font-bold text-[#0d0f16]">Reservar 3:30 p. m.</div>
        </div>
        <div className="text-[12px] leading-snug text-white/85 pr-6">
          Listo: quedó tu cita del sábado a las 3:30 p. m.
        </div>
      </div>
      <AvisoPanel titulo="Nueva cita desde ChatGPT" detalle="Corte clásico · Sáb., 3:30 p. m." />
    </div>
  );
}

/** 03 · El bot de WhatsApp y el panel de chats. */
function PantallaWhatsApp() {
  return (
    <div className="flex h-full flex-col bg-[#0b141a] text-white">
      <Barra titulo="Tu negocio" sub="Asistente virtual · en línea" color="#1f2c34" />
      <div className="flex-1 flex flex-col gap-2 px-3 pt-4">
        <Burbuja de="cliente">Hola, ¿tienen cita mañana?</Burbuja>
        <Burbuja de="bot">
          Hola, soy el asistente virtual de Tu negocio. Mañana tengo libre 10:00 a. m. y 2:30 p. m. ¿Cuál te sirve?
        </Burbuja>
        <Burbuja de="cliente">La de 2:30</Burbuja>
        <Burbuja de="bot">Listo, te agendé mañana a las 2:30 p. m.</Burbuja>
      </div>
      {/* El panel de chats, en miniatura. */}
      <div className="mx-3 mb-4 rounded-2xl border border-white/10 bg-[#0d0f16]/95 p-3 backdrop-blur">
        <div className="flex items-center justify-between mb-2">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-gold-soft">Tu panel de chats</div>
          <span className="h-1.5 w-1.5 rounded-full bg-[#25d366]" />
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold truncate">Cliente · cita agendada</div>
            <div className="text-[10px] text-white/45 truncate">Lo atendió el bot</div>
          </div>
          <div className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] font-semibold">Tomar chat</div>
        </div>
      </div>
    </div>
  );
}

function Burbuja({ de, children }: { de: "cliente" | "bot"; children: ReactNode }) {
  return (
    <div
      className={`max-w-[84%] rounded-xl px-2.5 py-1.5 text-[11.5px] leading-snug ${
        de === "cliente" ? "self-end rounded-br-sm bg-[#005c4b]" : "self-start rounded-bl-sm bg-[#1f2c34]"
      }`}
    >
      {children}
    </div>
  );
}

function AvisoPanel({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div className="mx-3 mb-4 flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2.5 text-[#0d0f16] shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)]">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#0d0f16]">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f0b429" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M3 10h18M8 3v4M16 3v4" />
          <path d="m9 15 2 2 4-4" />
        </svg>
      </div>
      <div className="min-w-0">
        <div className="text-[11.5px] font-bold leading-tight truncate">{titulo}</div>
        <div className="text-[10.5px] text-[#545967] leading-tight truncate">{detalle}</div>
      </div>
    </div>
  );
}

const PANTALLAS = [PantallaWeb, PantallaChatGPT, PantallaWhatsApp];
