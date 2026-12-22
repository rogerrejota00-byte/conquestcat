import type { Game } from "./types";

/** Estado compartido. G solo se reasigna con setGame(). */
export let G!: Game;
export const setGame=(g:Game)=>{G=g};
export const newGame=(mode:Game["mode"],o:Partial<Game>={}):Game=>({mode,key:"",txt:"",S:new Set(),ow:{},E:new Map(),round:0,last:"",over:0,...o});
export const SIM={tok:0,speed:1,auto:false};   // velocidad predeterminada ×1
