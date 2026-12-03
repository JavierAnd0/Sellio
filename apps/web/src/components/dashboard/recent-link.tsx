'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';

import { TILL_SEARCH_EVENT, type TillSearchDetail } from '@/components/dashboard/till-panel';

/**
 * Movimiento del inicio: si la caja está en la misma pantalla, la llena con ese
 * cliente en vez de salir a Clientes. Sin la caja (o con Cmd/Ctrl), es un enlace normal.
 */
export function RecentLink({ till, ...props }: ComponentProps<typeof Link> & { till: TillSearchDetail | null }) {
  return (
    <Link
      {...props}
      onClick={(e) => {
        if (!till || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (!document.getElementById('till-heading')) return;
        e.preventDefault();
        window.dispatchEvent(new CustomEvent<TillSearchDetail>(TILL_SEARCH_EVENT, { detail: till }));
      }}
    />
  );
}
