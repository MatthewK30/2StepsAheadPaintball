// two browsers: create, join, ready, play. usage: node online.js 1v1|2v2 map [standard|search_destroy]
const {go}=require('./h.js');const [,,mode='1v1',map='speedball',match='standard']=process.argv;
(async()=>{const B='http://localhost:3200',log=(...a)=>console.log(...a);
const init=`localStorage.setItem('pbSetup',JSON.stringify({map:'${map}',gameMode:'${mode}',matchType:'${match}',firstTo:5}));localStorage.setItem('pbSettings',JSON.stringify({quality:'low'}))`;
const A=await go(B,'/',{vp:{width:800,height:450},init});const C=await go(B,'/',{vp:{width:800,height:450},init:init+`;localStorage.selectedSkin='caine'`});
const a=A.p,c=C.p;await a.click('#onlineBtn');await a.fill('#nameInput','Alex');await a.click('#createBtn');await a.waitForSelector('#lobby:not([hidden])');const code=await a.textContent('#roomCode');
await c.goto(B+'/?room='+code);await c.fill('#nameInput','Sam');await c.click('#joinForm button');await c.waitForSelector('#lobby:not([hidden])');
if(mode==='2v2'){await c.click('text=Move here');await a.waitForTimeout(300)}
await a.waitForTimeout(500);await a.setViewportSize({width:1280,height:720});await a.waitForTimeout(500);await a.screenshot({path:'shots/lobby-'+mode+'.jpg',type:'jpeg'});await a.setViewportSize({width:800,height:450});
await c.click('#goBtn');await a.waitForTimeout(300);await a.click('#goBtn');
const ph=p=>p.evaluate(()=>{const d=window.__paintballDebug;return d&&d.state.phase});
for(const p of [a,c])await p.waitForFunction(()=>window.__paintballDebug?.state.phase==='active'&&__paintballDebug.state.readyClock<=0,null,{timeout:80000});
const st=p=>p.evaluate(()=>{const d=__paintballDebug,s=d.state,f=(i)=>[i.actorName,i.team,i.isBot?'bot':'human',i.net?'remote':'local',i.absent?'absent':'',i.position.x.toFixed(1),i.position.z.toFixed(1),i.group.visible].join(' ');return {round:s.round,phase:s.phase,score:[s.scoreRed,s.scoreBlue],me:[d.player.root.position.x.toFixed(1),d.player.root.position.z.toFixed(1)],host:d.multiplayer.host===d.multiplayer.socket.id,ai:f(d.ai),ex:d.extraBots.map(f),sd:d.searchDestroy.enabled?[d.searchDestroy.bombState,d.searchDestroy.carrierName,d.searchDestroy.attackingTeam]:0}});
log('A',JSON.stringify(await st(a)));log('C',JSON.stringify(await st(c)));
if(match==='standard'&&mode==='1v1'){
 // walk C and see it move for A
 await c.evaluate(()=>{__paintballDebug.input.forward=true});await a.waitForTimeout(1500);await c.evaluate(()=>{__paintballDebug.input.forward=false});await a.waitForTimeout(600);
 log('moved: C at',(await st(c)).me,'A sees',(await st(a)).ai);
 // put A in front of C and fire
 for(let i=0;i<14;i++){const left=await a.evaluate(()=>{const d=__paintballDebug,t=d.ai.position,p=d.player.root.position,dx=t.x-3-p.x,dz=t.z-p.z,l=Math.hypot(dx,dz),k=Math.min(1,5/(l||1));p.x+=dx*k;p.z+=dz*k;return l});if(left<5)break;await a.waitForTimeout(450)}// no faster than the server allows
await a.evaluate(()=>{const d=__paintballDebug,t=d.ai.position,p=d.player.root.position;p.set(t.x-3,t.y,t.z);const dx=t.x-p.x,dz=t.z-p.z;d.player.yaw=Math.atan2(-dx,-dz);d.player.pitch=-.12;d.input.shotRequests=0});await a.waitForTimeout(900);await a.evaluate(()=>{__paintballDebug.input.firing=true});
 for(let i=0;i<14;i++){await a.waitForTimeout(250);if((await st(a)).score[0]+(await st(a)).score[1])break}await a.evaluate(()=>{__paintballDebug.input.firing=false});
 log('A',JSON.stringify(await st(a)));log('C',JSON.stringify(await st(c)));await c.waitForTimeout(900);await c.screenshot({path:'shots/net-replay.jpg',type:'jpeg'});
 for(const p of [a,c])await p.waitForFunction(()=>__paintballDebug.state.round===2&&__paintballDebug.state.phase!=='roundOver',null,{timeout:20000});log('round 2 on both');
 await c.reload();await c.waitForFunction(()=>window.__paintballDebug?.multiplayer.loaded,null,{timeout:40000}).catch(()=>log('no reload'));await a.waitForTimeout(500);log('after C reloads: A',JSON.stringify(await st(a)));
 await c.waitForFunction(()=>__paintballDebug.state.round===3&&__paintballDebug.state.phase!=='waiting',null,{timeout:20000});log('C',JSON.stringify(await st(c)));
 await c.evaluate(()=>__paintballDebug.multiplayer.socket.emit('leave_room',{code:new URLSearchParams(location.search).get('room')}));await a.waitForTimeout(1200);log('C leaves: A',(await st(a)).phase,await a.textContent('#matchWinner'),await a.textContent('#matchCopy'));
}else{for(let i=0;i<5;i++){await a.waitForTimeout(3500);const x=await st(a),y=await st(c);log('A',x.round,x.phase,x.score,x.ai,'|',x.ex.join(' | '),x.sd);log('C',y.round,y.phase,y.score,y.ai,'|',y.ex.join(' | '),y.sd)}await a.screenshot({path:'shots/net2.jpg',type:'jpeg'})}
log('errors',A.p.errs,C.p.errs);await A.b.close();await C.b.close()})().catch(e=>{console.log(e.message.slice(0,600));process.exit(1)})
