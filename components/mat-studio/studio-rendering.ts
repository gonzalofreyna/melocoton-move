import * as THREE from "three";

/** A synthetic HDR light stage: large photographic softboxes reflected by the
 * material, not a painted-on highlight. All units are metres / linear RGB. */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(.15, .145, .14);
  const box = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(.15,.145,.14), side: THREE.BackSide }));
  studio.add(box);
  const cards: THREE.Mesh[] = [];
  function card(w: number, h: number, p: [number,number,number], light: [number,number,number]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({color: new THREE.Color(...light), side: THREE.DoubleSide}));
    mesh.position.set(...p);
    mesh.lookAt(0,0,0);
    studio.add(mesh); cards.push(mesh);
  }
  card(4.6, 3.0, [-2.8, 3.0, 1.5], [3.1,3.05,3.0]);
  card(1.3, 4.3, [2.7, 2.3, -1.6], [2.5,2.56,2.65]);
  card(2.0, 1.6, [0.3, 4.4, -2.0], [1.6,1.58,1.52]);
  card(3.1, .75, [-1.5, .8, -4.1], [1.0,.96,.9]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(studio,.035);
  } finally {
    pmrem.dispose();
    for (const mesh of [box,...cards]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
  }
}

export type LightPreset = "editorial" | "daylight" | "raking" | "pilates";
type Lighting = {
  background: string; floor: string; key: string; rim: string; fill: string;
  keyPower: number; rimPower: number; fillPower: number; ambient: number; environment: number;
  keyPosition: [number,number,number]; rimPosition: [number,number,number];
  wood: number; shadowRadius:number;
};
export const lights: Record<LightPreset,Lighting> = {
  editorial: {background:"#c6b9ad",floor:"#c9b9ac",key:"#fff9f2",rim:"#f0f3ff",fill:"#fff6ed",
    keyPower:1.45,rimPower:.62,fillPower:.22,ambient:.55,environment:.65,
    keyPosition:[-2.1,4.5,1.8],rimPosition:[2.2,2.8,-2.7],wood:0,shadowRadius:5},
  daylight: {background:"#dddcd7",floor:"#ddd9d2",key:"#ffffff",rim:"#f3f6ff",fill:"#ffffff",
    keyPower:1.27,rimPower:.38,fillPower:.30,ambient:.70,environment:.66,
    keyPosition:[-3,4.2,2.2],rimPosition:[2.2,3.0,-2.7],wood:0,shadowRadius:5},
  raking: {background:"#242221",floor:"#514a46",key:"#fff8ed",rim:"#e4ebff",fill:"#e5e5e5",
    keyPower:2.05,rimPower:1.25,fillPower:.12,ambient:.29,environment:.48,
    keyPosition:[-3.4,.85,1.1],rimPosition:[2,1.25,-2.8],wood:0,shadowRadius:3},
  pilates: {background:"#cbb9a0",floor:"#c9ad8e",key:"#fff3dc",rim:"#f9f5ed",fill:"#fff9f0",
    keyPower:1.6,rimPower:.34,fillPower:.25,ambient:.61,environment:.62,
    keyPosition:[-3.8,3.8,1.6],rimPosition:[2.2,3,-2.7],wood:1,shadowRadius:4},
};

export type CameraView = "studio" | "top" | "detail" | "base" | "surface" | "roll";
export const positions: Record<CameraView, { position: [number,number,number]; target: [number,number,number]; zoom:number; fitThreshold:number }> = {
  studio: {position:[1.48,1.78,2.15],target:[-.035,.025,.035],zoom:1.13,fitThreshold:1.05},
  top: {position:[0,3.5,.002],target:[0,.05,0],zoom:1.05,fitThreshold:0.55},
  detail: {position:[1.23,.66,.63],target:[0,.12,.23],zoom:.98,fitThreshold:0.87},
  base: {position:[.43,.40,.52],target:[.07,.23,.20],zoom:1.34,fitThreshold:0.87},
  surface: {position:[.22,.29,.36],target:[0,.008,0],zoom:1.20,fitThreshold:0.87},
  roll: {position:[1.25,.92,-1.75],target:[0,.10,-.53],zoom:1.28,fitThreshold:0.87},
};

