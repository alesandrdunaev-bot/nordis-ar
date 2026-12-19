// Coordinates on paper are in hex pitches, with Hiro at (0,0), +z down the page.
// The detector seeds a planar transform. Subsequent frames are measured against
// the printed hex artwork, never integrated as a series of camera rotations.
(function (global) {
'use strict';
const row=Math.sqrt(3)/2, corners=[[-4.5,-3*row],[3.5,-3*row],[3.5,3*row],[-4.5,3*row]];
const markerRadius=10/29.5, markerCorners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(p=>p.map(v=>v*markerRadius));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function project(m,x,z){
 const d=m[6]*x+m[7]*z+1;
 return [(m[0]*x+m[1]*z+m[2])/d,(m[3]*x+m[4]*z+m[5])/d];
}
function fit(samples){
 // Weighted least squares in centred paper coordinates. Each row is x,z,u,v,w.
 const a=new Float64Array(72);
 function add(r,w){
  for(let i=0;i<8;i++)if(r[i])for(let j=i;j<9;j++)a[i*9+j]+=r[i]*r[j]*w;
 }
 for(const [x,z,u,v,w=1] of samples){
  add([x,z,1,0,0,0,-x*u,-z*u,u],w);
  add([0,0,0,x,z,1,-x*v,-z*v,v],w);
 }
 for(let i=1;i<8;i++)for(let j=0;j<i;j++)a[9*i+j]=a[9*j+i];
 for(let i=0;i<8;i++){
  const pivot=a[i*10]; if(!(pivot>1e-9))return null;
  for(let j=i;j<9;j++)a[9*i+j]/=pivot;
  for(let k=0;k<8;k++)if(k!==i){
   const c=a[9*k+i];for(let j=i;j<9;j++)a[9*k+j]-=c*a[9*i+j];
  }
 }
 return Array.from({length:8},(_,i)=>a[9*i+8]);
}
const pair=(ref,obs)=>fit(ref.map(([x,y],i)=>[x,y,...obs[i]]));
function plausible(m){
 if(!m||!m.every(Number.isFinite)||Math.abs(m[6])*7.5+Math.abs(m[7])*5.4>.93)return false;
 const ax=m[0]-m[6]*m[2],ay=m[3]-m[6]*m[5],bx=m[1]-m[7]*m[2],by=m[4]-m[7]*m[5];
 const det=ax*by-ay*bx;
 return det>60&&det>.16*(ax*ax+ay*ay+bx*bx+by*by);
}
function pitch(h){return Math.hypot(h[0]-h[2]*h[6],h[3]-h[5]*h[6])}
function delta(a,b){
 let d=0;
 for(let [x,z] of corners){
  const p=project(a,x,z),q=project(b,x,z);d+=Math.hypot(p[0]-q[0],p[1]-q[1]);
 }
 return d*.25;
}
function mix(a,b,t){
 if(t>=1)return b;
 return pair(corners,corners.map(([x,z])=>{let p=project(a,x,z),q=project(b,x,z);return p.map((v,j)=>v+(q[j]-v)*t)}));
}
function makeReference(arr){
 return arr.map(([id,x,z,bytes])=>{
  const patch=Float32Array.from(atob(bytes),v=>v.charCodeAt(0));
  const avg=patch.reduce((s,v)=>s+v,0)/patch.length;let sum=0;
  for(let i=0;i<patch.length;i++){patch[i]-=avg;sum+=patch[i]**2}
  const norm=Math.sqrt(sum);for(let i=0;i<patch.length;i++)patch[i]/=norm;
  return {id,x,z,patch};
 });
}
// Rectify the video only at low resolution. A 13x13 normalized patch includes
// gaps, resource symbols and portions of neighbouring hexes. No camera data leaves the device.
const W=176,H=112,X=12,Y=10/row;
function rectify(data,w,h,m,grid){
 for(let j=0,k=0;j<H;j++){
  const y=(j-56)/Y;
  let u=m[1]*y+m[2]-m[0]*8,v=m[4]*y+m[5]-m[3]*8,d=m[7]*y+1-m[6]*8;
  for(let i=0;i<W;i++,k++,u+=m[0]/X,v+=m[3]/X,d+=m[6]/X){
   const px=u/d-.5,py=v/d-.5;
   if(px<0||py<0||px>=w-1||py>=h-1||d<=.05){grid[k]=-1;continue}
   const ix=px|0,iy=py|0,f=px-ix,g=py-iy,n=iy*w+ix;
   grid[k]=(data[n]*(1-f)+data[n+1]*f)*(1-g)+(data[n+w]*(1-f)+data[n+w+1]*f)*g;
  }
 }
}
function ncc(grid,start,patch){
 let s=0,q=0,c=0;
 for(let j=0,p=0;j<13;j++){
  for(let i=0;i<13;i++){
   const v=grid[start+i];if(v<0)return -1;
   s+=v;q+=v*v;c+=patch[p+i]*v;
  }
  p+=13;start+=W;
 }
 const dev=q-s*s/169;
 return dev<169*9?-1:c/Math.sqrt(dev);
}
function refinePeak(l,c,r){return l<=-1||r<=-1||l+r>=2*c?0:clamp(.5*(l-r)/(l+r-2*c),-.6,.6)}
function measure(grid,refs,m,radius){
 const observations=[];
 for(const t of refs){
  const origin=(50+Math.round(t.z*Y))*W+90+Math.round(t.x*X);
  if(grid[origin+6*W+6]<0)continue;
  let max=.34,dx=0,dy=0,score=0;
  for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
   const s=ncc(grid,origin+i+j*W,t.patch),quality=s-.0018*(i*i+j*j);
   if(quality>max){max=quality;score=s;dx=i;dy=j}
  }
  if(score<.41)continue;
  const at=origin+dx+dy*W;
  dx+=refinePeak(ncc(grid,at-1,t.patch),score,ncc(grid,at+1,t.patch));
  dy+=refinePeak(ncc(grid,at-W,t.patch),score,ncc(grid,at+W,t.patch));
  const [u,v]=project(m,t.x+dx/X,t.z+dy/Y);
  observations.push([t.x,t.z,u,v,score**3,dx,dy,score,t.id]);
 }
 return observations;
}
function consensus(points,m){
 if(points.length<7)return null;
 const unit=pitch(m),eps=Math.max(2.1,.11*unit);
 let best=[],bestScore=0;
 function vote(h){
  if(!plausible(h))return;
  const group=[];let total=0;
  for(let p of points){
   const [x,y]=project(h,p[0],p[1]),e=Math.hypot(x-p[2],y-p[3])/eps;
   if(e<=1){group.push(p);total+=p[4]*(1-.5*e*e)}
  }
  if(total>bestScore){bestScore=total;best=group}
 }
 vote(fit(points));vote(m);
 let seed=137;
 const idx=()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)%points.length};
 for(let i=0;i<52&&best.length<points.length*.86;i++){
  const p=[points[idx()],points[idx()],points[idx()],points[idx()]];
  if(new Set(p).size===4)vote(fit(p));
 }
 if(best.length<6)return null;
 vote(fit(best));
 const n=best.length,score=best.reduce((s,v)=>s+v[7],0)/n;
 const span=k=>Math.max(...best.map(p=>p[k]))-Math.min(...best.map(p=>p[k]));
 if(n<7||n<points.length*.37||score<.48||span(0)<2||span(1)<1.6)return null;
 const h=fit(best);
 if(!plausible(h)||delta(h,m)>.95*unit)return null;
 return {h,n,score};
}
function makeTracker(arr){
 const refs=makeReference(arr),grid=new Float32Array(W*H);
 let last=null,time=-Infinity,stats=null,manual=null,offsets={},suspect=null;
 function solve(data,w,h,m,r){
  rectify(data,w,h,m,grid);
  return consensus(measure(grid,refs,m,r),m);
 }
 // Fast pans can cross a whole hex between sampled frames. Estimate one
 // shared translation from distributed patches before trying the local fit.
 function recover(data,w,h,m){
  rectify(data,w,h,m,grid);
  let best=-1,shift=null;
  const anchors=refs.filter((t,i)=>i%3===0);
  for(let dy=-18;dy<=18;dy+=2)for(let dx=-18;dx<=18;dx+=2){
   let total=0,n=0;
   for(let t of anchors){
    const at=(50+Math.round(t.z*Y)+dy)*W+90+Math.round(t.x*X)+dx;
    const score=ncc(grid,at,t.patch);
    if(score===-1)continue;
    n++;total+=score;
   }
   const quality=total/(n+3);
   if(n>=6&&quality>.28&&quality>best){best=quality;shift=[dx/X,dy/Y]}
  }
  if(!shift)return null;
  const guess=pair(corners,corners.map(([x,z])=>project(m,x+shift[0],z+shift[1])));
  if(!plausible(guess))return null;
  const b=solve(data,w,h,guess,4);
  return b&&b.n>=10&&b.score>.57?b:null;
 }
 function seed(quad){
  let h=pair(markerCorners,quad);
  if(!h)return null;
  // A tiny perspective error on a 20 mm marker can move the perimeter several cells.
  // Use its local Jacobian as a second, affine seed.
  const flat=h.slice();
  for(let i of [0,1]){flat[i]-=h[2]*h[6+i];flat[i+3]-=h[5]*h[6+i];flat[i+6]=0}
  if(!plausible(flat))return null;
  return {h:plausible(h)?h:flat,flat};
 }
 // Two A4 sheets may meet with a small gap or a slight bend. Estimate the
 // residual in paper coordinates on each side, refusing a jump to a neighbouring tile.
 function localFit(data,w,h,pose){
  rectify(data,w,h,pose,grid);
  const samples=measure(grid,refs,pose,4).filter(p=>p[7]>.54&&Math.hypot(p[5],p[6])<4.6);
  for(const sign of [-1,1]){
   const group=samples.filter(p=>sign*(p[0]+.5)>.1);
   if(group.length<6)continue;
   const targets=refs.concat({id:32,x:0,z:0});
   for(const t of targets){
    if(sign*(t.x+.5)<=0)continue;
    let u=0,v=0,a=0,near=0;
    for(const p of group){
     const d2=(p[0]-t.x)**2+(p[1]-t.z)**2;
     if(d2>6.5)continue;
     if(d2<2.6)near++;
     const weight=p[4]/(.75+d2);
     u+=weight*p[5]/X;v+=weight*p[6]/Y;a+=weight;
    }
    if(near<2)continue;
    let old=offsets[t.id]||[0,0],x=u/a,y=v/a;
    if(Math.hypot(x,y)<.024)x=y=0;
    offsets[t.id]=[old[0]*.62+x*.38,old[1]*.62+y*.38];
   }
  }
 }
 function update(data,w,h,quad,now){
  const raw=quad&&seed(quad),old=last&&now-time<1500?last:null;
  let q=null;
  if(manual){q=solve(data,w,h,manual,5)||{h:manual,n:0,score:0};manual=null}
  if(old&&!q){
   let guess=old;
   if(raw){
    const dx=raw.h[2]-old[2],dy=raw.h[5]-old[5],dist=Math.hypot(dx,dy)/pitch(old);
    if(dist>.09&&dist<2.5){
     guess=old.slice();guess[2]+=dx;guess[5]+=dy;
     for(let i=0;i<2;i++){guess[i]+=dx*old[6+i];guess[i+3]+=dy*old[6+i]}
    }
   }
   q=solve(data,w,h,guess,3);
   if(!q||q.n<10||q.score<.58){
    const alt=solve(data,w,h,old,6);
    if(alt&&(!q||alt.n*alt.score>q.n*q.score))q=alt;
   }
  }
  if(raw&&(!q||q.n<10||q.score<.55)){
   for(let guess of [raw.h,raw.flat]){
    let a=solve(data,w,h,guess,6);
    if(a&&(!q||a.n*a.score>q.n*q.score))q=a;
    if(q&&q.n>35&&q.score>.65)break;
   }
  }
  if(old&&(!q||q.score<.63||q.n<13)&&(!raw||!q)){
   let b=recover(data,w,h,old);
   if(b&&(!q||b.score*b.n>q.score*q.n))q=b;
  }
  if(!q&&raw&&!old){
   // A small, blurred Hiro can give noisy corner slopes. Search conservative
   // foreshortening estimates and require agreement across the printed field.
   for(const scale of [.8,1.2]){
    const candidate=raw.flat.slice();candidate[1]*=scale;candidate[4]*=scale;
    let b=solve(data,w,h,candidate,6);
    if(b&&(!q||b.n*b.score>q.n*q.score))q=b;
   }
  }
  if(q&&q.n>0&&(!old||delta(old,q.h)>.09*pitch(q.h)||q.score<.65)){
   let b=solve(data,w,h,q.h,3);
   if(b&&b.n>=q.n*.8)q=b;
  }
  if(q&&q.n>0&&raw&&q.n<16&&Math.hypot(q.h[2]-raw.h[2],q.h[5]-raw.h[5])>.68*pitch(q.h))q=null;
  if(q&&old){
   const d=delta(old,q.h)/pitch(old),dot=(q.h[0]-q.h[2]*q.h[6])*(old[0]-old[2]*old[6])+(q.h[3]-q.h[5]*q.h[6])*(old[3]-old[5]*old[6]);
   if(dot<=0||d>1.35){
    const stable=suspect&&delta(suspect,q.h)<.22*pitch(q.h);
    suspect=q.h;if(!stable||dot<=0&&now-time<550)q=null;
   }
  }
  if(q&&old&&delta(old,q.h)>.32*pitch(old)&&Math.abs(q.h[6]-old[6])+Math.abs(q.h[7]-old[7])>.1&&q.n<15)q=null;
  if(q){
   const d=old?delta(old,q.h):Infinity;
   // Smooth the four projected board corners, not rotation matrix elements.
   const alpha=d<.22?.07:d<1.1?.29:clamp(.36+d/7,.42,1);
   last=old&&now-time<260?mix(old,q.h,alpha):q.h;
   stats={points:q.n,quality:Math.round(q.score*100)};time=now;suspect=null;
  }
  if(q){if(!old)offsets={};if(q.n<54||Object.keys(offsets).length)localFit(data,w,h,q.h)}
  return {pose:last,age:now-time,tracked:!!q,stats,offsets};
 }
 return {update,calibrate(points){let h=pair(corners,points);if(!plausible(h))return false;last=null;manual=h;return true},
 reset(){last=null;time=-Infinity;manual=suspect=stats=null;offsets={}}};
}

