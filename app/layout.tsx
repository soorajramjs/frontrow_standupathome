import type {Metadata, Viewport} from 'next';
import './globals.css';
import {Providers} from './providers';
import {APP_NAME, APP_TAGLINE} from '@/lib/config';

export const metadata: Metadata = {
  title: `${APP_NAME} · by Sooraj Ram`,
  authors: [{ name: 'Sooraj Ram', url: 'https://github.com/soorajramjs' }],
  description: `${APP_TAGLINE} Random jokes and private crowdwork with five comedy personas. By Sooraj Ram.`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Tells search engines who made this and which profiles are the same person.
const MADE_BY = {"@context": "https://schema.org", "@type": "WebApplication", "name": "Front Row", "author": {"@type": "Person", "name": "Sooraj Ram", "url": "https://github.com/soorajramjs", "sameAs": ["https://github.com/soorajramjs", "https://www.linkedin.com/in/sooraj-ram-4a206a162", "https://medium.com/@nytt_liv"]}};

export default function RootLayout({children}: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Sticker theme fonts: Bowlby One SC (headings) and Sofia Sans (body) */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bowlby+One+SC&family=Sofia+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(MADE_BY) }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
