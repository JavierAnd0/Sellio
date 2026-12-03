'use client';

import { CircleHelp } from 'lucide-react';

export function HelpTourButton() {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('start-sellio-tour'));
        }
      }}
            className="inline-flex h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border/15 text-sm font-semibold text-fg transition-colors hover:border-border/30 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-bg px-3 sm:px-4 md:h-10"
    >
      <CircleHelp size={16} aria-hidden />
      Ayuda
    </button>
  );
}
