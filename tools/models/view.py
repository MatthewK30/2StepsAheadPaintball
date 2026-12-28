import bpy,sys,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[1]);want=sys.argv[3].split(',');SC=bpy.context.scene
T='public/textures/'
for m in bpy.data.materials:
    for k in('leaves','needles','palm'):
        if m.name.startswith('kit.'+k):
            nt=m.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED');i=nt.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(T+k+'.webp');nt.links.new(i.outputs[0],b.inputs['Base Color']);nt.links.new(i.outputs[1],b.inputs['Alpha'])
x=0
for o in list(bpy.data.objects):
    if o.type!='MESH' or o.name not in want:o.hide_render=True
cols=int(sys.argv[4])
for i,n in enumerate(want):
    o=bpy.data.objects[n];d=o.dimensions;s=1/max(d) if n[:3]!='car' else 1/max(d)
    if n[:3]=='car':o.scale=(1/4.7*4.7,1.85/4.7,1/4.7)
    else:o.scale=(s,)*3
    c=sum((Vector(b) for b in o.bound_box),Vector())/8;o.rotation_mode='XYZ';o.rotation_euler[2]=math.radians(float(sys.argv[5]));bpy.context.view_layer.update();w=o.matrix_world@c;o.location+=Vector(((i%cols)*1.15,0,-(i//cols)*1.1))-w
n=len(want);r=(n-1)//cols+1
cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=max(cols*1.15,r*1.1);co=bpy.data.objects.new('c',cam);SC.collection.objects.link(co);SC.camera=co;co.location=((cols-1)*.575,-8,-(r-1)*.55+2.2);co.rotation_euler=(math.radians(75),0,0)
w=bpy.data.worlds.new('w');SC.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.6,.75,1)
l=bpy.data.lights.new('l','SUN');l.energy=3.5;l.angle=.1;lo=bpy.data.objects.new('l',l);lo.rotation_euler=(.7,.5,0);SC.collection.objects.link(lo)
SC.render.engine='CYCLES';SC.cycles.samples=16;SC.cycles.use_denoising=False;SC.render.resolution_x=1300;SC.render.resolution_y=int(1300*r*1.1/(cols*1.15));SC.view_settings.view_transform='Standard';SC.render.filepath=sys.argv[2];bpy.ops.render.render(write_still=True)
