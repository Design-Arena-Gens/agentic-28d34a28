import './globals.css';
import type { ReactNode } from 'react';

const fontClassName = 'font-sans';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={`${fontClassName}`}>{children}</body>
    </html>
  );
}