// Keep the raw Hiro object separate from the visible, continuously tracked board.
function attach({scene,marker,table,status,align,onLock,correct}){
 const T=AFRAME.THREE,tracker=makeTracker(table),root=marker.object3D;
 const capture=document.createElement('canvas'),ctx=capture.getContext('2d',{willReadFrequently:true});
 let w=0,h=0,pixels,controller=null,observation=null,manual=false,mode='',lastVideo=-1,lastSample=0;
 let current=null,valid=false;
 root.matrixAutoUpdate=false;root.visible=false;
 function message(key,text){if(mode!==key){mode=key;status(text)}}
 function reset(){
  tracker.reset();current=observation=null;valid=false;root.visible=false;mode='';
  correct({});message('seek','Наведите камеру на Hiro и соседние гексы');
 }
 // Lift the measured plane into camera space without re-estimating its tilt
 // from a tiny square. The board plane projects exactly through the homography.
 function place(m){
  const camera=scene.camera,P=camera.projectionMatrix.elements;
  if(!P[0]||!P[5])return;
  camera.updateWorldMatrix(true,false);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  function column(x,y,d){
   return new T.Vector3((2*x/w+(P[8]-1)*d)/P[0],((1+P[9])*d-2*y/h)/P[5],-d);
  }
  const x=column(m[0],m[3],m[6]),z=column(m[1],m[4],m[7]),origin=column(m[2],m[5],1);
  const s=1/Math.sqrt(x.length()*z.length());
  x.multiplyScalar(s);z.multiplyScalar(s);origin.multiplyScalar(s*29.5/20);
  const up=new T.Vector3().crossVectors(z,x).normalize();
  root.matrix.makeBasis(x,up,z).setPosition(origin).premultiply(camera.matrixWorld);
  if(root.parent){root.parent.updateWorldMatrix(true,false);root.matrix.premultiply(new T.Matrix4().copy(root.parent.matrixWorld).invert())}
  root.matrixWorldNeedsUpdate=true;root.updateMatrixWorld(true);
 }
 function markerSeen(e){
  const p=e.data.marker;
  if(p.idPatt<0||p.cfPatt<.53||!p.vertex||!w||manual)return;
  const a=controller.canvas.width,b=controller.canvas.height;
  // AR.js crops a portrait detector canvas. Undo the detector crop only;
  // video and renderer always show the whole, unzoomed camera frame.
  const drawn=controller.orientation==='portrait'?b*b/a:a;
  const quad=Array.from({length:4},(_,i)=>{
   const [x,y]=p.vertex[(4+i-p.dirPatt)%4];
   return [(x-(a-drawn)*.5)*w/drawn,y*h/b];
  });
  if(quad.every(p=>p.every(Number.isFinite)))observation={quad,at:performance.now()};
 }
 function frame(now){
  requestAnimationFrame(frame);
  const video=document.getElementById('arjs-video')||document.querySelector('video');
  if(!video||!video.videoWidth||!video.videoHeight||video.readyState<2||!scene.camera||manual)return;
  const ac=scene.systems.arjs?._arSession?.arContext?.arController;
  if(ac&&ac!==controller){controller=ac;controller.addEventListener('getMarker',markerSeen)}
  const scale=Math.min(1,800/Math.max(video.videoWidth,video.videoHeight));
  const width=Math.round(scale*video.videoWidth),height=Math.round(scale*video.videoHeight);
  if(w!==width||h!==height){
   capture.width=w=width;capture.height=h=height;pixels=new Uint8Array(w*h);reset();lastVideo=-1;
  }
  if(now-lastSample<30||video.currentTime===lastVideo)return;
  lastSample=now;lastVideo=video.currentTime;
  ctx.drawImage(video,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data;
  for(let i=0,j=0;i<pixels.length;i++,j+=4)pixels[i]=(rgba[j]*3+rgba[j+1]*6+rgba[j+2])/10;
  const fresh=observation&&performance.now()-observation.at<150?observation.quad:null;
  observation=null;
  current=tracker.update(pixels,w,h,fresh,now);
  valid=current.tracked;
  if(current.pose&&current.age<1400){
   if(valid&&!root.visible)onLock();
   root.visible=true;place(current.pose);
   if(valid){
    correct(current.offsets);
    if(current.stats.points)message('lock','Поле распознано');
    else message('anchored','Проверяю привязку по гексам…');
   }else message('hold','Удерживаю поле. Покажите больше гексов');
  }else{
   root.visible=false;
   message('seek','Покажите Hiro и гексы или нажмите «Привязать»');
  }
 }
 function manualAlign(){
  if(!w||manual)return;
  manual=true;
  const view=document.createElement('div'),help=document.createElement('div'),cancel=document.createElement('button');
  const ids=['01','09','63','55'],taps=[];
  view.id='alignBoard';cancel.textContent='Отмена';cancel.type='button';capture.style.touchAction='none';
  view.append(capture,help,cancel);document.body.appendChild(view);
  const prompt=()=>help.textContent=(taps.length+1)+'/4 · Нажмите на центр гекса № '+ids[taps.length];
  prompt();
  const finish=()=>{manual=false;capture.onclick=null;capture.remove();view.remove();lastVideo=-1;observation=null};
  cancel.onclick=finish;
  capture.onclick=e=>{
   const b=capture.getBoundingClientRect(),u=(e.clientX-b.left)/b.width,v=(e.clientY-b.top)/b.height;
   if(u<0||u>1||v<0||v>1)return;
   const x=u*w,y=v*h;taps.push([x,y]);
   ctx.beginPath();ctx.arc(x,y,6,0,2*Math.PI);ctx.fillStyle='#04ecfd';ctx.fill();ctx.strokeStyle='#002737';ctx.stroke();
   if(taps.length===4){
    if(tracker.calibrate(taps)){finish()}
    else{taps.length=0;help.textContent='Проверьте порядок. Начните с центра гекса № 01'}
   }else prompt();
  };
 }
 align.onclick=manualAlign;
 requestAnimationFrame(frame);
 return {reset,manualAlign,canPick:()=>valid&&!manual,report:()=>({mode,stats:current?.stats,age:current?.age})};
}

const api={makeTracker,project,pair,corners,markerCorners,plausible,attach};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else global.NordisPlane=api;
})(globalThis);
