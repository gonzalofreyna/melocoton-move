import type { MatShape } from "../lib/mat-config";

export const HERO_SHAPES: {id:MatShape;label:string}[] = [{id:"capsula",label:"Cápsula"},{id:"bala",label:"Bala"},{id:"clasico",label:"Clásico"}];

// The same fallback used before the WebGL scene becomes ready.
export function HeroMatFallback({color,shape}:{color:string;shape:MatShape}){
  return <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center"><div className="relative h-[72%] aspect-[69/182] rotate-[25deg] shadow-2xl" style={{background:color,borderRadius:shape==="capsula"?"999px":shape==="bala"?"999px 999px 12px 12px":"12px"}}/></div>;
}
