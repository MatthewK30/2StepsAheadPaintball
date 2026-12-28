# Builds public/models/kit.glb. Run: python kit.py out.glb   (Blender's bpy module)
# Units are metres, Z up here and Y up in the game. Forward (-Z in game) is +Y here.
# Material names pick the surface in js/look.js: kit.<surface>_<note>
import bpy,bmesh,sys,math,random
from math import pi,sin,cos,radians
from mathutils import Vector,Matrix,noise
bpy.ops.wm.read_factory_settings(use_empty=True)
OUT=sys.argv[1];SC=bpy.context.scene;M={}
def lin(h):
    v=[int(h[i:i+2],16)/255 for i in(0,2,4)];return [x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v]+[1]
def mat(n,h,rough=.6,metal=0,emit=0):
    if n in M:return M[n]
    m=bpy.data.materials.new('kit.'+n);m.use_nodes=True;b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED').inputs
    b['Base Color'].default_value=lin(h);b['Roughness'].default_value=rough;b['Metallic'].default_value=metal
    if emit:b['Emission Color'].default_value=lin(h);b['Emission Strength'].default_value=emit
    M[n]=m;return m
class P:
    """one prop: parts are collected into a single mesh with several materials"""
    def __init__(s,name):s.n=name;s.o=[]
    def add(s,bm,m,smooth=True,bev=0,seg=2,mx=None):
        if mx is not None:bm.transform(mx)
        me=bpy.data.meshes.new(s.n);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(s.n,me);SC.collection.objects.link(o);me.materials.append(m)
        if bev:
            d=o.modifiers.new('b','BEVEL');d.width=bev;d.segments=seg;d.limit_method='ANGLE';d.angle_limit=radians(35)
        for p in me.polygons:p.use_smooth=smooth
        s.o.append(o);return o
    def box(s,x,y,z,sx,sy,sz,m,bev=.02,rx=0,ry=0,rz=0,taper=None):
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            if taper and v.co.z>0:v.co.x=v.co.x*taper[0]+(taper[2] if len(taper)>2 else 0);v.co.y*=taper[1]
            v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))
        return s.add(bm,m,True,min(bev,min(sx,sy,sz)*.4),2,Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rx,4,'X'))
    def cyl(s,a,b,r,m,r2=None,seg=20,bev=0):
        a=Vector(a);b=Vector(b);bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=(b-a).length)
        return s.add(bm,m,True,bev,2,Matrix.Translation((a+b)/2)@(b-a).to_track_quat('Z','Y').to_matrix().to_4x4())
    def lathe(s,prof,m,seg=32,mx=None,fn=None):
        bm=bmesh.new();R=[]
        for r,z in prof:R.append([bm.verts.new((max(r,1e-4)*cos(2*pi*i/seg),max(r,1e-4)*sin(2*pi*i/seg),z)) for i in range(seg)])
        for a,b in zip(R,R[1:]):
            for i in range(seg):bm.faces.new((a[i],a[(i+1)%seg],b[(i+1)%seg],b[i]))
        bm.faces.new(R[0][::-1]);bm.faces.new(R[-1])
        if fn:
            for v in bm.verts:v.co=fn(v.co)
        return s.add(bm,m,True,0,2,mx)
    def ball(s,c,r,m,sub=3,sc=(1,1,1),fn=None):
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1)
        for v in bm.verts:
            v.co=Vector((v.co.x*r*sc[0],v.co.y*r*sc[1],v.co.z*r*sc[2]));
            if fn:v.co=fn(v.co)
        return s.add(bm,m,True,0,2,Matrix.Translation(c))
    def tube(s,pts,r,m,seg=8,closed=False):
        bm=bmesh.new();pts=[Vector(p) for p in pts];n=len(pts);R=[]
        for i,p in enumerate(pts):
            t=(pts[(i+1)%n]-pts[i-1]) if closed or 0<i<n-1 else (pts[1]-pts[0] if i==0 else pts[-1]-pts[-2]);q=t.to_track_quat('Z','Y');rr=r[i] if hasattr(r,'__len__') else r
            R.append([bm.verts.new(p+q@Vector((cos(2*pi*k/seg)*rr,sin(2*pi*k/seg)*rr,0))) for k in range(seg)])
        for i in range(n if closed else n-1):
            for k in range(seg):bm.faces.new((R[i][k],R[i][(k+1)%seg],R[(i+1)%n][(k+1)%seg],R[(i+1)%n][k]))
        if not closed:bm.faces.new(R[0][::-1]);bm.faces.new(R[-1])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return s.add(bm,m)
    def cards(s,cards,m,centre=None):
        """alpha cards: (position, right, up, w, h). Normals point out of the crown so it shades as one mass."""
        me=bpy.data.meshes.new(s.n);v=[];f=[];uv=[];no=[]
        for p,r,u,w,h,*bend in cards:
            p,r,u=Vector(p),Vector(r).normalized(),Vector(u).normalized();b=len(v);rows=3 if bend else 1;d=bend[0] if bend else Vector()
            for j in range(rows+1):
                t=j/rows;c=p+u*h*t+Vector(d)*t*t
                for q in(-.5,.5):
                    v.append(c+r*w*q);uv.append((q+.5,t));k=(v[-1]-Vector(centre)) if centre is not None else Vector((0,0,1));k=k.normalized();k.z+=.35;no.append(k.normalized())
            for j in range(rows):f.append((b+j*2,b+j*2+1,b+j*2+3,b+j*2+2))
        me.from_pydata(v,[],f);l=me.uv_layers.new(name='UVMap')
        for lp in me.loops:l.data[lp.index].uv=uv[lp.vertex_index]
        me.materials.append(m)
        for p in me.polygons:p.use_smooth=True
        me.normals_split_custom_set_from_vertices(no);o=bpy.data.objects.new(s.n,me);SC.collection.objects.link(o);s.o.append(o);return o
    def done(s):
        dg=bpy.context.evaluated_depsgraph_get()
        for o in s.o:
            if o.modifiers:
                me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=me
                # weighted normals: flat faces stay flat, bevels carry the shading
                fn=[Vector() for _ in me.vertices]
                for p in me.polygons:
                    for i in p.vertices:fn[i]+=p.normal*p.area
                me.normals_split_custom_set_from_vertices([n.normalized() if n.length>0 else Vector((0,0,1)) for n in fn])
        for o in bpy.context.selected_objects:o.select_set(False)
        for o in s.o:o.select_set(True)
        bpy.context.view_layer.objects.active=s.o[0]
        if len(s.o)>1:bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active;o.name=s.n;print(s.n,sum(len(p.vertices)-2 for p in o.data.polygons));return o
