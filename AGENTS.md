# Conquesta Catalunya (ConquestCat): guía para asistentes de IA

Juego web en TypeScript + Vite (PWA) sobre un mapa SVG de Cataluña. Los imperios se conquistan a dados. La interfaz está en catalán (y parte del Modo Libre, en castellano). Los comentarios del código, en castellano y catalán.

## Antes de tocar nada
1. Lee el archivo que vas a cambiar; no supongas su contenido.
2. Si la petición es ambigua, pregunta.
3. Al terminar: `npx tsc --noEmit` y `npx vitest run src` (reglas, con Vitest), las pruebas de `tests/*.test.mjs` (usan `node:test`, no Vitest) y `npm run build`, y prueba a mano (lista al final).

## Archivos
| Archivo | Responsabilidad |
|---|---|
| `main.ts` | Orquestación: mapa, resaltados, batalla, conquista doble, massacre, guardado, menú |
| `camera.ts` | Encuadre, animación, arrastre, pinza y rueda (se conecta con `initCamera`) |
| `rules.ts` | Reglas puras: massacre, vecino más débil (pruebas en `rules.test.ts`) |
| `doble.ts` | Conquista doble (se conecta con `initDoble`) |
| `perf.ts` | Aviso de tirones en consola (solo desarrollo) |
| `store.ts` | Estado compartido: `G` (partida, se reasigna solo con `setGame`), `SIM`, `newGame` |
| `types.ts` | `Muni`, `Data`, `Empire`, `Game` |
| `geo.ts` | Fronteras (`computeArcs`), comarcas (`makeComarques`, `calcInscribed`) |
| `ranking.ts` | Clasificación cada 3 batallas y rótulo inicial |
| `effects.ts` | Destello de frontera y temblor |
| `tiktok.ts` | Modo TikTok, márgenes, guía, panel de ajustes, `DEV_TOOLS` |
| `data.ts` | Carga de `municipis.json` |
| `dom.ts` / `colors.ts` / `confetti.ts` | Utilidades, paleta, confeti |
| `dice.ts` | Animación de dados |

Otros módulos importados, **no revisados al escribir esta guía**: `../fusion` (animación de fusión), `libre`, `libreMode`, `sound`, `sound-extra`, `emblem`, `escudos-disponibles`, `timing`, `multiplier`, `dice-logic`, `state`, `save`.

## Pantalla
- `#frame` es el lienzo (9:16 en TikTok y lo único que se graba). `#ctl` (botones) queda fuera en TikTok y superpuesto en público.
- Mitad superior: `#map` y `#hd`. Mitad inferior: `#pn` (tarjetas y popups).
- **`screen.css` es el único que posiciona mapa, HUD, panel y tarjetas.** No añadas reglas de posición en otros CSS, ni capas «ajustes vN», ni `!important` (salvo movimiento reducido).
- Los dos modos comparten estructura; solo cambian `--ml --mr --mt --mb`. En TikTok salen de `--tt-*` (por defecto: arriba 7, abajo 12, izquierda 4, derecha 15, en %). La asimetría es intencionada.
- El VS se sitúa con `--role`, `--gap` y `--name`, las mismas variables que dimensionan las filas. Si cambias una fila, usa esas variables. El nombre va en una línea con «…».
- `style.css`, `sim-ui.css` y `public-ui.css`: aspecto de menú, mapa, popups, clasificación y controles.

## Flujo de una batalla (simulación)
`loop()` → `spin()` atacante → `spin()` defensor → `battle()` → `resolveBattle` → `runFusion()` → massacre (si gana por más del doble) → `runDoble()` (moneda) → `afterBattle()` → clasificación cada 3 rondas o `fin()`.

## Reglas que no se deben romper
- **Cancelación:** `SIM.tok` identifica la sesión. Tras cada `await`, `setTimeout` o frame, comprueba `tok !== SIM.tok` y sal.
- **Reproducibilidad:** lo que decide el resultado usa `simRng` (semilla); lo decorativo usa `Math.random`. No cambies el orden de las llamadas a `simRng`.
- `M`, `N`, `P` y `arcs` cambian entre municipios y comarcas (`useUnits`).
- Se conquista siempre el imperio entero (`absorb`).
- Las claves de guardado (`cc_sim_state`, `cc_simc_state`, `cc_libre_state`, `cc_tt`) y el formato JSON de exportación deben seguir siendo compatibles.
- `path{}` en `style.css` pisa atributos SVG: en trazos nuevos usa `element.style`.
- `prefers-reduced-motion` se respeta en cada animación nueva.
- El Modo Libre está en desarrollo y comparte tarjetas y batalla: pruébalo tras cambiar cualquiera de las dos.

## Dónde modificar
| Quiero cambiar | Ir a |
|---|---|
| Tamaños o posición en pantalla | `screen.css` |
| Márgenes TikTok por defecto | `TT_DEF` en `tiktok.ts` (un valor guardado en `cc_tt` tiene prioridad) |
| Contenido de las tarjetas | `vsCards()` en `main.ts` |
| Ruleta de nombres | `slot()`, `spin()` |
| Encuadre del mapa | `zone()`, `fullView()`, `frame()` en `camera.ts` |
| Probabilidad de la moneda (80 %) | `planDouble()` en `rules.ts` |
| Condición de massacre | `isMassacre()` en `rules.ts` |
| Multiplicadores y dados | `multiplier.ts`, `dice-logic.ts` |

## Pendiente
Sacar de `main.ts` los resaltados, la batalla, la conquista doble y el guardado. Conviene hacerlo de uno en uno, compilando y probando entre cada uno.

## Prueba manual
Simulación de municipios y de comarcas (varias batallas, conquista doble, clasificación), continuar partida, repetir sorteo y batalla, exportar e importar, Modo Libre, y modo TikTok con la guía activada.
