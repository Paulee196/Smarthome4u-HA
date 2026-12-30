// Touch regression test. Run with playwright-core and local Chrome.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const front=path.resolve(__dirname,'../custom_components/smarthome4u/frontend');
const version=require(path.join(front,'../manifest.json')).version;
const tag='smarthome4u-panel-v'+version.replaceAll('.','-');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const width of [360,390]) {
  const page=await browser.newPage({viewport:{width,height:800},hasTouch:true,isMobile:true});
  page.setDefaultTimeout(4500);
  const errors=[];
  const commands=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  let kiosk=false;
  const model={version,preset:'overview',dashboards:[{id:'overview',name:'Přehled domácnosti'},{id:'other',name:'Ložnice'}],
    user:{id:'tester',role:'admin'},canEditDashboard:true,
    rooms:[{id:'hall',name:'Chodba',entities:[{id:'light.hall',name:'Světlo',state:'off',available:true,capability:{kind:'light'}},
      {id:'sensor.voltage',name:'Napětí',state:'231',available:true,capability:{kind:'sensor'}}]}],
    board:{columns:4,blocks:[{id:'title',type:'headline',title:'Domov'},{id:'rooms',type:'auto_rooms'}]}};
  await require('./mock_panel.cjs')(page,front,tag,model,commands,()=>kiosk);
  const l=s=>page.locator(s);
  const tap=name=>page.getByRole('button',{name,exact:true}).tap();
  const noOverflow=async()=>assert(await l('.shell').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.goto('http://localhost:43622/smarthome4u');
  await tap('Menu Home Assistant');
  assert.equal(await l('body').getAttribute('data-menu'),'open');
  kiosk=true;
  await page.evaluate(()=>window.preferences());
  await l('.shell--kiosk').waitFor();
  await l('#sh4u-kiosk-drawer').waitFor({state:'attached'});
  assert(!await l('.header__ha-menu').isVisible());
  kiosk=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await l('.header__ha-menu').waitFor();
  await l('#sh4u-kiosk-drawer').waitFor({state:'detached'});
  assert.equal(await l('ha-drawer').evaluate(e=>e.style.getPropertyValue('--app-drawer-width')),'');
  await tap('Jednoduše');
  assert((await l('.easy-rooms .easy-tile').first().boundingBox()).height<110);
  await tap('Moje plocha');
  const firstPair=l('.device-grid > .card');
  const dimensions=async()=>l('.auto-rooms__room').first().evaluate(room=>[
    room.offsetWidth,room.querySelector('.device-grid').clientWidth,
    ...Array.from(room.querySelectorAll('.device-grid > .card'),c=>c.offsetWidth)
  ]);
  const initial=await dimensions();
  const firstBox=await firstPair.first().boundingBox();
  assert.equal(firstBox.y,(await firstPair.nth(1).boundingBox()).y);
  assert(firstBox.height>=44 && firstBox.height<110);
  await tap('Jednoduše');
  await l('#dashboard-picker').selectOption('__studio__');
  await noOverflow();
  assert.deepEqual(await dimensions(),initial);
  await tap('Plochy');
  await l('.dashboard-studio__content').getByText('Ložnice').waitFor();
  await tap('Karty na ploše');
  await l('.dashboard-stage__card-tools').first().locator('button').first().tap();
  await l('.dashboard-editor__panel input[type=text]').first().fill('Mobilní plocha');
  await tap('Karty na ploše');
  await page.waitForTimeout(600);
  assert.equal(model.board.blocks[0].title,'Mobilní plocha');
  await l('.dashboard-stage__card-tools').first().getByText('Níže').tap();
  await page.waitForTimeout(600);
  assert.equal(model.board.blocks[0].id,'rooms');
  await l('.auto-rooms__room .tile-size').first().tap();
  await l('[data-tile-height]').fill('212');
  await tap('Použít rozměry');
  await page.waitForTimeout(550);
  assert.equal(model.board.blocks[0].roomLayouts.hall.tileStyles['light.hall'].heightPx,212);
  await noOverflow();
  await tap('Upravit pokoj');
  await tap('Velikost');
  await l('[data-room-height]').fill('360');
  await tap('Použít rozměry');
  await page.waitForTimeout(550);
  await tap('Karty na ploše');
  await l('.auto-rooms__room').first().waitFor();
  const preview=await dimensions();
  assert(preview.every(w=>w>0));
  await tap('Dokončit úpravy');
  await l('.device-grid > .card:not(.card--edit)').first().waitFor();
  assert.deepEqual(await dimensions(),preview);
  assert((await l('.auto-rooms__room').first().boundingBox()).height>=360);
  await page.reload();
  await l('.auto-rooms__room').first().waitFor();
  assert.deepEqual(await dimensions(),preview);
  assert.equal((await l('.device-grid > .card').first().boundingBox()).height,212);
  const sensor=l('.device-grid .card__hit').filter({hasText:'Napětí'});
  await sensor.tap();
  await page.waitForTimeout(380);
  assert.equal(await l('body').getAttribute('data-info'),'sensor.voltage');
  await l('body').evaluate(e=>delete e.dataset.info);
  await sensor.dblclick({delay:40});
  await l('.dialog').waitFor();
  await page.waitForTimeout(350);
  assert.equal(await l('body').getAttribute('data-info'),null);
  await l('.dialog__close').click();
  const lamp=l('.device-grid .card__hit').filter({hasText:'Světlo'});
  await lamp.click({delay:680});
  await page.waitForTimeout(350);
  assert.equal(await l('body').getAttribute('data-info'),'light.hall');
  assert.equal(commands.length,0);
  await lamp.evaluate(e=>{
    e.dispatchEvent(new PointerEvent('pointerdown',{clientX:10,clientY:10}));
    e.dispatchEvent(new PointerEvent('pointermove',{clientX:10,clientY:90}));
    e.dispatchEvent(new PointerEvent('pointercancel'));
  });
  await page.waitForTimeout(600);
  assert.equal(commands.length,0);
  await l('#dashboard-picker').selectOption('__studio__');
  assert.equal(await l('.device-grid .tile-edit svg').count(),2);
  await tap('Napětí - Upravit dlaždici');
  assert(await l('.appearance-editor').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.equal(await l('.appearance-editor select').count(),6);
  await l('[data-tile-height]').fill('199');
  await l('.appearance-editor select').nth(1).selectOption('mint');
  assert.equal(await l('[data-gesture]').count(),3);
  assert.equal(await l('[data-gesture] option[value=toggle]').count(),0);
  await l('[data-gesture=tapAction]').selectOption('none');
  await l('[data-gesture=doubleTapAction]').selectOption('more-info');
  await l('[data-gesture=holdAction]').selectOption('details');
  await tap('Uložit');
  await page.waitForTimeout(600);
  const stored=model.board.blocks[0].roomLayouts.hall.tileStyles['sensor.voltage'];
  assert.equal(stored.heightPx,199);
  assert.equal(stored.color,'mint');
  assert.equal(stored.tapAction,'none');
  assert.equal(stored.doubleTapAction,'more-info');
  assert.equal(stored.holdAction,'details');
  await page.reload();
  await sensor.tap();
  assert.equal(await l('.tile-edit').count(),0);
  await page.waitForTimeout(380);
  assert.equal(await l('body').getAttribute('data-info'),null);
  await sensor.tap();
  await sensor.tap();
  assert.equal(await l('body').getAttribute('data-info'),'sensor.voltage');
  await sensor.click({delay:670});
  await l('.dialog').waitFor();
  await l('.dialog__close').click();
  assert.equal(commands.length,0);
  await lamp.tap();
  await page.waitForTimeout(380);
  assert.equal(commands.length,1);
  // Two legacy 100% widths must fit together even in a narrow room.
  const pairStyles=model.board.blocks[0].roomLayouts.hall.tileStyles;
  for(const item of Object.values(pairStyles))item.widthPct=100;
  await page.reload();
  await lamp.waitFor();
  assert(await l('.device-grid').first().evaluate(e=>e.scrollWidth<=e.clientWidth+1 &&
    e.children[0].offsetTop===e.children[1].offsetTop));
  for(const item of Object.values(pairStyles))delete item.widthPct;
  // Swiping over a fixed tile inside a short room must move the entire page.
  model.rooms[0].entities.push(...Array.from({length:16},(_,i)=>({
    ...model.rooms[0].entities[1],id:'sensor.extra'+i,name:'Meter '+i
  })));
  const hall=model.board.blocks[0].roomLayouts.hall;
  hall.heightPx=180;
  hall.tileStyles['light.hall'].heightPx=120;
  const cdp=await page.context().newCDPSession(page);
  const swipe=async dy=>{
    const {x,y,width:w,height:h}=await lamp.boundingBox();
    const point={x:x+w/2,y:y+h/2};
    for(let i=0;i<=6;i++) {
      await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
        touchPoints:[{...point,y:point.y+dy*i/6}]});
      await page.waitForTimeout(27);
    }
    await page.waitForTimeout(130);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(400);
  };
  for(kiosk of [false,true]){
    await page.reload();
    await lamp.waitFor();
    if(kiosk)await l('.shell--kiosk').waitFor();
    const grid=l('.device-grid').first();
    const columns=()=>grid.evaluate(e=>Array.from(e.children).filter(c=>c.offsetTop===e.firstElementChild.offsetTop).length);
    assert.equal(await columns(),3);
    if(width===390)await l('#dashboard-picker').selectOption('__studio__');
    else await tap('Zobrazit dalších 10 zařízení');
    assert.equal(await columns(),3);
    assert(await grid.evaluate(e=>e.clientWidth===e.closest('.main').getBoundingClientRect().width-
      2*parseFloat(getComputedStyle(e.closest('.main')).paddingLeft)));
    assert(await grid.evaluate(e=>[e.closest('.auto-rooms__room'),e.closest('.dashboard-block')].every(p=>
      getComputedStyle(p).borderLeftWidth==='0px' && getComputedStyle(p).paddingLeft==='0px')));
    const room=l('.auto-rooms__room').first();
    await room.waitFor();
    assert(await room.evaluate(e=>e.clientHeight>=e.scrollHeight-1 && e.offsetHeight>500));
    assert(await l('.device-grid .card[data-fixed-tile]').first().evaluate(e=>e.clientHeight>=e.scrollHeight-1));
    await lamp.evaluate(e=>e.scrollIntoView({block:'center'}));
    await page.waitForTimeout(450);
    const top=async()=> (await room.boundingBox()).y;
    const before=await top();
    await swipe(-120);
    const after=await top();
    assert(after<before-40,JSON.stringify({before,after,kiosk,width}));
    await swipe(120);
    assert(await top()>after+40);
    assert.equal(await l('body').getAttribute('data-info'),null);
    assert.equal(commands.length,1);
    assert.equal(await l('.dialog').count(),0);
  }
  // Bathroom: a legacy tall light with a manual height next to a 120px washer.
  const layout=model.board.blocks[0].roomLayouts.hall;
  layout.fontSize=21;
  layout.sizes={'light.hall':'m'};
  layout.tileStyles={'light.hall':{heightPx:143,widthPct:50},'switch.washer':{heightPx:120,widthPct:50}};
  model.rooms[0].entities[0].size='tall';
  model.rooms[0].entities[1]={id:'switch.washer',name:'Pračka',state:'on',available:true,capability:{kind:'switch'}};
  await page.reload();
  await l('#dashboard-picker').selectOption('__studio__');
  const heights=()=>l('.device-grid > .card').evaluateAll(cs=>cs.slice(0,2).map(c=>{
    const preview=c.querySelector('.tile-preview');
    return preview ? preview.offsetHeight+c.offsetHeight-c.clientHeight : c.offsetHeight;
  }));
  assert.deepEqual(await heights(),[143,120]);
  await tap('Světlo - Upravit dlaždici');
  assert.equal(await l('[data-tile-height]').inputValue(),'143');
  await l('.appearance-editor select').nth(2).selectOption('s');
  assert.equal(await l('[data-tile-height]').inputValue(),'');
  assert.equal(await l('[data-tile-width]').inputValue(),'');
  await tap('Uložit');
  await page.waitForTimeout(600);
  const small=await heights();
  assert(small[0]<small[1] && small[1]===120,JSON.stringify(small));
  await tap('Dokončit úpravy');
  await l('.device-grid .card:not(.card--edit)').first().waitFor();
  assert.deepEqual(await heights(),small);
  await page.reload();
  await lamp.waitFor();
  assert.deepEqual(await heights(),small);
  assert.equal(commands.length,1);
  await page.evaluate(async () => {
    const {applyStates}=await import('/controls.js');
    applyStates([{id:'light.hall',name:'Světlo',state:'on',available:true,capability:{kind:'light'},size:'big'}]);
  });
  assert(await lamp.evaluate(e=>e.getAttribute('aria-pressed')==='true'));
  assert.deepEqual(await heights(),small);
  assert.deepEqual(await firstPair.evaluateAll(cs=>cs.slice(0,2).map(c=>c.offsetTop)).then(([a,b])=>a===b),true);
  console.log('Light and washer heights after reload and state update',small);
  assert.deepEqual(errors,[]);
  console.log('Mobile touch, kiosk and reload OK',width);
  await page.close();
 }
 } finally {await browser.close()}
})()
