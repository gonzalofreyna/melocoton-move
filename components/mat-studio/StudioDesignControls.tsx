import { ImagePlus, Type, AlignCenter, ArrowUp, ArrowDown, RotateCcw, RotateCw, Trash2 } from "lucide-react";

export type DesignControlItem = { id:string; label:string; kind:"text"|"logo" };

type Props = {
  items:DesignControlItem[];
  selectedId:string|null;
  selectedKind:"text"|"logo"|null;
  onSelect:(id:string)=>void;
  onAddText:()=>void;
  onUpload:(files:FileList|null)=>void;
  uploadMessage:string|null;
  text?:string;
  font?:string;
  onText?:(value:string)=>void;
  onFont?:(value:string)=>void;
  size:number;
  sizeLabel:string;
  minSize:number;
  maxSize:number;
  sizeStep:number;
  onSize:(value:number)=>void;
  rotation:number;
  onRotate:(degrees:number)=>void;
  onPlace:(position:"top"|"center"|"bottom")=>void;
  onRemove:()=>void;
  position:{x:number;y:number};
  onPosition:(x:number,y:number)=>void;
  hasSelected:boolean;
  fittedToEnd:boolean;
};

export default function StudioDesignControls(p:Props) {
  const action="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#d8b7a6]/30 bg-white/[.06] px-2 text-xs font-semibold text-white transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d8b7a6]";
  const field="w-full rounded-lg border border-white/15 bg-[#342e2c] px-3 py-2 text-sm text-white";
  return (
    <div className="space-y-3" aria-label="Controles de personalización 3D">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={action} onClick={p.onAddText}><Type size={16}/> Añadir texto</button>
        <label className={action+" cursor-pointer"}><ImagePlus size={16}/> Subir logo
          <input type="file" aria-label="Subir logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" multiple className="sr-only" onChange={e=>{p.onUpload(e.target.files);e.target.value="";}}/>
        </label>
      </div>
      {p.uploadMessage && <p role="status" className="text-xs leading-relaxed text-[#e4c6b4]">{p.uploadMessage}</p>}
      {p.items.length>0 && <label className="block text-xs font-semibold text-white/75">Elemento seleccionado
        <select aria-label="Elemento a editar" className={field+" mt-1"} value={p.selectedId??""} onChange={e=>p.onSelect(e.target.value)}>
          {!p.selectedId&&<option value="">Selecciona un elemento</option>}
          {p.items.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>}
      {p.selectedKind==="text" && <div className="space-y-2">
        <label className="block text-xs font-semibold text-white/75">Texto
          <textarea aria-label="Texto del grabado" value={p.text??""} onChange={e=>p.onText?.(e.target.value)} rows={2} maxLength={120} placeholder="Ej. Soy suficiente" className={field+" mt-1 resize-y"} />
        </label>
        <label className="block text-xs font-semibold text-white/75">Tipografía
          <select className={field+" mt-1"} value={p.font??"elegante"} onChange={e=>p.onFont?.(e.target.value)}>
            <option value="elegante">Elegante</option><option value="moderna">Moderna</option><option value="manuscrita">Manuscrita</option>
          </select>
        </label>
      </div>}
      {p.hasSelected && <>
        <div className="rounded-xl border border-white/10 bg-black/10 p-2.5">
          <label className="block">
            <span className="flex items-center justify-between gap-2 text-xs font-semibold"><span>Tamaño {p.selectedKind==="logo"?"del logo":"del texto"}</span><span className="tabular-nums text-[#f0cbb6]">{p.sizeLabel}</span></span>
            <input type="range" aria-label={p.selectedKind==="logo"?"Tamaño del logo":"Tamaño del texto"} className="mt-2 min-h-8 w-full accent-[#d8b7a6]" min={p.minSize} max={Math.max(p.minSize,p.maxSize)} step={p.sizeStep} value={p.size} onChange={e=>p.onSize(Number(e.target.value))}/>
          </label>
          {p.fittedToEnd&&<p role="status" className="mt-1 text-[11px] text-[#f0cbb6]">Tamaño adaptado a la curva. Recupera el tamaño elegido al moverlo hacia el centro del mat.</p>}
          <div className="mt-1 grid grid-cols-3 gap-1.5" aria-label="Alineación">
            <button type="button" className={action} onClick={()=>p.onPlace("top")}><ArrowUp size={15}/> Arriba</button>
            <button type="button" className={action} aria-label="Centrar horizontalmente" title="Centrar sin cambiar la posición vertical" onClick={()=>p.onPlace("center")}><AlignCenter size={15}/> Centrar</button>
            <button type="button" className={action} onClick={()=>p.onPlace("bottom")}><ArrowDown size={15}/> Abajo</button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white/75">Giro · {Math.round(p.rotation)}°</span>
            <div className="flex items-center gap-1.5">
              <button type="button" aria-label="Girar 45 grados a la izquierda" className={action+" min-w-11"} onClick={()=>p.onRotate(p.rotation-45)}><RotateCcw size={17}/></button>
              <button type="button" aria-label="Girar 45 grados a la derecha" className={action+" min-w-11"} onClick={()=>p.onRotate(p.rotation+45)}><RotateCw size={17}/></button>
              <button type="button" aria-label="Eliminar elemento seleccionado" className={action+" min-w-11 text-[#ffb9b4]"} onClick={p.onRemove}><Trash2 size={16}/></button>
            </div>
          </div>
          <details className="mt-2 border-t border-white/10 pt-2">
            <summary className="cursor-pointer text-xs font-semibold text-white/70">Ajuste fino</summary>
            <label className="mt-2 block text-xs">Horizontal · {Math.round(p.position.x*100)}%
              <input aria-label="Posición horizontal" type="range" min="0" max="100" step="1" value={p.position.x*100} onChange={e=>p.onPosition(Number(e.target.value)/100,p.position.y)} className="mt-1 w-full accent-[#d8b7a6]"/>
            </label>
            <label className="mt-2 block text-xs">Vertical · {Math.round(p.position.y*100)}%
              <input aria-label="Posición vertical" type="range" min="0" max="100" step="1" value={p.position.y*100} onChange={e=>p.onPosition(p.position.x,Number(e.target.value)/100)} className="mt-1 w-full accent-[#d8b7a6]"/>
            </label>
            <p className="mt-1 text-[10px] text-white/55">La posición se limita al contorno del mat según el tamaño y giro del grabado.</p>
            <label className="mt-2 block text-xs">Rotación precisa · {Math.round(p.rotation)}°
              <input aria-label="Rotación precisa" type="range" min="-180" max="180" step="5" value={p.rotation} onChange={e=>p.onRotate(Number(e.target.value))} className="mt-1 w-full accent-[#d8b7a6]"/>
            </label>
          </details>
        </div>
      </>}
      <p className="text-[11px] leading-relaxed text-white/55">El láser oscurece el material. Vista ilustrativa; el acabado real puede variar.</p>
    </div>
  );
}
