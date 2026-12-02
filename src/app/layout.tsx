import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { BASE_PATH } from '../lib/base';

export const metadata: Metadata = {
  title: 'زرین – ماشین حساب طلا',
  description: 'ماشین حساب قیمت خرید طلا',
  applicationName: 'زرین',
  appleWebApp: { capable: true, title: 'زرین', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#1d4ed8',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Font URL depends on the (optional) base path, so the @font-face is emitted here instead of in CSS.
const fontFace = `@font-face{font-family:"Vazir";src:url("${BASE_PATH}/fonts/Vazir-Bold.ttf") format("truetype");font-weight:100 900;font-style:normal;font-display:swap}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="manifest" href={`${BASE_PATH}/manifest.webmanifest`} />
        <link rel="icon" type="image/png" sizes="32x32" href={`${BASE_PATH}/icons/favicon-32.png`} />
        <link rel="apple-touch-icon" href={`${BASE_PATH}/icons/apple-touch-icon.png`} />
        <link rel="preload" as="font" type="font/ttf" href={`${BASE_PATH}/fonts/Vazir-Bold.ttf`} crossOrigin="anonymous" />
        <style dangerouslySetInnerHTML={{ __html: fontFace }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
