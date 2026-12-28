// talks to the server directly, the way a cheater or a broken client would
const {go}=require('./h.js');
(async()=>{const {b,p}=await go('http://localhost:3200','/');
const out=await p.evaluate(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v)=>R.push((v?'pass ':'FAIL ')+n);
const mk=async()=>{const s=io(location.origin,{forceNew:true,transports:['websocket']});s.log=[];s.onAny((n,d)=>s.log.push([n,d]));await new Promise(r=>s.on('connect',r));return s};const last=(s,n)=>[...s.log].reverse().find(e=>e[0]===n)?.[1];const count=(s,n)=>s.log.filter(e=>e[0]===n).length;
const a=await mk(),c=await mk(),x=await mk();
for(const n of ['create_room','join_room','rejoin_lobby','switch_team','set_ready','start_game','rejoin_room','player_update','player_shoot','player_hit','return_to_lobby','leave_room','toggle_bot_slot','update_room_settings','bomb_planted'])for(const v of [undefined,null,5,'x',[],{code:{}},{code:'__proto__'},{code:'constructor'}])x.emit(n,v);
await wait(1500);x.emit('ping_check',{},()=>ok('server survives bad input',1));await wait(300);
a.emit('create_room',{username:'<b>Al\u202e</b>',gameMode:'1v1',map:'nope',firstTo:99});await wait(300);const cr=last(a,'room_created'),code=cr.code;ok('bad settings fall back',cr.room.map==='speedball'&&cr.room.firstTo===5);
c.emit('join_room',{code:code.toLowerCase(),username:'Bo'});await wait(200);const cj=last(c,'room_joined');ok('join with lower-case code',!!cj);ok('tokens are not shared',!JSON.stringify(last(a,'lobby_update')).includes(cj.token));
x.emit('join_room',{code,username:'X'});await wait(200);ok('full room refused',/full/.test(last(x,'join_error')));
x.emit('rejoin_lobby',{code,username:'Bo',token:'0'.repeat(32)});x.emit('rejoin_lobby',{code,username:'Bo'});await wait(200);ok('cannot take a seat by name',!last(x,'room_joined')||last(x,'room_joined').code!==code);
c.emit('update_room_settings',{code,map:'castle'});await wait(200);ok('only the host changes settings',!!last(c,'settings_error'));
c.emit('set_ready',{code,ready:true});a.emit('set_ready',{code,ready:true});await wait(150);c.emit('start_game',{code});await wait(150);ok('only the host starts',!last(a,'game_start'));a.emit('start_game',{code});await wait(200);ok('host starts',!!last(a,'game_start'));
a.emit('player_loaded',{code});c.emit('player_loaded',{code});await wait(200);ok('round starts when both loaded',last(a,'round_start')?.round===1);
const pos=(s,x,z)=>s.emit('player_update',{code,t:performance.now()/1000,position:{x,y:0,z},yaw:0,pitch:0,moves:0});pos(a,-10,0);pos(c,10,0);
const shoot=(s,o,d,id)=>s.emit('player_shoot',{code,id,origin:o,direction:d}),hit=(s,v,at,sh)=>s.emit('player_hit',{code,victimId:v,at,shooterId:sh});
shoot(a,{x:-10,y:1.4,z:0},{x:1,y:0,z:0});await wait(100);ok('no shots in the countdown',!last(c,'opponent_shoot'));await wait(3000);
{pos(a,-10,0);await wait(150);const n=count(c,'opponent_update');pos(a,70,0);await wait(150);ok('teleport ignored',count(c,'opponent_update')===n);pos(a,-10,0);await wait(150);ok('normal movement still goes through',count(c,'opponent_update')===n+1)}
hit(a,c.id,{x:10,y:1.2,z:0});await wait(150);ok('hit without a shot refused',!last(a,'hit_confirmed'));
shoot(a,{x:-10,y:1.4,z:0},{x:0,y:0,z:1});hit(a,c.id,{x:10,y:1.2,z:0});await wait(200);ok('hit off the ball path refused',!last(a,'hit_confirmed'));
hit(a,c.id,{x:0,y:1.2,z:0});x.emit('player_hit',{code,victimId:c.id,shooterId:a.id,at:{x:10,y:1,z:0}});hit(c,c.id,{x:10,y:1,z:0},a.id);a.emit('round_end',{code,winner:'Red'});await wait(200);ok('outsider, wrong place and fake round end refused',!last(a,'hit_confirmed')&&!last(a,'round_ended'));
shoot(a,{x:90,y:1.4,z:0},{x:1,y:0,z:0});await wait(150);ok('shot far from the body refused',count(c,'opponent_shoot')===1);
const n0=count(c,'opponent_shoot');for(let i=0;i<30;i++)shoot(a,{x:-10,y:1.4,z:0},{x:1,y:0,z:0});await wait(300);const n=count(c,'opponent_shoot')-n0;ok('rapid fire limited ('+n+' of 30 got through)',n>=1&&n<=6);
hit(a,c.id,{x:10,y:1.2,z:0});await wait(200);const h=last(a,'hit_confirmed');ok('real hit counts and scores',h?.result?.score.red===1);hit(a,c.id,{x:10,y:1.2,z:0});await wait(150);ok('counted once',count(a,'hit_confirmed')===1);
await wait(5200);ok('next round by itself',last(a,'round_start').round===2);c.disconnect();await wait(300);ok('drop is told',!!last(a,'player_disconnected'));
const c2=await mk();c2.emit('rejoin_room',{code,token:cj.token,fresh:false});await wait(300);ok('rejoin keeps the round',last(c2,'game_ready')?.live===true&&last(c2,'game_ready').alive.includes(c2.id));
c2.emit('leave_room',{code});await wait(300);ok('leaving gives the match to the other side',last(a,'match_ended')?.winner==='red');a.emit('leave_room',{code});await wait(200);x.emit('join_room',{code,username:'X'});await wait(200);ok('empty room is removed',last(x,'join_error')==='Room not found');
return R});console.log(out.join('\n'));await b.close()})().catch(e=>{console.log(e.message);process.exit(1)})
