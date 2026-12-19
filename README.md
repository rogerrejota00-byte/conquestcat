# Conquesta Catalunya

Juego de conquista con dados sobre los 947 municipios de Cataluña (inspirado en worldconquest.es).
HTML + CSS + TypeScript con Vite. Sin backend, sin cookies: todo se guarda en el navegador.

## Desarrollo

```bash
npm install
npm run dev        # servidor local con recarga
npm run typecheck  # comprobar tipos
npm run build      # genera dist/ listo para subir
```

## Estructura

- `index.html`: página y metaetiquetas
- `src/main.ts`: lógica del juego (simulació)
- `src/style.css`: estilos
- `public/municipis.json`: datos de municipios (trazados, vecinos, población estimada)

## Publicar

Sube la carpeta `dist/` a Cloudflare Pages, Netlify o GitHub Pages.

## Datos

Límites municipales: ICGC, vía el repositorio `ArnauInes/geometries_cat_bcn_2024`.
La población es una estimación a partir de secciones censales. Revisa las licencias antes de publicar.
