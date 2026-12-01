import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.faithfood.staff',
  appName: 'Faith Food Staff',
  webDir: 'public',
  server: {
    url: 'https://faithfood.shayaanshaikh7777.workers.dev/staff',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      'faithfood.shayaanshaikh7777.workers.dev',
      '*.supabase.co',
      'maps.google.com',
      'www.google.com',
    ],
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#160222',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#160222',
      overlaysWebView: false,
    },
  },
};

export default config;
