# Leaf, needle and palm cards (alpha cut-outs).
import random,math
from PIL import Image,ImageDraw,ImageFilter
O='public/textures/'
def fin(im,n):
    im=im.resize((512,512) if n!='palm' else (256,512),Image.LANCZOS)
    # bleed colour under the transparent area so edges do not go dark
    a=im.getchannel('A');bg=im.convert('RGBA')
    for r in(2,4,8,16):
        b=im.filter(ImageFilter.GaussianBlur(r));px=Image.new('RGBA',im.size);
        import numpy as np
        q=np.asarray(b).astype(float);al=np.maximum(q[...,3:],1)/255
        if r==2:acc=np.asarray(im).astype(float).copy();have=acc[...,3]>200
        rgb=np.clip(q[...,:3]/ (1),0,255)
        m=(~have)&(q[...,3]>2);acc[m,:3]=rgb[m];have|=m
    acc[~have,:3]=(70,95,45);acc[...,3]=np.asarray(a);Image.fromarray(acc.astype('uint8'),'RGBA').save(O+n+'.webp',quality=86,method=6,exact=True);print(n)
def leaves():
    random.seed(4);N=1024;im=Image.new('RGBA',(N,N));
    def leaf(cx,cy,a,L,c):
        d=ImageDraw.Draw(im);p=[]
        for k in range(17):
            t=k/8 if k<=8 else (16-k)/8;s=1 if k<=8 else -1;w=math.sin(math.pi*t**.8)*L*.27*s;x=t*L;p.append((cx+math.cos(a)*x-math.sin(a)*w,cy+math.sin(a)*x+math.cos(a)*w))
        d.polygon(p,fill=c+(255,));d.line([(cx,cy),(cx+math.cos(a)*L*.95,cy+math.sin(a)*L*.95)],fill=tuple(int(v*.72) for v in c)+(255,),width=3)
    for layer in range(5):
        for b in range(11):
            a=random.random()*6.28;x=N/2;y=N/2;n=9;st=N*.047
            for i in range(n):
                a+=random.uniform(-.3,.3);x+=math.cos(a)*st;y+=math.sin(a)*st
                if math.hypot(x-N/2,y-N/2)>N*.41:break
                for s in(-1,1):
                    v=.55+layer*.1+random.uniform(-.1,.12);c=tuple(min(255,int(q*v)) for q in random.choice([(128,162,74),(112,150,66),(146,170,82)]));leaf(x,y,a+s*random.uniform(.5,1.2),random.uniform(52,78),c)
    fin(im,'leaves')
def needles():
    random.seed(5);N=1024;im=Image.new('RGBA',(N,N));d=ImageDraw.Draw(im)
    def twig(x,y,a,L,w):
        n=int(L/7)
        for i in range(n):
            t=i/n;px=x+math.cos(a)*L*t;py=y+math.sin(a)*L*t
            for s in(-1,1):
                for k in range(2):
                    aa=a+s*random.uniform(.5,.95);l=random.uniform(26,44)*(1-t*.45);v=random.uniform(.6,1.1);d.line([(px,py),(px+math.cos(aa)*l,py+math.sin(aa)*l)],fill=(int(74*v),int(108*v),int(66*v),255),width=5)
        d.line([(x,y),(x+math.cos(a)*L,y+math.sin(a)*L)],fill=(88,70,48,255),width=w)
    cx=N/2
    for i in range(15):
        t=i/15;y=N*.98-t*N*.9;L=(1-t)**.8*N*.47+40
        for s in(-1,1): twig(cx,y,-math.pi/2+s*random.uniform(.85,1.12),L,6)
    twig(cx,N*.99,-math.pi/2,N*.95,10);fin(im,'needles')
def palm():
    random.seed(6);W,H=512,1024;im=Image.new('RGBA',(W,H));d=ImageDraw.Draw(im)
    for i in range(64):
        t=i/64;y=H*.985-t*H*.93;L=math.sin(math.pi*min(1,t*.86+.12))**.6*W*.47
        for s in(-1,1):
            a=-math.pi/2+s*(1.25-t*.75);v=random.uniform(.72,1.08);c=(int(118*v),int(146*v),int(66*v),255);x2=W/2+math.cos(a)*L;y2=y+math.sin(a)*L+L*.1;nx,ny=-math.sin(a)*7,math.cos(a)*7
            d.polygon([(W/2,y-6),((W/2+x2)/2+nx,(y+y2)/2+ny),(x2,y2),((W/2+x2)/2-nx,(y+y2)/2-ny)],fill=c)
    d.line([(W/2,H),(W/2,H*.05)],fill=(150,150,84,255),width=9);fin(im,'palm')
leaves();needles();palm()
