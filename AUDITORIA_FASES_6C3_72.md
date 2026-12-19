# Auditoria Completa - Conquesta Catalunya (free mode modularizacion y animaciones)

**Repo:** `E:\conquestcat-good-1712`
**Package:** `conquesta-catalunya@0.1.0`
**Stack:** vanilla TypeScript + Vite 6.4.6, 947 municipios, sin git
**Node:** `v26.14.0`
**Dev deps:** `sharp`, `typescript`, `vite`, `vite-plugin-pwa` (no jsdom/Playwright/Puppeteer/`ws`)

---

## FASES ANTERIORES (animaciones de fusión v2)

### Fase 1 (implementada): motor de onda + absorción CSS
**Fecha:** 2026-12-11
**Doc:** `CHANGES_ANIM.md`

- Filtro `fusion-glow` en defs (una vez).
- `createFusionEffects`: halo + onda principal + onda secundaria + 32 sparks determinísticos.
- `animateFusionMunicipalities`: CSS `fusion-pop` (fusion-absorb) con delay por distancia, sin `scale(0)`.
- Velocidad global aplicada (`SIM.speed`).
- CSS variables para duraciones.

### Fase 2 (implementada): contorno exterior por arcos
**Fecha:** 2026-12-11
**Doc:** `CHANGES_ANIM.md`

- Los segmentos SVG se indexan por sus extremos para identificar fronteras compartidas.
- Cada imperio se dibuja como una ruta independiente con solo los arcos externos.
- Los arcos internos se excluyen al comparar propietarios.
- La capa de contorno se coloca encima de los escudos y debajo de los efectos.
- Durante el sorteo se añade una capa temporal que resalta el contorno completo del atacante y del defensor.
- El resaltado temporal se elimina al terminar la batalla.

### Archivos modificados (fases 1-2)
- `src/main.ts`
- `src/style.css`

### Rollback (fases 1-2)
Revertir `main.ts` y `style.css` a la versión anterior; eliminar `CHANGES_ANIM.md`.

---

### Cambio de máscara de escudo en fusión (territorio conquistado visible de inmediato)
**Fecha:** 2026-12-11
**Doc:** `CHANGES_MASK.md`

**Problema:** En `playFusion` (`fusion.ts`), la máscara temporal del escudo del ganador solo incluía `j.kept` más un círculo cuyo radio crecía desde el punto de contacto. Por eso los municipios conquistados (`j.gained`) solo aparecían en el escudo del ganador cuando el círculo alcanzaba su zona.

**Cambio:** `fusion.ts:250`: la máscara temporal ahora se construye con `uses(merged)` (`merged = [...j.kept, ...j.gained]`) en lugar de `uses(j.kept)`, manteniendo el círculo en crecimiento como antes.

**Archivo modificado:** `fusion.ts` (líneas 248–250)

**Rollback:** Revertir `fusion.ts` a la versión anterior: cambiar `mask.innerHTML = uses(merged) + ...` por `mask.innerHTML = uses(j.kept) + ...` y restaurar el comentario "territorio previo + círculo que crece".

---

### Documentación técnica: ANIM_FUSION.md
**Archivo:** `ANIM_FUSION.md`

Componentes:
1. `createFusionEffects`: onda expansiva (halo + 2 ondas + 32 sparks)
2. `animateFusionMunicipalities`: absorción CSS con delay por distancia
3. `refreshImp`/`removeImp`: imagen única del imperio (clip-path)
4. `frame`: zoom final al territorio completo

Filtro glow (una vez en `<defs>`): `feGaussianBlur stdDeviation="4"` + `feMerge`.

Bloque en `battle()` (post-combate, comentado en el archivo):
- `createFusionEffects(svg, lx, ly, rEnd, winnerColor, duration)`
- `animateFusionMunicipalities([...mv, ...old], dist, paint, i => P[i], speed)`
- `refreshImp(w); removeImp(lo);`
- `T(() => { frame([...G.S]); saveSimState(); ... }, 2000)`

CSS `.fusion-pop`: `transform-box: fill-box`, `transform-origin: center`, animación `fusion-absorb`, transición `fill` con delay. `@media (prefers-reduced-motion: reduce)` desactiva animación y transición.

---

## FASE 6C.3 - codigo implementado (previo, completado)

Ubicado en `src/main.ts`, ya implementado y verificado.

### `libreGuard()` - línea 355
```ts
export function libreGuard():boolean{return G.mode==="l"&&(G.libreOver??libre.isOver())}
```

### Protecciones terminales
| Función | Línea |
|---------|-------|
| `up` | 309 |
| `confirmarAtaqueLibre` | 1085 |
| `battleLibre` | 1110 |
| `loop` | 1130 |
| `fin` | 1310 |

