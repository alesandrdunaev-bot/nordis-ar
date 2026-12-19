// Run with node tests/tracking.cjs. Synthetic camera views, no browser required.
const assert=require('node:assert/strict');
const api=require('../board-tracking.js');
const refs=require('../assets/hex-tracking.json');
const patches=refs.map(([id,x,z,data])=>[x,z,Buffer.from(data,'base64')]);
const project=(pose,ps)=>ps.map(p=>api.project(pose,...p));
const tracker=api.makeTracker(refs);
const w=640,h=440;
function camera(m){
 const frame=new Uint8Array(w*h).fill(158);
 const inv=api.pair(project(m,api.corners),api.corners);
 for(const [x,z,b] of patches){
  const [cx,cy]=api.project(m,x,z);
  for(let j=Math.max(0,Math.floor(cy-48));j<Math.min(h,cy+48);j++)
   for(let i=Math.max(0,Math.floor(cx-48));i<Math.min(w,cx+48);i++){
    const [u,v]=api.project(inv,i+.5,j+.5);
    const col=Math.round((u-x)*12)+6,row=Math.round((v-z)*20/Math.sqrt(3))+6;
    if(col>=0&&col<=12&&row>=0&&row<=12)frame[j*w+i]=b[row*13+col];
   }
 }
 return frame;
}
const empty=new Uint8Array(w*h).fill(145);
assert(!tracker.update(empty,w,h,null,0).pose);
let maxError=0,last;
for(let i=0;i<16;i++){
 const angle=i*.022,c=Math.cos(angle),s=Math.sin(angle),x=310+i*6,y=204+i*2;
 const m=[44*c+x*.012,-44*s-x*.029,x,44*s+y*.012,44*c-y*.029,y,.012,-.029];
 let marker=project(m,api.markerCorners);
 if(i===6)marker=marker.slice(2).concat(marker.slice(0,2));
 else if(i>=2&&i<14)marker=null;
 const res=tracker.update(camera(m),w,h,marker,40*i);
 assert(res.tracked,'Lost board on frame '+i);
 assert(api.plausible(res.pose));
 for(const p of api.corners){
  const [a,b]=api.project(m,...p),[u,v]=api.project(res.pose,...p);
  maxError=Math.max(maxError,Math.hypot(a-u,b-v));
 }
 last=res.pose;
}
assert(maxError<5,'Corner deviation in pixels: '+maxError);
const lost=tracker.update(empty,w,h,null,670);
assert(!lost.tracked&&lost.pose===last&&lost.age===70);
assert(tracker.update(empty,w,h,null,2300).age>1400);
tracker.reset();
assert(!tracker.calibrate([[0,0],[0,0],[0,0],[0,0]]));
assert(tracker.calibrate(project(last,api.corners)));
assert(tracker.update(camera(last),w,h,null,2500).tracked);
console.log('OK: movement, occlusion, reversed Hiro, loss, manual calibration. Max corner error:',maxError.toFixed(2),'px');