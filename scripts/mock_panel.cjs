const path=require('node:path');
module.exports=async function mockPanel(page,front,tag,model,commands,getKiosk){
  await page.route('http://localhost:43622/**',route=>{
    const req=route.request(),p=new URL(req.url()).pathname;
    if(p==='/smarthome4u')return route.fulfill({contentType:'text/html',body:`<meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0">
      <home-assistant></home-assistant><${tag}></${tag}><script type=module>
      const ha=document.querySelector('home-assistant').attachShadow({mode:'open'});
      const main=document.createElement('home-assistant-main');ha.append(main);
      const shell=main.attachShadow({mode:'open'});
      const drawer=document.createElement('ha-drawer');drawer.attachShadow({mode:'open'});shell.append(drawer);
      window.addEventListener('hass-more-info',e=>document.body.dataset.info=e.detail.entityId);
      window.addEventListener('hass-toggle-menu',()=>document.body.dataset.menu='open');
      const panel=document.querySelector('${tag}');
      const hass={user:{id:'tester'},connection:{subscribeEvents:(cb,type)=>{
        if(type==='smarthome4u_dashboard_changed')window.preferences=()=>cb({data:{preferences:true,user_id:'tester'}});
        return ()=>{};
      }}};
      await import('/takeover.js');await import('/panel.js');
      panel.hass=hass;
      </script>`});
    if(p.endsWith('/model')) return route.fulfill({json:model});
    if(req.method()==='POST' && !p.endsWith('/dashboard')) commands.push(req.postDataJSON());
    if(p.endsWith('/dashboard')) model.board=req.postDataJSON();
    if(p.startsWith('/api/')) return route.fulfill({json:{kiosk:getKiosk(),landing:false,ok:true,
      updates:[],counts:{devices:0,entities:0,integrations:0,automations:0},users:[model.user],adminUserId:model.user.id,dashboards:model.dashboards,scenes:model.scenes||[],scripts:[],automations:[],devices:[],helpers:[],configured:[],discovered:[]}});
    if(!/^\/[\w-]+\.(js|css|png)$/.test(p))return route.abort();
    return route.fulfill({path:path.join(front,p)});
  });
}
