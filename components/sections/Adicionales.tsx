"use client";

import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ScrollTrigger } from "@/lib/gsap";
import { FichaGoogle } from "@/components/sections/FichaGoogle";
import { Contenido } from "@/components/sections/Contenido";
import { TarjetaNfc } from "@/components/sections/TarjetaNfc";
import { Recepcionista } from "@/components/sections/Recepcionista";

// Los cuatro servicios adicionales en un solo bloque con pestañas (3 dic 2026).
//
// Antes eran cuatro secciones completas una detrás de otra, y la portada
// llegaba a once secciones. Todo pesaba igual: un barbero que solo quería la
// página tenía que atravesar contenido, tarjetas y recepcionista para llegar
// a las preguntas. El resumen de servicios de arriba ya cuenta que existen;
// aquí se ve uno a la vez, el que la persona escoja.
//
// LOS ENLACES (#recepcionista, #tarjeta-nfc...) siguen funcionando, y no solo
// los de esta página: el QR de muestra de las tarjetas (/r/muestra) redirige
// a /#tarjeta-nfc. Por eso:
//  - Los ids viven en anclas vacías arriba del bloque, no en las secciones.
//    Una sección escondida mide cero y el salto acabaría arriba del todo.
//    Así el salto cae en las pestañas (se ve que hay más) y funciona incluso
//    antes de que cargue el JavaScript.
//  - Un clic en un enlace a esas anclas cambia la pestaña en fase de captura,
//    antes de que Lenis (que escucha en burbuja) calcule a dónde ir.
//  - Si la página abre con uno de esos hash, se escoge esa pestaña.
//
// Las secciones se esconden con `hidden` y no se desmontan: useTilt y las
// animaciones de GSAP se enganchan al montar, y desmontar las rompía.

type Clave = "recepcionista" | "ficha-google" | "contenido" | "tarjeta-nfc";

// `corta` es la que va hasta pantalla grande: en celular van de a dos por fila y
// "Recepcionista con IA" más la etiqueta de nuevo se salían de la píldora.
const PESTANAS: { clave: Clave; etiqueta: string; corta: string; nuevo?: boolean }[] = [
  { clave: "recepcionista", etiqueta: "Recepcionista con IA", corta: "Recepcionista", nuevo: true },
  { clave: "ficha-google", etiqueta: "Ficha de Google", corta: "Ficha de Google" },
  { clave: "contenido", etiqueta: "Contenido para redes", corta: "Contenido" },
  { clave: "tarjeta-nfc", etiqueta: "Tarjeta NFC", corta: "Tarjeta NFC" },
];

const esClave = (h: string): h is Clave => PESTANAS.some((p) => p.clave === h);

function Panel({
  clave,
  activa,
  children,
  oscuro = false,
}: {
  clave: Clave;
  activa: Clave;
  children: ReactNode;
  oscuro?: boolean;
}) {
  return (
    <div
      role="tabpanel"
      id={`panel-${clave}`}
      aria-labelledby={`pestana-${clave}`}
      hidden={activa !== clave}
      className={
        oscuro
          ? // Contenido es una banda oscura de borde a borde: aquí va como
            // tarjeta redondeada en pantallas anchas y de borde a borde en
            // celular, donde el margen doble la dejaba muy angosta.
            "max-w-[1180px] mx-auto md:px-7 [&>section]:md:rounded-[28px]"
          : // Cada sección traía su propio espacio arriba y abajo para ir
            // suelta en la página; dentro del bloque lo pone el bloque.
            "max-w-[1180px] mx-auto px-7 [&>section]:pt-0 [&>section]:pb-0"
      }
    >
      {children}
    </div>
  );
}

