// transparent character renders for the home page
const {go}=require('./h.js'),fs=require('fs');
(async()=>{const k=process.argv[2];const {b,p}=await go('http://localhost:3200',`/game.html?practice=1&map=funland&mode=1v1&difficulty=pro&firstto=5`,{vp:{width:900,height:1200}});
await p.waitForFunction(()=>window.__paintballDebug&&!document.getElementById('bootPlay').hidden,null,{timeout:55000});
const r=await p.evaluate(async(k)=>{const T=await import('three');const d=__paintballDebug;d.hold=true;document.getElementById('bootPlay').click();d.step(.4);d.setAiSkin(k);await new Promise(r=>setTimeout(r,1500));
const rig=d.ai.rig,g=d.ai.group,R=d.renderer,out={};g.position.set(0,0,0);g.rotation.set(0,0,0);
const list=[];d.scene.children.forEach(o=>{if(o!==g&&!o.isLight&&o.type!=='Object3D'){list.push(o);o.visible=false}});g.visible=true;
const red=new T.Color(0xe3161f);g.traverse(o=>{if(o.isMesh&&o.userData.teamBand){o.material=o.material.clone();o.material.color.copy(red);o.material.emissive&&o.material.emissive.set(0x300)}});
const key=new T.DirectionalLight(0xffe9d2,3.2);key.position.set(-3,4,-5);const rim=new T.DirectionalLight(0xff3a30,5);rim.position.set(4,3,4);const rim2=new T.DirectionalLight(0x3a7dff,4);rim2.position.set(-5,2,4);[key,rim,rim2].forEach(l=>{l.layers.enableAll();d.scene.add(l)});d.scene.fog=null;
R.setPixelRatio(1);R.setSize(900,1200,false);
for(const [n,aim] of [['ready',false],['aim',true]]){for(let i=0;i<60;i++)d.animate(rig,.03,{x:0,y:0,z:0,yaw:0,crouch:0,prone:0,slide:0,air:false,aiming:aim,pitch:0,dead:false,reload:0,fired:false});g.updateMatrixWorld(true);
const c=new T.PerspectiveCamera(24,.75,.1,50);c.layers.enableAll();c.position.set(aim?-3.1:-1.9,1.35,-4.1);c.lookAt(aim?-.12:0,.98,aim?-.15:0);
const shot=(bg)=>{d.scene.background=new T.Color(bg);R.render(d.scene,c);const q=document.createElement('canvas');q.width=900;q.height=1200;const x=q.getContext('2d');x.drawImage(R.domElement,0,0);return [q,x,x.getImageData(0,0,900,1200)]};
const [q,x,A]=shot(0x000000),B=shot(0xffffff)[2];for(let i=0;i<A.data.length;i+=4){const w=(B.data[i]-A.data[i]+B.data[i+1]-A.data[i+1]+B.data[i+2]-A.data[i+2])/3;const a=Math.max(0,Math.min(1,1-w/255));A.data[i+3]=a*255;if(a>0)for(let j=0;j<3;j++)A.data[i+j]=Math.min(255,A.data[i+j]/a)}x.putImageData(A,0,0);out[n]=q.toDataURL('image/webp',.88)}
return out},k);for(const n in r){const f=Buffer.from(r[n].split(',')[1],'base64');fs.writeFileSync(`shots/cut-${k}-${n}.webp`,f);console.log(k,n,f.length)}await b.close()})()
