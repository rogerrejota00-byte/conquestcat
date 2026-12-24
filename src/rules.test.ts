import { describe, expect, it } from "vitest";
import { isMassacre, weakest, planDouble, transfer } from "./rules";
import { computeArcs } from "./geo";
import type { Muni } from "./types";

const emp=(n:number,pop:number)=>({m:new Set(Array.from({length:n},(_,i)=>i)),pop});
describe("reglas",()=>{
 it("massacre solo por más del doble",()=>{expect(isMassacre(10,5)).toBe(false);expect(isMassacre(11,5)).toBe(true);expect(isMassacre(5,11)).toBe(true);expect(isMassacre(10.04,5)).toBe(false);expect(isMassacre(10.1,5)).toBe(true)});
 it("vecino más débil",()=>{const E=new Map([[1,emp(2,10)],[2,emp(1,900)],[3,emp(1,50)]]);expect(weakest([1,2,3],E)).toBe(3);expect(weakest([99,2],E)).toBe(2);expect(weakest([],E)).toBeNull()});
});
describe("fronteras",()=>{
 it("dos cuadrados comparten un solo tramo",()=>{
  const m=(path:string)=>["","",0,path,0,0,[],"",0,0,0] as Muni;
  const arcs=computeArcs([m("M0 0l1 0l0 1l-1 0z"),m("M1 0l1 0l0 1l-1 0z")]);
  expect(arcs.length).toBe(7);expect(arcs.filter(a=>a.b!==null).length).toBe(1)});
});
describe("conquista",()=>{
 it("el ganador absorbe el imperio entero",()=>{const E=new Map([[1,emp(1,10)],[2,{m:new Set([5,6]),pop:20}]]),ow:Record<number,number>={0:1,5:2,6:2};
  expect(transfer(E,ow,1,2).gained).toEqual([5,6]);expect(E.get(1)!.pop).toBe(30);expect(E.has(2)).toBe(false);expect(ow[6]).toBe(1)});
 it("cruz no consume el segundo número",()=>{let n=0;expect(planDouble([3],()=>{n++;return .9},0.8)).toEqual({heads:false,target:null});expect(n).toBe(1)});
});