/** Macro view follows the selected engraving, even near either capsule end. */
export function studioPose(view:CameraView,dim:{width:number;height:number},element?:{x:number;y:number}){
  const pose=positions[view];
  const destination=new THREE.Vector3(...pose.position);
  const target=new THREE.Vector3(...pose.target);
  if(view==="surface"&&element){
    const offset=new THREE.Vector3((element.x-.5)*dim.width/100,0,(element.y-.5)*dim.height/100);
    target.add(offset);destination.add(offset);
  }
  return {destination,target,zoom:pose.zoom,fitThreshold:pose.fitThreshold};
}

export const studioFit=(aspect:number,threshold:number)=>Math.min(1,aspect/threshold);

/** Resolution budget: no extra postprocessing passes; keep touch interaction responsive. */
export function studioQuality(mobile:boolean,dpr:number,cores:number,maxTextureSize:number){
  const modest=cores<=4||maxTextureSize<4096;
  return {pixelRatio:Math.min(dpr||1,modest?1.25:mobile?1.5:2),
    shadowSize:!mobile&&!modest?2048:1024,atlasWidth:!mobile&&!modest?1024:768};
}

/** A physically scaled timber appearance and soft studio gradient on the same
 * floor, adjustable without adding scene meshes, downloads or render passes. */
export function createStudioFloor() {
  const wood={value:0};
  const material=new THREE.MeshStandardMaterial({color:lights.editorial.floor,roughness:.94,metalness:0});
  material.onBeforeCompile=shader=>{
    shader.uniforms.stageWood=wood;
    shader.vertexShader="varying vec2 stageCoord;\n"+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nstageCoord = position.xy;");
    shader.fragmentShader="varying vec2 stageCoord;\nuniform float stageWood;\n"+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float radial = exp(-dot(stageCoord, stageCoord) * 0.42);
      float gradient = mix(0.63, 1.08, radial);
      if(stageWood > 0.001) {
        vec2 board = vec2(stageCoord.x / 0.19, stageCoord.y / 1.35);
        float row = floor(board.x);
        float shift = fract(sin(row * 127.1) * 43758.5453);
        board.y += shift;
        float boardId = fract(sin(row * 23.17 + floor(board.y) * 74.9) * 19463.79);
        vec2 edgeDist = min(fract(board), 1.0 - fract(board));
        float seamX = smoothstep(0.002, max(0.016, fwidth(board.x)), edgeDist.x);
        float seamY = smoothstep(0.001, max(0.004, fwidth(board.y)), edgeDist.y);
        float grainCoord = stageCoord.x * 480.0 + sin(stageCoord.y * 13.0 + shift*5.0) * 1.3;
        float grain = sin(grainCoord) * sin(stageCoord.y * 4.0 + grainCoord * 0.09);
        float plank = (0.93 + boardId * 0.13 + grain * 0.026) * mix(0.70,1.0,seamX*seamY);
        float sun = smoothstep(-0.05, 0.19, stageCoord.x + stageCoord.y*0.47 + 0.9);
        float windowLight = mix(0.88,1.09,sun);
        gradient = mix(gradient, plank * windowLight, stageWood);
      }
      diffuseColor.rgb *= gradient;`);
  };
  material.customProgramCacheKey=()=>"mat-studio-stage-v6";
  return {material,wood};
}

/** Neutral luminance response retains catalog hue while showing PBR relief.
 * Strong colored lighting is deliberately not baked into the artwork. */
export function applyCatalogMaterial(materials:THREE.MeshStandardMaterial[],catalogResponse:{value:number}){
  for (const material of materials) {
      material.toneMapped = false;
      material.customProgramCacheKey=()=>"catalog-neutral-v6";
      material.onBeforeCompile = shader => {
        shader.uniforms.catalogResponse=catalogResponse;
        shader.fragmentShader="uniform float catalogResponse;\n"+shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float catalogLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float litLuma = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          float shade = clamp((litLuma + 0.003) / (catalogLuma + 0.003), 0.58, 1.40);
          // Preserve the catalog hue and give the material restrained neutral highlights.
          float microSpec = min(dot(totalSpecular, vec3(0.2126, 0.7152, 0.0722)), 0.018);
          outgoingLight = diffuseColor.rgb * mix(1.0, shade, catalogResponse) + vec3(microSpec * catalogResponse * 0.25);
          #include <opaque_fragment>`
        );
      };
    }
}

