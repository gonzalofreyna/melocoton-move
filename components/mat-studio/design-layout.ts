/** Normalized engraving coordinates follow the same UV rectangle as the GLB:
 * x=0 left, y=0 head of mat. Width/height are fractions of their own axes. */
export type StudioElement = {
  id: string;
  kind: "text" | "logo";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type LogoItem = {
  id: string;
  src: string;
  name: string;
  aspect: number; // image height / width
  x: number; // requested centre, normalized in physical mat
  y: number;
  widthPercent: number;
  rotation: number;
};

export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const radians=(degrees:number)=>degrees*Math.PI/180;

/** Inset the real rounded contour by 1.5 cm. For a rotated artwork's
 * bounding box, the outermost horizontal corner determines how close it
 * can approach each end. Small centered artwork can use the curved ends. */
export function printablePosition(shape:string,widthCm:number,heightCm:number,boundW:number,boundH:number,x:number,y:number) {
  const margin=1.5;
  const minX=(margin+boundW/2)/widthCm,maxX=1-minX;
  const centerX=clamp(x,minX,maxX);
  const outerX=Math.abs(centerX*widthCm-widthCm/2)+boundW/2;
  const inset=(radius:number)=>{
    const innerRadius=Math.max(0,radius-margin);
    const dx=Math.max(0,outerX-(widthCm/2-radius));
    return radius-Math.sqrt(Math.max(0,innerRadius*innerRadius-dx*dx));
  };
  const topRadius=shape==="clasico"?2.5:widthCm/2;
  const bottomRadius=shape==="capsula"?widthCm/2:shape==="bala"?2:2.5;
  const minY=(inset(topRadius)+boundH/2)/heightCm;
  const maxY=1-(inset(bottomRadius)+boundH/2)/heightCm;
  return {x:centerX,y:clamp(y,minY,maxY),minX,maxX,minY,maxY};
}

/** Use physical units and a conservative printable rectangle within curved
 * ends. Rotated artwork and very tall logos cannot overflow the laminate. */
export function logoLayout(logo:LogoItem,shape:string,widthCm:number,heightCm:number) {
  const ratio=Number.isFinite(logo.aspect)&&logo.aspect>0?logo.aspect:1;
  const margin=1.5;
  const top=(shape==="clasico"?2.5:widthCm/2)+margin;
  const bottom=(shape==="capsula"?widthCm/2:shape==="bala"?2:2.5)+margin;
  const availableW=widthCm-2*margin,availableH=heightCm-top-bottom;
  const angle=radians(logo.rotation),c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const coeffW=c+ratio*s,coeffH=s+ratio*c;
  const maxWidth=Math.min(availableW/Math.max(coeffW,.0001),availableH/Math.max(coeffH,.0001));
  const w=clamp(widthCm*logo.widthPercent/100,Math.min(widthCm*.05,maxWidth),maxWidth);
  const h=w*ratio;
  const boundW=w*coeffW,boundH=w*coeffH;
  const position=printablePosition(shape,widthCm,heightCm,boundW,boundH,logo.x,logo.y);
  return {
    ...position,
    width:w/widthCm,height:h/heightCm,widthCm:w,heightCm:h,
    maxPercent:maxWidth/widthCm*100,
    effectivePercent:w/widthCm*100,
  };
}

export function elementCorners(element:StudioElement,widthCm:number,heightCm:number) {
  const a=radians(element.rotation),c=Math.cos(a),s=Math.sin(a);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{
    const dx=sx*element.width*widthCm/2,dy=sy*element.height*heightCm/2;
    return {x:element.x+(dx*c-dy*s)/widthCm,y:element.y+(dx*s+dy*c)/heightCm};
  });
}

export function hitElement(element:StudioElement,x:number,y:number,widthCm:number,heightCm:number,paddingCm=1) {
  const a=radians(-element.rotation),c=Math.cos(a),s=Math.sin(a);
  const dx=(x-element.x)*widthCm,dy=(y-element.y)*heightCm;
  return Math.abs(dx*c-dy*s)<=element.width*widthCm/2+paddingCm &&
    Math.abs(dx*s+dy*c)<=element.height*heightCm/2+paddingCm;
}
