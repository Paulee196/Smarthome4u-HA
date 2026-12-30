// Run with playwright-core available via NODE_PATH and a local Chrome installation.
const {chromium}=require('playwright-core');
const assert=require("node:assert/strict");
const fs=require("fs"),path=require("path");
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({viewport:{width:1280,height:720}});
page.setDefaultTimeout(3800);
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error')console.log(m.text())});
const front=path.resolve(__dirname,'../custom_components/smarthome4u/frontend');
const blocks=Array.from({length:12},(_,i)=>({id:'h'+i,type:'headline',title:'Karta '+i,subtitle:'Krátký popis',position:{x:0,y:i*300,w:1000,h:260}}));
const version=require(path.join(front,'../manifest.json')).version;
const model={version,preset:'overview',dashboards:[{id:'overview',name:'Přehled domácnosti'}],user:{id:'tester',role:'admin'},canEditDashboard:true,rooms:[],board:{columns:4,blocks}};
let loads=0,writes=0;
await page.route('http://localhost:43622/**',async route=>{
 const req=route.request(),p=new URL(req.url()).pathname;
 if(p==='/')return route.fulfill({contentType:'text/html',body:'<meta charset=utf-8><body style="margin:0"><smarthome4u-panel-v0-20-0></smarthome4u-panel-v0-20-0><script type=module>import "/panel.js";document.querySelector("smarthome4u-panel-v0-20-0").hass={connection:{subscribeEvents:()=>()=>{}}}</script>'.replaceAll('v0-20-0','v'+version.replaceAll('.','-'))});
 if(p.startsWith('/api/')){
  if(p.endsWith('/model')){loads++;await new Promise(r=>setTimeout(r,140));return route.fulfill({json:model})}
  if(p.endsWith('/dashboard')){writes++; model.board=req.postDataJSON();await new Promise(r=>setTimeout(r,130))}
  return route.fulfill({json:{kiosk:true,undo:true,redo:false}})
 }
 if(!/^\/[\w-]+\.(js|css|png)$/.test(p))return route.abort();
 return route.fulfill({path:path.join(front,p)})
});
await page.goto('http://localhost:43622/');
const l=s=>page.locator(s);
const btn=name=>page.getByRole('button',{name,exact:true});
await l('#dashboard-picker').selectOption('__studio__');
const panel=l('.dashboard-editor__panel');
const scroll=async()=>l('.shell').evaluate(e=>[e.scrollTop,document.scrollingElement.scrollTop]);



await btn('Upravit kartu: Karta 7').scrollIntoViewIfNeeded();
const pos=await scroll();console.log('before',pos);
await btn('Upravit kartu: Karta 7').click();
console.log('selected',await scroll());
const text=panel.locator('input[type=text]');
await text.first().fill('Nový název');
await text.nth(1).fill('Rozepsaný popis');
await page.evaluate(()=>window.dispatchEvent(new Event('sh4u-structure-changed')));
await page.waitForTimeout(1650);
console.log('post',await scroll(),loads,writes,await text.nth(1).inputValue());

assert.deepEqual(await scroll(),pos);
assert.equal(await text.nth(1).inputValue(),'Rozepsaný popis');
assert.equal(loads,2);
assert.equal(writes,1);
await text.nth(1).press('Tab');
await page.waitForTimeout(500);
assert.equal(model.board.blocks[7].subtitle,'Rozepsaný popis');
assert.equal(model.board.blocks[7].title,'Nový název');
await btn('Přidat').click();
await panel.locator('[type=search]').fill('svět');
await page.evaluate(()=>window.dispatchEvent(new Event('sh4u-structure-changed')));
await page.waitForTimeout(1400);
assert.equal(await panel.locator('[type=search]').inputValue(),'svět');

await btn('Karta').click();
await text.first().fill('Rychlá změna');
await text.nth(1).fill('Novější popis');
await btn('Hotovo').click();
await l('#dashboard-picker').waitFor();
assert.equal(model.board.blocks[7].title,'Rychlá změna');
assert.equal(model.board.blocks[7].subtitle,'Novější popis');
await page.setViewportSize({width:390,height:844});
await l('#dashboard-picker').selectOption('__studio__');
await l('.dashboard-stage__card-tools').nth(7).locator('button').first().click();
await text.first().fill('Telefon');
await text.nth(1).fill('Ještě píšu');
await page.evaluate(()=>window.dispatchEvent(new Event('sh4u-structure-changed')));
await page.waitForTimeout(1450);
assert.equal(await text.nth(1).inputValue(),'Ještě píšu');
assert.equal(model.board.blocks[7].title,'Telefon');
assert.equal(model.board.blocks[7].subtitle,'Novější popis');

