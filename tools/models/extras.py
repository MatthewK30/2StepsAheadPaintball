# Builds public/models/extras.glb: the second set of props (funland rides, castle fittings, mansion furniture).
# Run: blender -b -P tools/models/extras.py -- public/models/extras.glb
# Uses the helpers at the top of kit.py. Z up here, Y up in the game, +Y here is forward (-Z in the game).
import sys,os
OUTFILE=os.path.abspath(sys.argv[sys.argv.index('--')+1]);sys.argv=['kit',OUTFILE]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'kit.py')).read().split('# ------------------------------------------------ inflatable bunkers')[0])
CREAM=mat('painted_cream','e9e0cc',.5);GOLD=mat('metal_gold','c79a3c',.35,.8);TEAMP=mat('painted_team','a81e26',.45);TEAMC=mat('cloth_team','a81e26',.9);CREAMC=mat('cloth_cream','e6dcc6',.9);BULB=mat('glow_bulb','ffdf9a',.4,0,2.2);IRON=mat('metal_iron','2b2d30',.6,.7);OAK=mat('planks_oak','6f4a2c',.85);OAKD=mat('planks_oakdark','4d3320',.85)
LINEN=mat('cloth_linen','d9d2c4',.95);PILLOW=mat('cloth_pillow','2f5d63',.95);TEAK=mat('deck_teak','855a38',.7);BLK=mat('painted_black','17191d',.45)
def curve(k,n=4):
    """catmull-rom through rows of numbers"""
    out=[]
    for i in range(len(k)-1):
        a,b,c,d=k[max(i-1,0)],k[i],k[i+1],k[min(i+2,len(k)-1)]
        for s in range(n):
            t=s/n;out.append([.5*((2*q)+(r-p)*t+(2*p-5*q+4*r-e)*t*t+(3*q-p-3*r+e)*t**3) for p,q,r,e in zip(a,b,c,d)])
    return out+[list(k[-1])]
