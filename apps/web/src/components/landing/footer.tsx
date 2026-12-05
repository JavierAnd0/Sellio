import Link from 'next/link';

const FOOTER_LINKS = [
  { label: 'Cómo funciona', href: '#visita' },
  { label: 'Precios', href: '#precios' },
  { label: 'Iniciar sesión', href: '/login' },
  { label: 'Crear cuenta', href: '/register' },
  { label: 'Términos', href: '/terms' },
  { label: 'Privacidad', href: '/privacy' },
];

export default function LandingFooter() {
  return (
    <footer className="border-t border-[#15120F]/10 bg-white px-5 py-12 sm:px-8 lg:px-14">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-6 md:flex-row">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-[7px] bg-[#E8341A] flex items-center justify-center font-black text-xs text-white">
            S
          </div>
          <span className="font-black text-[16px] text-[#15120F]">
            Sellio<span className="text-[#E8341A]">.</span>
          </span>
        </Link>

        {/* Links */}
        <div className="flex flex-wrap justify-center gap-6 md:gap-8">
          {FOOTER_LINKS.map(({ label, href }) => (
            <Link
              key={label}
              href={href}
              className="text-sm text-[#4A4540] hover:text-[#15120F] transition-colors duration-150"
            >
              {label}
            </Link>
          ))}
        </div>

        {/* Copyright */}
        <div className="text-center text-[12px] text-[#4A4540] md:text-left">
          © 2026 Sellio. Hecho en Colombia. Fotos ilustrativas de Unsplash.
        </div>
      </div>
    </footer>
  );
}