GREY=mat('metal_grey','8a9095',.5,.6);DK=mat('metal_dark','2a2d31',.5,.6);RUB=mat('rubber_black','17181a',.9);VT=mat('vinyl_team','d2161c',.35);SEAM=mat('vinyl_seam','14161a',.5)
RUST=mat('rust_body','8f9a96');RUSTD=mat('rust_dark','6d5a4c');GLASS=mat('smoked','141a1e',.12);LENS=mat('lens','b9b4a2',.2);WOOD=mat('planks_crate','9a6f45');WOODD=mat('planks_dark','6b4a2e');BARK=mat('bark_brown','5f4a38');BARKP=mat('bark_palm','8a7358')
LEAF=mat('leaves_green','ffffff');NEED=mat('needles_green','ffffff');PALM=mat('palm_green','ffffff')
# ------------------------------------------------ inflatable bunkers (unit size, scaled in game)
def bunkers():
    # upright: height 1, bottom radius .54, top .5. Puffy panels with stitched seams.
    p=P('bunker_upright');N=48
    def puff(v):
        a=math.atan2(v.y,v.x);r=math.hypot(v.x,v.y);k=1-.022*abs(cos(a*4))**14 if r>.2 else 1;return Vector((v.x*k,v.y*k,v.z))
    p.lathe([(.44,0),(.52,.006),(.545,.022),(.545,.05),(.538,.2),(.53,.33),(.521,.338),(.53,.346),(.524,.5),(.516,.66),(.507,.668),(.514,.676),(.508,.85),(.5,.93),(.478,.972),(.43,1.0),(.33,1.02),(.18,1.032),(.02,1.035)],VT,N,None,puff)
    for z,r in((.338,.527),(.668,.512),(.95,.494),(.02,.55)):p.tube([(cos(t*2*pi/40)*r,sin(t*2*pi/40)*r,z) for t in range(40)],.0065,SEAM,6,True)
    p.lathe([(.07,0),(.075,.012),(.05,.016)],SEAM,16,Matrix.Translation((.0,.0,1.03)))
    p.done()
    # snake: length 1 along X, radius .5 (scaled by height). Ends are domes.
    p=P('bunker_snake')
    def ribs(v):
        t=v.z;k=1-.03*abs(sin(t*pi*4))**.35*0+0;return v
    prof=[];n=33
    for i in range(n):
        t=i/(n-1);seg=abs(((t*4)%1)-.5)*2;prof.append((.5-.03*seg**10,-.5+t))
    p.lathe(prof,VT,32,Matrix.Rotation(pi/2,4,'Y'))
    for i in range(1,4):
        x=-.5+i/4;p.tube([(x,cos(t*2*pi/32)*.485,sin(t*2*pi/32)*.485) for t in range(32)],.007,SEAM,6,True)
    p.done()
    p=P('bunker_snakecap');p.lathe([(cos(a)*.5,sin(a)*.5) for a in [i*pi/2/8 for i in range(9)]],VT,32,Matrix.Rotation(pi/2,4,'Y'));p.lathe([(.06,.495),(.065,.51),(.04,.515)],SEAM,14,Matrix.Rotation(pi/2,4,'Y'));p.done()
    # temple: square base side 1.414 (half diagonal 1), height 1, puffed faces and round edges
    p=P('bunker_temple');bm=bmesh.new();n=12;h=.7071
    for f in range(4):
        rot=Matrix.Rotation(f*pi/2,4,'Z');g=[]
        for j in range(n+1):
            t=j/n;row=[]
            for i in range(n+1):
                u=i/n*2-1;w=h*(1-t)*.965+.03;b=.05*(1-abs(u)**2.6)*sin(pi*min(1,t*.95+.03))-.035*abs(u)**8*(1-t);row.append(bm.verts.new(rot@Vector((u*w,-(w+b),t*.985-.5+.004*(1-u*u)))))
            g.append(row)
        for j in range(n):
            for i in range(n):bm.faces.new((g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i]))
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.002);p.add(bm,VT)
    p.ball((0,0,.478),.036,SEAM,2)
    for k in range(4):
        a=k*pi/2+pi/4;p.tube([(cos(a)*(h*(1-t)*.965*1.0+.028)*1.38,sin(a)*(h*(1-t)*.965+.028)*1.38,t*.985-.5) for t in [i/8 for i in range(9)]],.009,SEAM,6)
    p.done()
