const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
let b=await chromium.launch({channel:'chrome',args:['--no-sandbox']});
try{
let p=await b.newPage({viewport:{width:2048,height:1024},deviceScaleFactor:0.5}),errors=[];
p.on('pageerror',err=>{errors.push(err.message);console.log(String(err).slice(0,200))});p.setDefaultTimeout(5000);
await p.route('**/*',r=>{let f='.'+new URL(r.request().url()).pathname;return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404})});
await p.goto('https://nordis.test/play.html');
let click=(s,n)=>p.locator(s).getByRole('button',{name:n,exact:true}).click(),g=n=>click('#game',n),m=n=>click('#sheet',n);
for(let [width,height] of [[2048,1024],[1366,768],[1920,1080],[2560,1080],[1024,768],[900,600],[800,510],[390,844],[360,740],[844,390]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(100);
 let [logo,panel,button]=await Promise.all(['#icebrand .artlogo','#game','.startbig'].map(s=>p.locator(s).boundingBox()));
 console.log('viewport',width,height,JSON.stringify([logo,panel,button]));
 if([2048,1366,1024].includes(width)){
 let jpg=await p.screenshot({type:'jpeg',quality:80});console.log('IMAGE'+width+'START');for(let s of jpg.toString('base64').match(/.{1,4096}/g))console.log('IMGDATA'+s);console.log('IMAGEEND')
 }
 if(width>=800&&height>=501){assert.ok(Math.abs((logo.x+logo.width/2)-(panel.x+panel.width/2))<2);assert.ok(logo.y>=0&&logo.y+logo.height<panel.y&&panel.x+panel.width<=width&&panel.y+panel.height<=height)}
 assert.ok(button.y>=0&&button.y+button.height<=height);
}
await p.setViewportSize({width:390,height:844});await g('НАЧАТЬ');await m('На одном телефоне');await m('Новая локальная партия');
for(let f of [5,6,7]){await g('Добавить игрока');assert.ok(!(await p.locator('#sheet').innerText()).includes('Обмен'));await p.locator('[data-f="'+f+'"]').click();await m('Добавить игрока')}
await g('Начать');await p.waitForTimeout(300);
let state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('nordis-local-v133')).payload);
for(let f of [5,7]){
 await p.evaluate(f=>{let k='nordis-local-v133',r=JSON.parse(localStorage.getItem(k)),s=r.payload;s.active=s.players.findIndex(p=>p.faction===f);localStorage.setItem(k,JSON.stringify(r))},f);
 await p.reload();await m('Свернуть');await g('Выбрать скидку');let item=p.locator('#sheet button').filter({hasText:'Эйрит −1'});assert.equal(await item.count(),1);await item.click();await m('Назад');await item.click();await m('Подтвердить');
 await p.waitForTimeout(100);assert.equal((await state()).players.find(t=>t.faction===f).chosenResource,0);
 await p.reload();await g('Выбрать гекс');await m('Закрыть');assert.equal(await p.locator('#inv small').first().innerText(),'−1');
}
console.log('Both players saved their chosen discount');assert.deepEqual(errors,[]);
}finally{await b.close()}
})()