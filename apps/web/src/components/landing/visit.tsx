import type React from 'react';
import { PHOTOS, photo } from './photos';
import { Reveal } from './reveal';

interface Step {
  title: string;
  body: string;
  src: string;
  alt: string;
}

const STEPS: Step[] = [
  {
    title: 'Pegas el QR.',
    body: 'Imprimes el póster desde tu panel y lo pones donde se paga.',
    src: PHOTOS.bakeryWindow,
    alt: 'Vitrina de una panadería con pan en canastos',
  },
  {
    title: 'Suman sellos.',
    body: 'Escanean una vez, la guardan en su Wallet y tu cajero suma sellos en segundos.',
    src: PHOTOS.baristaPour,
    alt: 'Una barista sirve café de una jarra de vidrio',
  },
  {
    title: 'Vuelven.',
    body: 'Al completar la tarjeta, el premio queda listo para canjear.',
    src: PHOTOS.counterMan,
    alt: 'Un hombre detrás del mostrador de un café',
  },
];

export default function LandingVisit() {
  return (
    <section id="visita" className="scroll-mt-16 bg-white pb-6 pt-24 lg:pb-8 lg:pt-36">
      <Reveal className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-14">
        <h2
          className="rv-text max-w-[14ch] text-balance font-extrabold leading-[0.92] tracking-[-0.038em] text-[#15120F]"
          style={{ fontSize: 'clamp(44px, 6.4vw, 96px)' }}
        >
          Así se ve en tu negocio.
        </h2>
      </Reveal>

      <Reveal
        as="ol"
        className="mt-12 flex snap-x snap-mandatory gap-2 overflow-x-auto px-2 pb-2 [scrollbar-width:none] lg:mt-16 lg:grid lg:grid-cols-3 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden"
      >
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            style={{ '--i': i } as React.CSSProperties}
            className="rv-item relative aspect-[4/5.4] w-[84vw] max-w-[460px] shrink-0 snap-center overflow-hidden rounded-[20px] bg-[#2A211B] sm:w-[60vw] lg:aspect-[4/5.6] lg:w-auto lg:max-w-none"
          >
            <img
              src={photo(step.src, 1100)}
              srcSet={`${photo(step.src, 700)} 700w, ${photo(step.src, 1100)} 1100w, ${photo(step.src, 1500)} 1500w`}
              sizes="(min-width: 1024px) 33vw, 84vw"
              alt={step.alt}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: 'linear-gradient(0deg, rgb(21 18 15 / 0.9) 0%, rgb(21 18 15 / 0.55) 22%, rgb(21 18 15 / 0) 42%)' }}
            />
            <div className="absolute inset-x-0 bottom-0 p-6 lg:p-8">
              <h3 className="text-[clamp(34px,3.4vw,52px)] font-extrabold leading-[0.95] tracking-[-0.035em] text-white">
                {step.title}
              </h3>
              <p className="mt-3 max-w-[30ch] text-[17px] leading-snug text-white/85">{step.body}</p>
            </div>
          </li>
        ))}
      </Reveal>
    </section>
  );
}
