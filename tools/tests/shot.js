// node shot.js tag map[,map] view[,view]   views: spawn, over, mid, or x:y:z:tx:ty:tz
const {go}=require('./h.js');const fs=require('fs');
(async()=>{const [tag,maps,views='spawn,over']=process.argv.slice(2);
await Promise.all(maps.split(',').map(async m=>{const {b,p}=await go('http://localhost:3200',`/game.html?practice=1&map=${m}&mode=1v1&difficulty=pro&firstto=5${process.env.Q||''}`);
try{await p.waitForFunction(()=>window.__paintballDebug&&!document.getElementById('bootPlay').hidden,null,{timeout:55000});await p.evaluate(()=>{const d=__paintballDebug;d.hold=true;document.getElementById('bootPlay').click();d.step(.4)});
let k=0;for(const v of views.split(',')){const r=await p.evaluate(v=>{const d=__paintballDebug,R=d.renderer,c=d.camera.clone();d.scene.add(c);let P={over:[-34,24,30,0,0,0],mid:[-9,1.7,6,8,1.4,-5]}[v]||(v.includes(':')?v.split(':').map(Number):null);
if(P){c.fov=62;c.updateProjectionMatrix();c.position.set(P[0],P[1],P[2]);c.up.set(0,1,0);c.lookAt(P[3],P[4],P[5]);d.gun.group.visible=false}else{d.camera.updateWorldMatrix(true,false);d.camera.matrixWorld.decompose(c.position,c.quaternion,c.scale)}
c.updateMatrixWorld();R.info.autoReset=false;R.info.reset();R.render(d.scene,c);const i={calls:R.info.render.calls,tris:R.info.render.triangles,geo:R.info.memory.geometries,tex:R.info.memory.textures,prog:R.info.programs.length};const u=R.domElement.toDataURL('image/jpeg',.9);d.gun.group.visible=true;R.info.autoReset=true;return {i,u}},v);
fs.writeFileSync(`shots/${tag}-${m}-${k++}.jpg`,Buffer.from(r.u.split(',')[1],'base64'));console.log(m,v,JSON.stringify(r.i))}
}catch(e){console.log(m,'FAIL',e.message.slice(0,300))}
console.log(m,[...new Set(p.errs)].slice(0,5),[...new Set(p.missing)].slice(0,5));await b.close()}))})();
