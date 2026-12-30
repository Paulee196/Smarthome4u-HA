// Místní model, bez přístupu ke službám HA.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const front=path.resolve(__dirname,'../custom_components/smarthome4u/frontend');
const version=require(path.join(front,'../manifest.json')).version;
const tag='smarthome4u-panel-v'+version.replaceAll('.','-');
const entity=(kind,id,name,state,unit,deviceClass)=>({
  id:kind+'.'+id,ref:'stable-'+id,domain:kind,name,state,available:true,
  attributes:{unit_of_measurement:unit},deviceClass,capability:{kind}
});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const width of [360,390,1280]){
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:true,isMobile:width<600});
  page.setDefaultTimeout(5000);
  const errors=[],commands=[];
  page.on('pageerror',e=>errors.push(e.message));
  const entities=[entity('light','light','Světlo','off'),entity('switch','washer','Pračka','on'),
    entity('switch','dryer','Sušička','off'),entity('sensor','voltage','Napětí','231','V','voltage'),
    entity('sensor','current','Proud','2.1','A','current'),entity('sensor','power','Příkon','485','W','power'),
    entity('sensor','month','Pračka měsíc','8.84','kWh','energy'),entity('sensor','temperature','Teplota','22.5','°C','temperature')];
  const model={version,preset:'overview',dashboards:[{id:'overview',name:'Moje domácnost'}],
    user:{id:'tester',role:'admin'},canEditDashboard:true,rooms:[{id:'bath',name:'Koupelna',entities}],
    dashboardTemplate:'blank',board:{columns:4,blocks:[{id:'rooms',type:'auto_rooms'}]}};
  await require('./mock_panel.cjs')(page,front,tag,model,commands,()=>false);
  const go=()=>page.goto('http://localhost:43622/smarthome4u');
  await go();
  const tiles=page.locator('.device-grid .card');
  await tiles.first().waitFor();
  if(process.env.SH4U_SCREEN)await page.screenshot({path:process.env.TEMP+'/sh18-tiles-'+width+'.png'});
  assert.equal(await tiles.count(),8);
  assert.equal(await tiles.locator('.card__state').filter({hasText:'231 V'}).count(),1);
  assert.equal(new Set(await tiles.locator('svg path').evaluateAll(ns=>ns.map(n=>n.getAttribute('d')))).size,8);
  assert(await tiles.evaluateAll(ns=>ns.every(n=>n.getBoundingClientRect().right<=innerWidth+1)));
  model.rooms.push({id:'living',name:'Obývací pokoj',entities:Array.from({length:180},(_,i)=>
    entity('switch','device_'+i,'Zásuvka '+i,'off'))});
  model.board.blocks=[];
  await go();
  await page.locator('#dashboard-picker').selectOption('__studio__');
  await page.locator('.dashboard-studio__type[data-type=entity]').click();
  const picker=page.locator('.device-picker');
  await picker.locator('.tile--volba').first().waitFor();
  const before=await picker.locator('.tile--volba').count();
  assert(before<180);
  await picker.locator('.picker__seznam .button').click();
  assert((await picker.locator('.tile--volba').count())>before);
  await picker.locator('input').fill('zasuvka 179');
  assert.equal(await picker.locator('.tile--volba').count(),1);
  assert.equal(await picker.locator('.picker__seznam').evaluate(e=>e.scrollTop),0);
  await picker.locator('.tile--volba').tap();
  const setup=page.locator('.dashboard-card-setup');
  await setup.locator('.setup-details input').fill('Lampa u okna');
  assert.equal(await setup.locator('.card__name').innerText(),'Lampa u okna');
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/dashboard') && r.request().method()==='POST'),
    setup.getByText('Přidat na plochu',{exact:true}).tap()]);
  assert.equal(model.board.blocks[0].entityRef,'stable-device_179');
  assert.equal(model.board.blocks[0].title,'Lampa u okna');
  assert.deepEqual(commands,[]);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'OK');
 }
 } finally {await browser.close()}
})()
