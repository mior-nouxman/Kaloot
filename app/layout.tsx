import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kaloot — AI Live Quiz (500 Players)',
  description: 'Upload slides, auto-generate questions, and host up to 500 players live.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-white antialiased min-h-screen">{children}</body>
    </html>
  );
}
