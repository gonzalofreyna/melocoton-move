"use client";

import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { createStudioEnvironment, makeRubberRelief, makeSurfaceGrain } from "./mat-studio/studio-rendering";
import { MAT_DIMENSIONS, type MatShape } from "../lib/mat-config";
import { useState, useEffect, useRef } from "react";
import { HERO_SHAPES, HeroMatFallback } from "./hero-mat-shared";

export default function MatStage({color, shape, onShapeChange, active, reduceMotion}: {color:string;shape:MatShape;onShapeChange:(shape:MatShape)=>void;active:boolean;reduceMotion:boolean}) {
  const host = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<THREE.MeshStandardMaterial|null>(null);
  const renderRef = useRef<(()=>void)|null>(null);
  const latest = useRef(color);
  const latestShape = useRef(shape);
  const touchStart = useRef<number|null>(null);
  useEffect(()=>{latestShape.current=shape;renderRef.current?.();},[shape]);
  const [ready,setReady] = useState(false);
  useEffect(()=>{ latest.current=color; if(reduceMotion)renderRef.current?.(); },[color,reduceMotion]);
  useEffect(()=>{
    const el=host.current;
    if(!el||!active)return;
    let renderer:THREE.WebGLRenderer;
    try { renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"}); } catch { return; }
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled=false;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText="display:block;width:100%;height:100%";
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(35,1,.03,150);
    const env=createStudioEnvironment(renderer);
    scene.environment=env.texture;
    scene.environmentIntensity=1.05;
    scene.add(new THREE.HemisphereLight(0xffffff,0xababb2,.85));
    const sun=new THREE.DirectionalLight(0xfffaf5,1.65);
    sun.position.set(-3,5,2);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.camera.left=-2.5;sun.shadow.camera.right=2.5;sun.shadow.camera.top=2.5;sun.shadow.camera.bottom=-2.5;
    sun.shadow.normalBias=.004;
    sun.shadow.bias=-.00015;
    scene.add(sun);
    const rim=new THREE.DirectionalLight(0xffffff,1.15);rim.position.set(2,3,-3);scene.add(rim);

    const stage=new THREE.Group();scene.add(stage);
    // Same continuous S-fold for all three catalog shapes, using their actual dimensions.
    const makeGeometry=(shape:MatShape)=>{
    const dimensions=MAT_DIMENSIONS[shape];
    const rows=280, cols=48, length=dimensions.height/100, width=dimensions.width/100, radius=width/2, thickness=.005;
    // Integrate the tangent along the neutral axis so the folded sheet retains its actual length.
    const foldProfile=(t:number)=>1.43*Math.exp(-1*((t-.56)/.091)**2)-1.28*Math.exp(-1*((t-.72)/.091)**2)+.48*Math.exp(-1*((t-.87)/.14)**2);
    const curve:{y:number;z:number;angle:number}[]=[];
    let cy=0,cz=-length/2;
    for(let i=0;i<=rows;i++){const t=i/rows,angle=foldProfile(t);if(i>0){const a=foldProfile((i-.5)/rows);cy+=Math.sin(a)*length/rows;cz+=Math.cos(a)*length/rows;}curve.push({y:cy,z:cz,angle});}
    const centerZ=(curve[0].z+curve[rows].z)/2;
    const headRadius=shape==="clasico"?.026:radius;
    const footRadius=shape==="capsula"?radius:.026;
    const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
    for(let side=0;side<2;side++)for(let i=0;i<=rows;i++){
      const z=-length/2+i/rows*length;
      const d=z+length/2;
      const tail=length-d;
      const w=d<headRadius?radius-headRadius+Math.sqrt(Math.max(.00000001,headRadius*headRadius-(headRadius-d)**2)):tail<footRadius?radius-footRadius+Math.sqrt(Math.max(.00000001,footRadius*footRadius-(footRadius-tail)**2)):radius;
      const c=curve[i], normalOffset=side===0?thickness/2:-thickness/2;
      for(let j=0;j<=cols;j++){
        const x=(j/cols*2-1)*w;
        // Small transverse twist makes the highlight diagonal like the reference photograph.
        const twist=x*.15*Math.exp(-1*((i/rows-.68)/.20)**2);
        positions.push(x,c.y+twist+normalOffset*Math.cos(c.angle),c.z-centerZ-normalOffset*Math.sin(c.angle));
        uvs.push(j/cols,i/rows);
      }
    }
    const stride=cols+1, layer=(rows+1)*stride;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*stride+j,b=a+stride;indices.push(a,b,a+1,b,b+1,a+1);}
    const topCount=indices.length;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*stride+j+layer,b=a+stride;indices.push(a,a+1,b,b,a+1,b+1);}
    const bottomCount=indices.length-topCount;
    const boundary:number[]=[];
    for(let j=0;j<=cols;j++)boundary.push(j);
    for(let i=1;i<=rows;i++)boundary.push(i*stride+cols);
    for(let j=cols-1;j>=0;j--)boundary.push(rows*stride+j);
    for(let i=rows-1;i>0;i--)boundary.push(i*stride);
    boundary.forEach((a,i)=>{const b=boundary[(i+1)%boundary.length];indices.push(a,b,a+layer,b,b+layer,a+layer);});
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    geo.addGroup(0,topCount,0);geo.addGroup(topCount,bottomCount,1);geo.addGroup(topCount+bottomCount,indices.length-topCount-bottomCount,1);
    return geo;
    };
    const grain=new THREE.CanvasTexture(makeSurfaceGrain());grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(5,13);
    const artwork=document.createElement("canvas");artwork.width=512;artwork.height=1360;
    const ctx=artwork.getContext("2d")!;ctx.fillStyle="#ffffff";ctx.fillRect(0,0,512,1360);// Tone-on-tone engraved peach emblem, centred on the rounded Bala head.
    ctx.save();
    ctx.translate(256,178);
    ctx.scale(.17,.17);
    ctx.translate(-400,-380);
    const emblem=new Path2D("M 540 68 C 539 89 525 110 492 119 C 466 126 434 121 397 121 C 245 116 123 211 114 361 C 104 483 198 596 322 635 C 344 641 348 660 362 658 C 375 656 382 643 403 642 C 557 630 680 538 682 381 C 685 258 583 181 456 182 C 331 180 245 249 244 368 L 242 400 C 218 364 218 293 245 246 C 299 153 407 122 512 145 C 632 169 700 248 701 367 C 705 532 589 645 413 674 C 390 676 385 693 362 693 C 339 693 332 675 311 666 C 175 623 95 506 99 375 C 102 212 226 91 393 88 C 454 88 502 113 534 72 Z");
    ctx.fillStyle="#777777";ctx.fill(emblem);
    ctx.restore();
    const print=new THREE.CanvasTexture(artwork);print.colorSpace=THREE.SRGBColorSpace;print.flipY=false;print.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const surface=new THREE.MeshPhysicalMaterial({color:latest.current,map:print,roughness:.46,metalness:0,clearcoat:.13,clearcoatRoughness:.48,bumpMap:grain,bumpScale:.00012,side:THREE.DoubleSide});
    surfaceRef.current=surface;
    const rubberRelief=makeRubberRelief(renderer);
    const rubber=new THREE.MeshStandardMaterial({color:"#34302e",roughness:.96,normalMap:rubberRelief.normal,side:THREE.DoubleSide});
    const mats=HERO_SHAPES.map(({id},index)=>{
      const geometry=makeGeometry(id);
      const mat=new THREE.Mesh(geometry,[surface,rubber]);
      mat.rotation.x=Math.PI/2;
      const group=new THREE.Group();group.add(mat);stage.add(group);
      return {id,index,geometry,group};
    });
    let mobile=false;
    const spacing=2*Math.PI/3;
    let carouselAngle=-HERO_SHAPES.findIndex(item=>item.id===latestShape.current)*spacing;
    let orbitFrom=carouselAngle, orbitTo=carouselAngle, orbitStarted=0;
    let lastSelected=latestShape.current;
    const palettes:Record<string,[string,string,string]>={
      "#741D32":["#241325","#a44d61","#f6aa80"],"#D5CEBC":["#302923","#937e63","#f4ce9d"],"#285D48":["#081e26","#21645d","#8cd5c6"],"#F2DADD":["#35213c","#a36b91","#f7b4bc"],"#3D3A3B":["#111a2b","#43546c","#acb9cd"]
    };
    const initial=palettes[latest.current]||palettes["#741D32"];
    const skyDark=new THREE.Color(initial[0]),skyMid=new THREE.Color(initial[1]),skyGlow=new THREE.Color(initial[2]);
    const skyGeo=new THREE.SphereGeometry(65,32,20);
    const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{dark:{value:skyDark},mid:{value:skyMid},glow:{value:skyGlow}},vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vDir;uniform vec3 dark,mid,glow;void main(){vec3 d=normalize(vDir);float h=max(d.y,0.);vec3 c=mix(mid,dark,smoothstep(0.,.42,h));float sun=exp(-pow((d.x)*3.1,2.)-pow((d.y-.025)*5.5,2.));float hot=exp(-pow(d.x*6.,2.)-pow((d.y-.035)*10.,2.));c=mix(c,glow,sun*.94);c+=glow*hot*.20;gl_FragColor=vec4(c,1.); #include <colorspace_fragment>
    }`.replace(" #include","\n#include")});
    const sky=new THREE.Mesh(skyGeo,skyMat);scene.add(sky);
    // Keep the real planar reflection, but shade it with layered directional water normals.
    const oceanGeo=new THREE.PlaneGeometry(100,100);
    const wakeCenters=Array.from({length:4},()=>new THREE.Vector2());
    const wakeTimes=Array<number>(4).fill(-100);
    const wakeAges=Array<number>(4).fill(100);
    const shader={uniforms:{color:{value:new THREE.Color()},tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},time:{value:0},tint:{value:skyMid},glow:{value:skyGlow},depthColor:{value:skyDark},pressureCenter:{value:new THREE.Vector2()},matShadowCenters:{value:Array.from({length:3},()=>new THREE.Vector2())},matShadowStrengths:{value:[1,0,0]},wakeCenters:{value:wakeCenters},wakeAges:{value:wakeAges},detail:{value:1}},fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform float time,detail;
      uniform vec3 tint,glow,depthColor;
      uniform vec2 pressureCenter;
      uniform vec2 matShadowCenters[3];
      uniform float matShadowStrengths[3];
      uniform vec2 wakeCenters[4];
      uniform float wakeAges[4];
      varying vec4 vUv;
      varying vec2 seaPoint;
      varying vec3 worldPoint;
      // Smooth, advected value noise bends the wave fronts instead of repeating stripes.
      float hash21(vec2 p){
        return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
      }
      float waterNoise(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash21(cell),hash21(cell+vec2(1.,0.)),u.x),
          mix(hash21(cell+vec2(0.,1.)),hash21(cell+vec2(1.,1.)),u.x),u.y);
      }
      vec2 waveSlope(vec2 p,vec2 direction,float frequency,float phase,float amplitude){
        float a=dot(p,direction)*frequency+phase;
        // A little harmonic asymmetry gives each crest a rounded, flowing shoulder.
        float resolved=1.-smoothstep(.6,2.8,fwidth(a));
        return direction*(cos(a)+.16*cos(a*2.+.8))*amplitude*resolved;
      }
      void main(){
        vec2 uv=vUv.xy/vUv.w;
        vec2 p=seaPoint;
        vec3 viewDir=normalize(cameraPosition-worldPoint);
        float distanceToEye=length(cameraPosition-worldPoint);
        float nearDetail=1.-smoothstep(3.,16.,distanceToEye);
        // Long, nearly horizontal swells with smaller ripples travelling over them.
        vec2 drift=vec2(time*.055,-time*.075);
        vec2 field=p*vec2(.38,1.05)+drift;
        float bend=waterNoise(field)-.5;
        float secondary=waterNoise(field*1.85+vec2(8.3,4.7))-.5;
        vec2 q=p+vec2(secondary*.45,bend*.62+secondary*.20);
        float variation=.78+.44*waterNoise(p*vec2(.42,.68)-drift);
        vec2 slope=variation*(
          waveSlope(q,vec2(.035,.9994),12.5,-time*1.25,.65)
          +waveSlope(q,vec2(-.12,.993),23.,time*.95,.30)
          +waveSlope(q,vec2(.23,.973),42.,-time*1.65,.15));
        slope+=nearDetail*detail*waveSlope(q,vec2(-.16,.987),61.,time*1.8,.075);
        // Persistent, soft pressure ripples beneath the foreground mat.
        // In world space they are circular; perspective naturally flattens them.
        vec2 pressureDelta=p-pressureCenter;
        float pressureDistance=length(pressureDelta);
        float pressureRadius=.52+.035*sin(time*.7);
        float pressureFront=pressureDistance-pressureRadius;
        float pressureEnvelope=exp(-pow(pressureFront*5.4,2.))*smoothstep(.05,.18,pressureDistance);
        float pressureWave=cos(pressureFront*17.-time*.65)*pressureEnvelope;
        slope+=pressureDelta/max(pressureDistance,.001)*pressureWave*.85;
        for(int i=0;i<4;i++){
          float age=wakeAges[i];
          if(age<4.){
            vec2 delta=p-wakeCenters[i];
            float d=length(delta);
            float front=d-age*.72;
            float envelope=exp(-front*front*12.)*exp(-age*1.1)*smoothstep(0.,.12,d);
            slope+=delta/max(d,.001)*cos(front*30.)*envelope*.48;
          }
        }
        // Stronger normal variation makes a glossy, curved surface reflect different
        // parts of the sky even when the planar reflection itself is a smooth gradient.
        vec3 normal=normalize(vec3(-slope.x*.28,1.,slope.y*.42));
        float fresnel=.045+.955*pow(1.-clamp(dot(normal,viewDir),0.,1.),5.);
        vec3 skyDirection=reflect(-viewDir,normal);
        // Reflect a luminous horizontal horizon and its central light source
        // onto the facets; dark facets reflect the upper sky instead.
        float elevation=abs(skyDirection.y-.025);
        float band=exp(-pow(elevation*4.3,2.));
        float glint=exp(-pow(elevation*10.0,2.));
        float core=exp(-pow(skyDirection.x*2.35,2.));
        float crest=smoothstep(-.45,.38,slope.y);
        float distanceFade=smoothstep(12.,48.,distanceToEye);
        vec3 deep=depthColor*.12;
        vec3 horizonLight=mix(tint,glow,.22+.78*core);
        vec3 water=mix(deep,horizonLight,clamp(band*.78+crest*.29,0.,1.));
        water+=horizonLight*glint*(.20+.88*core);
        // A modest crest gain keeps the horizontal reflections legible even
        // where the reflected sky is otherwise almost a flat colour.
        water*=mix(.34,1.40,crest);
        vec2 distortion=vec2(slope.x*.018,slope.y*.036)*mix(.28,1.,nearDetail);
        vec3 reflected=texture2D(tDiffuse,clamp(uv+distortion,.002,.998)).rgb;
        float reflectivity=mix(.40,.67,fresnel);
        vec3 outColor=mix(water,reflected,reflectivity);
        // Soft contact shadow and a luminous rim anchor the floating object visually.
        float pressureBasin=exp(-pow(pressureDistance/.43,2.));
        float pressureRim=exp(-pow(pressureFront*11.,2.));
        outColor*=1.-pressureBasin*.52;
        outColor+=horizonLight*pressureRim*.23;
        float shadow=0.;
        for(int i=0;i<3;i++){
          vec2 delta=p-matShadowCenters[i];
          delta.y+=.28;
          float footprint=exp(-dot(delta*vec2(3.0,1.65),delta*vec2(3.0,1.65)));
          shadow=max(shadow,footprint*matShadowStrengths[i]);
        }
        outColor*=1.-shadow*.47;
        outColor=mix(outColor,reflected,distanceFade*.42);
        gl_FragColor=vec4(outColor,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,vertexShader:`uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 seaPoint; varying vec3 worldPoint; void main(){seaPoint=position.xy;worldPoint=(modelMatrix*vec4(position,1.)).xyz;vUv=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`};
    const ocean=new Reflector(oceanGeo,{textureWidth:768,textureHeight:768,clipBias:.003,shader});
    ocean.rotation.x=-Math.PI/2;scene.add(ocean);
    const waterUniforms=(ocean.material as THREE.ShaderMaterial).uniforms;
    const haloGeo=new THREE.TorusGeometry(1.05,.008,8,120);
    const haloMat=new THREE.MeshBasicMaterial({color:skyGlow,transparent:true,opacity:.56});
    const halo=new THREE.Mesh(haloGeo,haloMat);halo.position.set(0,1.10,-.75);scene.add(halo);
    const targetColor=new THREE.Color(latest.current);
    const targetDark=new THREE.Color(),targetMid=new THREE.Color(),targetGlow=new THREE.Color();
    const ray=new THREE.Raycaster(), plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
    let lastWake=-100,wakeIndex=0;
    const lastWakePoint=new THREE.Vector2();
    const pointer=new THREE.Vector2(),target=new THREE.Vector2();
    let frame=0,visible=true;
    const move=(event:PointerEvent)=>{
      if(reduceMotion)return;
      const r=el.getBoundingClientRect();
      target.set((event.clientX-r.left)/r.width-.5,(event.clientY-r.top)/r.height-.5);
      ray.setFromCamera(new THREE.Vector2(target.x*2,-target.y*2),camera);
      if(ray.ray.intersectPlane(plane,hit)&&hit.distanceTo(camera.position)<18){
        const now=performance.now()*.001;
        const distance=lastWakePoint.distanceToSquared(new THREE.Vector2(hit.x,-hit.z));
        if(event.type==="pointerdown"||(now-lastWake>.16&&distance>.035)){
          waterUniforms.wakeCenters.value[wakeIndex].set(hit.x,-hit.z);
          wakeTimes[wakeIndex]=now;
          wakeIndex=(wakeIndex+1)%wakeTimes.length;
          lastWakePoint.set(hit.x,-hit.z);
          lastWake=now;
        }
      }
    };
    const leave=()=>target.set(0,0);
    const draw=(ts=0)=>{
      if(!visible)return;
      pointer.lerp(target,.045);
      const t=reduceMotion?0:(ts||performance.now())*.001;
      const p=palettes[latest.current]||initial, blend=reduceMotion?1:.035;
      surface.color.lerp(targetColor.set(latest.current),blend);
      skyDark.lerp(targetDark.set(p[0]),blend);skyMid.lerp(targetMid.set(p[1]),blend);skyGlow.lerp(targetGlow.set(p[2]),blend);
      waterUniforms.tint.value.copy(skyMid);waterUniforms.glow.value.copy(skyGlow);waterUniforms.depthColor.value.copy(skyDark);waterUniforms.time.value=t;for(let i=0;i<wakeTimes.length;i++)waterUniforms.wakeAges.value[i]=Math.max(0,t-wakeTimes[i]);haloMat.color.copy(skyGlow);
      // Orbit continuously from right to left, keeping all three products in the same 3D scene.
      const selected=HERO_SHAPES.findIndex(item=>item.id===latestShape.current);
      const desired=-selected*spacing;
      if(lastSelected!==latestShape.current){
        lastSelected=latestShape.current;
        orbitFrom=carouselAngle;
        orbitTo=orbitFrom+Math.atan2(Math.sin(desired-orbitFrom),Math.cos(desired-orbitFrom));
        orbitStarted=ts||performance.now();
      }
      const progress=reduceMotion?1:Math.min(1,Math.max(0,((ts||performance.now())-orbitStarted)/1650));
      const eased=progress*progress*progress*(progress*(progress*6-15)+10);
      carouselAngle=THREE.MathUtils.lerp(orbitFrom,orbitTo,eased);
      for(const {index,group} of mats){
        const angle=carouselAngle+index*spacing;
        const front=(Math.cos(angle)+1)/2;
        const prominence=Math.pow(front,1.8);
        const side=Math.sin(angle);
        group.visible=true;
        // Wider orbit leaves a visible gap between the foreground and rear silhouettes.
        const lateralRadius=mobile?THREE.MathUtils.clamp(camera.aspect*1.75,.88,1.10):1.38;
        group.position.set(side*lateralRadius,1.23+Math.sin(t*.95+index*.85)*.035-(1-prominence)*.06,-(1-prominence)*(mobile?1.20:1.45));
        group.scale.setScalar(.48+.52*prominence);
        group.rotation.set(pointer.y*.08,-.19+pointer.x*.18-side*.18,-.10+Math.sin(t*.55+index*.7)*.018+side*.10);
      }
      for(const {index,group} of mats){
        waterUniforms.matShadowCenters.value[index].set(group.position.x,-group.position.z);
        waterUniforms.matShadowStrengths.value[index]=group.scale.x;
      }
      const foreground=mats[selected]?.group;
      if(foreground)waterUniforms.pressureCenter.value.set(foreground.position.x,-foreground.position.z);
      camera.lookAt(0,mobile?.92:1.10,0);
      renderer.render(scene,camera);
    };
    const loop=(ts:number)=>{draw(ts);if(visible&&!reduceMotion)frame=requestAnimationFrame(loop);};
    renderRef.current=()=>draw();
    const resize=()=>{
      const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
      camera.aspect=w/h;
      mobile=w<768;
      waterUniforms.detail.value=mobile?.45:1;
      const desktopDistance=Math.max(4.65,4.8/camera.aspect);
      camera.position.set(0,mobile?1.45:1.65,mobile?6.8:desktopDistance);
      camera.fov=mobile?43:38;camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,mobile?1.35:1.75));
      renderer.setSize(w,h,false);draw();
    };
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cancelAnimationFrame(frame);if(visible){if(reduceMotion)draw();else frame=requestAnimationFrame(loop);}});intersection.observe(el);
    el.addEventListener("pointermove",move);el.addEventListener("pointerdown",move);el.addEventListener("pointerleave",leave);
    setReady(true);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();intersection.disconnect();el.removeEventListener("pointermove",move);el.removeEventListener("pointerdown",move);el.removeEventListener("pointerleave",leave);
      mats.forEach(({geometry})=>geometry.dispose());oceanGeo.dispose();ocean.dispose();skyGeo.dispose();skyMat.dispose();haloGeo.dispose();haloMat.dispose();surface.dispose();rubber.dispose();grain.dispose();print.dispose();rubberRelief.normal.dispose();rubberRelief.albedo.dispose();env.dispose();sun.shadow.dispose();renderer.dispose();renderer.domElement.remove();surfaceRef.current=null;renderRef.current=null;setReady(false);};
  },[active,reduceMotion]);
  return <div className="swiper-no-swiping absolute inset-0" onTouchStart={e=>{touchStart.current=e.touches[0]?.clientX??null;}} onTouchEnd={e=>{const start=touchStart.current;touchStart.current=null;if(start===null)return;const delta=(e.changedTouches[0]?.clientX??start)-start;if(Math.abs(delta)<45)return;const index=HERO_SHAPES.findIndex(item=>item.id===shape);onShapeChange(HERO_SHAPES[(index+(delta<0?1:2))%3].id);}}>
    {!ready && <HeroMatFallback color={color} shape={shape}/>}
    <div ref={host} className="absolute inset-0" aria-hidden="true"/>
  </div>;
}

