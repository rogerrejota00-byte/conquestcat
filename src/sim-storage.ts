import { hasSave, readSave } from "./save";
import type { Muni } from "./types";

export function exportSimFile(
  kind: "m" | "c" | "p",
  M: Muni[],
  toast: (msg: string) => void,
) {
  const U = kind === "p" ? "provincias" : kind === "c" ? "comarques" : "municipis";
  const key = kind === "p" ? "cc_simp_state" : kind === "c" ? "cc_simc_state" : "cc_sim_state";
  if (!hasSave(localStorage, key)) {
    toast("No hi ha cap partida per exportar");
    return;
  }
  const st = readSave(localStorage, key, M.length, "sim");
  if (!st) {
    toast("La partida guardada no és vàlida; es descarta");
    return;
  }
  const imperis = (st.E as [number, { m: number[]; pop: number }][])
    .filter(([id, e]) => e.m.length > 1 || e.pop !== M[id][2])
    .map(([id, e]) => ({
      capital: M[id][0],
      habitants: e.pop,
      [U]: [id, ...e.m.filter(i => i !== id)].map(i => M[i][0]),
    }));
  const J = (v: unknown) => JSON.stringify(v);
  const txt = `{\n  "joc": "conquesta-catalunya",\n  "versio": 2,\n  "unitat": ${J(U)},\n  "ajuda": "Edita la llista d'imperis. Els ${U} que no surten aquí són independents. 'habitants' és opcional (si no hi és, es suma la població dels ${U}).",\n  "llavor": ${J(st.seed)},\n  "comarca": ${J(st.c || "")},\n  "episodi": ${J(Math.max(1, parseInt(st.ep, 10) || 1) + Math.floor(st.round / 3))},\n  "batalla": ${J(st.round)},\n  "imperis": [\n${imperis.map(x => "    " + J(x)).join(",\n")}\n  ]\n}\n`;
  const blob = new Blob([txt], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "conquesta-catalunya-" + (kind === "p" ? "provincias-" : kind === "c" ? "comarques-" : "") + st.seed + "-batalla-" + st.round + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast("Partida exportada");
}