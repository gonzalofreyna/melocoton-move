"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type Konva from "konva";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Box, Focus, RotateCcw, RotateCw, Scan, Minus, Plus, Move, Maximize2, Minimize2 } from "lucide-react";
import type { MatShape, MatFinish } from "../../lib/mat-config";

type Rect = { x: number; y: number; width: number; height: number };
type CameraView = "studio" | "top" | "detail";
type Props = {
  shape: MatShape;
  finish: MatFinish;
  stageRef: RefObject<Konva.Stage | null>;
  rect: Rect;
  onEdit: () => void;
  onFallback: () => void;
};
type Runtime = {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.OrthographicCamera;
  controls: OrbitControls;
  product: THREE.Group;
  print: THREE.CanvasTexture;
  printCanvas: HTMLCanvasElement;
  grain: THREE.CanvasTexture;
  surface: THREE.MeshStandardMaterial;
  edge: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  render: () => void;
  view: (preset: CameraView) => void;
  zoom: (factor: number) => void;
  rotate: (angle: number) => void;
};
const positions: Record<CameraView, { position: [number, number, number]; target: [number, number, number]; zoom: number }> = {
  studio: { position: [1.35, 2.7, 1.65], target: [0, .05, 0], zoom: 1.08 },
  top: { position: [0, 4.0, .001], target: [0, .05, 0], zoom: 1.04 },
  detail: { position: [1.75, .65, 2.8], target: [0, .06, .68], zoom: 3.25 },
};

function disposeObject(object: THREE.Object3D, disposeMaterials = true) {
  object.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    if (disposeMaterials) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach(material => material.dispose());
    }
  });
}

function makeGrain() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grain = ctx.createImageData(128, 128);
  let seed = 42;
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = 75 + (seed >>> 25);
    grain.data.set([value, value, value, 255], i);
  }
  ctx.putImageData(grain, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 18);
  texture.anisotropy = 4;
  return texture;
}

