// Panel para regular el sonido y probarlo al momento.
import { sfx, soundCfg, setSound, resetSound, type Channel, type ChannelCfg } from "./sound";

const SLIDERS: [keyof ChannelCfg, string, number, number, number][] = [
  ["volume", "Volumen", 0, 2, 0.05],
  ["pitch", "Tono", 0.5, 1.8, 0.05],
  ["bass", "Graves (dB)", -12, 15, 1],
  ["treble", "Agudos (dB)", -18, 12, 1],
];
const SECTIONS: [Channel, string][] = [["slot", "Ruleta (tics)"], ["lock", "Golpe de selección"], ["dice", "Dados"]];

export function openSoundPanel(): void {
  const old = document.getElementById("snd-panel");
  if (old) { old.remove(); return; }
  const box = document.createElement("div"); box.id = "snd-panel";
  box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;max-width:360px;margin:0 auto;max-height:70vh;overflow:auto;z-index:9999;background:#121b29;color:#fff;border-radius:14px;padding:12px 14px;font-size:13px;box-shadow:0 10px 30px rgba(0,0,0,.5)";

  const btn = (a: string, k: string, t: string) => `<button class="g" data-a="${a}" data-c="${k}">${t}</button>`;
  const render = () => {
    box.innerHTML = `<b>Sonido${sfx.muted() ? " (silenciado: actívalo con 🔇)" : ""}</b>` +
      SECTIONS.map(([c, title]) => `<div style="margin-top:12px"><b>${title}</b>` +
        SLIDERS.map(([k, label, min, max, step]) =>
          `<label style="display:grid;grid-template-columns:96px 1fr 44px;gap:8px;align-items:center;margin-top:8px">${label}<input type="range" data-c="${c}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${soundCfg[c][k]}"><span>${soundCfg[c][k]}</span></label>`).join("") +
        `<div style="display:flex;gap:6px;margin-top:8px">${btn("test", c, "Probar")}${btn("reset", c, "Restablecer")}</div></div>`).join("") +
      `<div style="display:flex;gap:6px;margin-top:14px">${btn("copy", "", "Copiar valores")}${btn("close", "", "Cerrar")}</div>`;
  };

  const testSpin = () => {
    let k = 0; sfx.slotReset();
    const tick = () => {
      const last = k === 21;
      sfx.slot("atk", last, k / 21);
      if (!last) { k++; setTimeout(tick, 24 + Math.pow(Math.max(0, 1 - (20 - k) / 26), 5) * 260); }
    };
    tick();
  };

  const test = (c: Channel) => c === "slot" ? testSpin() : c === "lock" ? sfx.slot("atk", true) : sfx.diceRoll(900);

  box.addEventListener("input", e => {
    const i = e.target as HTMLInputElement, k = i.dataset.k as keyof ChannelCfg | undefined;
    if (!k) return;
    setSound(i.dataset.c as Channel, { [k]: +i.value });
    i.nextElementSibling!.textContent = i.value;
  });
  box.addEventListener("change", e => test((e.target as HTMLElement).dataset.c as Channel));
  box.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-a]"); if (!b) return;
    const a = b.dataset.a, c = b.dataset.c as Channel;
    if (a === "test") test(c);
    if (a === "reset") { resetSound(c); render(); test(c); }
    if (a === "copy") navigator.clipboard?.writeText(JSON.stringify(soundCfg)).then(() => { b.textContent = "Copiado"; }, () => { b.textContent = JSON.stringify(soundCfg); });
    if (a === "close") box.remove();
  });

  render();
  document.body.appendChild(box);
}