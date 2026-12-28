import Image from "next/image";
import Link from "next/link";

// Antes solo decía "Planes": el menú también tiene que contar que hay más que
// páginas. Solo se ve en pantallas anchas; en celular el resumen de servicios,
// justo debajo del hero, hace ese trabajo.
// Desde el 28 dic 2026 el menú sigue la portada nueva: canales, trabajo,
// planes, el resto de servicios y preguntas. Antes eran seis enlaces, uno por
// servicio adicional, y se leía como un catálogo.
const NAV_LINKS = [
  { href: "#canales", label: "Canales" },
  { href: "#trabajo", label: "Trabajo" },
  { href: "#planes", label: "Planes" },
  { href: "#servicios", label: "Más servicios" },
  { href: "#preguntas", label: "Preguntas" },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 bg-night/92 backdrop-blur-md border-b border-white/8">
      {/* Oscuro siempre (28 dic 2026): arranca sobre la apertura negra y sigue
          igual sobre las secciones claras, como una barra de vidrio ahumado. */}
      <nav className="flex items-center justify-between px-7 py-[18px] max-w-[1180px] mx-auto">
        <Link href="/" className="flex items-center gap-2.5 font-semibold text-[17px]">
          {/* unoptimized: Next's image optimizer re-encodes this lossily,
              which showed up as visible compression fringing under the
              letters. Serving the raw PNG lets the browser scale it
              instead. Full-res source (not a pre-shrunk one) matters too —
              downscaling from a size close to the display size (e.g. 64px
              tall to 36px) makes the browser's own bilinear filtering ring
              on this logo's hard gradient edges; a bigger source gives it
              enough headroom to downscale cleanly. */}
          <Image
            src="/logo.png"
            alt="CES"
            width={642}
            height={205}
            priority
            unoptimized
            className="h-8 w-auto brightness-0 invert"
          />
          <span className="text-white/60 font-medium text-sm">Agencia</span>
        </Link>
        <div className="hidden min-[860px]:flex gap-7 lg:gap-9 text-sm text-white/65">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="transition-colors hover:text-white">
              {link.label}
            </a>
          ))}
        </div>
        <a
          href="#registro"
          className="btn-gold whitespace-nowrap !py-2.5"
        >
          Regístrate
        </a>
      </nav>
    </header>
  );
}