type DeformMesh = {
  mesh: THREE.Mesh;
  position: Float32Array;
  normal: Float32Array;
};

export type RollModel = { meshes: DeformMesh[]; length: number; last: number };

export function prepareRoll(model: THREE.Object3D): RollModel {
  const meshes: DeformMesh[] = [];
  let low = Infinity, high = -Infinity;
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const pos=child.geometry.getAttribute("position") as THREE.BufferAttribute;
    const norm=child.geometry.getAttribute("normal") as THREE.BufferAttribute;
    if (!pos || !norm) return;
    pos.setUsage(THREE.DynamicDrawUsage); norm.setUsage(THREE.DynamicDrawUsage);
    const position=new Float32Array(pos.array);
    const normal=new Float32Array(norm.array);
    for (let i=2;i<position.length;i+=3) {
      low=Math.min(low,position[i]); high=Math.max(high,position[i]);
    }
    // Bounds change every frame; conservative bounds for the whole bend.
    child.frustumCulled=false;
    meshes.push({mesh:child,position,normal});
  });
  return {meshes,length:Number.isFinite(high-low)?high-low:1.82,last:NaN};
}

/** The cross-section follows an Archimedean spiral, with 5.5 mm between turns.
 * The PU remains on the inside and the UVs do not move relative to the surface. */
export function deformRoll(model: RollModel, amount: number) {
  if (Math.abs(model.last-amount)<1e-5) return;
  model.last=amount;
  if(amount<-.0001){deformFold(model,-amount);return;}
  const wound=model.length*amount;
  const start=model.length/2-wound;
  const k=.0055/(2*Math.PI);
  const inner=.047;
  const outer=Math.sqrt(inner*inner+2*k*wound);
  for (const {mesh, position, normal} of model.meshes) {
    const positions=mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normals=mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let i=0;i<positions.count;i++) {
      const j=i*3;
      const x=position[j],y=position[j+1],z=position[j+2];
      const s=z-start;
      if (amount<.001 || s<=0) {
        positions.setXYZ(i,x,y,z);
        normals.setXYZ(i,normal[j],normal[j+1],normal[j+2]);
        continue;
      }
      const radius=Math.sqrt(Math.max(inner*inner,outer*outer-2*k*s));
      const theta=2*s/(outer+radius);
      const sin=Math.sin(theta),cos=Math.cos(theta);
      // Neutral axis is 2.5 mm from the bottom of the real 5 mm laminate.
      const h=y-.0025;
      positions.setXYZ(i,x,.0025+outer-radius*cos+h*cos,start+radius*sin-h*sin);
      const ny=normal[j+1],nz=normal[j+2];
      normals.setXYZ(i,normal[j],ny*cos+nz*sin,nz*cos-ny*sin);
    }
    positions.needsUpdate=true;
    normals.needsUpdate=true;
  }
}

/** A single relaxed 172° fold exposes the actual underside without swapping
 * the model or its artwork. The neutral axis keeps all 5 mm of the laminate.
 * Arc length stays constant as the bend opens and closes. */
function deformFold(model:RollModel, progress:number){
  const start=model.length/2-.69, arcLength=.46;
  const turn=Math.PI*.96*progress, radius=arcLength/Math.max(turn,1e-6);
  for(const {mesh,position,normal} of model.meshes){
    const positions=mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normals=mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    for(let i=0;i<positions.count;i++){
      const j=i*3,x=position[j],y=position[j+1],z=position[j+2],s=z-start;
      if(s<=0||progress<.0001){positions.setXYZ(i,x,y,z);normals.setXYZ(i,normal[j],normal[j+1],normal[j+2]);continue;}
      const a=Math.min(s,arcLength),tail=Math.max(0,s-arcLength),angle=a/radius;
      const sin=Math.sin(angle),cos=Math.cos(angle),h=y-.0025;
      positions.setXYZ(i,x,.0025+radius*(1-cos)+tail*sin+h*cos,start+radius*sin+tail*cos-h*sin);
      normals.setXYZ(i,normal[j],normal[j+1]*cos+normal[j+2]*sin,normal[j+2]*cos-normal[j+1]*sin);
    }
    positions.needsUpdate=true;normals.needsUpdate=true;
  }
}

