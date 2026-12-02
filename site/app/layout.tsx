import { Suspense } from 'react';
import type { Metadata } from 'next';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import './style.css';
import './design.css';
import AppFrame from '../components/app/frame';
import { themeScript, motionScript } from '../lib/browser-preferences';
import '@fontsource/inter/600.css';
export const metadata: Metadata = {
  metadataBase: new URL('https://www.supanauts.com'),
  title: 'Supanauts — An unofficial Supabase community',
  description:
    'Supanauts: an unofficial Supabase community. Meet other builders, share your projects and learn together.',
  openGraph: {
    type: 'website',
    siteName: 'Supanauts',
    images: [{
      url: '/share/supanauts.png',
      width: 1200,
      height: 630,
      type: 'image/png',
      alt: 'Supanauts — Build with Supabase. An unofficial Supabase community.',
    }],
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + motionScript }} />
      </head>
      <body>
        <Suspense fallback={<p role="status">Loading Supanauts…</p>}>
          <AppFrame>{children}</AppFrame>
        </Suspense>
      </body>
    </html>
  );
}
