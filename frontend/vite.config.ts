import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Amdavad Heritage Trails — PWA configuration.
// The service worker precaches the app shell and runtime-caches API + media so
// downloaded trails keep working in airplane mode.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Amdavad Heritage Trails — અમદાવાદ હેરિટેજ ટ્રેલ્સ",
        short_name: "Heritage Trails",
        description:
          "Bilingual, offline-first self-guided heritage walking trails of Ahmedabad. " +
          "બિલિંગ્વલ, ઓફલાઇન-ફર્સ્ટ સ્વ-માર્ગદર્શિત ઐતિહાસિક વોક ટ્રેલ્સ.",
        theme_color: "#8B5E3C",
        background_color: "#F5EFE0",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        lang: "en",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
          { src: "icons/apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
        ],
      },
      workbox: {
        // Precache the built app shell.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Runtime caching strategies.
        runtimeCaching: [
          {
            // Landmark/trail photographs and narration audio: cache-first so
            // downloaded trails work offline. Versioned URLs make this safe.
            urlPattern: /\/media\/.*\.(webp|jpg|jpeg|png|wav|mp3|m4a|ogg|webm)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "aheritage-assets",
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Public API reads: network-first with cache fallback (offline browsing).
            urlPattern: /\/api\/(landmarks|trails|search).*$/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "aheritage-api",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 4,
            },
          },
        ],
        // Do not precache large media; those are fetched on demand / download.
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/media\//, /^\/admin\/api\//],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    proxy: {
      // Proxy API + media to the Django backend during development.
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/media": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    host: true,
    proxy: {
      // The built PWA (vite preview) also proxies to Django so the service
      // worker can cache API + media for offline use.
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/media": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
  build: {
    target: "es2020",
    sourcemap: false,
  },
});