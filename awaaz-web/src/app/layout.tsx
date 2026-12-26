import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Awaaz Business | آواز بزنس',
  description: 'Voice-first multi-tenant business assistant for Pakistani small businesses',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ur">
      <body className="min-h-screen bg-[#f2f5f3] text-[#111b21] antialiased">{children}</body>
    </html>
  );
}
