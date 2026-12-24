import { reducedMotion } from "./dom";
import { G, SIM } from "./store";
import { frame } from "./camera";
import { isMassacre, weakest } from "./rules";
import { rollBattleDice, shouldReroll, applyReroll } from "./dice-logic";
import { animateDice, animateReroll } from "./dice";
import { flashLine, shake } from "./effects";
import { runDoble } from "./doble";
import { sfx } from "./sound";
import { delayMs, pauseDelay } from "./timing";

export interface SimBattleDeps {
  rng: () => number;
  empMult: (e: { pop: number }) => number;
  vsCards: (
    a: number | null,
    d: number | null,
    ra: number[],
    rb: number[],
    win?: "a" | "d",
    intro?: boolean,
    isDouble?: boolean,
    rollingIdx?: number,
  ) => string;
  msg: (h: string, noAnim?: boolean) => void;
  showContact: (a: number, d: number) => void;
  contactLevel: (k: number) => void;
  contactBurst: () => void;
  contactD: (a: number, d: number) => string;
  clearBattleFocus: () => void;
  scheduleSync: () => void;
  refreshFront: () => void;
  saveSimState: () => void;
  runFusion: (w: number, lo: number) => { done: Promise<unknown> };
  massacreFusion: (w: number, t: number, tok: number) => Promise<void>;
  neighEmpires: (id: number) => Set<number>;
  neighborMunis: (id: number) => number[];
  afterBattle: (extra: string) => void;
  battleLibreResult: (w: number, lo: number) => void;
  onBattleStart: (a: number, d: number) => void;
  onResolveStart: () => void;
  isDobleConquista: () => boolean;
  noExtras: () => boolean;
  clearDobleConquista: () => void;
  setRerollSide: (side: "atk" | "def", val: boolean) => void;
  T: (fn: () => void, ms: number) => void;
}

let d: SimBattleDeps;
export const initSimBattle = (deps: SimBattleDeps) => { d = deps; };

const simStats = { massacres: 0, doubles: 0 };
export function resetSimStats() { simStats.massacres = 0; simStats.doubles = 0; }
export function setSimStats(s?: { massacres?: number; doubles?: number }) {
  simStats.massacres = typeof s?.massacres === "number" && s.massacres >= 0 ? s.massacres : 0;
  simStats.doubles = typeof s?.doubles === "number" && s.doubles >= 0 ? s.doubles : 0;
}
export function getSimStats() { return { ...simStats }; }

export function runBattle(a: number, defId: number) {
  const tok = SIM.tok;
  d.onBattleStart(a, defId);
  G.round++;
  d.showContact(a, defId);
  const A = G.E.get(a)!, B = G.E.get(defId)!, mu = d.empMult;
  const am = mu(A), dm = mu(B);
  const { ra, rb } = rollBattleDice(am, dm, d.rng);
  let ta = 0, tb = 0;

  const resolveBattle = (win: boolean) => {
    if (tok !== SIM.tok) return;
    const w = win ? a : defId, lo = win ? defId : a;
    G.last = d.vsCards(a, defId, ra, rb, win ? "a" : "d");
    d.onResolveStart();
    d.msg(G.last);
    sfx.winner();
    d.contactBurst();
    const massacre = !d.noExtras() && isMassacre(ta * am, tb * dm);
    if (massacre) {
      flashLine(d.contactD(a, defId), "#da121a", true);
      shake();
    }
    const fu = (win || G.mode !== "l") ? d.runFusion(w, lo) : { done: Promise.resolve() };
    d.T(async () => {
      const curTok = SIM.tok;
      await fu.done;
      if (curTok !== SIM.tok) return;
      if (G.mode === "l") {
        d.battleLibreResult(w, lo);
        return;
      }
      d.clearBattleFocus();
      if (!d.isDobleConquista()) {
        frame([...G.S]);
      }
      d.scheduleSync();
      d.refreshFront();
      d.saveSimState();
      const extra = "";
      if (massacre) {
        simStats.massacres++;
        const t = weakest(d.neighEmpires(w), G.E);
        if (t !== null) {
          await d.massacreFusion(w, t, curTok);
          if (curTok !== SIM.tok) return;
        }
      }
      if (d.isDobleConquista()) {
        simStats.doubles++;
        d.clearDobleConquista();
        const defMunis = [...new Set(d.neighborMunis(w))];
        if (defMunis.length) {
          const cam = frame(defMunis, 650);
          const pres = runDoble(w, curTok, true);
          await Promise.all([cam, pres]);
          if (curTok !== SIM.tok) return;
        } else {
          await runDoble(w, curTok, false);
          if (curTok !== SIM.tok) return;
        }
      }
      d.afterBattle(extra);
    }, reducedMotion() ? 0 : delayMs(2000, SIM.speed));
  };

  const step = async (k: number) => {
    if (tok !== SIM.tok) return;
    if (k < 3) {
      const prevDiff = Math.abs(ta * am - tb * dm);
      const suspense = k === 2 && prevDiff <= 4;
      ta += ra[k];
      tb += rb[k];
      d.contactLevel(k);
      d.msg(d.vsCards(a, defId, ra.slice(0, k + 1), rb.slice(0, k + 1), undefined, false, false, k));
      await animateDice({ getTok: () => SIM.tok, tok, speed: SIM.speed, reducedMotion: reducedMotion(), suspense });
      if (tok !== SIM.tok) return;
      d.msg(d.vsCards(a, defId, ra.slice(0, k + 1), rb.slice(0, k + 1)));
      if (k === 2) {
        const side = shouldReroll(A.pop, B.pop, ta, tb, am, dm);
        if (side) {
          d.setRerollSide(side, true);
          const rolls = side === "atk" ? ra : rb;
          const other = side === "atk" ? tb * dm : ta * am;
          const mult = side === "atk" ? am : dm;
          let tirada: number[], res: ReturnType<typeof applyReroll>;
          do {
            tirada = [...rolls];
            res = applyReroll(tirada, d.rng);
          } while (Math.round(tirada.reduce((u, v) => u + v, 0) * mult * 10) === Math.round(other * 10));
          rolls.splice(0, rolls.length, ...tirada);
          const { minIdx, newValue, improved } = res;
          await animateReroll({ side, newValue, dieIndex: minIdx, getTok: () => SIM.tok, tok, speed: SIM.speed, reducedMotion: reducedMotion() });
          if (tok !== SIM.tok) return;
          if (improved) {
            if (side === "atk") ta = ra.reduce((u, v) => u + v, 0);
            else tb = rb.reduce((u, v) => u + v, 0);
            d.msg(d.vsCards(a, defId, ra, rb));
          }
          await new Promise(r => setTimeout(r, pauseDelay(500, SIM.speed, reducedMotion())));
          if (tok !== SIM.tok) return;
          resolveBattle(ta * am > tb * dm);
          return;
        }
        const diff = Math.abs(ta * am - tb * dm);
        await new Promise(r => setTimeout(r, pauseDelay(diff <= 2 ? 350 : 200, SIM.speed, reducedMotion())));
        if (tok !== SIM.tok) return;
        step(3);
        return;
      }
      await new Promise(r => setTimeout(r, pauseDelay(180, SIM.speed, reducedMotion())));
      if (tok !== SIM.tok) return;
      step(k + 1);
    } else {
      resolveBattle(ta * am > tb * dm);
    }
  };

  step(0);
}