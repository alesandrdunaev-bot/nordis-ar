/* Nordis art v15. Asset pack and calibrated AR board. */
(function(){
'use strict';
const base=new URL('assets/art-v15/',location.href);
const resources=['eyrit','artifacts','knowledge','mechanisms','fuel'];
const portraits={1:'wei.webp',2:'lavrov.webp',3:'gleb.webp',4:'sedov.webp',5:'jessica.webp',6:'naya.webp',7:'exchange.png'};
// Additional characters load separately, so the existing v15 ZIP still works.
const characters={1:'wei.glb',2:'lavrov.glb',3:'gleb.glb',4:'sedov.glb',5:'jessica.glb',6:'naya.glb',7:'silver.glb'};
const expected=['logo.webp','nordis.webp','beetle.webp','ice-track.webp','naya.webp','gleb.webp','lavrov.webp','sedov.webp','wei.webp','jessica.webp','jessica.glb','board.json','hiro.png',...resources.flatMap(r=>['hex-'+r+'.webp','icon-'+r+'.png',r+'.glb']),...Array.from({length:7},(_,i)=>'ice-'+i+'.webp')];
const mime=n=>n.endsWith('.glb')?'model/gltf-binary':n.endsWith('.webp')?'image/webp':n.endsWith('.png')?'image/png':'application/json';
const urls=new Map(),api={resources,portraits,available:true,source:'server',geometry:{width:420,height:297,marker:{x:210,y:153.5,black_mm:20},pitch:29.5}};
function openDB(){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('Локальное хранилище недоступно'));return}let q=indexedDB.open('nordis-art-v15',1);q.onupgradeneeded=()=>q.result.createObjectStore('packs');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function readPack(){let db=await openDB();try{return await new Promise((resolve,reject)=>{let q=db.transaction('packs','readonly').objectStore('packs').get('v15');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}finally{db.close()}}
async function writePack(pack){let db=await openDB();try{await new Promise((resolve,reject)=>{let t=db.transaction('packs','readwrite');t.objectStore('packs').put(pack,'v15');t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Не удалось сохранить графику'))})}finally{db.close()}}
function usePack(pack){for(let [n,b] of Object.entries(pack)){if(expected.includes(n)&&b instanceof Blob){if(urls.has(n))URL.revokeObjectURL(urls.get(n));urls.set(n,URL.createObjectURL(b))}}api.available=expected.every(n=>urls.has(n));if(api.available)api.source='local'}
api.url=n=>urls.get(n)||new URL(n+(n==='gleb.glb'?'?v=1514':n==='naya.glb'?'?v=1513':''),base).href;
function verifyBoard(b){if(b?.width!==420||b?.height!==297||b?.marker?.black_mm!==20||b?.marker?.x!==210||b?.marker?.y!==153.5||b?.pitch!==29.5||b?.hexes?.length!==63||b?.ring?.length!==40)throw Error('Это комплект для другого игрового поля');return b}
api.ready=(async()=>{try{let pack=await Promise.race([readPack(),new Promise(r=>setTimeout(r,1200))]);if(pack&&expected.every(n=>pack[n] instanceof Blob)){verifyBoard(JSON.parse(await pack['board.json'].text()));usePack(pack);return true}}catch(e){}return true})();
api.importZip=async file=>{if(!file||file.size>40*1024*1024)throw Error('Выберите оригинальный архив Nordis_art_v15.zip (до 40 МБ)');let a=new Uint8Array(await file.arrayBuffer()),d=new DataView(a.buffer),decoder=new TextDecoder(),pack={},p=0;while(p+30<=a.length&&d.getUint32(p,true)===0x04034b50){let flags=d.getUint16(p+6,true),method=d.getUint16(p+8,true),size=d.getUint32(p+18,true),len=d.getUint16(p+26,true),extra=d.getUint16(p+28,true),start=p+30+len+extra,end=start+size;if((flags&9)||method!==0||end>a.length)throw Error('Нужен оригинальный ZIP без перепаковки');let path=decoder.decode(a.subarray(p+30,p+30+len)),name=path.startsWith('art-v15/')?path.slice(8):path;if(expected.includes(name)){if(pack[name])throw Error('Повтор файла '+name);if(!size)throw Error('Пустой файл '+name);if(name.endsWith('.glb')&&(size<12||d.getUint32(start,true)!==0x46546c67))throw Error('Повреждённая 3D-модель '+name);pack[name]=new Blob([a.subarray(start,end)],{type:mime(name)})}p=end}let missing=expected.filter(n=>!pack[n]);if(missing.length)throw Error('В архиве отсутствуют: '+missing.slice(0,4).join(', '));verifyBoard(JSON.parse(await pack['board.json'].text()));await writePack(pack);usePack(pack);return true};
api.ringMM=i=>{i=((i%40)+40)%40;let l=23,r=397,t=45.5,b=261.5;if(i<=10)return [l+(r-l)*i/10,t];if(i<=20)return [r,t+(b-t)*(i-10)/10];if(i<=30)return [r-(r-l)*(i-20)/10,b];return [l,b-(b-t)*(i-30)/10]};
api.hexMM=t=>[210+(t.x-5)*29.5,153.5+(t.y-3)*29.5*Math.sqrt(3)/2];
// The five original scans have UVs but no normals or explicit metalness.
// Prepare each shared template once, before cloning its geometry for the board.
api.finishSurface=function(root,renderer,kind){
 const filter=Math.max(1,Math.min(4,renderer?.capabilities?.getMaxAnisotropy?.()||1));
 root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,generate=!g.attributes.normal;
  if(generate)g.computeVertexNormals();
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m)continue;
   if(generate&&m.flatShading){m.flatShading=false;m.needsUpdate=true}
   if(m.map&&m.map.anisotropy!==filter){m.map.anisotropy=filter;m.map.needsUpdate=true}
   if(kind==='character'||!m.isMeshStandardMaterial)continue;
   if(kind==='nordis'){
    if(m.map&&m.metalness===1&&!m.metalnessMap)m.metalness=.22;
   }else{
    m.metalness=kind==='mechanisms' ? .18:.04;
    m.roughness=kind==='eyrit' ? .48:.82;
   }
  }
 });
};
// Offsets in marker units (20 mm). The figures face +Z while idle.
// Bounds include the full Idle clips, boots, coat hems and the raised arm.
const figureSize=3;
const footprints=[
 [.84,.69,.83], [.78,.68,1.36], [.73,.52,.62], [.84,.56,.58],
 [.72,.47,.83], [.54,.47,.64], [.78,.57,.63], [.79,.70,.67]
];
function playerSlots(list){
 const groups=new Map(),placed=[],result=new Map();
 for(const p of list){
  if(!groups.has(p.pos))groups.set(p.pos,[]);
  groups.get(p.pos).push(p)
 }
 // Preserve single-cell anchors first. Keep placement identical on all phones.
 const order=[...groups].sort(([a,x],[b,y])=>x.length-y.length||a-b);
 for(const [pos,group] of order){
  group.sort((a,b)=>a.i-b.i);
  const [x,z]=api.ringMM(pos).map(v=>v/20);
  const top=pos<=10,bottom=pos>=20&&pos<=30,side=!top&&!bottom;
  const outward=pos>10&&pos<20?1:-1;
  const rows=[[],[1],[2],[2,1],[2,2],[3,2],[3,3],side?[3,2,2]:[3,4]][group.length];
  let at=0;
  for(let row=0;row<rows.length;row++){
   const count=rows[row];
   for(let j=0;j<count;j++){
    const p=group[at++],[half,back,front]=footprints[p.faction]||footprints[0];
    const dx=(j-(count-1)/2)*1.66+(side&&count===3?outward*.65:0);
    const dz=side?(row-(rows.length-1)/2)*1.48:(top?-1:1)*row*1.48;
    const free=(u,v)=>placed.every(b=>Math.abs(x+u-b.x)>=half+b.half||
      z+v-back>=b.z+b.front||z+v+front<=b.z-b.back);
    let best=Infinity,ox=dx,oz=dz;
    function trySlot(u,v){
     // Keep the formation outside the resource map.
     if(top&&pos!==0&&pos!==10&&v+front>1.01||bottom&&v-back<-.99||side&&u*outward< -1.12)return;
     const cost=(u-dx)**2+(v-dz)**2+.13*(u*u+v*v);
     if(cost<best&&free(u,v)){best=cost;ox=u;oz=v}
    }
    const aim=top&&pos!==0&&pos!==10?Math.min(dz,1-front):dz;
    trySlot(dx,aim);
    if(!Number.isFinite(best)){
     // Neighbouring groups can share the narrow sides of the track.
     // Try the edges of occupied footprints, always including an outer slot.
     const xs=[dx,0],zs=[aim,0];
     for(const b of placed){
      xs.push(b.x-x-b.half-half-.025,b.x-x+b.half+half+.025);
      zs.push(b.z-z-b.back-front-.025,b.z-z+b.front+back+.025)
     }
     for(const u of xs)for(const v of zs)trySlot(u,v)
    }
    placed.push({x:x+ox,z:z+oz,half,back,front});
    result.set(p.i,[ox,oz])
   }
  }
 }
 return result
}
api.attachAR=function(scene,marker,nordis){
 const T=AFRAME.THREE,pitch0=29.5/20,colors=['#bc8fef','#f2bf57','#77c8f2','#aebfc8','#dc7765'],states={preview:'#9ccedc',mine:'#f2c845',other:'#e64f55',afford:'#80ff65',open:'#1f9b68',hidden:'#dcecf4',nordis:'#6acbe9'};
 let printShift=14.75;let ready=false,enabled=true,pitch=pitch0,latest={tiles:[],players:[],phase:'lobby',session:''},session='',last=performance.now(),cells=new Map(),players=new Map(),templates=new Map(),loading=new Map(),terrain,staticRoot,tokensRoot,geos,texLoader=new T.TextureLoader();
 const group=()=>new T.Group(),mat=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity>=1}),mesh=(geo,material,parent)=>{let o=new T.Mesh(geo,material);parent.add(o);return o};
 // One shared mesh per status. The dark centre gives each building a soft
 // contact shadow, while the bevel keeps the status colour visible at an angle.
 const plates=new Map();
 function plate(state){
  if(plates.has(state))return plates.get(state);
  const closed=state==='hidden',r=pitch0/Math.sqrt(3)*.966;
  const ink=new T.Color(states[state]||states.preview),white=new T.Color('#f0fbff');
  const pos=[],rgb=[],idx=[];
  function level(radius,y,col,opacity,variation=0){
   const start=pos.length/3;
   for(let i=0;i<6;i++){
    const a=i*Math.PI/3,light=1+variation*Math.cos(a+.7);
    pos.push(radius*r*Math.sin(a),y,radius*r*Math.cos(a));
    rgb.push(col.r*light,col.g*light,col.b*light,opacity);
    if(start){
     const u=start+i,v=start+(i+1)%6;
     idx.push(u-6,u,v,v,v-6,u-6);
    }
   }
  }
  if(closed){
   level(.15,.077,white,.96,.025);
   level(.61,.061,new T.Color('#d9edf8'),.94,.054);
   level(.88,.044,new T.Color('#c0dfef'),.9,.05);
  }else{
   level(.31,.032,new T.Color('#152839'),.76);
   level(.57,.032,new T.Color('#243d51').lerp(ink,.17),.61);
   level(.76,.032,ink,.38);
   level(.88,.032,ink,.39);
  }
  level(.915,.037,ink,.89);
  level(.964,.039,ink.clone().lerp(white,closed ? .58:.18),1,.1);
  level(1,.024,ink.clone().multiplyScalar(.69),.96,.14);
  level(1,0,ink.clone().multiplyScalar(.35),.97,.18);
  for(let i=1;i<5;i++)idx.push(0,i,i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,4));
  geo.setIndex(idx);plates.set(state,geo);return geo;
 }
 function init(){
  if(ready||!marker.object3D)return;
  ready=true;terrain=group();terrain.name='nordis-full-board';staticRoot=group();tokensRoot=group();
  terrain.add(staticRoot,tokensRoot);marker.object3D.add(terrain);
  geos={plate:new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),
   block:new T.BoxGeometry(.52,.28,.46),cap:new T.BoxGeometry(.54,.07,.48),
   crystal:new T.OctahedronGeometry(.2),pawn:new T.CylinderGeometry(.17,.24,.14,18),
   pin:new T.SphereGeometry(.15,12,10),tokenBase:new T.CylinderGeometry(.43,.43,.025,40),link:new T.BoxGeometry(.046,.005,1)};
  terrain.scale.setScalar(pitch/pitch0);sync();requestAnimationFrame(frame)}
 marker.addEventListener('loaded',init,{once:true});scene.addEventListener('loaded',init,{once:true});if(marker.hasLoaded)init();
 function normalize(src,foot,height){let out=group();out.add(src);src.updateMatrixWorld(true);let b=new T.Box3().setFromObject(src);if(b.isEmpty())return out;let size=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3()),s=Math.min(foot/Math.max(size.x,size.z,.001),height/Math.max(size.y,.001));out.scale.setScalar(s);out.position.set(-c.x*s,.04-b.min.y*s,-c.z*s);return out}
 function loadModel(name){if(!api.available)return Promise.reject(Error('Графика не загружена'));return new Promise((resolve,reject)=>{let el=document.createElement('a-entity'),done=false;let finish=(ok,x)=>{if(done)return;done=true;clearTimeout(timer);if(!ok){el.remove();reject(Error(name+' не загружен'))}else resolve({el,model:x})};el.setAttribute('visible',false);el.addEventListener('model-loaded',e=>finish(true,e.detail?.model||el.getObject3D('mesh')),{once:true});el.addEventListener('model-error',()=>finish(false),{once:true});scene.appendChild(el);let timer=setTimeout(()=>finish(false),30000);el.setAttribute('gltf-model','url('+api.url(name)+')')})}
 function ensure(k){if(!api.available||templates.has(k)||loading.has(k))return;let promise=loadModel(resources[k]+'.glb').then(({el,model})=>{if(!model)throw Error('Нет модели');api.finishSurface(model,scene.renderer,resources[k]);templates.set(k,{el,model});for(let t of cells.values())if(t.c===k)installModel(t)}).catch(e=>{loading.delete(k);console.warn(e.message)});loading.set(k,promise)}
 function fallback(k,parent){let g=group();parent.add(g);let m=mat(colors[k]);if(k===0){for(let i=-1;i<=1;i++){let p=mesh(geos.crystal,m,g);p.scale.set(.9,1.8-Math.abs(i)*.45,.9);p.position.set(i*.19,.28,0)}}else{let b=mesh(geos.block,mat('#647f91'),g);b.position.y=.17;let c=mesh(geos.cap,m,g);c.position.y=.34;let s=mesh(geos.crystal,m,g);s.scale.set(.7,.5,.7);s.position.y=.48}return g}
 function makeCell(t){let root=group();root.position.set(t.x*pitch0,0,t.y*pitch0*Math.sqrt(3)/2);root.userData.nordisTile=t.id;staticRoot.add(root);let base=mesh(plate(t.state),geos.plate,root);
  base.renderOrder=-2;
  let content=group();root.add(content);
  let cell={id:t.id,c:t.c,x:root.position.x,z:root.position.z,root,base,content,state:null,model:false};
  fallback(t.c,content);cells.set(t.id,cell);installModel(cell);ensure(t.c);return cell}
 function installModel(cell){let template=templates.get(cell.c);if(!template||cell.model)return;let clone=template.model.clone(true);cell.content.clear();cell.content.add(normalize(clone,pitch0*.77,pitch0*.74));cell.model=true}
 function styleCell(cell,t){
  if(cell.state===t.state)return;
  cell.state=t.state;cell.base.geometry=plate(t.state);cell.content.visible=t.state!=='hidden';
 }
 function ringVec(pos,offset=[0,0]){
  const [x,y]=api.ringMM(pos);
  return new T.Vector3((x-210-printShift)/20+offset[0],.03,(y-153.5)/20+offset[1])
 }
 function showLink(t){
  const u=t.anchor.x-t.root.position.x,v=t.anchor.z-t.root.position.z;
  const length=Math.hypot(u,v);
  t.link.visible=length>.44&&!t.moving;
  if(!t.link.visible)return;
  t.link.scale.z=length;
  t.link.rotation.y=Math.atan2(u,v);
  t.link.position.set(u/2,.003,v/2)
 }
 // Isolate the portrait pose from the player's walk. Only the source geometry and textures are shared.
 api.showPortrait=function(i,faction,host){
  let frame=0,stopped=false,renderer=null,pose=null,copy=null,scene3=null,cam=null,last=0;
  const started=performance.now();
  function stop(){
   if(stopped)return;
   stopped=true;cancelAnimationFrame(frame);
   host.classList.remove('hasMotion');
   pose?.stopAllAction();
   copy?.traverse(o=>{if(o.isSkinnedMesh&&o.userData.profileRig)o.skeleton?.dispose?.()});
   if(renderer){renderer.domElement.remove();renderer.dispose();renderer.forceContextLoss?.()}
  }
  function prepare(model,idle){
   const links=new Map();
   copy=model.clone(true);
   function link(a,b){links.set(a,b);a.children.forEach((v,j)=>link(v,b.children[j]))}
   link(model,copy);
   for(const [a,b] of links)if(a.isSkinnedMesh){
    const bones=a.skeleton.bones.map(bone=>links.get(bone));
    if(bones.some(v=>!v))throw Error('Missing bone');
    b.skeleton=new T.Skeleton(bones,a.skeleton.boneInverses.map(m=>m.clone()));
    b.userData.profileRig=true;b.bind(b.skeleton,a.bindMatrix);b.frustumCulled=false;
   }
   scene3=new T.Scene();scene3.add(copy);
   pose=new T.AnimationMixer(copy);pose.clipAction(idle).play();pose.update(.01);
   copy.updateMatrixWorld(true);
   const box=new T.Box3().setFromObject(copy),size=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3()),h=size.y;
   if(!Number.isFinite(h)||h<=0)throw Error('Invalid bounds');
   const span=h*.355,half=span/2,cy=box.max.y-h*.122;
   cam=new T.OrthographicCamera(-half*1.54,half*1.54,half,-half,.01*h,5*h);
   cam.position.set(mid.x,cy,mid.z+h*2);cam.lookAt(mid.x,cy,mid.z);
   scene3.add(new T.HemisphereLight(0xfffaff,0xacc7dd,1.65));
   const key=new T.DirectionalLight(0xfff2e7,2.1);key.position.set(-2,3,4);scene3.add(key);
   const rim=new T.DirectionalLight(0xbdeaff,2);rim.position.set(1,2,-2);scene3.add(rim);
   renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.setSize(592,384,false);host.append(renderer.domElement);
   renderer.domElement.addEventListener('webglcontextlost',stop,{once:true});
  }
  function tick(now){
   if(stopped)return;
   const t=players.get(i);
   if(!host.isConnected||!t?.alive||t.faction!==faction){stop();return}
   try{
    if(!renderer){
     if(t.portraitSource&&t.idle)prepare(t.portraitSource,t.idle.getClip());
     else if(now-started>15000){stop();return}
    }
    if(renderer&&!document.hidden&&now-last>=50){
     pose.update(last?Math.min(.1,(now-last)/1000):0);last=now;
     renderer.render(scene3,cam);host.classList.add('hasMotion');
    }
    frame=requestAnimationFrame(tick)
   }catch(e){stop();console.warn('Портрет недоступен',e.message)}
  }
  frame=requestAnimationFrame(tick);return stop
 };
 function createPlayer(p,target){let root=group();root.userData.nordisPlayer=p.i;root.position.copy(target);tokensRoot.add(root);let base=mesh(geos.tokenBase,mat(p.color||'#7de2ed'),root);base.position.y=.02;let body=group();root.add(body);let link=mesh(geos.link,base.material,root);link.raycast=()=>{};link.visible=false;let token={root,body,base,link,target,pos:p.pos,i:p.i,faction:p.faction,name:p.name,queue:[],segment:null,mixer:null,idle:null,walk:null,moving:false,template:null,alive:true};players.set(p.i,token);
 let portrait=portraits[p.faction],pawn=mesh(geos.pawn,mat(p.color||'#7de2ed'),body);pawn.position.y=.10;let head=mesh(geos.pin,mat(p.color||'#7de2ed'),body);head.position.y=.30;
 if(api.available&&portrait){texLoader.load(api.url(portrait),tex=>{if(!token.alive||token.mixer){tex.dispose();return}if('colorSpace'in tex&&T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;let sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));sprite.scale.set(.66,.66,1);sprite.position.y=.46;token.sprite=sprite;body.clear();body.add(sprite)},undefined,()=>{})}
 const character=characters[p.faction];
 if(character&&api.available)loadModel(character).then(({el,model})=>{
  if(!token.alive||!model){el.remove();return}
  const clips=model.animations||[],idle=clips.find(c=>/^idle/i.test(c.name)),walk=clips.find(c=>/^walk/i.test(c.name));
  if(!idle||!walk){el.remove();throw Error(character+' — нет Idle или Walk')}
  api.finishSurface(model,scene.renderer,'character');
  const wrapper=normalize(model,.64*figureSize,1.02*figureSize),mixer=new T.AnimationMixer(model);
  token.idle=mixer.clipAction(idle);token.walk=mixer.clipAction(walk);
  token.template=el;token.mixer=mixer;token.portraitSource=model;
  if(character==='wei.glb')token.walk.setEffectiveTimeScale(1.45);
  else if(character!=='jessica.glb'&&character!=='naya.glb'&&character!=='gleb.glb')token.walk.setEffectiveTimeScale(walk.duration/.72);
  disposePortrait(token);body.clear();body.add(wrapper);
  if(token.segment)faceSegment(token);
  setMoving(token,token.moving,true);
 }).catch(e=>console.warn(e.message));
 return token}
 function faceSegment(t){
  const d=t.segment.end.clone().sub(t.segment.start);
  t.body.rotation.y=Math.atan2(d.x,d.z);
 }
 function setMoving(t,on,force=false){
  if(!force&&t.moving===on)return;
  t.moving=on;
  if(!t.mixer)return;
  const next=on?t.walk:t.idle,last=on?t.idle:t.walk;
  next.reset().setEffectiveWeight(1).play();
  if(last.isRunning())next.crossFadeFrom(last,.13,false);
 }
 function disposePortrait(t){
  t.sprite?.material?.map?.dispose();t.sprite?.material?.dispose();t.sprite=null;
 }
 function removePlayer(t){
  t.alive=false;t.mixer?.stopAllAction();
  if(t.mixer)t.mixer.uncacheRoot(t.mixer.getRoot());
  t.template?.remove();disposePortrait(t);
  t.body.traverse(o=>{
   if(o.isMesh){if(t.mixer)o.geometry.dispose();for(const m of [].concat(o.material))m.dispose()}
   if(o.isSkinnedMesh)o.skeleton?.dispose();
  });
  t.base.material.dispose();tokensRoot.remove(t.root)
 }
 function updatePlayer(p,offset){
  let t=players.get(p.i);
  if(t&&(t.faction!==p.faction||t.name!==p.name)){removePlayer(t);players.delete(p.i);t=null}
  const target=ringVec(p.pos,offset);
  if(!t)t=createPlayer(p,target);
  t.anchor=ringVec(p.pos);
  const delta=(p.pos-t.pos+40)%40;
  if(delta&&delta<=6&&latest.phase==='play'){
   for(let j=1;j<=delta;j++)t.queue.push(j===delta?target:ringVec((t.pos+j)%40));
   t.shift=null;t.link.visible=false
  }else if(delta){
   t.queue=[];t.segment=null;t.shift=null;t.root.position.copy(target);setMoving(t,false)
  }else if(!t.target?.equals(target)){
   // A group has changed while this player was walking or standing still.
   if(t.queue.length)t.queue[t.queue.length-1]=target;
   else if(t.segment)t.segment.end=target;
   else if(!t.root.position.equals(target))t.shift={from:t.root.position.clone(),time:0}
  }
  t.pos=p.pos;t.target=target;t.base.material.color.set(p.color||'#7de2ed');
  if(!t.segment&&!t.queue.length)showLink(t)
 }
 function sync(){if(!ready)return;terrain.visible=enabled&&latest.tiles.length>0;
 if(session!==latest.session){session=latest.session;for(let t of players.values())removePlayer(t);players.clear()}
 if(!latest.tiles.length){for(let t of players.values())removePlayer(t);players.clear();return}
 for(let t of latest.tiles){let cell=cells.get(t.id)||makeCell(t);styleCell(cell,t)}
 let keep=new Set(latest.players.map(p=>p.i));for(let [i,t] of players)if(!keep.has(i)){removePlayer(t);players.delete(i)}const slots=playerSlots(latest.players);for(const p of latest.players)updatePlayer(p,slots.get(p.i))}
 function frame(now){
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;
  if(ready)for(const t of players.values()){
   if(!t.segment&&t.queue.length){
    const end=t.queue.shift(),start=t.root.position.clone();
    t.segment={start,end,at:0};t.link.visible=false;
    if(t.mixer)faceSegment(t);
    setMoving(t,true)
   }
   if(t.segment){
    const seg=t.segment;
    seg.at=Math.min(1,seg.at+dt/.36);
    t.root.position.lerpVectors(seg.start,seg.end,seg.at);
    if(seg.at>=1){
     t.segment=null;
     if(!t.queue.length){setMoving(t,false);showLink(t)}
    }
   }else if(t.shift){
    const v=t.shift.time=Math.min(1,t.shift.time+dt/.23);
    t.root.position.lerpVectors(t.shift.from,t.target,v*v*(3-2*v));
    showLink(t);
    if(v>=1)t.shift=null
   }
   if(!t.moving&&t.body.rotation.y){
    const a=t.body.rotation.y;
    t.body.rotation.y=Math.sign(a)*Math.max(0,Math.abs(a)-dt*14)
   }
   if(t.mixer&&terrain.visible)t.mixer.update(dt)
  }
  requestAnimationFrame(frame)
 }
 function visible(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true}
 function pick(ray){if(!ready||!terrain.visible||latest.phase==='lobby')return null;let hits=ray.intersectObjects([tokensRoot,staticRoot],true);for(let hit of hits){if(!visible(hit.object))continue;for(let o=hit.object;o&&o!==terrain;o=o.parent){if(o.userData.nordisPlayer!==undefined)return {player:o.userData.nordisPlayer,distance:hit.distance};if(o.userData.nordisTile!==undefined)return {tile:o.userData.nordisTile,distance:hit.distance}}}return null}
 function align(values){
  for(const cell of cells.values()){
   const d=values[cell.id];
   cell.root.position.set(cell.x+(d?d[0]*pitch0:0),0,cell.z+(d?d[1]*pitch0:0));
  }
 }
 function setLayout(legacy){
  printShift=legacy?0:14.75;
  const slots=playerSlots(latest.players);
  for(const t of players.values()){t.queue=[];t.segment=null;t.shift=null;t.anchor=ringVec(t.pos);t.target=ringVec(t.pos,slots.get(t.i));t.root.position.copy(t.target);t.body.rotation.y=0;setMoving(t,false);showLink(t)}
 }
 return {align,setLayout,getPitch:()=>pitch,update:s=>{latest=s||{tiles:[],players:[],phase:'lobby',session:''};sync()},toggle:()=>{enabled=!enabled;sync();return enabled},setPitch:v=>{pitch=Math.max(.5,Math.min(2.5,Number(v)||pitch0));if(ready)terrain.scale.setScalar(pitch/pitch0)},pick}
};
window.NordisArt=api;
})();