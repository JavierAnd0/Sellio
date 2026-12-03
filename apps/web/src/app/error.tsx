'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: '#0D0B09',
        color: '#F5F0EB',
        fontFamily: 'Space Grotesk, sans-serif',
        padding: '32px 20px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          background: '#E8341A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Syne, sans-serif',
          fontWeight: 800,
          fontSize: 22,
          color: '#fff',
          marginBottom: 28,
        }}
      >
        S
      </div>
      <h1
        style={{
          fontFamily: 'Syne, sans-serif',
          fontWeight: 800,
          fontSize: 28,
          marginBottom: 12,
          letterSpacing: '-0.02em',
        }}
      >
        Esta página no cargó
      </h1>
      <p style={{ fontSize: 15, color: '#88827D', maxWidth: 320, lineHeight: 1.6, marginBottom: 36 }}>
        Puede ser la conexión o un error nuestro. Lo que ya guardaste está a salvo. Reintenta o vuelve al inicio.
      </p>
      {error.digest && (
        <p style={{ fontSize: 12, color: '#88827D', marginTop: -24, marginBottom: 32 }}>
          Si sigue pasando, comparte este código con soporte: <span style={{ fontFamily: 'monospace', color: '#F5F0EB' }}>{error.digest}</span>
        </p>
      )}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          type="button"
          onClick={reset}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: '#E8341A',
            color: '#fff',
            borderRadius: 10,
            padding: '12px 24px',
            fontFamily: 'Syne, sans-serif',
            fontWeight: 800,
            fontSize: 14,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Reintentar
        </button>
        <Link
          href="/app/dashboard"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(245,240,235,0.08)',
            color: '#F5F0EB',
            borderRadius: 10,
            padding: '12px 24px',
            fontFamily: 'Syne, sans-serif',
            fontWeight: 800,
            fontSize: 14,
            textDecoration: 'none',
          }}
        >
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
