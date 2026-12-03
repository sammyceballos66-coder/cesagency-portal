"use client";

import { useEffect, useState } from "react";
import { whatsAppLink } from "@/lib/business";

// Botón fijo de WhatsApp, solo en celular (3 dic 2026).
//
// En celular el botón de "Regístrate" del header es lo único que siempre está
// a la vista, y la página es larga: quien se convenció a mitad de camino tenía
// que buscar un botón de WhatsApp. Este aparece después de la primera pantalla
// (en el hero ya hay uno grande) y lleva al WhatsApp de CES, el mismo de los
// demás botones. En pantallas anchas no va: el menú de arriba ya cubre eso.
//
// Respeta la franja de abajo del iPhone (safe-area) para no quedar debajo de
// la barra de inicio.

function IconoWhatsapp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[22px] w-[22px] shrink-0 fill-current">
      <path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.3 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2Zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.7-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

export function BotonWhatsApp() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const revisar = () => setVisible(window.scrollY > window.innerHeight * 0.8);
    revisar();
    window.addEventListener("scroll", revisar, { passive: true });
    return () => window.removeEventListener("scroll", revisar);
  }, []);

  return (
    <a
      href={whatsAppLink("Hola, vi la página de CES Agencia y quiero más información")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      className={`md:hidden fixed right-4 z-50 flex items-center gap-2 rounded-full bg-whatsapp-green-deep pl-4 pr-5 py-3 text-[14.5px] font-semibold text-white shadow-[0_14px_30px_-10px_rgba(18,140,74,0.75)] transition-[opacity,transform] duration-300 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      }`}
      style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
    >
      <IconoWhatsapp />
      Escríbenos
    </a>
  );
}