# ------------------------------------------------ vehicles: 1 unit long (X) and 1 wide (Y), real heights
def car(name,kind):
    p=P(name);L=4.7;W=1.85;body=RUST
    # side profile extruded across the width, with a tumblehome cabin
    if kind=='sedan':low=[(-2.3,.42),(-2.32,.78),(-2.15,.98),(-1.35,1.06),(1.0,1.05),(2.05,.9),(2.3,.72),(2.3,.42)];cab=[(-1.5,1.03),(-1.0,1.55),(.25,1.58),(.95,1.04)]
    elif kind=='truck':low=[(-2.4,.55),(-2.42,1.15),(-.75,1.2),(1.0,1.22),(2.15,1.12),(2.38,.95),(2.38,.55)];cab=[(-.75,1.18),(-.62,1.92),(.55,1.94),(1.05,1.2)]
    else:low=[(-2.35,.45),(-2.38,1.1),(-2.3,1.22),(1.3,1.22),(2.2,1.02),(2.35,.8),(2.35,.45)];cab=[(-2.3,1.2),(-2.15,2.0),(.95,2.02),(1.75,1.18)]
    def prism(pts,w0,w1,m,bev,z0,z1,drop=0):
        bm=bmesh.new();s=[]
        for sd in(-1,1):
            s.append([bm.verts.new((x,sd*(w0+(w1-w0)*max(0,min(1,(z-z0)/(z1-z0)))),z-drop)) for x,z in pts])
        n=len(pts);bm.faces.new(s[0]);bm.faces.new(s[1][::-1])
        for i in range(n):bm.faces.new((s[0][i],s[1][i],s[1][(i+1)%n],s[0][(i+1)%n]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return p.add(bm,m,True,bev,3)
    prism(low,W*.5,W*.48,body,.07,.4,1.2);zt=max(z for _,z in cab);zb=min(z for _,z in cab)
    prism(cab,W*.46,W*.37,body,.06,zb,zt)
    # windows: slightly proud dark glass, one cracked out (dark)
    cx=[c[0] for c in cab]
    side=[(cab[0][0]+.28,zb+.09),(cab[1][0]+.12,zt-.12),(cab[2][0]-.08,zt-.12),(cab[3][0]-.28,zb+.09)]
    prism(side,W*.468,W*.39,GLASS,.02,zb,zt)
    for a,b in((cab[3],cab[2]),(cab[0],cab[1])):
        A=Vector((a[0],0,a[1]));B=Vector((b[0],0,b[1]));c=(A+B)/2;d=B-A;nrm=Vector((d.z,0,-d.x)).normalized();nrm=nrm if (nrm.x>0)==(a is cab[3]) else -nrm;c+=nrm*.012
        p.box(c.x,0,c.z,d.length*.74,W*.7,.03,GLASS,.01,0,-math.atan2(d.z,d.x))
    prism([(x+(.0),z) for x,z in [(cab[1][0]+.45*(cab[2][0]-cab[1][0])-.04,zb+.05),(cab[1][0]+.45*(cab[2][0]-cab[1][0])-.04,zt-.06),(cab[1][0]+.45*(cab[2][0]-cab[1][0])+.05,zt-.06),(cab[1][0]+.45*(cab[2][0]-cab[1][0])+.05,zb+.05)]],W*.473,W*.4,body,.01,zb,zt)
    if kind=='truck':
        p.box(-1.57,0,1.21,1.5,W*.8,.08,DK,.01)
        for sy in(-1,1):p.box(-1.57,sy*W*.45,1.27,1.62,.09,.16,body,.03)
        p.box(-2.38,0,1.22,.09,W*.88,.2,body,.03)
    R=.4 if kind!='truck' else .46
    for sx in(-1.45,1.5):
        for sy in(-1,1):
            y=sy*W*.455;p.lathe([(R*.55,-.11),(R*.9,-.115),(R,-.08),(R,.08),(R*.9,.115),(R*.55,.11)],RUB,28,Matrix.Translation((sx,y,R))@Matrix.Rotation(pi/2,4,'X'))
            p.lathe([(.02,.0),(R*.3,.0),(R*.5,-.03),(R*.6,.02),(R*.6,.03)],GREY,18,Matrix.Translation((sx,y+sy*.1,R))@Matrix.Rotation(-sy*pi/2,4,'X'))
            p.tube([(sx+cos(a)*(R+.07),sy*W*.497,R+sin(a)*(R+.07)) for a in [i*pi/12 for i in range(-1,14)]],.035,RUSTD,6)
            p.cyl((sx,sy*W*.47,R+.02),(sx,sy*W*.492,R+.02),R+.05,SEAM,seg=24)
    e=low[-2][0]
    p.box(e-.01,0,.56,.14,W*.98,.16,DK,.04);p.box(low[0][0]+.0,0,.56,.14,W*.98,.16,DK,.04)
    p.box(e-.02,0,low[-2][1]+.0,.06,W*.5,.14,DK,.02)
    for sy in(-1,1):
        p.lathe([(.02,.05),(.08,.04),(.1,.0),(.1,-.05)],LENS,16,Matrix.Translation((e-.0,sy*W*.37,low[-2][1]+.02))@Matrix.Rotation(pi/2,4,'Y'))
        p.box(low[1][0]+.0,sy*W*.4,low[1][1]-.08,.05,.2,.14,mat('lens_red','5e1614',.3),.01);p.box(.3 if kind!='van' else 1.0,sy*W*.51,low[3][1]-.16,.16,.03,.035,GREY,.01)
        p.box(cab[3][0]-.2,sy*W*.53,zb+.12,.12,.2,.13,body,.03)
    p.box(0,0,.42,L*.86,W*.8,.16,SEAM,.02)
    o=p.done();o.data.transform(Matrix.Diagonal((1/L,1/W,1,1)))
# ------------------------------------------------ small props
def props():
    p=P('barrel');pr=[(.36,0),(.44,0),(.45,.02),(.44,.05)]
    for c in(.38,.74):pr+=[(.44,c-.05),(.455,c-.02),(.455,c+.02),(.44,c+.05)]
    pr+=[(.44,1.07),(.45,1.1),(.44,1.12),(.415,1.12),(.41,1.09),(.1,1.085),(.01,1.085)];p.lathe(pr,mat('rust_barrel','8a6a55'),32);p.cyl((.24,.1,1.08),(.24,.1,1.115),.045,DK);p.cyl((-.2,-.15,1.08),(-.2,-.15,1.105),.028,DK);p.done()
    p=P('crate');  # unit cube, base at 0
    for k in range(5):
        for f in range(4):
            mx=Matrix.Rotation(f*pi/2,4,'Z');bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bm.transform(Matrix.Translation((0,-.46,.1+k*.2))@Matrix.Diagonal((.96,.05,.188,1)));p.add(bm,WOOD,True,.008,1,mx)
        p.box(-.4+k*.2,0,.965,.188,.96,.05,WOOD,.008)
    for sx in(-1,1):
        for sy in(-1,1):p.box(sx*.465,sy*.465,.5,.09,.09,1,WOODD,.01)
    for f in range(4):
        mx=Matrix.Rotation(f*pi/2,4,'Z')
        for z in(.05,.95):bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bm.transform(Matrix.Translation((0,-.485,z))@Matrix.Diagonal((.86,.035,.1,1)));p.add(bm,WOODD,True,.008,1,mx)
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bm.transform(Matrix.Translation((0,-.484,.5))@Matrix.Rotation(radians(44),4,'Y')@Matrix.Diagonal((1.14,.03,.1,1)));p.add(bm,WOODD,True,.008,1,mx)
    p.done()
    # rooftop air unit, 2.5 x 2.0 x 1.8
    p=P('hvac');W=mat('painted_unit','a9b0b6');p.box(0,0,.95,2.44,1.94,1.6,W,.05);p.box(0,0,.1,2.6,2.1,.2,DK,.03)
    for sy in(-1,1):
        p.box(-.55,sy*.965,1.0,1.1,.05,1.15,DK,.01)
        for k in range(9):p.box(-.55,sy*.99,.52+k*.12,1.06,.05,.07,W,.008,sy*.6)
        p.box(.68,sy*.97,.95,.85,.04,1.25,W,.03);p.cyl((.36,sy*.99,.95),(.36,sy*1.03,.95),.04,DK)
    for sx in(-1,1):
        p.box(sx*1.22,0,1.05,.04,1.5,1.0,W,.03)
    for x in(-.6,.6):
        p.lathe([(.5,0),(.52,.08),(.48,.12),(.45,.1),(.45,.0)],DK,32,Matrix.Translation((x,0,1.74)));p.lathe([(.01,.02),(.44,.02)],SEAM,24,Matrix.Translation((x,0,1.74)))
        for k in range(5):
            a=k*2*pi/5;p.box(x+cos(a)*.22,sin(a)*.22,1.8,.4,.17,.015,GREY,.004,.35,0,a)
        for r in(.12,.24,.36):p.tube([(x+cos(t*pi/12)*r,sin(t*pi/12)*r,1.86) for t in range(24)],.007,DK,5,True)
        for k in range(4):a=k*pi/4;p.cyl((x-cos(a)*.47,-sin(a)*.47,1.86),(x+cos(a)*.47,sin(a)*.47,1.86),.007,DK,seg=6)
    p.tube([(1.25,-.7,.3),(1.42,-.72,.3),(1.44,-.72,.4),(1.44,-.72,1.3),(1.4,-.72,1.42),(1.2,-.7,1.42)],.05,GREY,10);p.done()
    p=P('dish');WH=mat('painted_dish','d6d9db')
    D=Matrix.Translation((0,.05,1.55))@Matrix.Rotation(radians(-58),4,'X')
    p.lathe([(.01,.0),(.25,.02),(.5,.075),(.75,.165),(.95,.27),(1.02,.31),(1.03,.33),(1.0,.335),(.93,.295),(.73,.19),(.5,.1),(.25,.045),(.01,.025)],WH,40,D)
    f=D@Vector((0,0,.95))
    for a in(.5,2.6,4.7):p.cyl(D@Vector((cos(a)*.95,sin(a)*.95,.3)),f,.018,GREY,seg=8)
    p.cyl(D@Vector((0,0,.86)),D@Vector((0,0,1.08)),.08,DK,bev=.01);p.cyl((0,-.1,.2),(0,-.1,1.5),.08,GREY);p.box(0,-.12,1.45,.3,.24,.3,DK,.03);p.box(0,0,.62,1.8,.34,1.0,mat('painted_unit','a9b0b6'),.04);p.box(0,0,.1,2.0,.62,.2,DK,.03);p.done()
    p=P('generator');Y=mat('painted_yellow','d39a1c');p.box(0,0,.86,1.94,2.94,1.24,Y,.06);p.box(0,0,.14,2.1,3.1,.26,DK,.04);p.box(0,0,1.5,2.04,3.04,.07,Y,.03)
    for sx in(-1,1):
        for y in(-.85,.15):
            p.box(sx*.965,y,.92,.05,.85,.95,Y,.02)
            for k in range(7):p.box(sx*.992,y,.62+k*.1,.03,.7,.05,DK,.006,0,sx*.5)
        p.box(sx*.98,1.05,.92,.04,.7,.95,Y,.02);p.box(sx*1.0,.86,.92,.04,.05,.18,DK,.008)
    p.box(0,-1.475,1.0,1.4,.05,.7,DK,.02);p.box(0,1.475,.95,1.6,.05,.9,DK,.01)
    for k in range(8):p.box(0,1.5,.56+k*.11,1.56,.04,.06,Y,.006,.6)
    for i in range(3):p.lathe([(.01,.02),(.08,.02),(.1,.0)],LENS,16,Matrix.Translation((-.4+i*.3,-1.5,1.12))@Matrix.Rotation(pi/2,4,'X'))
    p.box(.45,-1.505,.88,.16,.03,.16,mat('painted_red','b3201c'),.03);p.tube([(-.55,.9,1.5),(-.55,.9,1.95),(-.55,.98,2.08),(-.55,1.2,2.12)],.075,RUSTD,12);p.done()
    p=P('pod');T=mat('smoked_pod','2b3238',.2);p.lathe([(.02,-.13),(.03,-.128),(.034,-.115),(.034,.1),(.036,.102),(.036,.112)],T,24);p.done()
    p=P('podlid');p.lathe([(.037,0),(.038,.003),(.038,.016),(.034,.022),(.01,.023)],mat('team_lid','d2161c',.5),24);p.box(0,-.042,.008,.02,.02,.01,RUB,.003);p.done()
    p=P('lamp_flood');p.box(0,0,0,1.1,.16,.55,DK,.03)
    for i in(-1,0,1):p.box(i*.34,-.085,0,.3,.03,.42,mat('glow_flood','fff0cf',.3,0,4),.02)
    p.done()
# ------------------------------------------------ plants
def rough(k,a):
    return lambda v:v*(1+a*noise.noise(v*k))
def trees():
    for vi in range(2):
        random.seed(10+vi);p=P(f'tree_leafy{vi+1}');H=2.9
        p.tube([(0,0,-.2),(.02,.0,.5),(.06,-.03,1.4),(.02,.05,2.4),(.05,.0,3.6),(0,.0,4.6)],[.34,.23,.19,.16,.1,.04],BARK,9);C=Vector((0,0,4.9));cs=[]
        for k in range(5):
            a=k*2*pi/5+random.random()*.6;z=2.0+k*.35;e=Vector((cos(a)*1.6,sin(a)*1.6,z+1.4));p.tube([(0,0,z),(cos(a)*.7,sin(a)*.7,z+.75),e],[.09,.06,.02],BARK,6)
        for k in range(46):
            u=random.random()*2-1;a=k*2.399;q=math.sqrt(1-u*u);d=Vector((cos(a)*q,sin(a)*q,u));R=2.15*(.72+.28*random.random());c=C+Vector((d.x*R,d.y*R,d.z*R*.86));n=(d+Vector([random.uniform(-.55,.55) for _ in range(3)])).normalized();r=n.cross(Vector((0,0,1)));r=r.normalized() if r.length>.1 else Vector((1,0,0));up=r.cross(n);s=random.uniform(1.7,2.3);cs.append((c-up*s/2,r,up,s,s))
        p.cards(cs,LEAF,C-Vector((0,0,.5)));p.done()
        random.seed(20+vi);p=P(f'tree_pine{vi+1}');p.tube([(0,0,-.2),(0,0,.6),(0,0,4),(0,0,8.2)],[.3,.2,.12,.02],BARK,8);cs=[]
        z=1.2
        while z<8.1:
            t=(z-1.2)/7;L=(1-t)**.85*2.5+.35;n=max(4,int(8-t*4));o=random.random()*6.28
            for k in range(n):
                a=o+k*2*pi/n+random.uniform(-.15,.15);d=Vector((cos(a),sin(a),.22-.1*(1-t)));r=Vector((-sin(a),cos(a),0));l=L*random.uniform(.85,1.12);cs.append((Vector((0,0,z)),r,d,l*.92,l,Vector((0,0,-l*.34))))
            z+=.46-.12*t
        cs.append((Vector((0,0,7.6)),(1,0,0),(0,0,1),.8,1.2));cs.append((Vector((0,0,7.6)),(0,1,0),(0,0,1),.8,1.2));p.cards(cs,NEED,(0,0,2.5));p.done()
        random.seed(30+vi);p=P(f'tree_palm{vi+1}');b=.8+.5*vi;path=[(b*(t**2),0,t*6) for t in [i/12 for i in range(13)]];p.tube(path,[(.24-.1*t/12)*(1.0 if t%2 else 1.07) for t in range(13)],BARKP,10);top=Vector(path[-1]);cs=[]
        for k in range(17):
            a=k*2.399;el=random.choice([.15,.45,.8]) +random.uniform(-.1,.1);d=Vector((cos(a)*cos(el),sin(a)*cos(el),sin(el)));l=random.uniform(2.5,3.1);cs.append((top,Vector((-sin(a),cos(a),0)),d,.95,l,Vector((0,0,-l*random.uniform(.55,.8)))))
        p.cards(cs,PALM,top-Vector((0,0,1.5)));p.ball(top-Vector((0,0,.05)),.17,BARKP,2)
        for k in range(4):p.ball(top+Vector((cos(k*1.57)*.17,sin(k*1.57)*.17,-.2)),.11,WOODD,2)
        p.done()
    random.seed(3);p=P('bush');cs=[]
    for k in range(16):
        a=k*2.399;u=random.random();q=math.sqrt(1-u*u);n=Vector((cos(a)*q,sin(a)*q,u*.8+.2)).normalized();r=n.cross(Vector((0,0,1)));r=r.normalized() if r.length>.1 else Vector((1,0,0));up=r.cross(n);c=Vector((cos(a)*q*.42,sin(a)*q*.42,.32+u*.35));cs.append((c-up*.42,r,up,.84,.84))
    p.cards(cs,LEAF,(0,0,0));p.done()
    for vi in range(2):
        random.seed(40+vi);off=Vector((vi*7.3,2,1));p=P(f'rock{vi+1}');p.ball((0,0,.25),1,mat('rock_grey','8d857b'),3,(1,.8,.7),lambda v:v*(1+.55*noise.noise(v*1.1+off)+.16*noise.noise(v*3.4+off)));p.done()
    p=P('cactus');G=mat('cloth_cactus','5d7f45')
    def rib(pts,r):p.tube(pts,r,G,12)
    rib([(0,0,-.1),(0,0,1),(0,0,2.4),(0,0,2.85),(0,0,3)],[.24,.26,.25,.17,.03]);rib([(0,0,1.1),(.5,0,1.15),(.72,0,1.4),(.74,0,2.0),(.74,0,2.2)],[.13,.15,.16,.13,.03]);rib([(0,0,1.5),(-.42,.05,1.55),(-.6,.06,1.8),(-.6,.06,2.4),(-.6,.06,2.55)],[.12,.14,.14,.11,.03]);p.done()
# ------------------------------------------------ first person arms: a gloved fist round a grip (grip axis = Z here, Y in game)
def arm(name,side):
    """side=+1 right hand (trigger finger out), -1 left hand. Origin = middle of the grip."""
    p=P(name);S=side;bm=bmesh.new()
    def cap(a,b,r0,r1,n=6):
        a=Vector(a);b=Vector(b)
        for i in range(n+1):
            t=i/n;m=Matrix.Translation(a.lerp(b,t));bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r0+(r1-r0)*t,matrix=m)
    # game (x,y,z) -> blender (x,-z,y)
    g=lambda x,y,z:(S*x,-z,y)
    R=.0275
    for fi,(y,r) in enumerate(((.027,.0108),(.005,.0112),(-.017,.0108),(-.037,.0096))):
        pts=[]
        if fi==0 and S>0:pts=[(.036,y+.004,.026),(.036,y+.006,-.004),(.03,y+.004,-.032),(.017,y+.002,-.05)]
        else:
            for k in range(8):
                th=radians(-32+k*33);rr=R+(.006 if k<2 else 0);pts.append((cos(th)*rr,y-.0015*k,-sin(th)*rr))
        for a,b in zip(pts,pts[1:]):cap(g(*a),g(*b),r,r*.985,4)
    # palm, heel, thumb
    for (x,y,z,r) in((.026,.018,.03,.019),(.028,-.004,.032,.02),(.026,-.026,.03,.018),(.016,.014,.042,.02),(.014,-.012,.044,.021),(.012,-.034,.04,.017),(.004,.004,.047,.018)):bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r,matrix=Matrix.Translation(g(x,y,z)))
    for a,b,r0,r1 in(((.004,.012,.048),(-.02,.032,.034),.0165,.0135),((-.02,.032,.034),(-.03,.036,.008),.0135,.0125),((-.03,.036,.008),(-.028,.032,-.014),.0125,.0105)):cap(g(*a),g(*b),r0,r1)
    cap(g(.016,-.012,.05),g(.026,-.028,.088),.026,.0255);cap(g(.026,-.028,.088),g(.036,-.045,.125),.0255,.028)
    me=bpy.data.meshes.new('h');bm.to_mesh(me);bm.free();o=bpy.data.objects.new('h',me);SC.collection.objects.link(o);me.materials.append(mat('cloth_glove','1d2024',.8))
    a=o.modifiers.new('r','REMESH');a.mode='VOXEL';a.voxel_size=.0024;s=o.modifiers.new('s','SMOOTH');s.factor=.5;s.iterations=5;d=o.modifiers.new('d','DECIMATE');d.ratio=.16
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));o.modifiers.clear();o.data=me
    for f in me.polygons:f.use_smooth=True
    p.o.append(o)
    # armour on the back of the hand and knuckles
    AR=mat('rubber_guard','30353b',.7);TM=mat('team_trim','d2161c',.6)
    for y in((.005,-.017,-.037) if S>0 else (.027,.005,-.017,-.037)):
        p.ball(g(.0385,y,-.006),.0105,AR,2,(.62,1.35,.8))
        p.ball(g(.017,y-.004,-.0375),.0095,AR,2,(1.35,.6,.78))
    p.ball(g(.0455,-.004,.03),.022,AR,2,(.36,1.0,1.25));p.ball(g(.0515,-.004,.031),.013,TM,2,(.3,.9,.8))
    # wrist strap and jersey sleeve
    def ring(c0,c1,rad,m,seg=20,flat=.86):
        c0=Vector(g(*c0));c1=Vector(g(*c1));q=(c1-c0).to_track_quat('Z','Y');L=(c1-c0).length;bm=bmesh.new();N=len(rad);R=[]
        for i,(t,r) in enumerate(rad):R.append([bm.verts.new(c0+q@Vector((cos(2*pi*k/seg)*r,sin(2*pi*k/seg)*r*flat,t*L))) for k in range(seg)])
        for a,b in zip(R,R[1:]):
            for k in range(seg):bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);p.add(bm,m)
    ring((.026,-.028,.088),(.031,-.037,.107),[(0,.0262),(.05,.0305),(.95,.0315),(1,.027)],AR)
    e=(.125,-.21,.40) if S>0 else (.15,-.20,.40)
    w=(.033,-.041,.115);rad=[(0,.026),(.0,.0335),(.012,.0365),(.05,.036)]
    for i in range(1,24):
        t=.05+i/24*.95;rad.append((t,.036+.026*t**.8+.0028*sin(i*2.3)*(1-t*.4)))
    ring(w,e,rad,mat('team_sleeve','d2161c',.9),28,.95)
    ring(tuple(w[i]+(e[i]-w[i])*.2 for i in range(3)),tuple(w[i]+(e[i]-w[i])*.25 for i in range(3)),[(0,.047),(.02,.0488),(1,.0498),(1.02,.047)],mat('cloth_white','d8dadb',.9),28,.95)
    p.done()
