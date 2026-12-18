import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const htmlToApp = process.env.VITE_APP_TARGET === 'htmltoapp';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), ...(htmlToApp ? [viteSingleFile()] : [])],
  build: htmlToApp
    ? { assetsInlineLimit: 100_000_000, cssCodeSplit: false }
    : {
        rollupOptions: {
          output: {
            manualChunks: {
              'react-vendor': ['react', 'react-dom', 'react-router-dom'],
              'supabase-vendor': ['@supabase/supabase-js'],
            },
          },
        },
      },
  server: { host: '0.0.0.0', port: 12000, allowedHosts: ['.prod-runtime.all-hands.dev'] },
  preview: { host: '0.0.0.0', port: 12000, allowedHosts: ['.prod-runtime.all-hands.dev'] },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/component/**/*.test.tsx'],
  },
});
