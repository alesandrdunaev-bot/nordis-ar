const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{
let b=await chromium.launch({channel:'chrome',args:['--no-sandbox']});
try{
let p=await b.newPage({viewport:{width:346,height:768},isMobile:true,hasTouch:true}),errors=[];
p.on('pageerror',err=>{errors.push(err.message);console.log(String(err).slice(0,200))});p.setDefaultTimeout(10000);
await p.route('**/*',r=>{let f='.'+new URL(r.request().url()).pathname;return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404})});
await p.addInitScript(()=>{window.plays=[];let orig=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){if(args.length===3)plays.push([this.playbackRate.value,...args]);return orig.apply(this,args)}});
await p.goto('https://nordis.test/play.html');
let click=(s,n)=>p.locator(s).getByRole('button',{name:n,exact:true}).click(),g=n=>click('#game',n),m=n=>click('#sheet',n);
await p.locator('.guidebutton').click();await m('Настройки голоса');
await p.screenshot({path:'sound.png'});await m('Прослушать');await p.waitForFunction(()=>plays.length===1);await m('Остановить');await p.selectOption('#narrator','denis');await m('Прослушать');await p.waitForFunction(()=>plays.length===2);console.log('demo',await p.evaluate(()=>plays));await m('Закрыть');await p.reload();
await g('НАЧАТЬ');await m('Настройки звука');assert.equal(await p.inputValue('#narrator'),'denis');await m('Закрыть');await g('НАЧАТЬ');await m('На одном телефоне');await m('Новая локальная партия');for(let f of [5,6,7]){await g('Добавить игрока');await p.locator('[data-f="'+f+'"]').click();await m('Добавить игрока')}
await g('Начать');await p.waitForFunction(()=>plays.length===1);await g('Выбрать гекс');
let q=require('./assets/voices/clips.json').questions;await p.evaluate(q=>localStorage.setItem('nordis-offline-questions-v133',JSON.stringify(q.slice(0,299).map(v=>v.toLowerCase()))),q);
await p.locator('#map [data-id="1"]').click();await m('Ответить на вопрос');await p.waitForFunction(()=>plays.length>=2);
assert.ok((await p.locator('#sheet').innerText()).includes(q[299]));let ix=require('./assets/voices/clips.json');
let last=await p.evaluate(()=>plays.at(-1));assert.equal(last[2],ix.bank.denis.q299[1]);console.log('last question without repeats',last);
await m('Свернуть');await p.locator('.guidebutton').click();await m('Настройки голоса');await m('Отключить голос жука');await m('Закрыть');
await p.evaluate(()=>{let k='nordis-local-v133',r=JSON.parse(localStorage.getItem(k)),s=r.payload;
delete s.pending;delete s.pendingPrivate;
Object.assign(s,{phase:'play',active:1,roll:4,moved:true,gathered:true,bought:false,passBonus:false,owners:{8:2,28:1,44:2,45:0,56:1,57:0,59:2,63:0}});s.players.forEach((t,i)=>t.pos=i===2?0:2);s.players[1].hand=[1,2,1,2,1];localStorage.setItem(k,JSON.stringify(r))});
await p.reload();await g('Гексы');await p.waitForTimeout(300);
assert.equal(await p.locator('#map [data-id]').count(),63);assert.equal(await p.locator('#map [data-id] image').count(),0);assert.equal(await p.locator('#map [data-player]').count(),3);assert.equal(await p.locator('#map image[href*="/ice-"]').count(),40);await p.screenshot({path:'map.png'});await m('Увеличить гексы');await p.screenshot({path:'zoom.png'});await p.locator('#map [data-id="28"]').click();console.log((await p.locator('#sheet').innerText()).slice(0,50));assert.equal(await p.evaluate(()=>plays.length),0);
assert.deepEqual(ix.questions,q);
console.log('verified clips',await p.evaluate(async ix=>{let ac=new AudioContext(),n=0;for(let [name,v] of Object.entries(ix.bank)){for(let file of new Set(Object.values(v).map(x=>x[0]))){let data=await ac.decodeAudioData(await (await fetch('/assets/voices/'+name+'-'+file+'.mp3')).arrayBuffer());let end=0;
for(let [k,[pack,s,d]] of Object.entries(v))if(pack===file){if(s<end||d<=0||s+d>data.duration+.01)throw Error([name,k,s,d,data.duration]);end=s+d;n++}}}return n},ix));assert.deepEqual(errors,[]);
}finally{await b.close()}
})()