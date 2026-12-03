import LandingNav from '@/components/landing/nav';
import LandingHero from '@/components/landing/hero';
import LandingVisit from '@/components/landing/visit';
import LandingPricing from '@/components/landing/pricing';
import LandingCTA from '@/components/landing/cta';
import LandingFooter from '@/components/landing/footer';
import type { Metadata } from 'next';
import { landingFont } from '@/components/landing/fonts';
import { SmoothScroll } from '@/components/landing/smooth-scroll';

export const metadata: Metadata = {
  title: 'Sellio — Tarjetas de sellos en el Wallet de tus clientes',
  description:
    'Crea la tarjeta de sellos de tu negocio y tus clientes la guardan en Apple Wallet o Google Wallet. Sin apps y gratis para empezar.',
  openGraph: {
    title: 'Sellio — Tarjetas de sellos en el Wallet de tus clientes',
    description:
      'Tu tarjeta de sellos, con tu marca, en el Wallet de tus clientes.',
  },
};

export default function HomePage() {
  return (
    <main className={`landing ${landingFont.variable} bg-white text-[#15120F]`} style={{ fontFamily: 'var(--font-landing), ui-sans-serif, system-ui, sans-serif' }}>
      <SmoothScroll />
      <LandingNav />
      <LandingHero />
      <LandingVisit />
      <LandingPricing />
      <LandingCTA />
      <LandingFooter />
    </main>
  );
}
