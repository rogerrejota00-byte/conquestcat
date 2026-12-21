# Sonido alternativo de ruleta (`sfx.slot`) — más mecánico y sincronizado

Sustituye el método `slot(kind: "atk" | "def", last: boolean)` en [src/sound.ts](../src/sound.ts) si quieres probar una ruleta con:
- **Lengüeta mecánica más corta** (sin solaparse cuando el inicio va a `22 ms`).
- **Chasquido de madera/plástico** muy breve junto al cuerpo grave.
- **Anti-rebote más fino (`16 ms`)** para no perder ningún tic al principio.
- **Tono progresivo normalizado** (`progress` de `0` a `1`) válido para `11` o `17` pasos sin saturarse.

```ts
  /** Ruleta mecánica alternativa: tic corto de lengüeta + golpe distinto atacante/defensor. */
  slot(kind: "atk" | "def", last: boolean) {
    if (turbo() && !last) return;
    if (!last) {
      const now = performance.now();
      if (now - lastTick < (fast() ? 42 : 16)) return;
      lastTick = now;
      const step = Math.min(tickN++, 18) / 18;
      // Al empezar rápido suena ligeramente más agudo; al frenar cae un poco y gana peso.
      const f = (kind === "atk" ? 290 : 255) - step * 65 + (Math.random() - 0.5) * 18;
      tone(f, 0.032, { type: "triangle", vol: 0.14 + step * 0.05, a: 0.002 });
      // Chasquido corto de lengüeta mecánica (ruido filtrado sin cola).
      noise(0.011, { vol: 0.11 + step * 0.04, freq: 1450 - step * 350, q: 2.0, bright: true });
      return;
    }
    tickN = 0;
    if (kind === "atk") {           // atacante: golpe medio + campana cálida ascendente
      tone(100, 0.22, { type: "sine", vol: 0.42, to: 55 });
      tone(N.A3, 0.3, { type: "triangle", vol: 0.28, at: 0.02 });
      tone(N.E4, 0.42, { type: "sine", vol: 0.2, at: 0.08 });
    } else {                        // defensor: golpe muy grave + campana oscura
      tone(70, 0.34, { type: "sine", vol: 0.55, to: 36 });
      tone(N.D4 / 2, 0.4, { type: "triangle", vol: 0.28, at: 0.02 });
      tone(N.A3 / 2, 0.55, { type: "sine", vol: 0.22, at: 0.08 });
    }
  },
```