// Independent room dimensions inside the automatically generated block.
const room = (id, count) => ({ id, name:id, entities:Array.from({length:count}, (_,i)=>({
 id:'light.'+id+i, name:'Světlo '+i, capability:{kind:'light'}, available:true, state:'off',
})) });
const posRoom = {x:0,y:0,w:1000,h:700};
model.rooms = [room('chodba',2), room('koupelna',19)];
model.board = {columns:4,blocks:[{id:'rooms',type:'auto_rooms',roomView:'grid',
 position:posRoom,roomLayouts:{chodba:{fontSize:12},koupelna:{title:'Koupelna'}}}]};
await page.setViewportSize({width:1280,height:840});
await page.reload();
await l('#dashboard-picker').selectOption('__studio__');
const rooms = l('.auto-rooms__room');
const hall = rooms.first();
const bath = rooms.nth(1);
await hall.waitFor();
const original = await bath.boundingBox();
assert((await hall.boundingBox()).height < original.height);
const dragBy = async (target,dx,dy) => {
 await target.scrollIntoViewIfNeeded();
 const box = await target.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);
 await page.mouse.down();
 await page.mouse.move(x+dx,y+dy,{steps:6});
 await page.mouse.up();
 await page.waitForTimeout(600);
};
const sameRow = async (a,b) => assert(Math.abs((await a.boundingBox()).y-(await b.boundingBox()).y)<1);
await dragBy(bath.locator('.room-grip'),390,0);
await sameRow(hall,bath);
await bath.getByText('Upravit pokoj').click();
await btn('Velikost').click();
await l('[data-room-width]').fill('100');
await btn('Použít rozměry').click();
await page.waitForTimeout(550);
await sameRow(hall,bath);
assert.equal(model.board.blocks[0].roomLayouts.koupelna.widthPct,50);
const tiles=bath.locator('.device-grid > .card');
const tile=tiles.nth(1);
await tile.locator('.tile-size').click();
await l('[data-tile-width]').fill('100');
await l('[data-tile-height]').fill('218');
await page.getByRole('dialog').getByText('Použít rozměry').click();
await page.waitForTimeout(550);
await sameRow(tiles.first(),tile);
assert.equal((await tile.boundingBox()).height,218);
await dragBy(tile.locator('.tile-size'),330,40);
await sameRow(tiles.first(),tile);
assert.equal((await tile.boundingBox()).height,258);
assert.equal(await page.getByRole('dialog').count(),0);
const initialTileHeight=(await tiles.first().boundingBox()).height;
await dragBy(tiles.first().locator('.tile-size'),-40,-44);
assert((await tiles.first().boundingBox()).width < (await tile.boundingBox()).width);
assert((await tiles.first().boundingBox()).height === Math.max(120,initialTileHeight-44));
await sameRow(tiles.first(),tile);
const pair=hall.locator('.device-grid > .card');
const light=pair.first(), bell=pair.nth(1);
await light.click({position:{x:32,y:38}});
await l('[data-tile-height]').fill('220');
await page.getByRole('dialog').getByText('Uložit',{exact:true}).click();
await page.waitForTimeout(540);
assert.equal((await light.boundingBox()).height,220);
const bellBefore=await bell.boundingBox();
await dragBy(bell.locator('.tile-grip'),85,62);
await sameRow(light,bell);
assert((await bell.boundingBox()).width>bellBefore.width+15);
assert.equal((await bell.boundingBox()).height,bellBefore.height+62);
assert(await hall.locator('.device-grid').evaluate(e=>e.scrollWidth<=e.clientWidth));
console.log('Pair',await light.boundingBox(),await bell.boundingBox());
await light.locator('.tile-size').click();
await l('[data-tile-width]').fill('60');
await page.getByRole('dialog').getByText('Použít rozměry').click();
await page.waitForTimeout(540);
await sameRow(light,bell);
assert((await light.boundingBox()).width>(await bell.boundingBox()).width);
const beforeBath=structuredClone(model.board.blocks[0].roomLayouts.koupelna);
await hall.getByText('Upravit pokoj').click();
await btn('Velikost').click();
assert.equal(await l('[data-dimension]').count(),0);
await l('[data-room-width]').fill('35');
await l('[data-room-height]').fill('210');
await btn('Použít rozměry').click();
await page.waitForTimeout(540);
const layouts = () => model.board.blocks[0].roomLayouts;
assert.equal(layouts().chodba.widthPct,35);
assert.equal(layouts().chodba.heightPx,210);
assert.equal(layouts().chodba.fontSize,12);
assert.deepEqual(model.board.blocks[0].position,posRoom);
assert.deepEqual(layouts().koupelna,beforeBath);
assert.equal((await hall.boundingBox()).height,210);
assert.equal((await bath.boundingBox()).width,original.width);
assert.equal((await tile.boundingBox()).height,258);
assert(await hall.locator('.room-body').evaluate(e=>e.scrollHeight>e.clientHeight));
const grip = await hall.locator('.room-grip').boundingBox();
await page.mouse.move(grip.x+12,grip.y+12);
await page.mouse.down();
await page.mouse.move(grip.x+54,grip.y+72,{steps:5});
await page.mouse.up();
await page.waitForTimeout(600);
assert.equal(layouts().chodba.heightPx,270);
assert(layouts().chodba.widthPct>35);
await btn('Hotovo').click();
await l('#dashboard-picker').waitFor();
await page.reload();
await hall.waitFor();
assert.equal((await hall.boundingBox()).height,270);
assert.equal((await light.boundingBox()).height,220);
assert.equal((await bell.boundingBox()).height,bellBefore.height+62);
assert.equal((await tile.boundingBox()).height,258);
await page.setViewportSize({width:390,height:844});
await page.reload();
await hall.waitFor();
assert.equal((await hall.boundingBox()).width,(await bath.boundingBox()).width);
await l('#dashboard-picker').selectOption('__studio__');
await l('.dashboard-stage__card-tools button').first().click();
await panel.locator('select').first().selectOption('chodba');
await btn('Velikost').click();
await btn('Výchozí velikost').click();
await page.waitForTimeout(500);
assert.equal(layouts().chodba.heightPx,null);
assert.equal(layouts().chodba.widthPct,null);
assert.equal(layouts().chodba.fontSize,12);
await panel.locator('select').first().selectOption('koupelna');
await btn('Obsah').click();
await panel.locator('.dashboard-studio__room-devices summary').click();
const mobileTile=panel.locator('.device-grid > .card').nth(1);

