import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // ID legado mantido para permitir atualizações da aplicação já instalada.
  appId: 'uk.publyx.app',
  appName: 'TikTok CashPay',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#ffffff',
  },
};

export default config;