### `startLibre` (~línea 1053)
- Inicializa `libreDef=null`
- `localStorage.removeItem(LIBRE_KEY)`

### `continueLibre` (~línea 1065)
- Inicializa `libreDef=null`

### Otros
- `saveLibreFromState` línea 1050
- `saveSimState` línea 1051 (delega a `libreRuntime.patchState` cuando `G.mode==="l"`, si no escribe `cc_sim_state`/`cc_simc_state`)
- `battleLibreResult` 1087
- `showLibreVictory` 1112
- `showLibreGameOver` 1111
- `absorb` 755
- `loop` 1130

### Archivos NO modificados durante auditorias
`libre.ts`, `libreSession.ts`, `libreMode.ts`, `save.ts`, `state.ts`, `index.html`, `dist/` (todas read-only)

### Tests higiene
- `/tmp/kilo/hygiene.mjs`: 10/10 OK (HYGIENE OK)
- `/tmp/kilo/hygiene-debug.mjs`: OK (DEBUG OK, `LIBRE_KEY` null tras `startLibre`)

---

## Formato de guardado libre
`cc_libre_state`: `seed, ep, c, round, S, ow, E, lives, playerId`
- `libreOver` NO se persiste
- Estados terminales siempre borran `LIBRE_KEY` via `setSession`/`patchState` con `options.terminal`

---

## Fase 6C.4 - Auditoría de snapshot (read-only)

### `Snap` interface - `main.ts:1223`
Campos: `E`, `ow`, `round`, `last`, `doblePos`, `dobleConquista`, `rank`, `col`, `a?`, `d?`

### `takeSnap` / `restoreSnap`
- Deep-copy de todas las estructuras mutables
- `restoreSnap` NO restaura: `G.lives`, `G.playerId`, `G.libreOver`, `libreDef`, `G.S`, RNG

### Herramientas de dev
- `rd-draw` / `rd-bat` solo disponibles en `vite dev` (`DEV_TOOLS`)
- Bloqueadas por `libreGuard()` cuando terminal

---

## Fase 6C.5 - Auditoría de contrato terminal (read-only)

- `libreOver` no persistido
- Estados terminales siempre borran `LIBRE_KEY` via `setSession`/`patchState` con `options.terminal`
- El jugador puede ser atacante o defensor en `loop()`
- Eliminación de imperio via `absorb()` → `G.E.delete(lo)`, clasificada correctamente como `lose`/`gameOver` cuando `loser===playerId`

---

## Fase 7.1 - Auditoría de export/import (read-only)

- Export/import solo para modos sim (`m`, `c`) via `exportSim`/`onImport`
- Modo libre excluido (no hay botones export/import en `index.html` sección libre)
- `#exp` llama `exportSim(UM)` donde `UM` es `"m"` o `"c"`
- Formato comparado documentado; **Alternativa A (status quo) recomendada**

---

## Fase 7.2 - Auditoría de arquitectura final (read-only)

- Responsabilidades de modulos claras
- Sin dependencias circulares
- `main.ts`: orquestación
- `libreMode.ts`: facade coherente
- Persistencia separada: `cc_libre_state` vs `cc_sim_state` vs `cc_simc_state`
- Cobertura de pruebas adecuada

---

## Archivos relevantes

| Archivo | Ruta | Contenido clave |
|---------|------|-----------------|
| main.ts | `src/main.ts` | Motor principal; `libreGuard` 355; protecciones 309/1085/1110/1130/1310; `startLibre` ~1053; `continueLibre` ~1065; `Snap`/`takeSnap`/`restoreSnap` 1223-1237; `exportSim` 974; `onImport` 1019 |
| libreMode.ts | `src/libreMode.ts` | `createLibreMode` facade (73-148), `LibreRuntime`, `applyBattleResult`, `continueResult`, `loadLibreSave` |
| libreSession.ts | `src/libreSession.ts` | `createLibreSession`, `restoreLibreSession`, `decideLibreContinue` |
| libre.ts | `src/libre.ts` | `resolveLibreBattleDecision`, `resolveLibreBattleResult`, `isLibreVictory`, `getAttackableNeighbors` |
| save.ts | `src/save.ts` | `makeSave`, `SaveSnapshot`, `SavedState`, `readSave`, `writeSave`, `decodeSave`, `parseSaved` |
| state.ts | `src/state.ts` | `validLibreState`, `validState`, `SavedEmpire` |
| timing.ts | `src/timing.ts` | `safeSpeed`, `delayMs`, `pauseDelay`, `cameraDelay` |
| fusion.ts | `fusion.ts` | `playFusion`, `borderOrigin`, `resetFusion`, `syncEmblems`, `setEmblemFocus`, `FusionCtx`, `FusionJob`; máscara en línea 250 |
| ANIM_FUSION.md | `ANIM_FUSION.md` | Documentación técnica animaciones de fusión |
| CHANGES_ANIM.md | `CHANGES_ANIM.md` | Fases 1-2 animación (onda + absorción, contorno por arcos) |
| CHANGES_MASK.md | `CHANGES_MASK.md` | Cambio máscara escudo en fusión |
| index.html | `index.html` | Botones `#bx`/`#bi`/`#bxc`/`#bic` (sim solo); sección libre líneas 81-91 (sin export/import) |
| style.css | `src/style.css` | Estilos juego; `fusion-pop`, `fusion-absorb`, filtro `fusion-glow` |