export default function MatStudioView({ shape, finish, stageRef, rect, onEdit, onFallback }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    expandButton.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
      } else if (event.key === "Tab") {
        const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
        const first = buttons[0], last = buttons[buttons.length-1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown",key);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown",key);
    };
  },[expanded]);
  const runtime = useRef<Runtime | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [currentView, setCurrentView] = useState<CameraView>("studio");

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      setStatus("error");
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#292725");
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute("aria-label", "Tapete en 3D. Arrastra para girar y pellizca para acercar. También puedes usar los controles.");
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    let environment: THREE.WebGLRenderTarget | null = null;
    try {
      environment = pmrem.fromScene(room, .04);
      scene.environment = environment.texture;
    } catch {
      // Direct lights remain available even if environment generation fails.
    } finally {
      room.dispose();
      pmrem.dispose();
    }
    scene.environmentIntensity = .6;

    const camera = new THREE.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, .05, 30);
    camera.position.set(...positions.studio.position);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = .09;
    controls.minPolarAngle = .001;
    controls.maxPolarAngle = Math.PI / 2 - .045;
    controls.minZoom = .78;
    controls.maxZoom = 4.0;
    controls.rotateSpeed = .65;
    controls.target.set(...positions.studio.target);
    camera.zoom = positions.studio.zoom;
    camera.updateProjectionMatrix();
    controls.update();

    const ambient = new THREE.HemisphereLight("#fff7ee", "#655c54", .75);
    scene.add(ambient);
    const key = new THREE.DirectionalLight("#fff5ed", 1.45);
    key.position.set(-2.1, 4.3, 1.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .1, far: 10 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -.00015;
    key.shadow.normalBias = .0005;
    key.shadow.radius = 4;
    scene.add(key);
    const rim = new THREE.DirectionalLight("#e0e6f5", .65);
    rim.position.set(2, 2, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight("#fff5ec", .35);
    fill.position.set(0, 1, 3);
    scene.add(fill);

    // Gallery pedestal, low and broad enough to show the actual 5 mm profile.
    const pedestal = new THREE.Mesh(new RoundedBoxGeometry(1.28, .075, 2.18, 8, .035),
      new THREE.MeshStandardMaterial({ color: "#a99c90", roughness: .91, metalness: 0 }));
    pedestal.position.y = -.042;
    pedestal.receiveShadow = true;
    scene.add(pedestal);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: "#383431", roughness: 1 }));
    floor.rotation.x = -Math.PI/2;
    floor.position.y = -.08;
    floor.receiveShadow = true;
    scene.add(floor);

    const product = new THREE.Group();
    // A small catalogue-style hover reveals the real lower edge and shadow.
    product.position.y = .055;
    scene.add(product);
    const printCanvas = document.createElement("canvas");
    printCanvas.width = 768;
    printCanvas.height = 2048;
    const ctx = printCanvas.getContext("2d")!;
    ctx.fillStyle = "#741D32";
    ctx.fillRect(0,0,printCanvas.width,printCanvas.height);
    const print = new THREE.CanvasTexture(printCanvas);
    print.flipY = false; // Blender / glTF UVs, origin at upper-left in image.
    print.colorSpace = THREE.SRGBColorSpace;
    print.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const grain = makeGrain();
    const surface = new THREE.MeshStandardMaterial({ map: print, bumpMap: grain, bumpScale: .00055, roughness: .72, metalness: 0 });
    const edge = new THREE.MeshStandardMaterial({ color: "#741D32", roughness: .83, bumpMap: grain, bumpScale: .00014 });
    const rubber = new THREE.MeshStandardMaterial({ color: "#201e1c", roughness: .94, bumpMap: grain, bumpScale: .00028 });

    let raf = 0;
    let stopped = false;
    let visible = true;
    let hasSize = false;
    let transition: { position: THREE.Vector3; target: THREE.Vector3; zoom: number; start: number; fromPosition: THREE.Vector3; fromTarget: THREE.Vector3; fromZoom: number } | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const render = () => {
      if (raf || stopped || !visible || !hasSize) return;
      raf = requestAnimationFrame(now => {
        raf = 0;
        if (transition) {
          const t = Math.min(1, (now-transition.start)/480);
          const eased = t*t*(3-2*t);
          camera.position.lerpVectors(transition.fromPosition, transition.position, eased);
          controls.target.lerpVectors(transition.fromTarget, transition.target, eased);
          camera.zoom = THREE.MathUtils.lerp(transition.fromZoom,transition.zoom,eased);
          camera.updateProjectionMatrix();
          if (t >= 1) transition = null;
        }
        controls.update();
        renderer.render(scene,camera);
        if (transition) render();
      });
    };
    const cancelTransition = () => { transition = null; };
    controls.addEventListener("change",render);
    controls.addEventListener("start",cancelTransition);
    const resize = () => {
      const {clientWidth:w,clientHeight:h} = container;
      hasSize = w>0 && h>0;
      if (!hasSize) return;
      const aspect = w/h;
      const span = 2.15/Math.min(1,aspect);
      camera.left = -span*aspect/2; camera.right = span*aspect/2;
      camera.top = span/2; camera.bottom = -span/2;
      camera.updateProjectionMatrix();
      renderer.setSize(w,h,false);
      render();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) render();
    });
    visibilityObserver.observe(container);
    const contextLost = (event: Event) => {
      event.preventDefault();
      stopped = true;
      setStatus("error");
    };
    renderer.domElement.addEventListener("webglcontextlost",contextLost);
    runtime.current = {
      scene,renderer,camera,controls,product,print,printCanvas,grain,surface,edge,rubber,render,
      view: preset => {
        const p=positions[preset];
        const destination=new THREE.Vector3(...p.position);
        const target=new THREE.Vector3(...p.target);
        if (reducedMotion) {
          transition=null; camera.position.copy(destination); controls.target.copy(target);
          camera.zoom=p.zoom; camera.updateProjectionMatrix(); controls.update(); render();
        } else {
          transition={position:destination,target,zoom:p.zoom,start:performance.now(),fromPosition:camera.position.clone(),fromTarget:controls.target.clone(),fromZoom:camera.zoom};
          render();
        }
      },
      zoom: factor => { cancelTransition(); camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom); camera.updateProjectionMatrix(); render(); },
      rotate: angle => {
        cancelTransition();
        const offset=camera.position.clone().sub(controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0,1,0),angle);
        // A nearly vertical view has a defined heading but little visible orbit.
        camera.position.copy(controls.target).add(offset);
        controls.update(); render();
      },
    };
    resize();
    setReady(true);
    return () => {
      stopped=true; cancelAnimationFrame(raf);
      resizeObserver.disconnect(); visibilityObserver.disconnect();
      controls.removeEventListener("change",render);
      controls.removeEventListener("start",cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost",contextLost);
      disposeObject(scene,false);
      (pedestal.material as THREE.Material).dispose();
      (floor.material as THREE.Material).dispose();
      surface.dispose(); edge.dispose(); rubber.dispose(); print.dispose(); grain.dispose();
      environment?.dispose(); key.shadow.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current=null;
    };
  }, []);

  // Each shape is authored and exported by Blender, with separate material surfaces.
  useEffect(() => {
    const r=runtime.current;
    if (!ready || !r) return;
    let cancelled=false;
    setStatus("loading");
    new GLTFLoader().load(`/models/mat-studio/${shape}.glb`, gltf => {
      if (cancelled || runtime.current!==r) { disposeObject(gltf.scene); return; }
      while (r.product.children.length) {
        const child=r.product.children[0]; r.product.remove(child); disposeObject(child,false);
      }
      gltf.scene.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        const original=child.material as THREE.Material;
        const name=original.name;
        child.material=name==="PU_Surface"?r.surface:name==="PU_Edge"?r.edge:r.rubber;
        original.dispose();
        child.castShadow=true;
        child.receiveShadow=true;
      });
      r.product.add(gltf.scene);
      setStatus("ready");
      r.render();
    },undefined,() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled=true; };
  },[ready,shape]);

  // The 2D editor remains the authoritative design; read its actual engraving
  // nodes (including loaded logos, fitted text, positions and rotations), without
  // selection handles. The same full-resolution finish covers the Blender UV.
  useEffect(() => {
    const r=runtime.current, stage=stageRef.current;
    if (!ready || !r || !stage || !rect.width || !rect.height) return;
    const {x,y,width,height}=rect;
    const layer=stage.getLayers()[0];
    if (!layer) return;
    let frame=0;
    const update=() => {
      if (frame) return;
      frame=requestAnimationFrame(() => {
        frame=0;
        const c=r.printCanvas;
        const cw=768, ch=Math.round(cw*height/width);
        if (c.width!==cw || c.height!==ch) { c.width=cw;c.height=ch; }
        const context=c.getContext("2d");
        if (!context) return;
        context.clearRect(0,0,cw,ch);
        context.fillStyle=finish.type==="solid"?finish.value:"#e7dfd4";
        context.fillRect(0,0,cw,ch);
        const pattern=stage.findOne<Konva.Image>(".mat-surface-image")?.image();
        if (finish.type==="texture" && pattern) context.drawImage(pattern,0,0,cw,ch);
        for (const node of stage.find(".mat-engraving")) {
          const ink=node.toCanvas({x,y,width,height,pixelRatio:cw/width});
          context.drawImage(ink,0,0,cw,ch);
        }
        r.print.needsUpdate=true;
        r.edge.color.set(finish.type==="solid"?finish.value:"#b5aaa1");
        r.render();
      });
    };
    layer.on("draw.matStudio",update);
    update();
    return () => { layer.off("draw.matStudio",update);cancelAnimationFrame(frame); };
  },[ready,stageRef,rect.x,rect.y,rect.width,rect.height,finish]);

  const choose=(view:CameraView) => { setCurrentView(view); runtime.current?.view(view); };
  const buttons = [
    {view:"studio" as const,label:"Estudio",icon:Box},
    {view:"top" as const,label:"Desde arriba",icon:Scan},
    {view:"detail" as const,label:"Detalle",icon:Focus},
  ];
  const buttonClass="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/15 bg-black/15 text-white transition hover:bg-white/15 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40";
  return (
    <div ref={panel} role={expanded ? "dialog" : undefined} aria-modal={expanded || undefined} aria-label={expanded ? "Mat Studio 3D · modo inmersivo" : undefined} className={`overflow-hidden bg-[#262321] text-white ${expanded ? "fixed inset-0 z-[120] flex flex-col rounded-none" : "rounded-2xl"}`}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.26em] text-[#d8b7a6]">Melocotón Move</p>
          <p className="text-sm font-semibold tracking-wide">MAT STUDIO <span className="font-normal text-white/50">/ 3D</span></p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/80">
            <span className={`h-1.5 w-1.5 rounded-full ${status==="ready"?"bg-emerald-300":"bg-[#d8b7a6]"}`} />
            {status==="ready"?"En vivo":"Vista 3D"}
          </div>
          <button ref={expandButton} type="button" onClick={()=>setExpanded(v=>!v)} className={buttonClass} aria-label={expanded?"Salir del modo inmersivo":"Abrir modo inmersivo"} title={expanded?"Salir del modo inmersivo":"Abrir modo inmersivo"}>{expanded?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
        </div>
      </div>
      <div className={`relative ${expanded ? "min-h-0 flex-1" : ""}`}>
        <div ref={host} className={`w-full ${expanded ? "h-full" : "h-[295px] sm:h-[420px] lg:h-[460px]"}`} />
        <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-white/10 bg-black/25 px-2.5 py-2 text-[10px] uppercase tracking-[.14em] backdrop-blur-sm">
          <p className="text-white/60">Acabado</p><p className="mt-1 font-semibold">{finish.label}</p>
        </div>
        {status==="loading" && <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center bg-[#262321]/70"><span className="rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs tracking-wide">Preparando tu mat 3D…</span></div>}
        {status==="error" && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#262321] p-6 text-center"><p className="text-sm">No pudimos cargar la vista 3D en este dispositivo.</p><button type="button" onClick={onFallback} className="rounded-lg bg-white px-4 py-3 text-xs font-bold text-[#262321]">Continuar en 2D</button></div>}
        {status==="ready" && <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
          <button type="button" className={buttonClass} aria-label="Acercar vista 3D" onClick={()=>runtime.current?.zoom(1.18)}><Plus size={17}/></button>
          <button type="button" className={buttonClass} aria-label="Alejar vista 3D" onClick={()=>runtime.current?.zoom(1/1.18)}><Minus size={17}/></button>
          <button type="button" className={buttonClass} aria-label="Restablecer cámara" onClick={()=>choose("studio")}><RotateCcw size={16}/></button>
        </div>}
        {status==="ready" && <p className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-1.5 text-[10px] text-white/80"><Move size={13}/> Arrastra para girar</p>}
      </div>
      <div className="shrink-0 space-y-3 border-t border-white/10 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:p-4">
        <div className="grid grid-cols-3 gap-1.5" aria-label="Ángulos de cámara">
          {buttons.map(({view,label,icon:Icon})=><button key={view} type="button" disabled={status!=="ready"} aria-pressed={currentView===view} onClick={()=>choose(view)} className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition sm:text-xs ${currentView===view?"border-[#d8b7a6] bg-[#d8b7a6] text-[#262321]":"border-white/10 bg-white/5 text-white/80 hover:bg-white/10"} disabled:opacity-40`}><Icon size={17}/>{label}</button>)}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={status!=="ready"} className={buttonClass} aria-label="Girar vista a la izquierda" onClick={()=>runtime.current?.rotate(-Math.PI/6)}><RotateCcw size={15}/></button>
          <button type="button" disabled={status!=="ready"} className={buttonClass} aria-label="Girar vista a la derecha" onClick={()=>runtime.current?.rotate(Math.PI/6)}><RotateCw size={15}/></button>
          <button type="button" onClick={onEdit} className="min-h-11 flex-1 rounded-lg bg-white/10 px-2 text-xs font-semibold text-white transition hover:bg-white/20">Editar grabado en 2D →</button>
        </div>
        <p className="text-[10px] leading-relaxed text-white/50">Modelo a escala real. La iluminación y pantalla pueden variar la percepción del acabado.</p>
      </div>
    </div>
  );
}
