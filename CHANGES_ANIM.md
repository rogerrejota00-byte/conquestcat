# Cambios de animación de fusión v2 (onda + absorción CSS)

Fecha: 2026-12-11

## Plan por fases
### Fase 1 (implementada): motor de onda + absorción CSS
- Filtro `fusion-glow` en defs (una vez).
- `createFusionEffects`: halo + onda principal + onda secundaria + 32 sparks determinísticos.
- `animateFusionMunicipalities`: CSS `fusion-pop` (fusion-absorb) con delay por distancia, sin scale(0).
- Velocidad global aplicada (SIM.speed).
- CSS variables para duraciones.

### Fase 2 (implementada): contorno exterior por arcos
- Los segmentos SVG se indexan por sus extremos para identificar fronteras compartidas.
- Cada imperio se dibuja como una ruta independiente con solo los arcos externos.
- Los arcos internos se excluyen al comparar propietarios.
- La capa de contorno se coloca encima de los escudos y debajo de los efectos.
- Durante el sorteo se añade una capa temporal que resalta el contorno completo del atacante y del defensor.
- El resaltado temporal se elimina al terminar la batalla.

## Archivos modificados
- src/main.ts
- src/style.css

## Rollback
Revertir main.ts y style.css a la versión anterior; eliminar CHANGES_ANIM.md.