await mobileTile.locator('.tile-size').click();
await l('[data-tile-height]').fill('185');
await page.getByRole('dialog').getByText('Použít rozměry').click();
await page.waitForTimeout(540);
assert.equal(await mobileTile.evaluate(c=>c.querySelector('.tile-preview').offsetHeight+c.offsetHeight-c.clientHeight),185);
assert.equal(await mobileTile.evaluate(c=>c.offsetHeight-c.querySelector('.card__edit-actions').offsetHeight),185);
assert(await panel.locator('.device-grid').evaluate(e=>e.scrollWidth<=e.clientWidth));
await mobileTile.locator('.tile-size').click();
await page.getByRole('dialog').getByText('Výchozí velikost').click();
await page.waitForTimeout(550);
assert.equal(await mobileTile.locator('.tile-preview').evaluate(e=>e.style.height),'');
// Wide two-device room, with a camera preview and persistent HA references.
const corridor=room('chodba',2);
corridor.entities[1]={id:'camera.door',name:'Zvonek',capability:{kind:'camera'},
 attributes:{entity_picture:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='},
 state:'recording',available:true};
for(const e of corridor.entities)e.ref='entity:'+e.id;
model.rooms=[corridor];
model.board.blocks[0].roomLayouts={chodba:{widthPct:100,heightPx:450}};
await page.setViewportSize({width:1120,height:840});
await page.reload();
await l('#dashboard-picker').selectOption('__studio__');
await bell.locator('.tile-grip').waitFor();
const wideBefore=await bell.boundingBox();
await dragBy(bell.locator('.tile-grip'),75,-50);
await sameRow(light,bell);
assert((await bell.boundingBox()).width>wideBefore.width+60);
assert.equal((await bell.boundingBox()).height,Math.round(wideBefore.height-50));
assert.equal(layouts().chodba.tileStyles['entity:camera.door'].heightPx,Math.round(wideBefore.height-50));
const resized=await bell.boundingBox();
await page.reload();
await bell.waitFor();
assert.equal((await bell.boundingBox()).height,resized.height);
assert.equal((await bell.boundingBox()).width,resized.width);
assert.equal((await hall.boundingBox()).height,450);
console.log('Doorbell',wideBefore,resized);
console.log('Room and device sizing passed');
assert.deepEqual(errors,[]);
console.log('PASS');
}finally{await browser.close()}
})()
