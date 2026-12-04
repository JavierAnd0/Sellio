import type { Metadata } from 'next';

import { PreviewClient } from './preview-client';

export const metadata: Metadata = {
  title: 'Vista previa de tarjeta',
  robots: { index: false, follow: false },
};

export default function CardPreviewEmbedPage() {
  return <PreviewClient />;
}
