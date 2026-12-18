import type { Metadata } from 'next';
import Script from 'next/script';
import { Fraunces, Space_Grotesk } from 'next/font/google';
import Providers from '@/components/Providers';
import Header from '@/components/Header';
import { BASENAME } from '@/lib/baseapp';
import './globals.css';

const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-display' });
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'The Digital Barter-Hut — a free swapping service',
  description:
    'A community marketplace for trading skills, services, and creative work. Barter, pay a small USDC fee, or co-create with AI. Built on Base with passkey Smart Wallets.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${grotesk.variable}`}>
      <body>
        <Providers>
          <Header />
          <main className="page">{children}</main>
          <footer className="site-footer">
            <p>
              🍄 The Digital Barter-Hut — trade skills, services, and creative work. Built on Base
              {BASENAME ? <> by <strong>{BASENAME}</strong></> : ''}. You sign everything in your own wallet; the Hut never holds your keys.
            </p>
            <p className="footer-note">Part of the Ripley &amp; Ripley Research constellation · quantumaffinitygravity.com</p>
          </footer>
        </Providers>
      <Script src="https://quantumaffinitygravity.com/shared/qag-header.js" data-site="Barter-Hut" strategy="afterInteractive" />
      </body>
    </html>
  );
}
