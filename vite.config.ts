import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync, existsSync } from 'node:fs';

// Le manifeste prend son nom et sa description dans les textes du jeu (05), comme le reste.
const fr = existsSync('src/i18n/locales/fr.json')
  ? (JSON.parse(readFileSync('src/i18n/locales/fr.json', 'utf8')) as Record<string, string>)
  : {};

export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: false },
  plugins: [
    VitePWA({
      // Enregistrement à la main dans main.ts : pas de service worker sous Tauri ni en file://.
      injectRegister: false,
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        name: fr['nom.jeu'] ?? 'HÉLIOS',
        short_name: fr['nom.jeu'] ?? 'HÉLIOS',
        description: fr['nom.jeu.soustitre'] ?? '',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#e8e2d4',
        theme_color: '#e8e2d4',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
