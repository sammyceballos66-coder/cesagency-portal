"use client";

import { useRef } from "react";
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/gsap";
import { whatsAppLink } from "@/lib/business";
import { HeroVisual } from "@/components/HeroVisual";

// Tres datos concretos en vez de adjetivos. Lo específico es lo que hace que
// una página no se lea como plantilla: "lista en minutos" y "el mismo motor
// que corre en Quality Barber Shop" son verificables; "calidad premium" no.
const PROOF = [
  {
    title: "Lista en minutos",
    detail: "Apenas nos pasas los datos de tu negocio, la página queda en línea.",
  },
  {
    title: "Una sola agenda",
    detail: "El mismo motor y el mismo panel que ya usa Quality Barber Shop.",
  },
  {
    title: "Sin dominio que comprar",
    detail: "Tu página vive en cesagencia.co y nosotros nos encargamos de todo.",
  },
];

export function Hero() {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      tl.from(".hero-badge", { opacity: 0, y: 16, duration: 0.5 })
        .from(".hero-line", { opacity: 0, y: 28, duration: 0.75, stagger: 0.09 }, "-=0.25")
        .from(".hero-copy", { opacity: 0, y: 18, duration: 0.6 }, "-=0.5")
        .from(".hero-actions", { opacity: 0, y: 18, duration: 0.6 }, "-=0.45")
        .from(".hero-proof", { opacity: 0, y: 20, duration: 0.6, stagger: 0.1 }, "-=0.35");
    },
    { scope },
  );

  return (
    <section ref={scope} className="relative z-1 pt-[64px] pb-[56px] md:pt-[104px] md:pb-[88px]">
      {/* Dos columnas desde lg: el texto a la izquierda y la composición de
          los tres servicios a la derecha, que antes era un espacio vacío. En
          celular la composición va debajo de los botones. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center gap-x-10 mb-[62px] md:mb-[84px]">
        <div>
          <div className="hero-badge eyebrow eyebrow--noche mb-6">Agencia digital · Pereira y Dosquebradas</div>

          {/* 28 dic 2026: el título pasó de los lugares ("en Google, en redes y
              en el mostrador") a los canales de reserva, que es lo que CES
              vende primero ahora. Solo la página funciona hoy; el párrafo lo
              dice ("pronto"), y la sección de canales marca los otros dos
              como "Próximamente". Si un canal cambia, se revisa esto. */}
          <h1 className="text-[clamp(38px,6.4vw,76px)] leading-[1.0] font-bold text-white max-w-[13em] mb-7 tracking-[-0.035em]">
            {/* `text-balance` reparte las palabras parejo entre las líneas. */}
            <span className="hero-line block text-balance">Tus clientes reservan</span>
            <span className="hero-line block text-balance">
              <span className="marker-oro">por donde ya están</span>
            </span>
          </h1>

          <p className="hero-copy text-[17px] md:text-[19px] text-white/65 max-w-[50ch] leading-[1.65] mb-9 text-pretty">
            Tú lo ves todo en un solo panel. Página con citas automáticas desde
            hoy, y pronto también reservas desde ChatGPT y WhatsApp. Para
            negocios de Pereira y Dosquebradas.
          </p>

          <div className="hero-actions flex gap-3 flex-wrap">
            <a href="#canales" className="btn-gold">
              Ver los canales
            </a>
            <a
              href={whatsAppLink("Hola, quiero cotizar mi página web")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost btn-ghost--dark"
            >
              Escríbenos por WhatsApp
            </a>
          </div>
        </div>

        <div className="mt-12 lg:mt-0">
          <HeroVisual />
        </div>
      </div>

      {/* Franja de datos. Separadores con borde en vez de tarjetas: mantiene
          la retícula del fondo visible y evita sumar otra caja blanca. */}
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-white/10 border-y border-white/10">
        {PROOF.map((item) => (
          <div key={item.title} className="hero-proof bg-night px-1 py-6 sm:px-6">
            <dt className="font-display font-bold text-[17px] text-white mb-1.5">{item.title}</dt>
            <dd className="text-[14px] text-white/55 leading-[1.55]">{item.detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
