import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

import { contractsPlugin } from './build/contractsPlugin';

const page = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  plugins: [contractsPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Keep every script external so the Content-Security-Policy can forbid inline scripts.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        main: page('./index.html'),
        learn: page('./learn.html'),
        verify: page('./verify.html'),
        diy: page('./diy.html'),
        embed: page('./embed.html')
      }
    }
  },
  test: {
    include: ['tests/**/*.test.ts']
  }
});
