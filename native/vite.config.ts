// Build für die native iOS-Hülle: Basis `/`, kein Service Worker, dazu rest.wav (Pausen-Mitteilung und Pausenton) und success.wav (Erfolgston).
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { beepWav, successWav } from '../src/lockScreen.ts';

const restWav: Plugin = {
  name: 'rest-wav',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'rest.wav', source: beepWav() });
    this.emitFile({ type: 'asset', fileName: 'success.wav', source: successWav() });
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  base: '/',
  build: { outDir: fileURLToPath(new URL('www', import.meta.url)), emptyOutDir: true },
  plugins: [react(), VitePWA({ disable: true }), restWav],
  define: { __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
});
