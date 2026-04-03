import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@arena/sim': resolve(__dirname, '../../packages/sim/src/index.ts'),
    },
  },
  server: {
    port: 3000,
  },
});
