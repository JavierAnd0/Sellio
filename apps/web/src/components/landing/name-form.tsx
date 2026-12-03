'use client';

import { useId } from 'react';

interface NameFormProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function registerHref(name: string) {
  const n = name.trim();
  return n ? `/register?negocio=${encodeURIComponent(n)}` : '/register';
}

/** Nombre del negocio + "Crear mi tarjeta gratis". Lleva el nombre al registro. */
export function NameForm({ value, onChange, className = '' }: NameFormProps) {
  const inputId = useId();
  const href = registerHref(value);

  return (
    <form
      action={href}
      onSubmit={(e) => {
        e.preventDefault();
        window.location.href = href;
      }}
      className={`flex w-full max-w-[580px] flex-col gap-2.5 sm:flex-row ${className}`}
    >
      <label htmlFor={inputId} className="sr-only">
        Nombre de tu negocio
      </label>
      <input
        id={inputId}
        value={value}
        maxLength={22}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Nombre de tu negocio"
        autoComplete="organization"
        className="h-[60px] w-full min-w-0 rounded-[18px] bg-white px-5 text-lg font-medium text-[#15120F] caret-[#E8341A] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)] placeholder:text-[#6F6963] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8341A] sm:flex-1"
      />
      <button
        type="submit"
        className="h-[60px] shrink-0 rounded-[18px] bg-[#E8341A] px-7 text-lg font-bold text-white shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)] transition-[background-color,transform] duration-150 hover:bg-[#C92B14] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#15120F]"
      >
        Crear mi tarjeta gratis
      </button>
    </form>
  );
}