---

## Scripts y utilidades

| Archivo | Ruta | Descripción |
|---------|------|-------------|
| check-encoding.py | `scripts/check-encoding.py` | Verifica encoding de archivos |
| fix-encoding.py | `scripts/fix-encoding.py` | Corrige encoding de archivos |
| check-assets.mjs | `scripts/check-assets.mjs` | Verifica manifiestos, datos, fuentes, WebP/PNG, formatos |
| escudos-fallbacks.json | `scripts/escudos-fallbacks.json` | Fallbacks genéricos documentados |
| escudos-cache-version.txt | `scripts/escudos-cache-version.txt` | Versión de caché de escudos |
| generate-pwa-icons.py | `scripts/generate-pwa-icons.py` | Genera iconos PWA |
| optimize-shields.mjs | `scripts/optimize-shields.mjs` | Optimiza escudos |
| rename-escudos.mjs | `scripts/rename-escudos.mjs` | Renombra escudos |
| update-poblacion-ine.mjs | `scripts/update-poblacion-ine.mjs` | Actualiza población INE |

---

## Tests

| Archivo | Tests | Descripción |
|---------|-------|-------------|
| `tests/libre.test.mjs` | 33 | `getAttackableNeighbors`, `libreFollowIds`, resolución, sesión, decisión contractual |
| `tests/libreMode.test.mjs` | 26 | Fachada `createLibreMode`, `continueResult`, `applyBattleResult`, `start`, `continue`, `isOver` |
| `tests/save.test.mjs` | 31 | `makeSave`, `readSave`, `writeSave`, `validLibreState`, `validState`, `restoreState`, `hasSave` |
| `tests/state.test.mjs` | 11 | `validState`, `validLibreState` |
| `tests/timing.test.mjs` | 4 | `safeSpeed`, `delayMs`, `pauseDelay`, `cameraDelay` |

Resultados de `npm test`: **90/90 pass, 0 fail**

---

## Validaciones (todas pasan)

| Comando | Resultado |
|---------|-----------|
| `npm test` | 90/90 pass |
| `npm run typecheck` | Limpio (`tsc --noEmit`) |
| `npm run lint:encoding` | 23 archivos, 0 problemas |
| `npm run check:assets` | OK (manifest, datos, fuentes, WebP/PNG, formatos coherentes) |
| `npm run check:assets:strict` | OK (estricto) |

Resumen assets (`check-assets.mjs`):
- Municipals: 880 manifest, 880 WebP públicos, 947 JSON, 67 fallbacks aceptados
- Comarques: 31 manifest (23 bases canónicas + 8 aliases), 31 WebP públicos, 43 JSON, 20 fallbacks aceptados
- Fuentes huérfanas permitidas: municipals 25554, comarques ninguna

---

## Scripts de prueba temporales

| Archivo | Ruta | Resultado |
|---------|------|-----------|
| hygiene.mjs | `/tmp/kilo/hygiene.mjs` | 10/10 OK |
| hygiene-debug.mjs | `/tmp/kilo/hygiene-debug.mjs` | OK |
| smoke.mjs | `/tmp/kilo/smoke.mjs` | OK (CDP smoke, puerto 4173) |

---

## Scripts npm (package.json)

| Script | Comando |
|--------|---------|
| `dev` | `vite` |
| `build` | `tsc --noEmit && vite build` |
| `preview` | `vite preview` |
| `typecheck` | `tsc --noEmit` |
| `test` | `node --test tests/` |
| `lint:encoding` | `python scripts/check-encoding.py` |
| `check:assets` | `node scripts/check-assets.mjs` |
| `check:assets:strict` | `node scripts/check-assets.mjs --strict` |

---

## Estado actual

- Todas las fases de auditoría (6C.3, 6C.4, 6C.5, 7.1, 7.2) completadas (6C.3 implementado; 6C.4-7.2 read-only)
- Fases anteriores de animación (Fase 1, Fase 2, máscara de escudo) documentadas e implementadas
- No hay cambios pendientes de auditoría
- Ninguna modificación de código durante las fases de auditoría (solo lectura)
- Trabajo completo, pendiente de dirección del usuario para cualquier fase posterior
