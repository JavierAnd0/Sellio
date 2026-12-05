'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { Alert, Input } from '@sellio/ui';
import { Loader2 } from 'lucide-react';

import { deleteAccountAction } from '@/actions/account/delete-account.action';

export function DeleteAccountForm({ orgName, isOwner }: { orgName: string; isOwner: boolean }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const matches = value.trim() === orgName.trim();

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!matches) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteAccountAction(value);
      // Si sale bien, la acción redirige y no vuelve aquí.
      if (result && !result.ok) setError(result.error);
    });
  };

  return (
    <div className="max-w-[560px] rounded-2xl border border-border/10 bg-surface p-5 sm:p-8">
      <h2 className="mb-1 font-display text-2xl font-extrabold tracking-tight text-fg">Eliminar cuenta</h2>

      {isOwner ? (
        <div className="mt-4 space-y-3 text-base leading-relaxed text-muted">
          <p>
            Se borra <strong className="text-fg">{orgName}</strong> completo: tarjetas, clientes, sellos y puntos, campañas
            y tu suscripción. Las tarjetas que tus clientes tienen en el Wallet dejan de actualizarse.
          </p>
          <p>Si tu equipo tiene más personas, también pierden el acceso. No se puede deshacer.</p>
          <p>Si pagas el plan con App Store, cancélalo en tu iPhone: borrar la cuenta no detiene ese cobro.</p>
        </div>
      ) : (
        <p className="mt-4 text-base leading-relaxed text-muted">
          Sales de <strong className="text-fg">{orgName}</strong> y se borra tu usuario. El negocio y sus clientes
          siguen igual para el resto del equipo. No se puede deshacer.
        </p>
      )}

      {error && (
        <Alert variant="error" className="mt-6">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="confirmName" className="text-base font-bold text-fg">
            Escribe <span className="select-all">{orgName}</span> para confirmar
          </label>
          <Input
            id="confirmName"
            name="confirmName"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="h-[46px] rounded-xl border-border/20 px-4"
          />
        </div>
        <button
          type="submit"
          disabled={!matches || isPending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-coral-deep text-base font-bold text-white transition-colors hover:bg-coral-deeper disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted"
        >
          {isPending && <Loader2 size={16} className="animate-spin" />}
          {isPending ? 'Borrando…' : 'Eliminar cuenta para siempre'}
        </button>
      </form>
    </div>
  );
}