export function Adicionales() {
  const [activa, setActiva] = useState<Clave>("recepcionista");

  useEffect(() => {
    const inicial = location.hash.slice(1);
    if (esClave(inicial)) setActiva(inicial);

    function alClic(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']");
      if (!a) return;
      const url = new URL((a as HTMLAnchorElement).href, location.href);
      if (url.pathname !== location.pathname) return;
      const clave = url.hash.slice(1);
      if (esClave(clave)) flushSync(() => setActiva(clave));
    }
    function alCambiarHash() {
      const clave = location.hash.slice(1);
      if (esClave(clave)) setActiva(clave);
    }
    window.addEventListener("click", alClic, true);
    window.addEventListener("hashchange", alCambiarHash);
    return () => {
      window.removeEventListener("click", alClic, true);
      window.removeEventListener("hashchange", alCambiarHash);
    };
  }, []);

  // El panel nuevo cambia el alto de la página: las animaciones de las
  // secciones de más abajo tienen que recalcular dónde empiezan.
  useEffect(() => {
    ScrollTrigger.refresh();
  }, [activa]);

  return (
    <section id="servicios" className="relative z-1 pb-[72px] md:pb-[104px]">
      {PESTANAS.map((p) => (
        <span key={p.clave} id={p.clave} className="ancla" aria-hidden="true" />
      ))}

      <div className="max-w-[1180px] mx-auto px-7">
        <div className="eyebrow mb-5">Más servicios</div>
        <h2 className="text-[clamp(28px,4vw,46px)] font-bold leading-[1.06] text-ink max-w-[20ch] mb-3">
          Lo que suma a tu página, o funciona sin ella
        </h2>
        <p className="text-[16px] leading-[1.65] text-ink-muted max-w-[56ch] mb-8">
          Cada uno se contrata por separado. Escoge uno y te mostramos cómo funciona.
        </p>

        <div
          role="tablist"
          aria-label="Servicios adicionales"
          className="grid grid-cols-2 sm:inline-grid sm:grid-cols-none sm:grid-flow-col sm:auto-cols-max gap-1.5 rounded-[18px] sm:rounded-full border border-line-strong bg-white/80 p-1.5 mb-10 md:mb-14"
        >
          {PESTANAS.map((p) => {
            const sel = activa === p.clave;
            return (
              <button
                key={p.clave}
                type="button"
                role="tab"
                id={`pestana-${p.clave}`}
                aria-selected={sel}
                aria-controls={`panel-${p.clave}`}
                onClick={() => setActiva(p.clave)}
                className={`relative flex items-center justify-center gap-2 rounded-full px-2 sm:px-5 py-2.5 text-[13.5px] sm:text-[14px] font-semibold leading-tight text-center transition-colors duration-200 ${
                  sel ? "bg-navy text-white shadow-[0_8px_20px_-10px_rgba(10,19,48,0.7)]" : "text-ink-muted hover:text-ink hover:bg-ink/5"
                }`}
              >
                <span className="lg:hidden">{p.corta}</span>
                <span className="hidden lg:inline">{p.etiqueta}</span>
                {p.nuevo && (
                  <span
                    aria-hidden="true"
                    className={`lg:hidden w-1.5 h-1.5 rounded-full ${sel ? "bg-gold" : "bg-gold-deep"}`}
                  />
                )}
                {p.nuevo && (
                  <span
                    className={`hidden lg:inline text-[10px] font-bold uppercase tracking-[0.1em] rounded-full px-1.5 py-0.5 ${
                      sel ? "bg-gold text-navy" : "bg-gold-bg text-gold-deep border border-gold/60"
                    }`}
                  >
                    Nuevo
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <Panel clave="recepcionista" activa={activa}>
        <Recepcionista />
      </Panel>
      <Panel clave="ficha-google" activa={activa}>
        <FichaGoogle />
      </Panel>
      <Panel clave="contenido" activa={activa} oscuro>
        <Contenido />
      </Panel>
      <Panel clave="tarjeta-nfc" activa={activa}>
        <TarjetaNfc />
      </Panel>
    </section>
  );
}