def fans():
    # seated spectators, one mesh each; the shirt takes the tint
    SK=['c68e6a','8a5a3c','e0b08c'];HR=['2a1f18','14110f','6b4a2c']
    for i in range(3):
        p=P('fan%d'%(i+1));SH=mat('cloth_shirt','ffffff',.9);JN=mat('cloth_jeans','2b3444',.9);S_=mat('cloth_skin%d'%i,SK[i],.7);H=mat('cloth_hair%d'%i,HR[i],.9);lean=(.05,-.02,.09)[i]
        p.ball((0,0,.12),.17,JN,2,(1.05,.85,.62))
        p.ball((0,lean*.5,.36),.2,SH,2,(.95,.62,1.35));p.ball((0,lean*.8,.53),.2,SH,2,(1.08,.55,.55))
        for s in(-1,1):
            p.tube([(s*.09,.02,.11),(s*.12,.44,.13)],(.08,.062),JN,7);p.tube([(s*.12,.43,.14),(s*.12,.45,-.28)],(.064,.046),JN,7);p.box(s*.12,.51,-.3,.09,.24,.08,H,.02)
            sh=(s*.21,lean*.8,.55)
            if i==1 and s==1:el=(s*.3,.12,.74);ha=(s*.24,.16,.98)
            else:el=(s*.27,.12,.3);ha=(s*.12,.32,.22)
            p.tube([sh,el],(.062,.05),SH,7);p.tube([el,ha],(.044,.034),S_,7);p.ball(ha,.045,S_,1)
        p.tube([(0,lean,.6),(0,lean,.7)],.05,S_,7);p.ball((0,lean+.015,.79),.105,S_,2,(.88,1,1.12));p.ball((0,lean-.012,.825),.112,H,2,(.94,1,.95))
        if i!=1:p.box(0,lean+.13,.845,.15,.13,.016,SH,.005);p.ball((0,lean,.85),.115,SH,2,(.96,1,.72))
        p.done()
bunkers();fans()
for n,k in(('car_sedan','sedan'),('car_truck','truck'),('car_van','van')):car(n,k)
props();trees();arm('arm_right',1);arm('arm_left',-1)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_yup=True,export_apply=False,export_animations=False,export_texcoords=True,export_normals=True)
