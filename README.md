# Conquesta Catalunya

Juego de conquista con dados sobre los 947 municipios de Cataluña (inspirado en worldconquest.es).
HTML + CSS + TypeScript con Vite. Sin backend ni cookies: el estado se guarda en el navegador.

## Desarrollo

```bash
npm install
npm run dev        # servidor local con recarga
npm run typecheck  # comprobar tipos
npm test           # pruebas de reglas y persistencia (node:test + vitest)
npm run build      # genera dist/ listo para subir
```

Comprobaciones útiles:

```bash
npm run lint:encoding          # UTF-8 limpio y sin mojibake
npm run check:assets:strict    # manifiestos, datos, escudos y formatos
npm run icons                  # regenera los iconos de la PWA desde public/icons/icon.png
```

`public/icons/icon.png` es la maestra de los iconos. Si lo cambias, ejecuta `npm run icons`
para regenerar `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` y
`apple-touch-icon.png`.

## Estructura

- `index.html`: menú, instrucciones y metaetiquetas
- `src/main.ts`: orquestación de la simulación
- `src/style.css`, `src/screen.css`, `src/public-ui.css`, `src/sim-ui.css`: presentación
- `public/municipis.json`: datos de municipios (trazados, vecinos, población estimada)
- `public/provincias.json`: datos de provincias (modo en desarrollo/pendiente)

## Publicar

Sube la carpeta `dist/` a Cloudflare Pages, Netlify o GitHub Pages, con HTTPS.

- Build: `npm run build`; salida: `dist/`; Node 24 en CI.
- No definas `VITE_DEV_TOOLS` en el build de producción: activa herramientas y modos de desarrollo.
- `public/_headers` aplica a Netlify/Cloudflare Pages; GitHub Pages lo ignora, así que
  configura ahí la caché si la necesitas.
- El modo público es la simulación de municipios. Comarques y provincias están bloqueadas
  para desarrollo (`data-dev`) y marcadas como pendientes.
- El PWA usa `base: "./"` y rutas base-aware; funciona en raíz o subcarpeta, pero valida
  `start_url`/`scope` y la instalación en el host elegido.

## Datos y licencias

- Fronteras y municipios: ICGC, vía el repositorio `ArnauInes/geometries_cat_bcn_2024`.
- Poblaciones: estimaciones a partir de secciones censales (datos ICGC).
- El juego es de ficción y no está afiliado a ninguna organización.
- Las licencias de los datos corresponden a los orígenes; revísalas antes de reutilizarlos.

No hay backend ni cookies. El estado de la partida se guarda en `localStorage` del navegador;
puedes exportar/importarlo como JSON o borrarlo desde la configuración del navegador.