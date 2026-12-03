'use client';

import { useState } from 'react';
import { PHOTOS, photo } from './photos';
import { Reveal } from './reveal';
import { NameForm } from './name-form';

export default function LandingCTA() {
  const [name, setName] = useState('');

  return (
    <section className="px-2 pb-2">
      <div className="relative min-h-[88svh] overflow-hidden rounded-[20px] bg-[#2A211B]">
        <img
          src={photo(PHOTOS.bakeryInterior, 1800)}
          srcSet={`${photo(PHOTOS.bakeryInterior, 900)} 900w, ${photo(PHOTOS.bakeryInterior, 1800)} 1800w, ${photo(PHOTOS.bakeryInterior, 2600)} 2600w`}
          sizes="100vw"
          alt=""
          loading="lazy"
          className="ln-cta-zoom absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgb(21 18 15 / 0.86) 0%, rgb(21 18 15 / 0.6) 40%, rgb(21 18 15 / 0.08) 75%), linear-gradient(0deg, rgb(21 18 15 / 0.6) 0%, rgb(21 18 15 / 0) 40%)',
          }}
          aria-hidden
        />
        <Reveal className="relative mx-auto flex min-h-[88svh] max-w-[1440px] flex-col justify-end px-5 pb-12 pt-24 sm:px-8 lg:px-12 lg:pb-20">
          <h2
            className="rv-text max-w-[11ch] text-balance font-extrabold leading-[0.92] tracking-[-0.04em] text-white"
            style={{ fontSize: 'clamp(48px, 7vw, 96px)' }}
          >
            Tu próximo cliente fiel entra mañana.
          </h2>
          <p className="rv-text mt-6 max-w-[34ch] text-lg leading-snug text-white/85 sm:text-[22px]">
            Crea tu tarjeta hoy y ten el QR en el mostrador antes de abrir.
          </p>
          <div className="rv-text mt-9">
            <NameForm value={name} onChange={setName} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
