# Builds public/models/marker.glb (the paintball marker) and public/models/hands.glb (first person arms).
# Run: blender -b --factory-startup -P tools/models/marker.py -- public/models
# Z up, +Y forward here; Y up, -Z forward in the game. Same grip and muzzle points as js/viewmodel.js and js/animator.js.
import sys,os
DIR=os.path.abspath(sys.argv[sys.argv.index('--')+1]);sys.argv=['kit',DIR]
SRC=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'kit.py')).read()
exec(SRC.split('# ------------------------------------------------ inflatable bunkers')[0])
BODY=mat('gun_body','14161a',.38,.75);DARK=mat('gun_dark','08090b',.7,.2);STEEL=mat('gun_steel','8d949c',.28,1);RUB=mat('gun_rubber','131416',.85)
TEAM=mat('gun_team','c8141c',.3,.85);CARB=mat('gun_carbon','1b1d21',.3,.3);SMOKE=mat('gun_smoke','20262c',.12);BALLM=mat('gun_paintteam','e3161f',.25);LENS=mat('gun_lens','7fd6ff',.05);WHITE=mat('gun_print','c9ced4',.6)
def ext(p,prof,w,m,bev=.003,x=0,seg=2):
    bm=bmesh.new();A=[bm.verts.new((x-w/2,y,z)) for y,z in prof];B=[bm.verts.new((x+w/2,y,z)) for y,z in prof];n=len(prof);bm.faces.new(A);bm.faces.new(B[::-1])
    for i in range(n):bm.faces.new((A[i],B[i],B[(i+1)%n],A[(i+1)%n]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return p.add(bm,m,True,bev,seg)
AX=Matrix.Rotation(-pi/2,4,'X') # lathe axis Z -> +Y
def turn(p,prof,m,x,z,seg=24):return p.lathe([(r,y) for r,y in prof],m,seg,Matrix.Translation((x,0,z))@AX)
def frame(p,cx,cy,cz,w,h,r,t,d,m,seg=6):
    """rounded rectangular tube facing forward"""
    def loop(w,h,r):
        o=[]
        for k,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for i in range(seg+1):a=pi/2*(k+i/seg);o.append((cx+sx*(w/2-r)+cos(a)*r,cz+sz*(h/2-r)+sin(a)*r))
        return o
    O=loop(w,h,r);I=loop(w-2*t,h-2*t,max(r-t,.001));n=len(O);bm=bmesh.new()
    R=[[bm.verts.new((x,y,z)) for x,z in L] for L,y in((O,cy-d/2),(O,cy+d/2),(I,cy+d/2),(I,cy-d/2))]
    for a in range(4):
        for i in range(n):bm.faces.new((R[a][i],R[a][(i+1)%n],R[(a+1)%4][(i+1)%n],R[(a+1)%4][i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return p.add(bm,m,True,.0008,1),I
def marker():
    p=P('marker')
    # receiver, sculpted side plates, milled slots
    ext(p,[(-.155,.302),(-.155,.352),(-.135,.371),(.10,.371),(.128,.360),(.128,.314),(.088,.297),(.02,.291),(-.02,.284),(-.125,.284)],.044,BODY,.005,0,3)
    ext(p,[(-.146,.318),(-.128,.356),(-.02,.356),(-.004,.344),(.112,.344),(.118,.33),(.07,.312),(-.03,.308),(-.05,.300),(-.122,.300)],.050,TEAM,.0025)
    ext(p,[(-.128,.322),(-.118,.345),(-.052,.345),(-.058,.322)],.0525,BODY,.0015)
    for i in range(5):ext(p,[(.004+i*.02,.318),(.011+i*.02,.337),(.020+i*.02,.337),(.013+i*.02,.318)],.0515,DARK,0)
    for s in(-1,1):
        for y,z in((-.138,.333),(-.04,.316),(-.022,.35),(.105,.336)):p.cyl((s*.0245,y,z),(s*.0268,y,z),.0042,STEEL,seg=12);p.cyl((s*.0262,y,z),(s*.0271,y,z),.002,DARK,seg=6)
    turn(p,[(.0155,-.178),(.0185,-.174),(.0185,-.158),(.016,-.154)],TEAM,0,.336)
    # top rail
    p.box(0,.06,.3745,.020,.35,.009,BODY,.0015)
    for i in range(33):p.box(0,-.108+i*.0105,.3815,.0212,.0055,.0055,BODY,0)
    # hand guard with vents
    p.cyl((0,.125,.336),(0,.272,.336),.0265,BODY,seg=8,bev=.002).rotation_euler
    for i in range(4):
        y=.148+i*.032
        for a in range(8):
            if a in(2,):continue
            t=a*pi/4;c=Vector((cos(t)*.0243,y,.336+sin(t)*.0243));o=p.box(0,0,0,.0025,.02,.0078,DARK,.001);o.data.transform(Matrix.Translation(c)@Matrix.Rotation(-t,4,'Y'))
    turn(p,[(.0225,.268),(.0285,.272),(.0285,.281),(.022,.285)],TEAM,0,.336,24)
    # barrel: stepped, ported, with a brake
    turn(p,[(.012,.27),(.0148,.274),(.0148,.312),(.0126,.316),(.0126,.352),(.0158,.356),(.0165,.36),(.0165,.386),(.0150,.390),(.0098,.390),(.0092,.386),(.0092,.36)],BODY,0,.336,24)
    turn(p,[(.0153,.318),(.0153,.322),(.013,.323)],TEAM,0,.336,24)
    for i in range(2):
        for a in range(6):
            t=a*pi/3+.5*i;c=Vector((cos(t)*.0128,.330+i*.012,.336+sin(t)*.0128));q=Vector((cos(t),0,sin(t)));p.cyl(c-q*.001,c+q*.0005,.0024,DARK,seg=8)
    for a in range(4):
        t=a*pi/2+pi/4;o=p.box(0,0,0,.003,.016,.007,DARK,.001);o.data.transform(Matrix.Translation((cos(t)*.0158,.373,.336+sin(t)*.0158))@Matrix.Rotation(-t,4,'Y'))
    p.cyl((0,.384,.336),(0,.3885,.336),.0091,DARK,seg=16)
    # grip frame
    ext(p,[(-.140,.288),(-.068,.288),(-.076,.262),(-.090,.215),(-.103,.152),(-.112,.146),(-.150,.152),(-.156,.160),(-.143,.222),(-.146,.262),(-.158,.278)],.030,RUB,.0085,0,3)
    for s in(-1,1):
        for i in range(8):ext(p,[(-.143+i*.0004-.0,.166+i*.011),(-.104+i*.0032,.172+i*.011),(-.104+i*.0032,.176+i*.011),(-.143+i*.0004,.170+i*.011)],.0325,DARK,.0006)
    p.box(0,-.130,.149,.026,.05,.010,BODY,.003,.12)
    p.tube([(0,-.078,.262),(0,-.074,.243),(0,-.060,.234),(0,-.03,.232),(0,-.006,.236),(0,.006,.250),(0,.010,.290)],.0036,BODY,8)
    p.tube([(0,-.050,.288),(0,-.044,.272),(0,-.046,.256),(0,-.040,.243)],(.0045,.0042,.0036,.003),TEAM,8)
    # fore grip
    p.lathe([(.013,.300),(.0165,.292),(.0165,.284),(.0145,.278),(.0162,.268),(.0142,.257),(.0162,.246),(.0142,.235),(.0162,.224),(.0142,.213),(.0162,.202),(.0148,.190),(.0175,.182),(.0175,.170),(.013,.166)],RUB,18,Matrix.Translation((0,.042,0)))
    p.lathe([(.0178,.176),(.0178,.180),(.015,.181)],TEAM,18,Matrix.Translation((0,.042,0)))
    # air tank stock
    turn(p,[(.011,-.196),(.0165,-.194),(.0165,-.176),(.013,-.172)],STEEL,0,.324,20);p.cyl((.012,-.186,.324),(.022,-.186,.324),.0085,STEEL,seg=16);p.cyl((.0215,-.186,.324),(.0226,-.186,.324),.007,WHITE,seg=16)
    turn(p,[(.004,-.402),(.022,-.401),(.033,-.392),(.0375,-.374),(.0375,-.25),(.0345,-.228),(.026,-.211),(.0155,-.202),(.0135,-.194)][::-1],CARB,0,.324,28)
    turn(p,[(.0383,-.262),(.0383,-.250),(.037,-.249)][::-1],TEAM,0,.324,28);turn(p,[(.0381,-.366),(.0381,-.362),(.037,-.361)][::-1],WHITE,0,.324,28)
    ext(p,[(-.398,.262),(-.390,.27),(-.390,.366),(-.398,.374),(-.414,.372),(-.422,.35),(-.420,.29),(-.412,.264)],.036,RUB,.007,0,3)
    for i in range(6):p.box(0,-.4195,.285+i*.0135,.03,.006,.005,DARK,.001)
    p.box(0,-.385,.2775,.018,.03,.022,BODY,.004)
    # side loader: slung low on the left so the sight line stays clear
    def shell(sx,sy,sz,e=2.6,cut=None,sg=28,rg=16):
        bm=bmesh.new();R=[]
        pw=lambda v,k:math.copysign(abs(v)**(2/k),v)
        for i in range(rg+1):
            t=-pi/2+pi*i/rg;R.append([bm.verts.new((pw(cos(t),e)*pw(cos(2*pi*k/sg),e)*sx,pw(cos(t),e)*pw(sin(2*pi*k/sg),e)*sy,pw(sin(t),e)*sz)) for k in range(sg)])
        for a,b in zip(R,R[1:]):
            for k in range(sg):bm.faces.new((a[k],a[(k+1)%sg],b[(k+1)%sg],b[k]))
        bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
        if cut:bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=cut[0],plane_no=cut[1],clear_outer=True)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return bm
    C=Matrix.Translation((-.074,.005,.336))@Matrix.Rotation(.08,4,'X')
    p.add(shell(.031,.084,.036,2.7,((0,0,.004),(0,0,1))),BODY,True,0,2,C)            # tub
    p.add(shell(.0322,.0855,.0372,2.7,((0,-.02,0),(0,-1,-.0))),BODY,True,0,2,C)       # nose shroud
    p.add(shell(.0305,.0832,.0365,2.7,((0,0,.004),(0,0,-1))),SMOKE,True,0,2,C)        # smoked lid
    p.add(shell(.0332,.0865,.0125,3.2),TEAM,True,0,2,C@Matrix.Translation((0,0,.0)))
    random.seed(3)
    for i in range(20):
        x,y=((i%4)-1.5)*.0135,-.066+(i//4)*.0135;p.ball(C@Vector((x+random.uniform(-.002,.002),y,.014+random.uniform(-.003,.006))),.0078,BALLM,1)
    p.cyl((-.050,.018,.330),(-.020,.018,.330),.0135,BODY,seg=16,bev=.0015);p.cyl((-.036,.018,.330),(-.030,.018,.330),.0162,TEAM,seg=16,bev=.001)
    # red dot sight: a low clamp and a thin, wide window
    p.box(0,.002,.3885,.026,.056,.010,BODY,.0025);p.cyl((.013,.002,.3885),(.0205,.002,.3885),.0055,STEEL,seg=12)
    for s in(-1,1):ext(p,[(-.018,.390),(-.014,.410),(.016,.410),(.022,.390)],.004,BODY,.001,s*.011)
    Z=.4335
    _,I=frame(p,0,0,Z,.064,.050,.012,.0036,.030,BODY);frame(p,0,.0155,Z,.066,.052,.013,.0026,.003,TEAM);frame(p,0,-.0145,Z,.0652,.0512,.0126,.0026,.003,RUB)
    bm=bmesh.new();bm.faces.new([bm.verts.new((x,.008,z)) for x,z in I]);p.add(bm,LENS)
    p.cyl((.032,.0,Z-.006),(.039,.0,Z-.006),.0075,BODY,seg=16,bev=.001);p.cyl((.0385,.0,Z-.006),(.0396,.0,Z-.006),.005,TEAM,seg=12)
    p.done()
# ------------------------------------------------ arms: the glove from kit.py with a new combat sleeve
A=SRC[SRC.index("def arm(name,side):"):SRC.index("def fans():")]
A=A[:A.index("    # wrist strap and jersey sleeve")].replace('d.ratio=.16','d.ratio=.10')+'''    SL=mat('cloth_sleeve','ffffff',.92);BD=mat('team_band','d2161c',.75);CF=mat('cloth_cuff','15171a',.9)
    e=(.125,-.21,.40) if S>0 else (.15,-.20,.40);w=(.030,-.036,.103)
    c0=Vector(g(*w));c1=Vector(g(*e));q=(c1-c0).to_track_quat('Z','Y');L=(c1-c0).length
    def sleeve(t0,t1,n,rf,m,seg=40,ends=False):
        bm=bmesh.new();uv=bm.loops.layers.uv.new('UVMap');R=[]
        for i in range(n+1):
            t=t0+(t1-t0)*i/n;row=[]
            for k in range(seg):
                a=2*pi*k/seg;r=rf(t,a);row.append(bm.verts.new(c0+q@Vector((cos(a)*r,sin(a)*r*.93,t*L))))
            R.append(row)
        for i,(a,b) in enumerate(zip(R,R[1:])):
            for k in range(seg):
                f=bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k]))
                for l,(uu,vv) in zip(f.loops,((k,i),(k+1,i),(k+1,i+1),(k,i+1))):l[uv].uv=(uu/seg*3,(t0+(t1-t0)*vv/n)*L*10)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);o=p.add(bm,m);o['uv']=1;return o
    base=lambda t:.0325+.034*min(1,max(0,t))**.75
    def fold(t,a):
        # cloth bunches above the cuff and creases on the inside of the elbow
        k=math.exp(-((t-.12)/.08)**2)*.0036+.0008+math.exp(-((t-.74)/.14)**2)*.0030
        v=math.sin(t*44+math.sin(a+.6)*2.6+noise.noise(Vector((t*6,cos(a)*1.5,sin(a)*1.5)))*5.0)
        return base(t)+k*(abs(v)**.7*(1 if v>0 else -.65))+.0035*noise.noise(Vector((t*5+3,cos(a)*1.4,sin(a)*1.4)))
    sleeve(-.02,.055,5,lambda t,a:.0318+.0012*math.cos(a*20)*(0 if t<0 else 1),CF,40)
    sleeve(.05,1,44,lambda t,a:fold(t,a)*(1 if t>.062 else .90),SL,32)
    sleeve(.30,.385,6,lambda t,a:fold(t,a)+(.0030 if .302<t<.383 else .0002),BD,32)
    sleeve(.395,.405,2,lambda t,a:fold(t,a)+.0022,CF,32)
    # cuff strap with a pull tab
    sleeve(.012,.038,3,lambda t,a:.0352,BD if False else AR,30)
    t=q@Vector((.036,0,.026*L/.3));p.box(*(c0+t),.004,.012,.018,TM,.0015)
    p.done()
'''
def low(src,name,ratio):
    o=bpy.data.objects[src];c=o.copy();c.data=o.data.copy();c.name=c.data.name=name;SC.collection.objects.link(c)
    d=c.modifiers.new('d','DECIMATE');d.ratio=ratio;me=bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get()));c.modifiers.clear();c.data=me
def finish(name):
    # cube mapped UVs, one unit = 10 cm, for the fine surface patterns added in js/marker.js
    for o in[o for o in bpy.data.objects if o.type=='MESH']:
        me=o.data;me.set_sharp_from_angle(angle=radians(38))
        if me.uv_layers and any(abs(l.uv.x)+abs(l.uv.y)>1e-6 for l in me.uv_layers[0].data) and 'cloth_sleeve' in ''.join(m.name for m in me.materials):
            keep={i for i,m in enumerate(me.materials) if any(k in m.name for k in('sleeve','band'))}
        else:keep=set()
        uv=me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
        for f in me.polygons:
            if f.material_index in keep:continue
            n=f.normal;ax=max(range(3),key=lambda i:abs(n[i]))
            for l in f.loop_indices:
                c=me.vertices[me.loops[l].vertex_index].co;u,v=((c.y,c.z),(c.x,c.z),(c.x,c.y))[ax];uv.data[l].uv=(u*10,v*10)
        print('TRIS',o.name,sum(len(f.vertices)-2 for f in me.polygons),len(me.materials))
    bpy.ops.export_scene.gltf(filepath=os.path.join(DIR,name),export_format='GLB',export_yup=True,export_apply=False,export_animations=False,export_texcoords=True,export_normals=True)
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
marker();low('marker','marker_lo',.34);finish('marker.glb')
exec(A);arm('hand_right',1);arm('hand_left',-1);finish('hands.glb')
