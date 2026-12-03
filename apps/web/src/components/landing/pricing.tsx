import type React from 'react';
import Link from 'next/link';
import { Reveal } from './reveal';

// Mismos planes y textos que en Ajustes → Facturación.
const PLANS = [
  {
    name: 'Gratuito',
    price: '$0',
    note: 'Para siempre',
    features: ['1 tarjeta de lealtad activa', 'Hasta 50 clientes registrados', '1 sucursal de negocio', 'Soporte básico por correo'],
    cta: 'Empezar gratis',
    primary: true,
  },
  {
    name: 'Basic',
    price: '$35.000',
    note: 'COP al mes',
    features: [
      '3 tarjetas de lealtad activas',
      'Hasta 500 clientes registrados',
      '3 sucursales de negocio',
      'Analytics del dashboard básico',
      'Soporte por correo prioritario',
    ],
    cta: 'Elegir Basic',
    primary: false,
  },
  {
    name: 'Elite',
    price: '$95.000',
    note: 'COP al mes',
    features: [
      'Tarjetas de lealtad ilimitadas',
      'Clientes registrados ilimitados',
      'Sucursales de negocio ilimitadas',
      'Analytics avanzado en tiempo real',
      'Acceso a la API pública de Sellio',
      'Soporte dedicado 24/7',
    ],
    cta: 'Elegir Elite',
    primary: false,
  },
];

export default function LandingPricing() {
  return (
    <section id="precios" className="scroll-mt-16 bg-white px-5 pb-24 pt-28 sm:px-8 lg:px-14 lg:pb-32 lg:pt-40">
      <div className="mx-auto max-w-[1440px]">
        <Reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2
            className="rv-text max-w-[12ch] text-balance font-extrabold leading-[0.92] tracking-[-0.038em] text-[#15120F]"
            style={{ fontSize: 'clamp(44px, 6.4vw, 96px)' }}
          >
            Empieza gratis.
          </h2>
          <p className="rv-text max-w-[36ch] text-lg leading-snug text-[#4A4540]">
            Precios en pesos. Pagas con PSE, Nequi o tarjeta y cambias de plan cuando quieras.
          </p>
        </Reveal>

        <Reveal className="mt-14 grid gap-2 lg:mt-20 lg:grid-cols-3">
          {PLANS.map((plan, i) => (
            <div
              key={plan.name}
              style={{ '--i': i } as React.CSSProperties}
              className={`rv-item flex flex-col rounded-[20px] p-7 lg:p-9 ${
                plan.primary ? 'bg-[#15120F] text-white' : 'bg-[#F1F0EC] text-[#15120F]'
              }`}
            >
              <h3 className="text-xl font-bold">{plan.name}</h3>
              <p className="mt-8">
                <span className="block text-[clamp(52px,5vw,76px)] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
                  {plan.price}
                </span>
                <span className={`mt-3 block text-[15px] ${plan.primary ? 'text-white/75' : 'text-[#4A4540]'}`}>{plan.note}</span>
              </p>
              <ul className="mt-9 flex flex-1 flex-col gap-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-[16px] leading-snug">
                    <svg viewBox="0 0 16 16" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[#E8341A]" aria-hidden>
                      <path d="M3 8.5l3 3 7-7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className={`mt-10 inline-flex min-h-14 items-center justify-center rounded-[16px] px-6 text-lg font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  plan.primary
                    ? 'bg-[#E8341A] text-white hover:bg-[#C92B14] focus-visible:ring-white focus-visible:ring-offset-[#15120F]'
                    : 'bg-white text-[#15120F] hover:bg-[#15120F] hover:text-white focus-visible:ring-[#15120F] focus-visible:ring-offset-[#F1F0EC]'
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
