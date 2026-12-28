const {go}=require('./h.js'),fs=require('fs');
const V={speedball:[[-15,1.35,9],[4,1.5,-4],[-12.6,8.5]],funland:[[-17,1.35,9],[3,2.3,-2],[-14.6,8.7]],ghosttown:[[-13,1.35,5],[8,1.4,-1],[-10.5,5.1]],rooftop:[[3,1.35,15],[-6,3,-6],[2.9,12.4]],castle:[[-8,1.35,9],[14,2.6,-2],[-5.5,8.7]],beachmansion:[[36,1.5,7],[4,3,-1],[33.4,7.1]]};
(async()=>{for(const m of process.argv[2].split(',')){const {b,p}=await go('http://localhost:3200',`/game.html?practice=1&map=${m}&mode=1v1&difficulty=pro&firstto=5`,{vp:{width:1280,height:720}});
await p.waitForFunction(()=>window.__paintballDebug&&!document.getElementById('bootPlay').hidden,null,{timeout:55000});
const u=await p.evaluate(async([e,t,a,who])=>{const T=await import('three');const d=__paintballDebug;d.hold=true;d.setAiSkin(who);document.getElementById('bootPlay').click();d.step(.4);await new Promise(r=>setTimeout(r,1500));
const r=d.ai.rig,g=d.ai.group;g.position.set(a[0],0,a[1]);g.visible=true;const yaw=Math.atan2(-(e[0]-a[0]),-(e[2]-a[1]))+.75;
for(let i=0;i<50;i++)d.animate(r,.03,{x:a[0],y:0,z:a[1],yaw,crouch:0,prone:0,slide:0,air:false,aiming:true,pitch:0,dead:false,reload:0,fired:false});
d.scene.traverse(o=>{if(/spawnMark|paintSplats|paintDrops/.test(o.name))o.visible=false});
const c=new T.PerspectiveCamera(52,16/9,.1,900);c.position.set(...e);c.lookAt(...t);c.layers.enableAll();d.camera.visible=false;
d.renderer.setPixelRatio(1);d.renderer.setSize(1280,720,false);d.look.update(2,c.position);d.look.update(2,c.position);d.renderer.render(d.scene,c);return d.renderer.domElement.toDataURL('image/webp',.86)},[...V[m],{speedball:'ghost',funland:'jungle',ghosttown:'caine',rooftop:'caine',castle:'ghost',beachmansion:'jungle'}[m]]);
fs.writeFileSync(`shots/map-${m}.webp`,Buffer.from(u.split(',')[1],'base64'));await b.close()}})()
