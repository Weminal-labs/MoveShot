import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      // Required by @initia/initia.js — provides Buffer, process, crypto in browser
      include: ['buffer', 'process', 'stream', 'crypto', 'util'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@arena/sim': resolve(__dirname, '../../packages/sim/src/index.ts'),
    },
  },
  server: {
    port: 3000,
  },
});
