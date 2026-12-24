import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

const escudosCacheVersion = (() => { try { return readFileSync(new URL("./scripts/escudos-cache-version.txt", import.meta.url), "utf8").trim(); } catch { return "2"; } })();

export default defineConfig({
  base: "./",
  server: { host: true },
  build: { target: "esnext" },
  plugins: [
    VitePWA({
      // Sin UI de avisos: la nueva versión se aplica al recargar (autoUpdate),
      // así la estética actual no cambia ni aparece ningún prompt nuevo.
      registerType: "autoUpdate",
      manifest: {
        name: "Conquesta Catalunya",
        short_name: "Conquesta",
        description:
          "Conquereix els 947 municipis de Catalunya a cop de dau. Simulació i mode libre.",
        lang: "ca",
        id: ".",
        start_url: ".",
        scope: ".",
        display: "standalone",
        orientation: "any",
        // Mismos valores que --bg/--pn en src/style.css: el splash de
        // instalación y la barra del sistema heredan la paleta actual.
        background_color: "#070b14",
        theme_color: "#070b14",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Shell de la app (HTML/JS/CSS + iconos). Los escudos (WebP, 947 municipios
        // + comarcas) y municipis.json quedan FUERA del precache: van por runtime
        // caching y la primera visita no los descarga todos.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        globIgnores: ["**/escudos/**", "**/escudos_comarcas/**", "**/municipis.json", "**/banderas/**", "**/icons/sec_bat_esp.png", "**/icons/ult_bat_esp.png", "**/icons/vs_icon_esp.png", "**/icons/icon.png", "**/*.map"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Banderas de España: como los escudos, fuera del precache.
            urlPattern: /\/banderas\/.*\.(?:webp|png|svg)$/,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "banderas", expiration: { maxEntries: 60 } },
          },
          {
            // Datos del mapa: sirve al instante desde caché y refresca en
            // segundo plano (offline tras la primera visita).
            urlPattern: /(?:municipis|provincias)\.json$/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "municipis",
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // Escudos (municipios y comarcas, WebP): inmutables -> CacheFirst agresivo.
            // El nombre incluye scripts/escudos-cache-version.txt; optimize-shields.mjs lo incrementa.
            urlPattern: /\/escudos(?:_comarcas)?\/.*\.webp$/,
            handler: "CacheFirst",
            options: {
              cacheName: `escudos-v${escudosCacheVersion}`,
              expiration: {
                maxEntries: 1200,   // 947 municipios + comarcas
                maxAgeSeconds: 60 * 60 * 24 * 365,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
});