def limb(p,rows,m,seg=12,x0=0,n=4):
    """a rounded shape in the YZ plane. rows: y, z, half width, half height"""
    rows=curve(rows,n);bm=bmesh.new();R=[]
    for i,(y,z,w,h) in enumerate(rows):
        a,b=rows[max(i-1,0)],rows[min(i+1,len(rows)-1)];t=Vector((0,b[0]-a[0],b[1]-a[1])).normalized();nn=Vector((0,-t.z,t.y))
        R.append([bm.verts.new(Vector((x0+cos(2*pi*k/seg)*max(w,.004),y,z))+nn*sin(2*pi*k/seg)*max(h,.004)) for k in range(seg)])
    for a,b in zip(R,R[1:]):
        for k in range(seg):bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k]))
    bm.faces.new(R[0][::-1]);bm.faces.new(R[-1]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return p.add(bm,m)
def sheet(p,quads,m,both=True,smooth=True):
    bm=bmesh.new()
    for q in quads:
        bm.faces.new([bm.verts.new(v) for v in q])
        if both:bm.faces.new([bm.verts.new(v) for v in q[::-1]])
    o=p.add(bm,m,smooth);return o
# ------------------------------------------------ funland
def horse():
    p=P('horse')
    limb(p,[(-.56,.10,.05,.06),(-.5,.1,.16,.17),(-.32,.1,.2,.21),(-.02,.05,.175,.19),(.24,.08,.185,.21),(.4,.18,.15,.2),(.5,.38,.095,.15),(.57,.58,.075,.115),(.66,.68,.075,.1),(.78,.62,.06,.075),(.92,.51,.048,.055),(.96,.47,.03,.035)],CREAM,14)
    for x in(-.1,.1):
        f=x>0
        limb(p,[(.3,-.02,.075,.1),(.42 if f else .36,-.2,.055,.06),(.62 if f else .5,-.27,.036,.04),(.6 if f else .44,-.46,.028,.03),(.56 if f else .36,-.52,.035,.035)],CREAM,8,x,3)
        limb(p,[(-.36,.02,.085,.13),(-.44 if f else -.36,-.18,.06,.07),(-.6 if f else -.5,-.3,.038,.042),(-.7 if f else -.62,-.48,.028,.03),(-.74 if f else -.66,-.54,.035,.035)],CREAM,8,x,3)
        p.ball((x,.555 if f else .35,-.545),.045,GOLD,1,(1,1.2,.8));p.ball((x,-.75 if f else -.67,-.565),.045,GOLD,1,(1,1.2,.8))
        p.ball((x*.52,.63,.8),.034,CREAM,1,(.7,.7,1.9));p.ball((x*.68,.72,.68),.014,BLK,1)
    limb(p,[(.3,.33,.03,.05),(.37,.5,.045,.09),(.45,.68,.045,.1),(.55,.8,.04,.07),(.66,.81,.025,.03)],GOLD,8)
    limb(p,[(-.52,.2,.03,.03),(-.68,.24,.055,.06),(-.82,.06,.06,.07),(-.84,-.18,.045,.05),(-.92,-.34,.01,.01)],GOLD,8)
    # saddle blanket, seat, girth, bridle
    limb(p,[(-.24,.06,.205,.232),(-.02,.05,.203,.225),(.16,.07,.205,.232)],TEAMP,16,0,2)
    limb(p,[(-.24,.29,.1,.05),(-.12,.27,.12,.035),(.04,.27,.12,.035),(.13,.33,.07,.045)],BLK,10)
    for y in(-.25,.17):limb(p,[(y-.012,.063,.212,.24),(y+.012,.063,.212,.24)],GOLD,16,0,1)
    limb(p,[(.40,.23,.155,.205),(.43,.27,.145,.195)],TEAMP,14,0,1);limb(p,[(.81,.595,.062,.076),(.84,.575,.06,.072)],TEAMP,10,0,1)
    p.cyl((0,0,-1.0),(0,0,1.45),.028,GOLD,seg=10);p.done()
def canopy():
    p=P('carousel_top');W=16;prof=[(4.75,0),(3.3,.5),(1.7,1.15),(.35,2.05)]
    def pt(r,z,a):return Vector((cos(a)*r,sin(a)*r,z))
    for c,m in((0,TEAMC),(1,CREAMC)):
        qs=[]
        for w in range(c,W,2):
            for s in range(2):
                a=(w+s/2)*2*pi/W;b=(w+(s+1)/2)*2*pi/W
                for (r0,z0),(r1,z1) in zip(prof,prof[1:]):qs.append((pt(r0,z0,a),pt(r0,z0,b),pt(r1,z1,b),pt(r1,z1,a)))
                d0,d1=(.3,.46) if s==0 else (.46,.3);qs.append((pt(4.78,-d0,a),pt(4.78,-d1,b),pt(4.78,.02,b),pt(4.78,.02,a)))
        sheet(p,qs,m,True,False)
    p.tube([pt(4.78,.03,i*2*pi/48) for i in range(48)],.07,GOLD,8,True);p.tube([pt(4.0,-.02,i*2*pi/40) for i in range(40)],.05,GOLD,6,True)
    for i in range(32):p.ball(pt(4.86,.05,i*2*pi/32),.055,BULB,1)
    p.lathe([(.4,2.0),(.42,2.1),(.2,2.2),(.1,2.35),(.2,2.5),(.24,2.62),(.16,2.78),(.04,2.9),(.02,3.2),(.005,3.25)],GOLD,16);p.done()
def awning():
    p=P('awning');n=10
    for c,m in((0,TEAMC),(1,CREAMC)):
        qs=[]
        for i in range(c,n,2):
            a=-.5+i/n;b=a+1/n;k=(a+b)/2
            qs+=[((a,-.5,.34),(b,-.5,.34),(b,.1,.2),(a,.1,.2)),((a,.1,.2),(b,.1,.2),(b,.5,0),(a,.5,0))]
            qs+=[((a,.5,0),(k,.5,0),(k,.5,-.2),(a,.5,-.14)),((k,.5,0),(b,.5,0),(b,.5,-.14),(k,.5,-.2))]
        sheet(p,qs,m,True,False)
    p.done()
def coaster():
    p=P('coaster_span');RED=mat('painted_rail','8e1c22',.4);f=lambda x:-.55*(1-(x/5)**2)
    xs=[-5+i*10/16 for i in range(17)]
    for y in(-.5,.5):p.tube([(x,y,f(x)) for x in xs],.06,RED,8)
    p.tube([(x,0,f(x)-.38) for x in xs],.11,RED,8)
    for x in xs:
        p.box(x,0,f(x)-.03,.09,1.06,.06,GREY,.01)
        for s in(-1,1):p.cyl((x,s*.42,f(x)-.04),(x,0,f(x)-.38),.03,RED,seg=6)
    p.done()
def arcade():
    p=P('arcade');SCR=mat('glow_screen','45c8ff',.2,0,1.7);MARQ=mat('glow_marquee','ff5a48',.3,0,1.8);ART=mat('painted_team','a81e26',.45)
    side=[(.36,0),(.4,.95),(.5,1.05),(.5,1.16),(.22,1.32),(.12,2.0),(.36,2.18),(.36,2.6),(-.42,2.6),(-.44,0)]
    for s in(-1,1):
        bm=bmesh.new();A=[bm.verts.new((s*.46,y,z)) for y,z in side];B=[bm.verts.new((s*.52,y,z)) for y,z in side];n=len(side);bm.faces.new(A);bm.faces.new(B)
        for i in range(n):bm.faces.new((A[i],A[(i+1)%n],B[(i+1)%n],B[i]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);p.add(bm,ART,False)
    p.box(0,-.03,.48,.94,.76,.96,BLK,.01);p.box(0,.17,1.06,.94,.6,.12,BLK,.02);p.box(0,-.17,1.75,.94,.48,1.7,BLK,.01);p.box(0,-.03,2.39,.94,.74,.4,BLK,.02)
    p.box(0,.345,2.39,.86,.02,.3,MARQ,.005);p.box(0,.115,1.68,.74,.02,.56,SCR,.005,.14)
    p.cyl((-.24,.24,1.1),(-.24,.26,1.24),.014,GREY,seg=8);p.ball((-.24,.262,1.26),.036,mat('painted_red','b3201c'),2)
    for i in range(3):p.cyl((.02+i*.12,.25,1.1),(.02+i*.12,.25,1.14),.034,(GOLD,CREAM,TEAMP)[i],seg=12)
    p.box(-.14,.365,.55,.2,.02,.26,GREY,.01);p.box(.14,.365,.55,.2,.02,.26,GREY,.01);p.done()
def striker():
    p=P('striker');W=8;H=2.9;S=14
    for c,m in((0,TEAMP),(1,CREAM)):
        qs=[]
        for i in range(c,W*2,2):
            for j in range(S):
                g=lambda u,v:(cos((u+v*3)*pi/W)*(.5-.06*v),sin((u+v*3)*pi/W)*(.5-.06*v),.12+v*(H-.12))
                qs.append((g(i,j/S),g(i+1,j/S),g(i+1,(j+1)/S),g(i,(j+1)/S)))
        sheet(p,qs,m,False,True)
    p.lathe([(.62,0),(.64,.04),(.64,.14),(.52,.2),(.01,.2)],GOLD,24);p.lathe([(.01,H-.04),(.5,H-.04),(.54,H),(.54,H+.08),(.4,H+.12),(.01,H+.12)],GOLD,24);p.ball((0,0,H+.36),.27,BULB,2);p.done()
# ------------------------------------------------ castle
def castle():
    p=P('gate');random.seed(4)
    for i in range(12):x=-1.835+i*.3336;p.box(x,0,1.49,.325,.16+random.uniform(-.02,.02),2.98,OAK if i%3 else OAKD,.012)
    for z in(.45,1.5,2.55):
        for s in(-1,1):
            p.box(0,s*.1,z,3.96,.03,.16,IRON,.008)
            for i in range(12):p.ball((-1.835+i*.3336,s*.115,z),.032,IRON,1)
    p.box(0,.1,1.49,.05,.05,2.98,IRON,.01);p.box(0,-.1,1.49,.05,.05,2.98,IRON,.01)
    for s in(-1,1):
        for x in(-.3,.3):p.tube([(x+cos(a*pi/8)*.11,s*.15,1.18+sin(a*pi/8)*.11) for a in range(16)],.017,IRON,6,True)
    p.done()
    p=P('banner');qs=[];NX=6;NZ=8;w=.7;h=2.3
    def g(i,j,o=0):
        u=i/NX*2-1;v=j/NZ;tail=(1-abs(u))*.0+(abs(u))*.38;z=-v*h-(tail if j==NZ else tail*v**3);return Vector((u*w,math.sin(v*5+u*1.4)*.05*v+o,z))
    for i in range(NX):
        for j in range(NZ):qs.append((g(i,j),g(i,j+1),g(i+1,j+1),g(i+1,j)))
    sheet(p,qs,TEAMC,True,True)
    for o in(.012,-.012):
        ch=[]
        for k in range(2):
            z=-.75-k*.38
            for s in(-1,1):ch.append((Vector((0,math.sin(-z/h*5)*.05*-z/h+o,z)),Vector((0,math.sin(-z/h*5)*.05*-z/h+o,z-.2)),Vector((s*.4,math.sin((-z+.3)/h*5+s*.8)*.05*(-z+.3)/h+o,z+.1)),Vector((s*.4,math.sin((-z+.3)/h*5+s*.8)*.05*(-z+.3)/h+o,z+.3))))
        sheet(p,ch,CREAMC,True,False)
    p.cyl((-.82,0,.02),(.82,0,.02),.035,IRON,seg=10)
    for s in(-1,1):p.ball((s*.84,0,.02),.06,GOLD,1)
    p.done()
    p=P('torch');p.cyl((0,0,-.85),(0,0,.02),.035,OAKD,.05,10);p.lathe([(.05,-.02),(.11,.0),(.15,.1),(.17,.2),(.15,.2),(.1,.06),(.01,.05)],IRON,12)
    p.box(0,-.2,-.35,.12,.05,.34,IRON,.01);p.tube([(0,-.2,-.42),(0,-.08,-.42),(0,0,-.35)],.02,IRON,6);p.tube([(0,-.2,-.24),(0,-.04,-.2)],.018,IRON,6);p.done()
    p=P('barricade');random.seed(9)
    for i in range(12):x=-1.6+i*.291;h=1.16+random.uniform(-.05,.14);p.box(x,0,h/2,.27,.09,h,OAK if i%4 else OAKD,.012,0,random.uniform(-.02,.02))
    for s in(-1,1):
        for z in(.3,.92):p.box(0,s*.07,z,3.5,.055,.15,OAKD,.012)
        p.box(0,s*.075,.61,2.0,.045,.12,OAKD,.01,0,.32*s)
    for x in(-1.55,1.55):p.box(x,0,.64,.16,.18,1.28,OAKD,.02)
    p.done()
# ------------------------------------------------ mansion
def mansion():
    def seat(name,w,n):
        p=P(name);d=1.16;p.box(0,0,.2,w,d,.2,LINEN,.05);p.box(0,-d/2+.12,.5,w,.24,.68,LINEN,.08)
        for s in(-1,1):p.box(s*(w/2-.1),.02,.36,.2,d-.06,.46,LINEN,.07)
        cw=(w-.44)/n
        for i in range(n):x=-w/2+.22+cw*(i+.5);p.box(x,.1,.36,cw-.02,d-.36,.2,LINEN,.06);p.box(x,-.27,.62,cw-.04,.2,.4,LINEN,.08,-.16)
        p.box(-w/2+.42,-.12,.6,.4,.14,.38,PILLOW,.06,-.3,0,.12)
        for sx in(-1,1):
            for sy in(-1,1):p.cyl((sx*(w/2-.12),sy*(d/2-.12),0),(sx*(w/2-.12),sy*(d/2-.12),.12),.025,DK,seg=8)
        p.done()
    seat('sofa',3.0,3);seat('armchair',1.05,1)
    p=P('chair');p.box(0,0,.46,.5,.48,.07,LINEN,.03);p.box(0,-.23,.74,.46,.05,.36,TEAK,.02,-.12)
    for sx in(-1,1):p.cyl((sx*.21,.2,0),(sx*.21,.2,.44),.02,TEAK,seg=8);p.cyl((sx*.21,-.24,0),(sx*.21,-.2,.62),.02,TEAK,seg=8)
    p.done()
    p=P('lounger');p.box(-.28,0,.27,1.36,.66,.06,TEAK,.015);p.box(-.28,0,.34,1.32,.6,.1,LINEN,.04);p.box(.68,0,.5,.74,.66,.05,TEAK,.015,0,-.68);p.box(.65,0,.57,.72,.6,.1,LINEN,.04,0,-.68);p.box(.82,0,.77,.2,.44,.1,PILLOW,.04,0,-.68)
    for x in(-.86,.3):
        for s in(-1,1):p.box(x,s*.28,.12,.06,.05,.24,TEAK,.01)
    p.done()
    p=P('umbrella');p.cyl((0,0,0),(0,0,2.95),.035,TEAK,seg=10);p.lathe([(.34,0),(.36,.03),(.34,.08),(.08,.1)],DK,20);N=8
    for c,m in((0,CREAMC),(1,mat('cloth_stripe','c25a48',.9))):
        qs=[]
        for i in range(c,N*2,2):
            a,b=i*pi/N,(i+1)*pi/N;f=lambda r,z,t:Vector((cos(t)*r,sin(t)*r,z))
            qs+=[(f(1.9,2.42,a),f(1.9,2.42,b),f(1.0,2.8,b),f(1.0,2.8,a)),(f(1.0,2.8,a),f(1.0,2.8,b),f(.03,3.0,b),f(.03,3.0,a)),(f(1.92,2.26,a),f(1.92,2.26,b),f(1.9,2.42,b),f(1.9,2.42,a))]
        sheet(p,qs,m,True,False)
    p.ball((0,0,3.04),.05,GOLD,1);p.done()
horse();canopy();awning();coaster();arcade();striker();castle();mansion()
bpy.ops.export_scene.gltf(filepath=OUTFILE,export_format='GLB',export_yup=True,export_apply=False,export_animations=False,export_texcoords=False,export_normals=True)
