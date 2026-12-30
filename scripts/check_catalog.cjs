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
 for(const width of [320,360,768,1280]) {
  const page=await browser.newPage({viewport:{width,height:800},hasTouch:true,isMobile:width<600});
  page.setDefaultTimeout(3500);
  const errors=[];
  const commands=[];
  page.on('console',m=>{if(m.type()==='error' && m.text().includes('[Smarthome4u]')){errors.push(m.text());console.error(m.text())}});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  let kiosk=false;
  const model={version,preset:'overview',dashboards:[{id:'overview',name:'Přehled domácnosti'},{id:'other',name:'Ložnice'}],
    user:{id:'tester',role:'admin'},canEditDashboard:true,
    rooms:[{id:'hall',name:'Chodba',entities:[{id:'light.hall',name:'Světlo',state:'off',available:true,capability:{kind:'light'}},
      {id:'sensor.voltage',name:'Napětí',deviceClass:'voltage',attributes:{unit_of_measurement:'V'},state:'231',available:true,capability:{kind:'sensor'}}]}],
    board:{columns:4,blocks:[{id:'title',type:'headline',title:'Domov'},{id:'rooms',type:'auto_rooms'}]}};
  const scene={id:'scene.sleep',name:'Spánek',capability:{kind:'scene'},available:true};
  model.scenes=[scene];
  model.sceneChoices=[scene];
  model.rooms.push({id:'bath',name:'Koupelna',entities:[
    {id:'light.bath',ref:'stable-light',name:'Světlo',state:'on',available:true,capability:{kind:'switch',fromLight:true}},
    {id:'sensor.pracka_napeti',name:'Napětí',deviceClass:'voltage',attributes:{unit_of_measurement:'V'},state:'231',available:true,capability:{kind:'sensor'}},
    {id:'sensor.susicka_napeti',name:'Napětí',deviceClass:'voltage',attributes:{unit_of_measurement:'V'},state:'232',available:true,capability:{kind:'sensor'}},
    {id:'sensor.level',name:'Hladina',state:'50',attributes:{unit_of_measurement:'%'},available:true,capability:{kind:'sensor'}}
  ]});
  model.dashboardTemplate='blank';
  await require('./mock_panel.cjs')(page,front,tag,model,commands,()=>kiosk);
  const l=s=>page.locator(s);
  const setup=l('.dashboard-card-setup');
  const confirm=setup.getByText('Přidat na plochu',{exact:true});
  const types=['entity','room','entities','scenes','irrigation','headline','clock','metric','auto_rooms','rooms','actions','lights','alerts','open','status','playing','floorplan'];
  for(const type of types){
    model.board={columns:4,blocks:[]};
    await page.goto('http://localhost:43622/smarthome4u');
    await l('#dashboard-picker').selectOption('__studio__');
    const item=l('.dashboard-studio__type[data-type="'+type+'"]');
    await item.waitFor();
    assert.equal(await l('.dashboard-studio__type').count(),types.length);
    const saved=page.waitForResponse(r=>r.url().endsWith('/dashboard') && r.request().method()==='POST',{timeout:15000});
    await item.click();
    if(type==='entity'){
      await setup.getByText('Zpět',{exact:true}).click();
      assert.equal(model.board.blocks.length,0);
      await item.click();
      assert(await confirm.isDisabled());
      assert(!/false|undefined/.test(await setup.innerText()));
      if(process.env.SH4U_SCREEN)await page.screenshot({path:process.env.TEMP+'/picker18-'+width+'.png'});
      const search=setup.locator('.device-picker input');
      assert(!await confirm.isVisible());
      const roomFilter=setup.getByRole('combobox',{name:'Místnost',exact:true});
      const typeFilter=setup.getByRole('combobox',{name:'Typ zařízení',exact:true});
      await roomFilter.selectOption({label:'Koupelna'});
      await typeFilter.selectOption('sensor');
      assert.equal(await setup.locator('.tile--volba').count(),3);
      assert(await setup.locator('.device-picker').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await setup.getByText('Zrušit filtry').click();
      assert.equal(await setup.locator('.tile--volba').count(),7);
      await search.fill('napeti koupelna');
      const readings=await setup.locator('.tile__name').allTextContents();
      assert.equal(readings.length,2);
      assert.equal(new Set(readings).size,2);
      await search.fill('nothinghere');
      assert.equal(await setup.locator('.tile--volba').count(),0);
      await search.fill('svetlo koupelna');
      await setup.locator('.tile--volba').click();
      assert(await confirm.isVisible() && await confirm.isEnabled());
      assert.match(await setup.locator('.setup-selected').innerText(),/Světlo.*Koupelna/);
      await setup.getByText('Změnit zařízení').click();
      await search.fill('light.bath');
      await setup.locator('.tile--volba').click();
      assert(await setup.locator('.card.accent-amber').isVisible());
      if(process.env.SH4U_SCREEN)await page.screenshot({path:process.env.TEMP+'/sh18-selected-'+width+'.png'});
      assert.equal(model.board.blocks.length,0);
    }
    if(['room','entities','scenes'].includes(type)){
      await setup.locator('select').first().selectOption({index:1});
      await setup.getByText('Přidat do výběru').click();
      assert(await confirm.isEnabled());
    }
    if(type==='irrigation')await setup.locator('select').first().selectOption({index:1});
    if(width<600 || types.indexOf(type)<5)await confirm.click();
    await saved;
    assert.equal(model.board.blocks[0]?.type,type);
    if(type==='entity'){
      assert.equal(model.board.blocks[0].entityRef,'stable-light');
      await page.reload();
      await page.getByText('Moje plocha',{exact:true}).first().click();
      await l('.dashboard-stage__card .card.accent-amber').first().waitFor({state:'attached'});
      await l('#dashboard-picker').selectOption('__studio__');
      await l('.dashboard-stage__card-tools button').first().click();
      const change=l('.device-source .device-picker');
      await change.locator('input').fill('napeti chodba');
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/dashboard')),change.locator('.tile--volba').click()]);
      assert.equal(model.board.blocks[0].entityRef,'sensor.voltage');
      assert.equal(commands.length,0);
      if(width===360){
        await l('#uprava-button').click();
        await l('.easy-modes').waitFor();
        await page.setViewportSize({width:1280,height:800});
        await l('#dashboard-picker').selectOption('__studio__');
        await l('.dashboard-studio__tab').first().waitFor();
        await page.setViewportSize({width,height:800});
      }
      await page.reload();
      await l('.nav__item').first().waitFor();
      const count=await l('.nav__item').count();
      for(let i=1;i<=count;i++){
        await l('.nav__item').nth(i%count).click();
        await l('.nav__item').nth(i%count).and(l('[aria-current=page]')).waitFor();
        const view=new URL(page.url()).hash;
        if(view==='#/devices'){
          await l('[role=tablist] [role=tab]').first().waitFor();
          for(const tab of await l('[role=tablist] [role=tab]').all()){
            await tab.click();
            assert.equal(await tab.getAttribute('aria-selected'),'true');
          }
        }
        if(view==='#/rooms'){
          await l('.easy-rooms .easy-tile').first().click();
          await l('.easy-device').first().waitFor();
        }
        if(view==='#/scenes'){
          await l('nav.segmented .segmented__item').last().click();
          await l('nav.segmented .segmented__item').first().click();
        }
        console.log('view',view);
      }
    }
    assert.deepEqual(errors,[]);
    console.log(width,type,'OK');
  }
  await page.close();
 }
 } finally {await browser.close()}
})()
