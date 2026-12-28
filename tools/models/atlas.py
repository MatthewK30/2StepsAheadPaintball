# Pack every texture of a character model into one atlas so it draws in one call.
import json,struct,sys,io,math
import numpy as np
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(f):
    d=open(f,'rb').read();n=struct.unpack('<I',d[12:16])[0];return json.loads(d[20:20+n]),d[28+n:]
def acc(j,b,i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);t=CT[a['componentType']];c=NC[a['type']];st=v.get('byteStride',0);sz=np.dtype(t).itemsize*c
    if st and st!=sz: r=np.stack([np.frombuffer(b,t,c,o+k*st) for k in range(a['count'])])
    else: r=np.frombuffer(b,t,c*a['count'],o).reshape(-1,c)
    return r
def run(src,dst,size=2048):
    j,b=load(src);prims=j['meshes'][0]['primitives'];P=[];rects=[]
    def img(ti):
        tx=j['textures'][ti];im=j['images'][tx.get('source',tx.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))];v=j['bufferViews'][im['bufferView']];return Image.open(io.BytesIO(b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])).convert('RGB')
    for p in prims:
        m=j['materials'][p['material']];pb=m.get('pbrMetallicRoughness',{});uv=acc(j,b,p['attributes']['TEXCOORD_0']).astype(np.float64)
        im=img(pb['baseColorTexture']['index']) if 'baseColorTexture' in pb else Image.new('RGB',(8,8),(200,200,200))
        f=pb.get('baseColorFactor')
        if f: im=Image.fromarray((np.asarray(im)*np.array(f[:3])**(1/2.2)).clip(0,255).astype(np.uint8))
        lo=np.floor(uv.min(0)+1e-4);hi=np.ceil(uv.max(0)-1e-4);hi=np.maximum(hi,lo+1);rep=(hi-lo).astype(int)
        P.append((p,uv,im,lo,rep))
    print(src,[ (im.size,tuple(r)) for _,_,im,_,r in P][:60])
    # crop each image to the used uv area, weight by 3D area for resolution
    items=[]
    for k,(p,uv,im,lo,rep) in enumerate(P):
        W,H=im.size
        if rep.max()>1: 
            rep2=np.minimum(rep,8);big=Image.new('RGB',(W*rep2[0],H*rep2[1]))
            for x in range(rep2[0]):
                for y in range(rep2[1]): big.paste(im,(x*W,y*H))
            im=big
            uv=(uv-lo)/rep
        else: uv=uv-lo
        mn=uv.min(0);mx=np.maximum(uv.max(0),mn+1/ max(im.size));w,h=im.size
        bx=[math.floor(mn[0]*w),math.floor(mn[1]*h),math.ceil(mx[0]*w),math.ceil(mx[1]*h)];bx[2]=max(bx[2],bx[0]+2);bx[3]=max(bx[3],bx[1]+2);bx=[max(0,bx[0]),max(0,bx[1]),min(w,bx[2]),min(h,bx[3])]
        c=im.crop(bx);uv=(uv*[w,h]-bx[:2])/[bx[2]-bx[0],bx[3]-bx[1]]
        pos=acc(j,b,p['attributes']['POSITION']);ix=acc(j,b,p['indices']).reshape(-1,3);e=pos[ix];area=np.linalg.norm(np.cross(e[:,1]-e[:,0],e[:,2]-e[:,0]),axis=1).sum()/2
        items.append([k,c,uv,area])
    s=1.0
    pad=3
    while True:
        sz=[(max(4,int(c.width*min(1,s*(math.sqrt(a+.002)*2600)/math.sqrt(c.width*c.height)))),max(4,int(c.height*min(1,s*(math.sqrt(a+.002)*2600)/math.sqrt(c.width*c.height))))) for _,c,_,a in items]
        order=sorted(range(len(items)),key=lambda i:-sz[i][1]);x=y=rowh=0;pl={};ok=True
        for i in order:
            w,h=sz[i][0]+2*pad,sz[i][1]+2*pad
            if w>size: ok=False;break
            if x+w>size: x=0;y+=rowh;rowh=0
            if y+h>size: ok=False;break
            pl[i]=(x,y);x+=w;rowh=max(rowh,h)
        if ok:break
        s*=.95
    A=np.full((size,size,3),40,np.uint8);V=dict(p=[],n=[],u=[],j=[],w=[]);I=[];off=0
    for i,(k,c,uv,_) in enumerate(items):
        w,h=sz[i];im=np.asarray(c.resize((w,h),Image.LANCZOS));im=np.pad(im,((pad,pad),(pad,pad),(0,0)),'edge');x,y=pl[i];A[y:y+h+2*pad,x:x+w+2*pad]=im
        at=P[k][0]['attributes'];pos=acc(j,b,at['POSITION'])
        V['p'].append(pos);V['n'].append(acc(j,b,at['NORMAL']));V['u'].append((uv*[w,h]+[x+pad,y+pad])/size);V['j'].append(acc(j,b,at['JOINTS_0']));V['w'].append(acc(j,b,at['WEIGHTS_0']));I.append(acc(j,b,P[k][0]['indices']).ravel().astype(np.uint32)+off);off+=len(pos)
    out=bytearray();bv=[];ac=[]
    def add(a,ty,ct,tgt=34962,**x):
        while len(out)%4: out.append(0)
        d=a.tobytes();bv.append({'buffer':0,'byteOffset':len(out),'byteLength':len(d),**({'target':tgt} if tgt else {})});out.extend(d);ac.append({'bufferView':len(bv)-1,'componentType':ct,'count':len(a) if ty!='SCALAR' else a.size,'type':ty,**x});return len(ac)-1
    p=np.concatenate(V['p']).astype(np.float32);J=np.concatenate(V['j']).astype(np.uint8)
    wg=np.concatenate(V['w']);wg=wg.astype(np.float32) if wg.dtype==np.float32 else wg/np.float32(np.iinfo(wg.dtype).max)
    at={'POSITION':add(p,'VEC3',5126,min=p.min(0).tolist(),max=p.max(0).tolist()),'NORMAL':add(np.concatenate(V['n']).astype(np.float32),'VEC3',5126),'TEXCOORD_0':add(np.concatenate(V['u']).astype(np.float32),'VEC2',5126),'JOINTS_0':add(J,'VEC4',5121),'WEIGHTS_0':add(wg.astype(np.float32),'VEC4',5126)}
    idx=add(np.concatenate(I),'SCALAR',5125,34963)
    ib=add(acc(j,b,j['skins'][0]['inverseBindMatrices']).astype(np.float32),'MAT4',5126,None)
    bio=io.BytesIO();Image.fromarray(A).save(bio,'JPEG',quality=90)
    while len(out)%4: out.append(0)
    bv.append({'buffer':0,'byteOffset':len(out),'byteLength':bio.tell()});out.extend(bio.getvalue())
    while len(out)%4: out.append(0)
    j['skins'][0]['inverseBindMatrices']=ib;j['meshes'][0]['primitives']=[{'attributes':at,'indices':idx,'material':0}]
    j['materials']=[{'name':'character','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.78}}];j['textures']=[{'source':0,'sampler':0}];j['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}];j['images']=[{'bufferView':len(bv)-1,'mimeType':'image/jpeg'}];j['bufferViews']=bv;j['accessors']=ac;j['buffers']=[{'byteLength':len(out)}]
    j.pop('extensionsUsed',None);j.pop('extensionsRequired',None)
    js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    open(dst,'wb').write(b'glTF'+struct.pack('<II',2,28+len(js)+len(out))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(out))+b'BIN\0'+out)
    Image.fromarray(A).resize((700,700)).save(dst+'.atlas.jpg');print(dst,len(p),'verts scale',round(s,2),len(out)//1024,'KB')
O=sys.argv[2]+'/';D='public/models/' # argv: skin name, folder with the original models
run(O+sys.argv[1]+'.glb',D+sys.argv[1]+'.glb')
