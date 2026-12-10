import * as THREE from "three";

/** A synthetic HDR light stage: large photographic softboxes reflected by the
 * material, not a painted-on highlight. All units are metres / linear RGB. */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(.12, .11, .10);
  const box = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(.12,.11,.10), side: THREE.BackSide }));
  studio.add(box);
  const cards: THREE.Mesh[] = [];
  function card(w: number, h: number, p: [number,number,number], light: [number,number,number]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({color: new THREE.Color(...light), side: THREE.DoubleSide}));
    mesh.position.set(...p);
    mesh.lookAt(0,0,0);
    studio.add(mesh); cards.push(mesh);
  }
  card(3.8, 2.1, [-2.8, 3.0, 1.5], [3.4,3.2,3.0]);
  card(1.0, 3.8, [2.7, 2.3, -1.6], [2.8,2.95,3.2]);
  card(2.0, 1.6, [0.3, 4.4, -2.0], [1.6,1.58,1.52]);
  card(3.1, .55, [-1.5, .8, -4.1], [.85,.76,.69]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(studio,.035);
  } finally {
    pmrem.dispose();
    for (const mesh of [box,...cards]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
  }
}

export type LightPreset = "editorial" | "daylight" | "raking";
type Lighting = {
  background: string; floor: string; key: string; rim: string; fill: string;
  keyPower: number; rimPower: number; fillPower: number; ambient: number; environment: number;
  keyPosition: [number,number,number]; rimPosition: [number,number,number];
};
export const lights: Record<LightPreset,Lighting> = {
  editorial: {background:"#201d1c",floor:"#39312e",key:"#fff0e2",rim:"#e3e9ff",fill:"#f7e7da",
    keyPower:1.5,rimPower:1.15,fillPower:.25,ambient:.48,environment:.72,
    keyPosition:[-2.1,3.9,1.8],rimPosition:[2.2,2.8,-2.7]},
  daylight: {background:"#c9c1b4",floor:"#c2b9ab",key:"#ffffff",rim:"#f3f6ff",fill:"#ffffff",
    keyPower:1.35,rimPower:.45,fillPower:.38,ambient:.84,environment:.67,
    keyPosition:[-3,4.2,2.2],rimPosition:[2.2,3.0,-2.7]},
  raking: {background:"#191a1b",floor:"#343337",key:"#fff5e7",rim:"#dce7ff",fill:"#e5e5e5",
    keyPower:1.9,rimPower:1.35,fillPower:.13,ambient:.20,environment:.54,
    keyPosition:[-3.4,.85,1.1],rimPosition:[2,1.25,-2.8]},
};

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
  return {meshes,length:Number.isFinite(high-low)?high-low:1.82,last:-1};
}

/** The cross-section follows an Archimedean spiral, with 5.5 mm between turns.
 * The PU remains on the inside and the UVs do not move relative to the surface. */
export function deformRoll(model: RollModel, amount: number) {
  if (Math.abs(model.last-amount)<1e-5) return;
  model.last=amount;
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

export function makeShadow() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext("2d")!;
  const gradient=ctx.createRadialGradient(64,64,1,64,64,64);
  gradient.addColorStop(0,"rgba(0,0,0,0.46)");
  gradient.addColorStop(.45,"rgba(0,0,0,0.24)");
  gradient.addColorStop(1,"rgba(0,0,0,0)");
  ctx.fillStyle=gradient; ctx.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(canvas);
}
