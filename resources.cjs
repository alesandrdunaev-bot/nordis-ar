const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
let b=await chromium.launch({channel:'chrome',args:['--no-sandbox']});
try{
let p=await b.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true}),errors=[];
p.on('pageerror',err=>{errors.push(err.message);console.log(String(err).slice(0,200))});p.setDefaultTimeout(5000);
await p.route('**/*',r=>{let f='.'+new URL(r.request().url()).pathname;return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404})});
await p.addInitScript(()=>{window.plays=[];let start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){if(this.buffer&&!this.loop)plays.push(this.buffer.duration);return start.apply(this,args)}})
await p.goto('https://nordis.test/play.html');
let click=(s,n)=>p.locator(s).getByRole('button',{name:n,exact:true}).click(),g=n=>click('#game',n),m=n=>click('#sheet',n);
await g('НАЧАТЬ');await m('Настройки звука');await m('Ловушка');await p.waitForFunction(()=>plays.some(d=>d>2.2&&d<2.5));await m('Победа');await p.waitForFunction(()=>plays.some(d=>d>5));await m('Закрыть');
console.log('Audio decoded',await p.evaluate(()=>plays.filter(d=>d>1)));
await g('НАЧАТЬ');await m('На одном телефоне');await m('Новая локальная партия');
for(let f of [6,4,1]){await g('Добавить игрока');await p.locator('[data-f="'+f+'"]').click();await m('Добавить игрока')}
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('nordis-local-v133')).payload);
async function fixture(patch={},hand=[1,2,1,1,1]){
 await p.evaluate(({patch,hand})=>{let k='nordis-local-v133',r=JSON.parse(localStorage.getItem(k)),s=r.payload;
 delete s.trapLoss;delete s.finalRound;
 Object.assign(s,{phase:'play',active:0,round:4,roll:2,moved:true,gathered:true,casinoDone:true,bought:false,finished:false,blocked:[],passBonus:false,message:'',owners:{12:0,18:0},traps:{},newTiles:[]},patch);
 s.players[0].pos=2;s.players[0].hand=hand;s.players[0].po=12;
 localStorage.setItem(k,JSON.stringify(r));localStorage.setItem('nordis-audio-v13-voice','0')},{patch,hand});
 await p.reload();await p.locator('#game').getByText('Гексы',{exact:true}).waitFor()
}
let tile=async id=>{await g('Гексы');await p.locator('#map [data-id="'+id+'"]').click()};
await fixture({traps:{1:2}});await tile(1);await m('Выбрать ресурс для оплаты');
assert.equal(await p.locator('#sheet button').count(),4);await m('Купить за 1 · Эйрит');await m('Свернуть');
assert.equal(await p.getByText('Передать ход',{exact:true}).count(),0);
assert.deepEqual((await state()).players[0].hand,[1,2,1,1,1]);await p.reload();
const plus=p.locator('#lossRows [data-resource="1"] button').last();await plus.click();assert.ok(await p.getByText('Подтвердить сброс').isDisabled());await plus.click();await m('Подтвердить сброс');
assert.deepEqual((await state()).players[0].hand,[1,0,1,1,1]);assert.equal((await state()).owners[1],undefined);assert.equal((await state()).trapLoss,undefined);console.log('Trap survives reload, two identical resources selected, payment not charged');
await fixture({},[0,2,0,0,0]);await tile(1);assert.ok(await p.getByText('Выбрать ресурс для оплаты',{exact:true}).isDisabled());await m('Закрыть');
await fixture({},[0,1,0,0,1]);await tile(1);await m('Выбрать ресурс для оплаты');await m('Купить за 1 · Топливо');assert.deepEqual((await state()).players[0].hand,[0,1,0,0,0]);assert.equal((await state()).owners[1],0);
await fixture({owners:{1:0}},[0,0,2,1,1]);await tile(11);await m('Купить');assert.ok((await p.locator('.roundAlert').innerText()).includes('Последний круг'));assert.equal((await state()).players[0].po,13);assert.ok(!(await state()).finished);await p.reload();assert.ok((await p.locator('.finalRound').innerText()).includes('13 ПО'));console.log('13 points persisted');
await g('Гексы');let colors=await p.locator('#map [data-player] circle:first-child').evaluateAll(cs=>cs.map(c=>c.getAttribute('stroke')));assert.deepEqual(colors,['#f02631','#11141b','#ffd027']);console.log('Map colors',colors);
assert.deepEqual(errors,[]);
}finally{await b.close()}
})()