import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  server: { host: '0.0.0.0', port: 12000, allowedHosts: ['.prod-runtime.all-hands.dev'] },
  preview: { host: '0.0.0.0', port: 12000, allowedHosts: ['.prod-runtime.all-hands.dev'] },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/component/**/*.test.tsx'],
  },
});
