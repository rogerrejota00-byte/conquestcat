# Cambios de máscara de escudo en fusión (territorio conquistado visible de inmediato)

Fecha: 2026-12-11

## Problema
En `playFusion` (fusion.ts), la máscara temporal del escudo del ganador solo incluía
`j.kept` más un círculo cuyo radio crecía desde el punto de contacto. Por eso los
municipios conquistados (`j.gained`) solo aparecían en el escudo del ganador cuando
el círculo alcanzaba su zona; el resto del territorio conquistado quedaba oculto
durante la animación.

## Cambio
- fusion.ts:250: la máscara temporal ahora se construye con `uses(merged)`
  (`merged = [...j.kept, ...j.gained]`) en lugar de `uses(j.kept)`,
  manteniendo el círculo en crecimiento como antes.
- Comentario actualizado (línea 248).

Resultado: el escudo del ganador muestra el territorio unificado (kept + gained)
desde el inicio de la animación; el círculo sigue creciendo para la expansión
sobre zonas fuera de los municipios.

## Archivos modificados
- fusion.ts (líneas 248–250)

## Rollback
Revertir fusion.ts a la versión anterior: cambiar
`mask.innerHTML = uses(merged) + ...` por
`mask.innerHTML = uses(j.kept) + ...` y restaurar el comentario
"territorio previo + círculo que crece".
