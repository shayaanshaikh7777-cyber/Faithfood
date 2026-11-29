import type { Metadata, Viewport } from 'next';
import {
  Cairo,
  Inter,
  Noto_Nastaliq_Urdu,
  Noto_Sans_Devanagari,
  Playfair_Display,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import './globals.css';
import { FaithFoodProvider } from '@/context/FaithFoodContext';
import { Navbar } from '@/components/Navbar';
import { EmergencyAlarmOverlay } from '@/components/EmergencyAlarmOverlay';
import { ServiceWorkerRegistrar } from '@/components/ServiceWorkerRegistrar';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  weight: ['600', '700', '800'],
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const notoUrdu = Noto_Nastaliq_Urdu({
  subsets: ['arabic'],
  variable: '--font-urdu',
  weight: ['400', '700'],
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-devanagari',
  weight: ['400', '600', '700'],
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  variable: '--font-cairo',
  weight: ['400', '600', '700'],
});

export const metadata: Metadata = {
  title: 'Faith Food Industries | Hajj 2026 Catering Operations — Makkah & Madinah',
  description:
    'The Taste of India on the Land of Saudi Arabia — Hajj Catering Operations across 30 Azizia Buildings in Makkah & Madinah.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#3B0A54',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${playfair.variable} ${inter.variable} ${notoUrdu.variable} ${notoDevanagari.variable} ${cairo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF8F5] text-[#160222]">
        <FaithFoodProvider>
          <ServiceWorkerRegistrar />
          <Navbar />
          <EmergencyAlarmOverlay />
          <main className="flex-1">{children}</main>
        </FaithFoodProvider>
      </body>
    </html>
  );
}