/** Tileable herringbone relief inspired by the supplied rubber reference.
 * Physical dimensions are set by the UV repeat, not baked into the product
 * image. The map is synthetic rather than a scan of a real sample. */
export function makeRubberRelief(renderer:THREE.WebGLRenderer){
  const size=256,height=new Float32Array(size*size);
  const fract=(x:number)=>x-Math.floor(x);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*12,v=y/size*16;
    const triangle=1-Math.abs(2*fract(u)-1);
    const phase=v+triangle*.85+.026*Math.sin(2*Math.PI*(x*6+y*4)/size);
    const ridge=Math.pow(.5+.5*Math.cos(2*Math.PI*phase),3);
    // A narrow longitudinal break makes the raised ridges interlock.
    const seam=.77+.23*Math.pow(Math.sin(Math.PI*fract(u)),.55);
    height[y*size+x]=ridge*seam+Math.sin(x*.89+y*1.13)*.022+Math.sin(2*Math.PI*(x*19+y*23)/size)*.013;
  }
  const make=(normal:boolean)=>{
    const canvas=document.createElement("canvas");canvas.width=canvas.height=size;
    const ctx=canvas.getContext("2d")!,img=ctx.createImageData(size,size);
    const at=(x:number,y:number)=>height[((y+size)%size)*size+((x+size)%size)];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      if(normal){
        const dx=(at(x+1,y)-at(x-1,y))*2,dy=(at(x,y+1)-at(x,y-1))*2;
        const l=Math.hypot(dx,dy,1);
        img.data.set([Math.round(127.5*(1-dx/l)),Math.round(127.5*(1+dy/l)),Math.round(127.5*(1+1/l)),255],i);
      }else{
        const c=Math.round(174+height[y*size+x]*48);
        img.data.set([c,c,c,255],i);
      }
    }
    ctx.putImageData(img,0,0);
    const tex=new THREE.CanvasTexture(canvas);tex.flipY=false;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.repeat.set(12,32);tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    if(!normal)tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  };
  return {normal:make(true),albedo:make(false)};
}

/** Fine neutral grain over solid and decorative colors, before engraving. */
export function makeSurfaceGrain(){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
  const ctx=canvas.getContext("2d")!,image=ctx.createImageData(128,128);
  let seed=37;
  for(let i=0;i<image.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=72+(seed>>>24)*112/255;
    image.data.set([v,v,v,255],i);
  }
  ctx.putImageData(image,0,0);return canvas;
}

/** Signed distance to the actual rounded mat outline in metres. Negative
 * distances are inside. Head is at negative z, as in the Blender GLB. */
export function matOutlineDistance(x:number,z:number,width:number,length:number,headRadius:number,footRadius:number){
  const r=z<0?headRadius:footRadius;
  const dx=Math.abs(x)-width/2+r,dz=Math.abs(z)-length/2+r;
  return Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0)-r;
}

export function makeShadow(){
  const canvas=document.createElement("canvas");
  canvas.width=256;canvas.height=512;
  const ctx=canvas.getContext("2d")!;
  const texture=new THREE.CanvasTexture(canvas);
  const update=(width:number,length:number,headRadius:number,footRadius:number)=>{
    const image=ctx.createImageData(canvas.width,canvas.height);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const px=(x/(canvas.width-1)-.5)*(width+.24);
      const pz=(y/(canvas.height-1)-.5)*(length+.24);
      const d=matOutlineDistance(px,pz,width,length,headRadius,footRadius);
      // A tight ambient contact core and a very soft surrounding penumbra.
      const outside=Math.max(d,0);
      const alpha=.37*Math.exp(-outside*outside/.00022)+.18*Math.exp(-outside*outside/.0032);
      image.data[(y*canvas.width+x)*4+3]=Math.round(alpha*255);
    }
    ctx.putImageData(image,0,0);texture.needsUpdate=true;
  };
  update(.69,1.82,.025,.025);
  return {texture,update};
}
