import { Bricolage_Grotesque } from 'next/font/google';

// Tipografía propia de la landing pública (el panel conserva la suya).
export const landingFont = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-landing',
  display: 'swap',
});
