# Seamless surface textures: grey detail (tinted by the material colour) + normal map.
import numpy as np,sys,os
from PIL import Image
from scipy import ndimage as ni
N=512;OUT=sys.argv[1];R=np.random.default_rng(7)
Y,X=np.mgrid[0:N,0:N]/N
def noise(f,o=5,g=.5,ax=(1,1),seed=0):
    r=np.random.default_rng(seed);out=np.zeros((N,N));a=1;t=0
    for k in range(o):
        fx,fy=int(f*2**k*ax[0]),int(f*2**k*ax[1])
        if max(fx,fy)>N//2:break
        fx=max(fx,1);fy=max(fy,1);g0=r.random((fy,fx));
        yy=Y*fy;xx=X*fx;i=np.floor(yy).astype(int);j=np.floor(xx).astype(int);u=yy-i;v=xx-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
        G=lambda a,b:g0[a%fy,b%fx]
        out+=a*((G(i,j)*(1-v)+G(i,j+1)*v)*(1-u)+(G(i+1,j)*(1-v)+G(i+1,j+1)*v)*u);t+=a;a*=g
    return out/t
def blur(a,s):return ni.gaussian_filter(a,s,mode='wrap')
def norm(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s;n=np.dstack([-dx,dy,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2,keepdims=True);return n
def save(name,a,h,s):
    if a.ndim==2:a=np.dstack([a]*3)
    Image.fromarray((a.clip(0,1)*255).astype(np.uint8)).save(f'{OUT}/{name}.webp',quality=82,method=6)
    Image.fromarray(((norm(h,s)*.5+.5)*255).astype(np.uint8)).save(f'{OUT}/{name}_n.webp',quality=80,method=6)
def cells(gx,gy,seed,jit=.8):
    r=np.random.default_rng(seed);px=(np.arange(gx)[None,:]+.5+(r.random((gy,gx))-.5)*jit)/gx;py=(np.arange(gy)[:,None]+.5+(r.random((gy,gx))-.5)*jit)/gy
    d1=np.full((N,N),9.);d2=d1.copy();idx=np.zeros((N,N),int)
    for oy in(-1,0,1):
        for ox in(-1,0,1):
            for a in range(gy):
                for b in range(gx):
                    d=np.hypot((X-px[a,b]-ox)*gx,(Y-py[a,b]-oy)*gy);m=d<d1;d2=np.where(m,d1,np.minimum(d2,d));idx=np.where(m,a*gx+b,idx);d1=np.where(m,d,d1)
    return d1,d2,idx
def blocks(rows,cols,gap,seed,vary=0):
    r=np.random.default_rng(seed);yy=Y*rows;i=np.floor(yy).astype(int);xx=X*cols+(i%2)*.5+vary*np.sin(i*2.1);j=np.floor(xx).astype(int)%cols;fy=yy-i;fx=xx-np.floor(xx);px=N/cols;py=N/rows
    e=np.minimum(np.minimum(fx,1-fx)*px,np.minimum(fy,1-fy)*py)+ (noise(24,3,seed=seed+3)-.5)*gap*1.6
    return np.clip((e-gap)/(gap*1.4),0,1),r.random((rows,cols))[i%rows,j]
g=R.random((N,N))
def turf():
    h=np.zeros((N,N));c=np.zeros((N,N));r=np.random.default_rng(3)
    for k in range(26000):
        x,y=r.random(2)*N;a=r.normal(1.57,.55);L=r.integers(9,20);v=r.random()
        t=np.arange(L);xs=(x+np.cos(a)*t).astype(int)%N;ys=(y-np.sin(a)*t).astype(int)%N;z=t/L*.8+v*.4
        m=z>h[ys,xs];ys,xs,z=ys[m],xs[m],z[m];h[ys,xs]=z;c[ys,xs]=.42+z*.38+(v-.5)*.2
    c=blur(c,.6);tint=noise(6,3,seed=5);save('turf',np.dstack([c*(.86+tint*.2),c,c*(.72+.1*tint)]),blur(h,.7),2.2)
def concrete():
    n=noise(4,7,.6,seed=1);p=noise(64,3,seed=2);pits=np.clip((ni.gaussian_filter(R.random((N,N)),1.4,mode='wrap')-.56)*14,0,1);cr=1-np.clip(np.abs(noise(5,5,.55,seed=8)-.5)*90,0,1)*1;cr*=noise(3,2,seed=9)>.6
    save('concrete',.80+.22*(n-.5)*1.6+.08*(p-.5)-.22*pits-.18*cr,n*.4+p*.25-pits*.5-cr*.5,3)
def stone():
    m,v=blocks(8,4,3.2,4,.0);n=noise(10,6,.6,seed=11);b=blur(m,1.5);save('stone',(.62+.26*v+.34*(n-.5))*(.45+.55*b),b*1.1+n*.8,4.2)
def brick():
    m,v=blocks(16,8,1.8,6);n=noise(16,5,.6,seed=12);b=blur(m,.8);c=(.66+.3*v+.25*(n-.5));mo=.82+.1*(n-.5);save('brick',np.dstack([c*b+mo*(1-b),c*b*.98+mo*(1-b),c*b*.96+mo*(1-b)]),b*.9+n*.35,3.4)
def cobble():
    a,b2,i=cells(9,9,5);e=np.clip((b2-a)*3.2-.12,0,1);dome=np.sqrt(np.clip(1-a*a*1.25,0,1))*e;v=np.random.default_rng(5).random(200)[i];n=noise(20,5,.6,seed=13);save('cobble',(.5+.3*v+.26*(n-.5))*(.3+.7*np.clip(e*1.2,0,1)),blur(dome,1)*1.3+n*.35,4)
def plaster():
    n=noise(3,8,.62,seed=21);f=noise(70,3,seed=22);cr=(1-np.clip(np.abs(noise(4,6,.55,seed=23)-.5)*120,0,1))*(noise(2,2,seed=24)>.55);save('plaster',.86+.2*(n-.5)*1.4+.05*(f-.5)-.2*cr,n*.3+f*.3-cr*.4,2.6)
def planks():
    k=6;yy=Y*k;i=np.floor(yy).astype(int);fy=yy-i;v=np.random.default_rng(31).random(k)[i];sh=np.random.default_rng(32).random(k)[i]
    xs=(X+sh);j=((xs*2)%2).astype(int);fx=(xs*2)%1
    gr=ni.map_coordinates(noise(3,6,.6,ax=(1,18),seed=33),[(Y*N+i*37)%N,(X*N+sh*N)%N],order=1,mode='wrap');fine=noise(6,4,.7,ax=(1,40),seed=34)
    gap=np.clip(np.minimum(fy,1-fy)*N/k/2.4,0,1)*np.clip(np.minimum(fx,1-fx)*N/2/2.0,0,1)
    nail=np.zeros((N,N))
    save('planks',(.62+.2*v+.42*(gr-.5)+.16*(fine-.5))*(.25+.75*gap)-nail,gap*.9+gr*.5+fine*.25,3)
def metal():
    n=noise(4,5,seed=41);s=noise(6,5,.7,ax=(30,1),seed=42);sc=np.zeros((N,N));r=np.random.default_rng(43)
    for k in range(90):
        x,y=r.random(2)*N;a=r.random()*6.3;L=r.integers(15,80);t=np.arange(L);sc[(y+np.sin(a)*t).astype(int)%N,(x+np.cos(a)*t).astype(int)%N]=r.random()
    save('metal',.82+.14*(n-.5)+.06*(s-.5)+.12*blur(sc,.5),n*.15-blur(sc,.6)*.5,1.6)
def rust():
    n=noise(4,7,.6,seed=51);f=noise(50,3,seed=52);m=np.clip((n-.46)*7,0,1)[...,None];p=np.array([.86,.86,.86])*(1+.12*(f-.5))[...,None];q=np.dstack([.62+.3*(f-.5),.36+.22*(f-.5),.2+.12*(f-.5)])*1.05
    save('rust',p*(1-m)+q*m,m[...,0]*(.5+f*.6)+n*.2,2.6)
def corr():
    w=np.sin(X*2*np.pi*12);n=noise(4,5,seed=55);save('corrugated',.74+.12*w+.16*(n-.5),w*4,1.1)
def sand():
    n=noise(4,6,.55,seed=61);rp=np.sin((Y*14+noise(3,3,seed=62)*3)*2*np.pi)*.5+.5;f=R.random((N,N));save('sand',.84+.16*(n-.5)+.05*(rp-.5)+.09*(blur(f,.6)-.5)*2,rp*.7*n+n*.6+blur(f,.7)*.3,3)
def dirt():
    n=noise(5,7,.62,seed=71);a,b2,i=cells(20,20,72,1);v=np.random.default_rng(73).random(400)[i];pb=np.clip((.32*v-a)*9,0,1)*(v>.55);save('dirt',.68+.4*(n-.5)+.3*pb*(v-.3),n*.9+pb*.9,3.2)
def asphalt():
    f=blur(R.random((N,N)),.8);n=noise(4,5,seed=81);cr=(1-np.clip(np.abs(noise(4,6,.55,seed=83)-.5)*110,0,1))*(noise(2,2,seed=84)>.5);save('asphalt',.7+1.1*(f-.5)+.16*(n-.5)-.3*cr,f*1.6-cr*.7,2.4)
def vinyl():
    w=(np.sin(X*2*np.pi*64)*np.sin(Y*2*np.pi*64));n=noise(3,4,seed=91);wr=noise(4,4,.5,ax=(1,3),seed=92);save('vinyl',.93+.025*w+.07*(n-.5),w*.12+wr*1.6,2)
def tile():
    k=4;fx=(X*k)%1;fy=(Y*k)%1;i=(np.floor(X*k)+np.floor(Y*k)*k).astype(int);v=np.random.default_rng(95).random(k*k)[i];g=np.clip(np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))*N/k/1.8,0,1);n=noise(5,6,.6,seed=96);ve=1-np.clip(np.abs(n-.5)*26,0,1);save('tile',(.88+.07*v-.07*ve+.05*(n-.5))*(.62+.38*g),g*.7,2)
def deck():
    k=8;yy=Y*k;i=np.floor(yy).astype(int);fy=yy-i;v=np.random.default_rng(97).random(k)[i];gr=noise(4,5,.6,ax=(1,22),seed=98);g=np.clip(np.minimum(fy,1-fy)*N/k/2.2,0,1);save('deck',(.72+.13*v+.26*(gr-.5))*(.2+.8*g),g+gr*.3,2.6)
def shingle():
    m,v=blocks(14,7,1.6,101);yy=(Y*14)%1;n=noise(16,4,seed=102);save('shingle',(.6+.3*v+.2*(n-.5))*(.5+.5*yy)*(.4+.6*m),yy*1.6+n*.3,3)
def grime():  # wide, soft blotches used to break up tiling over a whole map
    a=noise(3,6,.55,seed=111);b=noise(5,6,.6,seed=112);c=noise(2,4,.5,seed=113);Image.fromarray((np.dstack([a,b,c])*255).astype(np.uint8)).save(f'{OUT}/macro.webp',quality=80)
for f in (turf,concrete,stone,brick,cobble,plaster,planks,metal,rust,corr,sand,dirt,asphalt,vinyl,tile,deck,shingle,grime):f()
os.system(f'du -sh {OUT}')
