const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const THREE=require("three");
const file=path.resolve("components/mat-studio/studio-rendering.ts");
const compiled=new Module(file,module);
compiled.filename=file;
compiled.paths=module.paths;
compiled._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {matOutlineDistance,studioPose,studioFit,studioQuality,createStudioFloor,applyCatalogMaterial,prepareRoll,deformRoll,lights}=compiled.exports;
assert.equal(studioQuality(false,3,8,8192).pixelRatio,2);
assert.equal(studioQuality(true,3,8,8192).pixelRatio,1.5);
assert.equal(studioQuality(true,3,4,2048).shadowSize,1024);
assert.equal(studioQuality(true,3,4,2048).atlasWidth,768);
assert.equal(lights.pilates.wood,1);
assert.equal(lights.editorial.wood,0);
for(const [shape,w,h,head,foot] of [["clasico",.69,1.82,.025,.025],["bala",.69,1.82,.345,.02],["capsula",.68,1.81,.34,.34]]){
  const d=(x,z)=>matOutlineDistance(x,z,w,h,head,foot);
  assert.ok(d(0,0)<0);
  assert.ok(Math.abs(d(0,-h/2))<1e-9);
  assert.ok(Math.abs(d(0,h/2))<1e-9);
  assert.ok(d(w/2+.03,0)>.029);
  assert.ok(d(w/2,-h/2)>0);
  assert.ok(d(w/2,h/2)>0);
  const pose=studioPose("surface",{width:w*100,height:h*100},{x:.5,y:.85});
  assert.ok(Math.abs(pose.target.z-.35*h)<1e-9);
  assert.ok(Math.abs(pose.destination.z-pose.target.z-.36)<1e-9);
}
const stage=createStudioFloor();
const catalog=new THREE.MeshPhysicalMaterial();
const neutral={value:.48};
applyCatalogMaterial([catalog],neutral);
const makeShader=()=>({uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader});
const floorShader=makeShader(),catalogShader=makeShader();
stage.material.onBeforeCompile(floorShader,null);
catalog.onBeforeCompile(catalogShader,null);
assert.equal(floorShader.uniforms.stageWood,stage.wood);
assert.equal(catalogShader.uniforms.catalogResponse,neutral);
assert.match(floorShader.fragmentShader,/diffuseColor.rgb \*= gradient/);
assert.match(catalogShader.fragmentShader,/totalSpecular/);
assert.match(catalogShader.fragmentShader,/outgoingLight = diffuseColor.rgb \* mix/);
if(process.env.MAT_SHADER_DIR){
  fs.writeFileSync(path.join(process.env.MAT_SHADER_DIR,"floor.glsl"),floorShader.fragmentShader);
  fs.writeFileSync(path.join(process.env.MAT_SHADER_DIR,"catalog.glsl"),catalogShader.fragmentShader);
}
stage.material.dispose();catalog.dispose();
(async()=>{
  // GLTFLoader is ESM; require the same Three module so instanceof checks hold.
  const {GLTFLoader}=await import("three/addons/loaders/GLTFLoader.js");
  // Node's CJS and ESM builds use separate constructors; parse the GLB data
  // with ESM and copy positions/normals into the common Three CJS test objects.
  for(const shape of ["clasico","capsula","bala"]){
    const buffer=fs.readFileSync("public/models/mat-studio/"+shape+".glb");
    const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),"",resolve,reject));
    const group=new THREE.Group();
    gltf.scene.traverse(child=>{
      if(!child.isMesh)return;
      const geometry=new THREE.BufferGeometry();
      for(const key of ["position","normal"])geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(child.geometry.attributes[key].array),3));
      group.add(new THREE.Mesh(geometry));
    });
    const model=prepareRoll(group);
    assert.ok(model.meshes.length>0);
    // Start with the folded pose to guard initial deformation on model swap.
    for(const amount of [-1,-.5,0,.2,.5,.84,0]){
      deformRoll(model,amount);
      let minY=Infinity,maxY=-Infinity;
      for(const {mesh,position} of model.meshes){
        const a=mesh.geometry.attributes.position.array,n=mesh.geometry.attributes.normal.array;
        for(let i=0;i<a.length;i+=3){
          assert.ok(Number.isFinite(a[i])&&Number.isFinite(a[i+1])&&Number.isFinite(a[i+2]));
          minY=Math.min(minY,a[i+1]);maxY=Math.max(maxY,a[i+1]);
          assert.ok(Math.abs(Math.hypot(n[i],n[i+1],n[i+2])-1)<.01);
          if(amount===0)assert.ok(Math.abs(a[i]-position[i])<1e-7&&Math.abs(a[i+1]-position[i+1])<1e-7&&Math.abs(a[i+2]-position[i+2])<1e-7);
        }
      }
      assert.ok(minY>=-.0001,shape+" below floor "+minY);
      if(amount===-1)assert.ok(maxY>.25,shape+" fold not applied");
    }
    for(const aspect of [.60,.87,1,1.6]){
      for(const view of ["studio","top"]){
        const pose=studioPose(view,{width:69,height:182});
        const camera=new THREE.PerspectiveCamera(36,aspect,.03,30);
        camera.position.copy(pose.destination);camera.lookAt(pose.target);
        camera.zoom=pose.zoom*studioFit(aspect,pose.fitThreshold);
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
        for(const {position} of model.meshes)for(let i=0;i<position.length;i+=3){
          const point=new THREE.Vector3(position[i],position[i+1]+.0007,position[i+2]).project(camera);
          assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1,shape+" "+view+" "+aspect+" clipped "+point.x+" "+point.y);
        }
      }
    }
  }
  console.log("Mat Studio: quality tiers, contour shadows, macro tracking, shader injection, three GLB folds/rolls and full-view framing passed");
})().catch(error=>{console.error(error);process.exitCode=1});
