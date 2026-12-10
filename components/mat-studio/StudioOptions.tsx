"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { MAT_DIMENSIONS, matShapes, solidColors, solidColorNames, type MatShape, type MatFinish } from "../../lib/mat-config";

export const textureFinishes: MatFinish[] = Array.from({ length: 15 }, (_, i) => ({
  type: "texture", value: `/images/mat_textures/${i + 1}.webp`, label: `Textura ${i + 1}`,
}));

const optionClass = "rounded-xl border transition focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[#d8b7a6]";
const chosenClass = "border-[#d8b7a6] bg-[#d8b7a6]/15 text-[#f6dccb]";
const otherClass = "border-white/15 bg-white/5 text-white/80 hover:bg-white/10";

export function StudioShapePicker({shape, onShape}: {shape:MatShape;onShape:(shape:MatShape)=>void}) {
  return <div className="space-y-3">
    <div><h3 className="text-sm font-semibold">Elige tu forma</h3><p className="mt-1 text-xs text-white/60">Tres siluetas, el mismo acabado profesional de 5 mm.</p></div>
    <div role="group" aria-label="Forma del mat" className="grid grid-cols-3 gap-2">
      {matShapes.map(item => {
        const selected=shape===item.id;
        const dimensions=MAT_DIMENSIONS[item.id];
        return <button key={item.id} type="button" aria-pressed={selected} onClick={()=>onShape(item.id)}
          aria-label={item.label} className={`${optionClass} ${selected?chosenClass:otherClass} relative flex min-w-0 flex-col items-center gap-2 px-1.5 py-3`}>
          <span className="h-16 w-6 bg-current opacity-90" style={{borderRadius:item.id==="capsula"?"999px":item.id==="bala"?"999px 999px 3px 3px":"3px"}}/>
          <span className="text-xs font-semibold">{item.label}</span>
          <span className="text-[10px] text-white/65">{dimensions.height} × {dimensions.width}</span>
          {selected&&<Check size={13} className="absolute right-1.5 top-1.5"/>}
        </button>;
      })}
    </div>
    <p className="text-[11px] text-white/55">Medidas en centímetros. Tu grabado se conserva al cambiar la forma.</p>
  </div>;
}

export function StudioFinishPicker({finish,onFinish}:{finish:MatFinish;onFinish:(finish:MatFinish)=>void}) {
  const [category,setCategory]=useState<MatFinish["type"]>(finish.type);
  return <div className="space-y-3">
    <div><h3 className="text-sm font-semibold">Elige tu acabado</h3><p className="mt-1 text-xs text-white/60">El material del mat se mantiene; cambia su color o patrón.</p></div>
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/20 p-1" role="group" aria-label="Tipo de acabado">
      {(["solid","texture"] as const).map(type=><button key={type} type="button" aria-pressed={category===type} onClick={()=>setCategory(type)}
        className={`min-h-10 rounded-md px-2 text-xs font-semibold ${category===type?"bg-[#d8b7a6] text-[#262321]":"text-white/70 hover:bg-white/10"}`}>{type==="solid"?"Colores":"Texturas"}</button>)}
    </div>
    <div aria-live="polite" className="flex items-center gap-2 text-xs">
      {finish.type==="solid"?<span className="size-6 shrink-0 rounded-full border border-white/30" style={{backgroundColor:finish.value}}/>:<img src={finish.value} alt="" className="size-6 shrink-0 rounded-md object-cover"/>}
      <span className="text-white/60">Seleccionado:</span><strong>{finish.label}</strong>
    </div>
    {category==="solid"?<div role="group" aria-label="Colores sólidos" className="grid grid-cols-6 gap-2 min-[375px]:grid-cols-7 sm:grid-cols-8 lg:grid-cols-7">
      {solidColors.map(color=>{
        const label=solidColorNames[color]??color,selected=finish.type==="solid"&&finish.value===color;
        return <button key={color} type="button" aria-label={`Elegir color ${label}`} title={label} aria-pressed={selected}
          onClick={()=>onFinish({type:"solid",value:color,label})} className={`flex aspect-square min-h-9 items-center justify-center rounded-full border border-white/25 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d8b7a6] ${selected?"ring-2 ring-[#d8b7a6] ring-offset-2 ring-offset-[#262321]":""}`}
          style={{backgroundColor:color}}>{selected&&<Check size={15} className="rounded-full bg-black/65 p-0.5 text-white"/>}</button>;
      })}
    </div>:<div role="group" aria-label="Texturas premium" className="grid grid-cols-5 gap-2">
      {textureFinishes.map(item=>{
        const selected=finish.type==="texture"&&finish.value===item.value;
        return <button key={item.value} type="button" aria-label={`Elegir ${item.label}`} title={item.label} aria-pressed={selected} onClick={()=>onFinish(item)}
          className={`${optionClass} ${selected?chosenClass:otherClass} relative overflow-hidden p-1`}>
          <img src={item.value} alt="" loading="lazy" className="h-14 w-full rounded-md object-cover"/>
          <span className="block truncate pt-1 text-[10px]">{item.label}</span>
          {selected&&<Check size={15} className="absolute right-1 top-1 rounded-full bg-black/80 p-0.5 text-white"/>}
        </button>;
      })}
    </div>}
    <p className="text-[11px] text-white/55">Vista en tiempo real. El color puede variar con la iluminación.</p>
  </div>;
}
