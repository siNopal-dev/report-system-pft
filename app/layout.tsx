import type { Metadata, Viewport } from 'next';
import './globals.css';
import PwaClient from '../components/pwa-client';

function siteUrl() {
  try {
    return new URL(process.env.APP_ORIGIN || 'http://localhost:3000');
  } catch {
    return new URL('http://localhost:3000');
  }
}

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: 'Report System',
    template: '%s · Report System',
  },
  description: 'Laporan finishing, resep FA, dan printing.',
  applicationName: 'Report System',
  appleWebApp: {
    capable: true,
    title: 'Report System',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    // Safari iOS masih memakai atribut apple-* untuk mode standalone.
    'apple-mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#162e6e',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        {children}
        <PwaClient />
      </body>
    </html>
  );
}
