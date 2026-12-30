// Run with playwright-core and local Chrome. No connection to a real household.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
const front = path.resolve(__dirname, "../custom_components/smarthome4u/frontend");
const {version} = require(path.join(front, "../manifest.json"));
const tag = "smarthome4u-panel-v" + version.replaceAll(".", "-");
(async () => {
  const browser = await chromium.launch({channel: "chrome", headless: true});
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({viewport: {width, height: 900}, hasTouch: true});
      page.setDefaultTimeout(4000);
      const errors = [], commands = [];
      page.on("pageerror", e => errors.push(e.message));
      const sensor = {id:"sensor.temp",ref:"sensor-ref",name:"Teplota",state:"21",
        available:true,capability:{kind:"sensor"},attributes:{unit_of_measurement:"°C"}};
      const lamp = {id:"light.read",ref:"lamp-ref",name:"Čtení",state:"on",
        available:true,capability:{kind:"light", dimmable:true},attributes:{brightness:80}};
      const model = {version,preset:"overview",dashboardTemplate:"blank",
        dashboards:[{id:"overview",name:"Domov"}],user:{id:"tester",role:"admin"},canEditDashboard:true,
        rooms:[{id:"room",name:"Pokoj",entities:[sensor,lamp]}],
        board:{columns:4,blocks:[{id:"s",type:"entity",entityRef:"sensor-ref",extraRef:"lamp-ref"}]}};
      await require("./mock_panel.cjs")(page,front,tag,model,commands,()=>false);
      const l = s => page.locator(s);
      await page.goto("http://localhost:43622/smarthome4u");
      await l("#dashboard-picker").selectOption("__studio__");
      await l(".dashboard-stage__card-tools button").first().click();
      await l(".dashboard-studio__section").nth(2).click();
      const gesture = l('[data-gesture="doubleTapAction"]');
      const set = async (input,value) => {
        await Promise.all([page.waitForResponse(r=>r.url().endsWith("/dashboard")),input.selectOption(value)]);
      };
      await set(gesture,"perform-action");
      const extra = l(".gesture-settings").nth(1);
      await set(extra.locator("select").first(),"lamp-ref");
      await set(extra.locator("select").nth(1),"brightness");
      assert.deepEqual(model.board.blocks[0].doubleTapAction,
        {action:"perform-action",entityRef:"lamp-ref",confirmation:true,command:"brightness",value:50});
      await l("#uprava-button").click();
      await l(".easy-modes").waitFor();
      assert.equal(await l(".dashboard-stage__handle").count(),0);
      page.on("dialog", dialog=>dialog.accept());
      await l(".card__hit:visible").first().dblclick();
      await page.waitForTimeout(380);
      assert.equal(await l("body").getAttribute("data-info"),null);
      assert.deepEqual(commands.filter(c=>c.action==="brightness"),[{entityId:"light.read",action:"brightness",value:50}]);
      assert.equal(await l(".header__brand img").evaluate(e=>e.naturalWidth>0),true);
      assert.deepEqual(errors,[]);
      console.log(width,"OK");
      await page.close();
    }
  } finally { await browser.close(); }
})();
