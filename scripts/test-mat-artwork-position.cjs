const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync("components/mat-studio/design-layout.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}
}).outputText,context);
const {logoLayout,printablePosition,fitCapsuleEnd,elementCorners}=context.exports;
for(const [shape,w,h] of [["capsula",68,181],["bala",69,182],["clasico",69,182]]){
  const item={aspect:.5,widthPercent:25,x:.5,y:.85,rotation:0};
  assert.equal(logoLayout(item,shape,w,h).y,.85);
  assert.equal(printablePosition(shape,w,h,18,8,.5,.85).y,.85);
  const before=logoLayout({...item,x:.65},shape,w,h);
  const centered=logoLayout({...item,x:.5,y:before.y},shape,w,h);
  assert.equal(centered.x,.5);
  assert.equal(centered.y,before.y);
  const topR=shape==="clasico"?2.5:w/2;
  const bottomR=shape==="capsula"?w/2:shape==="bala"?2:2.5;
  for(const angle of [0,45,90,135,180])for(const x of [0,.25,.5,.75,1])for(const y of [0,.15,.5,.85,1])for(const aspect of [.2,1,5]){
    const l=logoLayout({...item,x,y,aspect,rotation:angle,widthPercent:90},shape,w,h);
    for(const c of elementCorners({...l,rotation:angle},w,h)){
      const px=c.x*w,py=c.y*h;
      assert.ok(px>=1.5-1e-6&&px<=w-1.5+1e-6);
      for(const [r,edge] of [[topR,py],[bottomR,h-py]]){
        assert.ok(edge>=1.5-1e-6);
        if(edge<r){
          const dx=Math.max(0,Math.abs(px-w/2)-(w/2-r));
          assert.ok(dx*dx+(r-edge)**2<=(r-1.5)**2+1e-5,shape+" corner outside");
        }
      }
    }
  }
}
console.log("Artwork placement: 85%, horizontal centering and rounded edge safety passed");

// Regression: a large rotated or wide centered design used to stop before 85%.
for(const aspect of [.2,1,5])for(const rotation of [0,45,90]){
  const request={aspect,widthPercent:95,x:.5,y:.85,rotation};
  const bottom=logoLayout(request,"capsula",68,181);
  assert.ok(Math.abs(bottom.y-.85)<1e-6, JSON.stringify({request,bottom}));
  assert.ok(bottom.effectivePercent<=bottom.requestedPercent);
  const center=logoLayout({...request,y:.5},"capsula",68,181);
  assert.equal(center.effectivePercent,center.requestedPercent);
  const lowest=logoLayout({...request,y:1},"capsula",68,181);
  assert.ok(lowest.y>=.85-1e-6);
}
const bigText=fitCapsuleEnd("capsula",68,181,64,20,.5,.85);
assert.ok(bigText.scale<1);
assert.ok(Math.abs(bigText.position.y-.85)<1e-6);
assert.equal(fitCapsuleEnd("capsula",68,181,64,20,.5,.5).scale,1);
assert.equal(fitCapsuleEnd("bala",69,182,64,20,.5,.85).scale,1);
console.log("Capsule regression: wide/tall/rotated engravings reach 85% and recover requested size");
