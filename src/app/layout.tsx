import type { Metadata } from 'next';
import { loadGigInfo } from '@/lib/gig-data';
import './globals.css';

export function generateMetadata(): Metadata {
  const gig = loadGigInfo();
  const band = gig.band || 'BAND';
  const title = gig.title || 'Master Document';
  return {
    title: `${band} — ${title}`,
    description: gig.subtitle || 'Gig Master Document',
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
