// Opens a page of the game in Chromium. Needs: npm i -D playwright, and the server on port 3200 (PORT=3200 node server.js)
const {chromium}=require('playwright'),fs=require('fs');fs.mkdirSync('shots',{recursive:true});
exports.go=async(base,url,o={})=>{
  const b=o.browser||await chromium.launch({args:['--ignore-gpu-blocklist']});
  const c=await b.newContext({viewport:o.vp||{width:1280,height:720},deviceScaleFactor:o.dpr||1,hasTouch:!!o.touch,isMobile:!!o.touch});
  const p=await c.newPage();p.errs=[];p.missing=[];
  p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errs.push(m.text().slice(0,300))});p.on('response',r=>{if(r.status()>=400)p.missing.push(r.url())});
  if(o.init)await p.addInitScript(o.init);
  await p.goto(base+url,{waitUntil:'load',timeout:90000});return{b,c,p}};
