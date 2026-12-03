'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

/** Transparente y en blanco sobre la foto del inicio; blanca y en tinta al pasarla. */
export default function LandingNav() {
  const [onPhoto, setOnPhoto] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handler = () => {
      const hero = document.getElementById('inicio');
      setOnPhoto(hero ? hero.getBoundingClientRect().bottom > 72 : false);
      setScrolled(window.scrollY > 8);
    };
    handler();
    window.addEventListener('scroll', handler, { passive: true });
    window.addEventListener('resize', handler);
    return () => {
      window.removeEventListener('scroll', handler);
      window.removeEventListener('resize', handler);
    };
  }, []);

  const ink = onPhoto ? 'text-white' : 'text-[#15120F]';
  const soft = onPhoto ? 'text-white/80 hover:text-white' : 'text-[#4A4540] hover:text-[#15120F]';

  return (
    <nav
      className={`fixed inset-x-0 top-0 z-50 px-5 transition-[background-color,border-color] duration-300 sm:px-8 lg:px-14 ${
        onPhoto
          ? `border-b border-transparent ${scrolled ? 'bg-[rgb(21_18_15/0.92)]' : 'bg-transparent'}`
          : 'border-b border-[#15120F]/10 bg-white/95'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between lg:h-20">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Sellio, inicio">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#E8341A] font-display text-sm font-black text-white">
            S
          </span>
          <span className={`font-display text-lg font-black tracking-[-0.02em] transition-colors duration-300 ${ink}`}>
            Sellio<span className="text-[#E8341A]">.</span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-7">
          <Link href="#visita" className={`hidden text-[15px] font-medium transition-colors md:inline ${soft}`}>
            Cómo funciona
          </Link>
          <Link href="#precios" className={`hidden text-[15px] font-medium transition-colors md:inline ${soft}`}>
            Precios
          </Link>
          <Link href="/login" className={`px-2 text-[15px] font-semibold transition-colors ${ink}`}>
            Entrar
          </Link>
          <Link
            href="/register"
            className={`inline-flex h-10 items-center rounded-[12px] px-4 text-[15px] font-semibold transition-colors ${
              onPhoto ? 'bg-white text-[#15120F] hover:bg-white/90' : 'bg-[#15120F] text-white hover:bg-[#3A332D]'
            }`}
          >
            Crear cuenta
          </Link>
        </div>
      </div>
    </nav>
  );
}
