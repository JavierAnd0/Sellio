import { WalletPass } from '@/components/wallet/wallet-pass';

export function CardPreview() {
  return (
    <div className="w-[340px] text-center">
      <WalletPass name="Tu negocio" stamps={6} reward="Un tinto gratis" holder="Laura M." scale={15} />
      <p className="mx-auto mt-6 max-w-[300px] text-sm leading-relaxed text-muted">
        Así ven tus clientes tu tarjeta en Apple Wallet o Google Wallet.
      </p>
    </div>
  );
}
