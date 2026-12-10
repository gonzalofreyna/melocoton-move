"use client";

import { useEffect, useRef, useState, type RefObject, type ReactNode } from "react";
import type Konva from "konva";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Box, Focus, RotateCcw, RotateCw, Scan, Minus, Plus, Move, Maximize2, Minimize2, Sun, Lamp, Moon, ScrollText, Pencil, Check, Palette, Shapes, ShoppingBag, Eye, ArrowRight, Aperture, Layers } from "lucide-react";
import { MAT_DIMENSIONS, type MatShape, type MatFinish } from "../../lib/mat-config";
import { elementCorners, hitElement, type StudioElement } from "./design-layout";
import { createStudioEnvironment, createStudioFloor, applyCatalogMaterial, studioQuality, studioPose, studioFit, positions, lights, prepareRoll, deformRoll, makeShadow, makeRubberRelief, makeSurfaceGrain, type LightPreset, type RollModel, type CameraView } from "./studio-rendering";

type Rect = { x: number; y: number; width: number; height: number };
type Props = {
  shape: MatShape;
  finish: MatFinish;
  stageRef: RefObject<Konva.Stage | null>;
  rect: Rect;
  editing: boolean;
  editor:ReactNode;
  shapePicker:ReactNode;
  finishPicker:ReactNode;
  orderPanel:ReactNode;
  orderAction:ReactNode;
  downloads:ReactNode;
  orderTotal:string;
  quantity:number;
  elements:StudioElement[];
  selectedId:string|null;
  onSelect:(id:string)=>void;
  onMove:(id:string,x:number,y:number)=>void;
  onEditingChange:(editing:boolean)=>void;
  onFallback: () => void;
};
type Runtime = {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  product: THREE.Group;
  print: THREE.CanvasTexture;
  printCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  roughness: THREE.CanvasTexture;
  grain: HTMLCanvasElement;
  surface: THREE.MeshPhysicalMaterial;
  edge: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  rubberEdge: THREE.MeshStandardMaterial;
  render: () => void;
  view: (preset: CameraView) => void;
  zoom: (factor: number) => void;
  rotate: (angle: number) => void;
  setModel: (model: THREE.Object3D) => void;
  setLighting: (preset: LightPreset) => void;
  roll: (rolled: boolean) => void;
  setEditing:(editing:boolean)=>void;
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

export default function MatStudioView({ shape, finish, stageRef, rect, editing, editor, elements, selectedId, onSelect, onMove, onEditingChange, onFallback, shapePicker, finishPicker, orderPanel, orderAction, downloads, orderTotal, quantity }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const editState=useRef({editing,elements,selectedId,onSelect,onMove,shape});
  editState.current={editing,elements,selectedId,onSelect,onMove,shape};
  const expandButton = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  type StudioTab="shape"|"finish"|"engraving"|"view"|"order";
  const [tab,setTab]=useState<StudioTab>("shape");
  const panelBody=useRef<HTMLDivElement>(null);
  const selectTab=(next:StudioTab)=>{
    setTab(next);
    onEditingChange(next==="engraving");
    if ((next==="order"||next==="shape"||next==="finish") && (currentView==="detail"||currentView==="base"||currentView==="surface"||currentView==="roll")) {
      setRolled(false);setCurrentView("studio");runtime.current?.view("studio");
    }
    if(panelBody.current)panelBody.current.scrollTop=0;
  };
  const tabs=[{id:"shape" as const,label:"Forma",icon:Shapes},{id:"finish" as const,label:"Acabado",icon:Palette},{id:"engraving" as const,label:"Grabado",icon:Pencil},{id:"view" as const,label:"Vista",icon:Eye},{id:"order" as const,label:"Pedido",icon:ShoppingBag}];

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
        const buttons = Array.from(panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary") ?? []).filter(el=>el.getClientRects().length>0);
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
  const [lighting, setLighting] = useState<LightPreset>("editorial");
  const [rolled, setRolled] = useState(false);
  const paintedFinish=useRef<string|null>(null);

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
    scene.background = new THREE.Color(lights.editorial.background);
    const mobile=window.matchMedia("(max-width: 639px), (pointer: coarse)").matches;
    const quality=studioQuality(mobile,window.devicePixelRatio,navigator.hardwareConcurrency||4,renderer.capabilities.maxTextureSize);
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = .98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    renderer.domElement.setAttribute("aria-label", "Tapete en 3D. Arrastra para girar y pellizca para acercar. También puedes usar los controles.");
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    let environment: THREE.WebGLRenderTarget | null = null;
    try {
      environment = createStudioEnvironment(renderer);
      scene.environment = environment.texture;
    } catch {
      // Direct lighting remains available if the HDR stage cannot be created.
    }
    scene.environmentIntensity = lights.editorial.environment;

    const camera = new THREE.PerspectiveCamera(36, 1, .03, 30);
    camera.position.set(...positions.studio.position);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = .09;
    controls.minPolarAngle = .001;
    controls.maxPolarAngle = Math.PI / 2 - .045;
    controls.minDistance = .26;
    controls.maxDistance = 7.0;
    controls.rotateSpeed = .65;
    controls.target.set(...positions.studio.target);
    camera.zoom = positions.studio.zoom;
    camera.updateProjectionMatrix();
    controls.update();

    const ambient = new THREE.HemisphereLight("#fff7ef", "#4d4541", lights.editorial.ambient);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(lights.editorial.key, lights.editorial.keyPower);
    key.position.set(...lights.editorial.keyPosition);
    key.castShadow = true;
    const shadowSize = quality.shadowSize;
    key.shadow.mapSize.set(shadowSize,shadowSize);
    Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: .1, far: 10 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -.00006;
    key.shadow.normalBias = .00025;
    key.shadow.radius = lights.editorial.shadowRadius * shadowSize/1024;
    scene.add(key);
    const rim = new THREE.DirectionalLight(lights.editorial.rim, lights.editorial.rimPower);
    rim.position.set(...lights.editorial.rimPosition);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(lights.editorial.fill, lights.editorial.fillPower);
    fill.position.set(0, 1.4, 3);
    scene.add(fill);
    const pool = new THREE.SpotLight("#fff9f1", 5, 12, .87, 1, 2);
    pool.position.set(0,3.4,0);
    pool.target.position.set(0,0,0);
    scene.add(pool,pool.target);

    // The 5 mm laminate now rests on the studio floor; no artificial
    // floating gap. The matching contour shadow supplies soft contact AO.
    const {material:floorMaterial,wood:stageWood}=createStudioFloor();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200),floorMaterial);
    floor.rotation.x=-Math.PI/2;
    floor.position.y=-.0015;
    floor.receiveShadow=true;
    scene.add(floor);
    const shadowMap=makeShadow();
    const contact=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowMap.texture,transparent:true,depthWrite:false,opacity:.88}));
    contact.rotation.x=-Math.PI/2;
    contact.position.set(0,-.0012,0);
    contact.scale.set(.93,2.06,1);
    scene.add(contact);
    const product=new THREE.Group();
    product.position.y=.0007;
    scene.add(product);
    const outlineGeometry=new THREE.BufferGeometry();
    outlineGeometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(12),3).setUsage(THREE.DynamicDrawUsage));
    const outline=new THREE.LineLoop(outlineGeometry,new THREE.LineBasicMaterial({color:"#ffdcac",transparent:true,opacity:1,depthTest:false}));
    const corners=new THREE.Points(outlineGeometry,new THREE.PointsMaterial({color:"#fff6e8",size:7,sizeAttenuation:false,depthTest:false}));
    outline.frustumCulled=corners.frustumCulled=false;outline.renderOrder=100;corners.renderOrder=101;
    outline.visible=corners.visible=false;scene.add(outline,corners);
    const printCanvas = document.createElement("canvas");
    // WebGL texture storage is allocated on first upload; changing its size
    // afterwards can silently retain the old GPU texture. UVs are normalized
    // for every shape, so keep a single atlas size throughout this session.
    printCanvas.width = quality.atlasWidth;
    printCanvas.height = Math.round(printCanvas.width*MAT_DIMENSIONS.clasico.height/MAT_DIMENSIONS.clasico.width);
    const ctx = printCanvas.getContext("2d")!;
    ctx.fillStyle = "#741D32";
    ctx.fillRect(0,0,printCanvas.width,printCanvas.height);
    const print = new THREE.CanvasTexture(printCanvas);
    print.flipY = false; // Blender / glTF UVs, origin at upper-left in image.
    print.colorSpace = THREE.SRGBColorSpace;
    print.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const roughnessCanvas = document.createElement("canvas");
    roughnessCanvas.width=printCanvas.width; roughnessCanvas.height=printCanvas.height;
    const rc=roughnessCanvas.getContext("2d")!;
    rc.fillStyle="#c4c4c4"; rc.fillRect(0,0,roughnessCanvas.width,roughnessCanvas.height);
    const roughness = new THREE.CanvasTexture(roughnessCanvas);
    roughness.flipY=false;
    roughness.anisotropy=print.anisotropy;
    const surface = new THREE.MeshPhysicalMaterial({
      map:print,roughnessMap:roughness,roughness:1,metalness:0,ior:1.46,
      clearcoat:.018,clearcoatRoughness:.88,normalScale:new THREE.Vector2(.70,.70),
      specularIntensity:.48,
    });
    const edge = new THREE.MeshStandardMaterial({ color:"#741D32", roughness:.73, normalScale:new THREE.Vector2(.3,.3) });
    const catalogResponse={value:.48};
    applyCatalogMaterial([surface,edge],catalogResponse);
    const rubber = new THREE.MeshStandardMaterial({ color:"#1e1d1c", roughness:.83, normalScale:new THREE.Vector2(.82,.82) });
    const rubberEdge = new THREE.MeshStandardMaterial({color:"#191817",roughness:.88});
    let disposed=false;
    const loader = new THREE.TextureLoader();
    const loadNormal = (url:string, repeat:[number,number], materials:THREE.MeshStandardMaterial[]) => {
      const tex=loader.load(url,loaded=>{
        if (disposed) {loaded.dispose();return;}
        for (const material of materials) {material.normalMap=loaded;material.needsUpdate=true;}
        render();
      });
      tex.flipY=false;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(...repeat);
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      return tex;
    };
    const puNormal=loadNormal("/models/mat-studio/pu-normal.png",[14,37],[surface]);
    const relief=makeRubberRelief(renderer);
    rubber.normalMap=relief.normal; rubber.map=relief.albedo;
    const grain=makeSurfaceGrain();

    let raf = 0;
    let stopped = false;
    let visible = true;
    let hasSize = false;
    let fit=1, viewZoom=positions.studio.zoom, viewFitThreshold=positions.studio.fitThreshold;
    let model:RollModel|null=null;
    let didIntroduce=false;
    let rollAmount=0;
    let rollTransition:{from:number;to:number;start:number}|null=null;
    let swapStart=0;
    let lightTransition:{start:number;from:typeof lights.editorial;to:typeof lights.editorial}|null=null;
    let activeLight=lights.editorial;
    let contactLength=2.06;
    const applyLight=(from:typeof lights.editorial,to:typeof lights.editorial,t:number) => {
      const mix=(a:number,b:number)=>THREE.MathUtils.lerp(a,b,t);
      const color=(a:string,b:string)=>new THREE.Color(a).lerp(new THREE.Color(b),t);
      (scene.background as THREE.Color).copy(color(from.background,to.background));
      (floor.material as THREE.MeshStandardMaterial).color.copy(color(from.floor,to.floor));
      key.color.copy(color(from.key,to.key)); rim.color.copy(color(from.rim,to.rim)); fill.color.copy(color(from.fill,to.fill));
      key.intensity=mix(from.keyPower,to.keyPower); rim.intensity=mix(from.rimPower,to.rimPower);fill.intensity=mix(from.fillPower,to.fillPower);
      ambient.intensity=mix(from.ambient,to.ambient);scene.environmentIntensity=mix(from.environment,to.environment);
      stageWood.value=mix(from.wood,to.wood);
      key.shadow.radius=mix(from.shadowRadius,to.shadowRadius)*shadowSize/1024;
      renderer.shadowMap.needsUpdate=true;
      key.position.lerpVectors(new THREE.Vector3(...from.keyPosition),new THREE.Vector3(...to.keyPosition),t);
      rim.position.lerpVectors(new THREE.Vector3(...from.rimPosition),new THREE.Vector3(...to.rimPosition),t);
    };
    let transition: { position: THREE.Vector3; target: THREE.Vector3; zoom: number; start: number; fromPosition: THREE.Vector3; fromTarget: THREE.Vector3; fromZoom: number; fitThreshold:number; fromFitThreshold:number } | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const raycaster=new THREE.Raycaster();
    const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    const canvas=renderer.domElement;
    let dragging:{pointer:number;id:string;offsetX:number;offsetY:number}|null=null;
    let moveFrame=0;
    let pendingMove:{id:string;x:number;y:number}|null=null;
    const coords=(event:PointerEvent)=>{
      const bounds=canvas.getBoundingClientRect();
      if(!bounds.width||!bounds.height)return null;
      raycaster.setFromCamera(new THREE.Vector2((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2),camera);
      product.updateWorldMatrix(true,false);
      const top=product.localToWorld(new THREE.Vector3(0,.005,0));
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),top);
      const result=raycaster.ray.intersectPlane(plane,new THREE.Vector3());
      if(!result)return null;
      product.worldToLocal(result);
      const dim=MAT_DIMENSIONS[editState.current.shape];
      return {x:result.x/(dim.width/100)+.5,y:result.z/(dim.height/100)+.5};
    };
    const flushMove=()=>{
      if(pendingMove){const {id,x,y}=pendingMove;pendingMove=null;editState.current.onMove(id,x,y);}
    };
    const queueMove=(id:string,x:number,y:number)=>{
      pendingMove={id,x,y};
      if(!moveFrame)moveFrame=requestAnimationFrame(()=>{moveFrame=0;flushMove();});
    };
    const down=(event:PointerEvent)=>{
      if(!editState.current.editing || !model || Math.abs(rollAmount)>.001 || transition || rollTransition || swapStart || dragging || event.button!==0)return;
      const uv=coords(event);
      if(!uv||uv.x<0||uv.x>1||uv.y<0||uv.y>1)return;
      const {elements,selectedId,onSelect,shape}=editState.current;
      const dim=MAT_DIMENSIONS[shape];
      const selected=elements.find(e=>e.id===selectedId);
      const hit=[...elements].reverse().find(e=>hitElement(e,uv.x,uv.y,dim.width,dim.height,1.8));
      const target=hit??selected;
      if(!target)return;
      event.preventDefault();event.stopImmediatePropagation();
      if(hit)onSelect(hit.id);
      dragging={pointer:event.pointerId,id:target.id,offsetX:hit?uv.x-target.x:0,offsetY:hit?uv.y-target.y:0};
      canvas.setPointerCapture(event.pointerId);
      if(!hit)queueMove(target.id,uv.x,uv.y);
    };
    const move=(event:PointerEvent)=>{
      if(!dragging||dragging.pointer!==event.pointerId)return;
      event.preventDefault();event.stopImmediatePropagation();
      const uv=coords(event);
      if(uv)queueMove(dragging.id,uv.x-dragging.offsetX,uv.y-dragging.offsetY);
    };
    const up=(event:PointerEvent)=>{
      if(!dragging||dragging.pointer!==event.pointerId)return;
      event.preventDefault();event.stopImmediatePropagation();
      cancelAnimationFrame(moveFrame);moveFrame=0;flushMove();
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
      dragging=null;
    };
    canvas.addEventListener("pointerdown",down,true);
    canvas.addEventListener("pointermove",move,true);
    canvas.addEventListener("pointerup",up,true);
    canvas.addEventListener("pointercancel",up,true);
    const syncOutline=()=>{
      const state=editState.current;
      const element=state.elements.find(e=>e.id===state.selectedId);
      outline.visible=corners.visible=!!(state.editing&&element&&model&&Math.abs(rollAmount)<.001);
      if(!outline.visible||!element)return;
      const dim=MAT_DIMENSIONS[state.shape];
      product.updateWorldMatrix(true,false);
      const attribute=outlineGeometry.getAttribute("position") as THREE.BufferAttribute;
      elementCorners(element,dim.width,dim.height).forEach((p,i)=>{
        const world=product.localToWorld(new THREE.Vector3((p.x-.5)*dim.width/100,.006,(p.y-.5)*dim.height/100));
        attribute.setXYZ(i,world.x,world.y,world.z);
      });
      attribute.needsUpdate=true;
    };
    const render = () => {
      if (raf || stopped || !visible || !hasSize) return;
      raf = requestAnimationFrame(now => {
        raf = 0;
        if (transition) {
          const t = Math.min(1, (now-transition.start)/620);
          const eased = t*t*(3-2*t);
          camera.position.lerpVectors(transition.fromPosition, transition.position, eased);
          controls.target.lerpVectors(transition.fromTarget, transition.target, eased);
          viewZoom = THREE.MathUtils.lerp(transition.fromZoom,transition.zoom,eased);
          viewFitThreshold=THREE.MathUtils.lerp(transition.fromFitThreshold,transition.fitThreshold,eased);
          fit=studioFit(camera.aspect,viewFitThreshold);
          camera.zoom=viewZoom*fit;
          camera.updateProjectionMatrix();
          if (t >= 1) transition = null;
        }
        if (lightTransition) {
          const t=Math.min(1,(now-lightTransition.start)/400);
          applyLight(lightTransition.from,lightTransition.to,t*t*(3-2*t));
          if(t>=1){activeLight=lightTransition.to;lightTransition=null;}
        }
        if (rollTransition) {
          const t=Math.min(1,(now-rollTransition.start)/1800);
          const smooth=t*t*t*(t*(t*6-15)+10);
          renderer.shadowMap.needsUpdate=true;
          rollAmount=THREE.MathUtils.lerp(rollTransition.from,rollTransition.to,smooth);
          if(t>=1)rollTransition=null;
        }
        if(model) deformRoll(model,rollAmount);
        product.position.y=.0007;
        // Fade the flat contour out when folding; the mesh shadow then takes over.
        contact.scale.y=contactLength*(1-Math.max(0,rollAmount)*.87-Math.max(0,-rollAmount)*.23);
        contact.position.z=-.91*Math.max(0,rollAmount)*.7-.12*Math.max(0,-rollAmount);
        (contact.material as THREE.MeshBasicMaterial).opacity=.88*(1-Math.min(1,Math.abs(rollAmount)*1.7));
        if(swapStart){
          const t=Math.min(1,(now-swapStart)/420);
          renderer.shadowMap.needsUpdate=true;
          product.scale.setScalar(.965+.035*(1-Math.pow(1-t,3)));
          if(t>=1)swapStart=0;
        }
        syncOutline();
        controls.update();
        renderer.render(scene,camera);
        if (transition || rollTransition || lightTransition || swapStart) render();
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
      fit=studioFit(aspect,viewFitThreshold);
      camera.aspect=aspect;
      camera.zoom=viewZoom*fit;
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
      scene,renderer,camera,controls,product,print,printCanvas,roughnessCanvas,roughness,grain,surface,edge,rubber,rubberEdge,render,
      setModel: object => {
        model=prepareRoll(object);
        const shape=editState.current.shape,dim=MAT_DIMENSIONS[shape];
        const w=dim.width/100,h=dim.height/100;
        shadowMap.update(w,h,shape==="clasico"?.025:w/2,shape==="capsula"?w/2:shape==="bala"?.02:.025);
        contactLength=h+.24;contact.scale.x=w+.24;
        renderer.shadowMap.needsUpdate=true;
        if(!didIntroduce && !reducedMotion && !editState.current.editing) {
          // Short, one-time product reveal on opening the studio; no autoplay
          // loop, and users with reduced motion see the final flat mat directly.
          rollAmount=.66;
          rollTransition={from:rollAmount,to:0,start:performance.now()};
        }
        didIntroduce=true;
        deformRoll(model,rollAmount);
        if(!reducedMotion)swapStart=performance.now();
        render();
      },
      setEditing: value=>{
        controls.enabled=!value;
        catalogResponse.value=value?.20:.48;
        if(!value&&dragging){
          if(canvas.hasPointerCapture(dragging.pointer))canvas.releasePointerCapture(dragging.pointer);
          dragging=null;cancelAnimationFrame(moveFrame);moveFrame=0;pendingMove=null;
        }
        render();
      },
      setLighting: preset => {
        const to=lights[preset];
        if(reducedMotion){applyLight(to,to,1);activeLight=to;lightTransition=null;}
        else {
          const from=lightTransition?{background:(scene.background as THREE.Color).getStyle(),floor:floorMaterial.color.getStyle(),key:key.color.getStyle(),rim:rim.color.getStyle(),fill:fill.color.getStyle(),keyPower:key.intensity,rimPower:rim.intensity,fillPower:fill.intensity,ambient:ambient.intensity,environment:scene.environmentIntensity,keyPosition:key.position.toArray(),rimPosition:rim.position.toArray(),wood:stageWood.value,shadowRadius:key.shadow.radius*1024/shadowSize}:activeLight;
          lightTransition={from,to,start:performance.now()};
        }
        render();
      },
      roll: value => {
        const to=value ? .84 : 0;
        if(reducedMotion||Math.abs(rollAmount-to)<.0001){rollAmount=to;rollTransition=null;renderer.shadowMap.needsUpdate=true;}
        else rollTransition={from:rollAmount,to,start:performance.now()};
        render();
      },
      view: preset => {
        const pose=preset==="detail"||preset==="base"?-1:preset==="roll"?.84:0;
        if(reducedMotion||Math.abs(rollAmount-pose)<.0001){rollAmount=pose;rollTransition=null;renderer.shadowMap.needsUpdate=true;}
        else rollTransition={from:rollAmount,to:pose,start:performance.now()};
        const state=editState.current;
        const element=state.elements.find(item=>item.id===state.selectedId)??state.elements[0];
        const {destination,target,zoom,fitThreshold}=studioPose(preset,MAT_DIMENSIONS[state.shape],element);
        if (reducedMotion) {
          transition=null; camera.position.copy(destination); controls.target.copy(target);
          viewZoom=zoom;viewFitThreshold=fitThreshold;fit=studioFit(camera.aspect,viewFitThreshold);camera.zoom=viewZoom*fit; camera.updateProjectionMatrix(); controls.update(); render();
        } else {
          transition={position:destination,target,zoom,start:performance.now(),fromPosition:camera.position.clone(),fromTarget:controls.target.clone(),fromZoom:viewZoom,fitThreshold,fromFitThreshold:viewFitThreshold};
          render();
        }
      },
      zoom: factor => {
        cancelTransition();
        const offset=camera.position.clone().sub(controls.target);
        offset.setLength(THREE.MathUtils.clamp(offset.length()/factor,controls.minDistance,controls.maxDistance));
        camera.position.copy(controls.target).add(offset);controls.update();render();
      },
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
      disposed=true; stopped=true; cancelAnimationFrame(raf);cancelAnimationFrame(moveFrame);
      canvas.removeEventListener("pointerdown",down,true);canvas.removeEventListener("pointermove",move,true);
      canvas.removeEventListener("pointerup",up,true);canvas.removeEventListener("pointercancel",up,true);
      scene.remove(outline,corners);outlineGeometry.dispose();outline.material.dispose();corners.material.dispose();
      resizeObserver.disconnect(); visibilityObserver.disconnect();
      controls.removeEventListener("change",render);
      controls.removeEventListener("start",cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost",contextLost);
      disposeObject(scene,false);
      (floor.material as THREE.Material).dispose();
      (contact.material as THREE.Material).dispose(); shadowMap.texture.dispose();
      surface.dispose(); edge.dispose(); rubber.dispose(); rubberEdge.dispose();print.dispose();roughness.dispose();puNormal.dispose();relief.normal.dispose();relief.albedo.dispose();
      environment?.dispose(); key.shadow.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current=null;
    };
  }, []);

  const wasEditing=useRef(false);
  useEffect(()=>{
    const r=runtime.current;
    if(!ready||!r)return;
    r.setEditing(editing);
    if(editing){
      setRolled(false);r.roll(false);setCurrentView("top");r.view("top");
    }else if(wasEditing.current){
      setCurrentView("studio");r.view("studio");
    }
    wasEditing.current=editing;
  },[ready,editing]);
  useEffect(()=>{runtime.current?.render();},[elements,selectedId,editing]);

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
        child.material=name==="PU_Surface"?r.surface:name==="PU_Edge"?r.edge:name==="Rubber_Edge"?r.rubberEdge:r.rubber;
        original.dispose();
        child.castShadow=true;
        child.receiveShadow=true;
      });
      r.product.add(gltf.scene);
      r.setModel(gltf.scene);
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
    let frame=0,fadeFrame=0;
    // Load the selected decorative bitmap directly from the catalog. It is
    // independent of React-Konva's asynchronous image-node lifecycle, so
    // switching finishes rapidly cannot leave a stale pattern on the mesh.
    const pattern=finish.type==="texture"?new Image():null;
    const targetCanvas=document.createElement("canvas");
    const mask=document.createElement("canvas");
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const update=() => {
      if (frame) return;
      frame=requestAnimationFrame(() => {
        frame=0;
        if(pattern && (!pattern.complete || !pattern.naturalWidth)) return;
        const c=r.printCanvas;
        const cw=c.width,ch=c.height;
        const key=finish.type+":"+finish.value;
        const changed=paintedFinish.current!==null && paintedFinish.current!==key;
        const previous=changed&&!reduce?document.createElement("canvas"):null;
        if(previous) {
          previous.width=c.width;previous.height=c.height;
          previous.getContext("2d")?.drawImage(c,0,0);
        }
        cancelAnimationFrame(fadeFrame);fadeFrame=0;
        if(targetCanvas.width!==cw||targetCanvas.height!==ch){targetCanvas.width=cw;targetCanvas.height=ch;}
        const context=targetCanvas.getContext("2d");
        const output=c.getContext("2d");
        const rough=r.roughnessCanvas;
        const roughContext=rough.getContext("2d");
        if (!context || !roughContext || !output) return;
        roughContext.fillStyle="#c4c4c4";roughContext.fillRect(0,0,cw,ch);
        if(mask.width!==cw||mask.height!==ch){mask.width=cw;mask.height=ch;}
        const maskContext=mask.getContext("2d")!;
        maskContext.globalCompositeOperation="source-over";
        maskContext.clearRect(0,0,cw,ch);
        context.fillStyle=finish.type==="solid"?finish.value:"#e7dfd4";
        context.fillRect(0,0,cw,ch);
        if (finish.type==="texture" && pattern) context.drawImage(pattern,0,0,cw,ch);
        const grainPattern=context.createPattern(r.grain,"repeat");
        if(grainPattern){
          context.save();context.globalCompositeOperation="soft-light";context.globalAlpha=.085;
          context.fillStyle=grainPattern;context.fillRect(0,0,cw,ch);context.restore();
        }
        for (const node of stage.find(".mat-engraving")) {
          const ink=node.toCanvas({x,y,width,height,pixelRatio:cw/width});
          context.drawImage(ink,0,0,cw,ch);
          maskContext.drawImage(ink,0,0,cw,ch);
        }
        maskContext.globalCompositeOperation="source-in";
        maskContext.fillStyle="#e0e0e0";maskContext.fillRect(0,0,cw,ch);
        roughContext.drawImage(mask,0,0,cw,ch);
        r.roughness.needsUpdate=true;
        paintedFinish.current=key;
        const edgeTarget=new THREE.Color(finish.type==="solid"?finish.value:"#b5aaa1");
        const edgeFrom=r.edge.color.clone();
        const paint=(opacity:number)=>{
          output.globalAlpha=1;
          if(previous&&opacity<1){
            output.drawImage(previous,0,0,cw,ch);
            output.globalAlpha=opacity;
          }
          output.drawImage(targetCanvas,0,0,cw,ch);
          output.globalAlpha=1;
          r.edge.color.lerpColors(edgeFrom,edgeTarget,opacity);
          r.print.needsUpdate=true;
          r.render();
        };
        if(previous){
          const start=performance.now();
          const step=(now:number)=>{
            const t=Math.min(1,(now-start)/240);
            paint(t*t*(3-2*t));
            if(t<1)fadeFrame=requestAnimationFrame(step);
            else fadeFrame=0;
          };
          fadeFrame=requestAnimationFrame(step);
        }else paint(1);
      });
    };
    layer.on("draw.matStudio",update);
    if(pattern){pattern.onload=update;pattern.src=finish.value;}
    update();
    return () => {
      if(pattern)pattern.onload=null;
      layer.off("draw.matStudio",update);cancelAnimationFrame(frame);cancelAnimationFrame(fadeFrame);
    };

  },[ready,stageRef,rect.x,rect.y,rect.width,rect.height,finish]);

  const choose=(view:CameraView) => {
    setCurrentView(view);
    if (rolled && view!=="roll") {setRolled(false);runtime.current?.roll(false);}
    runtime.current?.view(view);
  };
  const chooseLight=(preset:LightPreset) => {setLighting(preset);runtime.current?.setLighting(preset);};
  const toggleRoll=() => {
    const next=!rolled;setRolled(next);
    runtime.current?.roll(next);
    setCurrentView(next?"roll":"studio");
    runtime.current?.view(next?"roll":"studio");
  };
  const buttons = [
    {view:"studio" as const,label:"Estudio",icon:Box},
    {view:"top" as const,label:"Desde arriba",icon:Scan},
    {view:"detail" as const,label:"Detalle",icon:Focus},
    {view:"base" as const,label:"Caucho",icon:Layers},
    {view:"surface" as const,label:"Grabado",icon:Aperture},
  ];
  const buttonClass="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/15 bg-black/15 text-white transition hover:bg-white/15 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40";
  const viewportButtonClass=buttonClass+" !border-white/25 !bg-[#262321]/75 backdrop-blur-sm hover:!bg-[#262321]/90";
  return (
    <div ref={panel} role={expanded ? "dialog" : undefined} aria-modal={expanded || undefined}
      aria-label={expanded ? "Mat Studio 3D · modo inmersivo" : "Mat Studio 3D"}
      className={`overflow-hidden bg-[#262321] text-white lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:grid-rows-[auto_minmax(0,1fr)] ${expanded?"fixed inset-0 z-[120] flex flex-col rounded-none":"rounded-2xl"}`}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3 lg:col-span-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.26em] text-[#d8b7a6]">Melocotón Move</p>
          <p className="text-lg font-semibold leading-tight tracking-wide">MAT STUDIO</p>
          <p className="text-[11px] font-normal leading-tight text-[#c4b4aa]">Make it yours.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/80">
            <span className={`h-1.5 w-1.5 rounded-full ${status==="ready"?"bg-emerald-300":"bg-[#d8b7a6]"}`} />
            {status==="ready"?"En vivo":"Vista 3D"}
          </div>
          <button ref={expandButton} type="button" onClick={()=>setExpanded(v=>!v)} className={buttonClass} aria-label={expanded?"Salir del modo inmersivo":"Abrir modo inmersivo"} title={expanded?"Salir del modo inmersivo":"Abrir modo inmersivo"}>{expanded?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
        </div>
      </div>
      <div className={`relative min-w-0 ${expanded ? "min-h-0 flex-1" : ""}`}>
        <div ref={host} className={`w-full ${expanded ? "h-full" : "h-[320px] sm:h-[460px] lg:h-[610px]"}`} />
        <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-white/15 bg-[#262321]/75 px-2.5 py-2 text-[10px] uppercase tracking-[.14em] backdrop-blur-sm">
          <p className="text-white/60">{shape==="capsula"?"Cápsula":shape==="clasico"?"Clásico":"Bala"} · {MAT_DIMENSIONS[shape].height} × {MAT_DIMENSIONS[shape].width} cm</p><p className="mt-1 font-semibold">{finish.label}</p>
        </div>
        {status==="loading" && <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center bg-[#262321]/70"><span className="rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs tracking-wide">Preparando tu mat 3D…</span></div>}
        {status==="error" && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#262321] p-6 text-center"><p className="text-sm">No pudimos cargar la vista 3D en este dispositivo.</p><button type="button" onClick={onFallback} className="rounded-lg bg-white px-4 py-3 text-xs font-bold text-[#262321]">Continuar en 2D</button></div>}
        {status==="ready" && <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
          <button type="button" className={viewportButtonClass} aria-label="Acercar vista 3D" onClick={()=>runtime.current?.zoom(1.18)}><Plus size={17}/></button>
          <button type="button" className={viewportButtonClass} aria-label="Alejar vista 3D" onClick={()=>runtime.current?.zoom(1/1.18)}><Minus size={17}/></button>
          <button type="button" className={viewportButtonClass} aria-label="Restablecer cámara" onClick={()=>choose(editing?"top":"studio")}><RotateCcw size={16}/></button>
        </div>}
        {status==="ready" && (currentView==="detail"||currentView==="base"||currentView==="surface")&&!editing?<div className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-70px)] rounded-lg border border-white/15 bg-[#262321]/80 px-3 py-2 backdrop-blur-sm">
          <p className="text-[11px] font-semibold text-[#f2d7c7]">{currentView==="surface"?"Superficie y grabado láser":currentView==="base"?"Base de caucho natural":"Construcción de doble capa"}</p>
          <p className="text-[10px] text-white/85">{currentView==="surface"?"Microtextura mate · grabado oscuro":currentView==="base"?"Relieve antideslizante en zigzag":"Poliuretano mate · caucho natural · 5 mm"}</p>
        </div>:status==="ready"&&<p className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-1.5 rounded-md bg-[#262321]/75 px-2 py-1 text-[10px] text-white/95 backdrop-blur-sm"><Move size={13}/> {editing?"Toca o arrastra el grabado":"Arrastra para girar"}</p>}
      </div>
      <aside aria-label="Controles de Mat Studio"
        className={`flex min-h-0 min-w-0 shrink-0 flex-col border-t border-white/10 lg:border-l lg:border-t-0 ${expanded?(tab==="order"?"max-h-[57dvh] lg:max-h-none":"max-h-[50dvh] lg:max-h-none"):(tab==="order"?"max-h-[420px] sm:max-h-[440px] lg:max-h-[610px]":"max-h-[360px] sm:max-h-[440px] lg:max-h-[610px]")}`}>
        <nav aria-label="Configurar mat" className="grid shrink-0 grid-cols-5 gap-1 border-b border-white/10 p-2">
          {tabs.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>selectTab(id)}
            className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] font-semibold transition focus-visible:outline focus-visible:outline-[#d8b7a6] ${tab===id?"bg-[#d8b7a6] text-[#262321]":"text-white/70 hover:bg-white/10"}`}><Icon size={17}/>{label}</button>)}
        </nav>
        <div ref={panelBody} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          {tab==="shape"&&<>{shapePicker}<button type="button" onClick={()=>selectTab("finish")} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#d8b7a6]/40 bg-[#d8b7a6]/10 text-xs font-semibold text-[#f2d7c7]">Elegir acabado <ArrowRight size={15}/></button></>}
          {tab==="finish"&&<>{finishPicker}<button type="button" onClick={()=>selectTab("engraving")} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#d8b7a6]/40 bg-[#d8b7a6]/10 text-xs font-semibold text-[#f2d7c7]">Personalizar grabado <ArrowRight size={15}/></button></>}
          {tab==="engraving"&&<>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div><p className="text-sm font-semibold">Personaliza tu mat</p><p className="text-[11px] text-white/60">Coloca tus elementos directamente en 3D.</p></div>
          <button type="button" onClick={()=>selectTab("view")} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[#d8b7a6] px-3 text-xs font-bold text-[#262321]"><Check size={15}/> Listo</button>
        </div>
        {editor}

          </>}
          {tab==="view"&&<>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[.17em] text-[#dfc8b9]">Iluminación</p>
          <div role="group" aria-label="Iluminación del estudio" className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {([{id:"editorial",label:"Editorial",icon:Lamp},{id:"daylight",label:"Natural",icon:Sun},{id:"raking",label:"Rasante",icon:Moon},{id:"pilates",label:"Pilates",icon:Sun}] as const).map(({id,label,icon:Icon})=><button key={id} type="button" disabled={status!=="ready"} aria-pressed={lighting===id} onClick={()=>chooseLight(id)} className={`flex min-h-9 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition ${lighting===id?"border-[#d8b7a6] bg-[#d8b7a6]/15 text-[#f2d7c7]":"border-white/10 text-white/70 hover:bg-white/10"}`}><Icon size={13}/>{label}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1" aria-label="Ángulos de cámara">
          {buttons.map(({view,label,icon:Icon})=><button key={view} type="button" disabled={status!=="ready"} aria-pressed={currentView===view} onClick={()=>choose(view)} className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition sm:text-xs ${currentView===view?"border-[#d8b7a6] bg-[#d8b7a6] text-[#262321]":"border-white/10 bg-white/5 text-white/80 hover:bg-white/10"} disabled:opacity-40`}><Icon size={17}/>{label}</button>)}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={status!=="ready"} className={buttonClass} aria-label="Girar vista a la izquierda" onClick={()=>runtime.current?.rotate(-Math.PI/6)}><RotateCcw size={15}/></button>
          <button type="button" disabled={status!=="ready"} className={buttonClass} aria-label="Girar vista a la derecha" onClick={()=>runtime.current?.rotate(Math.PI/6)}><RotateCw size={15}/></button>
          <button type="button" disabled={status!=="ready"} aria-pressed={rolled} onClick={toggleRoll} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#d8b7a6]/40 bg-[#d8b7a6]/10 px-2 text-xs font-semibold text-[#f2d7c7] transition hover:bg-[#d8b7a6]/20 disabled:opacity-40"><ScrollText size={15}/>{rolled?"Extender":"Enrollar"}</button>
          <button type="button" onClick={()=>selectTab("engraving")} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#d8b7a6] px-2 text-xs font-semibold text-[#262321] transition hover:bg-[#e9cbb9]"><Pencil size={15}/> Personalizar</button>
        </div>
        <p className="text-[10px] leading-relaxed text-white/50">Detalle y Caucho muestran el doblez en 3D. Grabado acerca la superficie. Pilates simula un suelo de madera con luz natural; colores y materiales ilustrativos.</p>

          {downloads}
          </>}
          {tab==="order"&&orderPanel}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#262321] p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-4">
          <div className="min-w-0"><p className="text-[10px] text-white/60">{quantity} {quantity===1?"mat":"mats"} · Envío gratis</p><p className="text-base font-bold tabular-nums">{orderTotal}</p></div>
          {tab==="order"?orderAction:<button type="button" onClick={()=>selectTab("order")} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[#d8b7a6] px-3 text-xs font-bold text-[#262321] hover:bg-[#e9cbb9]"><ShoppingBag size={16}/> Revisar pedido</button>}
        </div>
      </aside>
    </div>
  );
}
