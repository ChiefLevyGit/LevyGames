"""The six pieces of "Kingdom of Magic" as light 3D models: classic chess shapes, one big sign each, no faces.
blender -b --factory-startup --python set3d.py -- OUT_DIR
Material names are roles (body, trim, dark, accent, ink, shine); the page colours them per side. Front = -Y."""
import bpy, math, sys
from mathutils import Vector
OUT=sys.argv[sys.argv.index('--')+1]; rad=math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def M(n,rough,metal=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(1,1,1,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; return m
BODY,TRIM,DARK,ACC,INK,SHINE=M('body',.42),M('trim',.28,.65),M('dark',.4,.3),M('accent',.3),M('ink',.25),M('shine',.2)
P=None
def fin(o,m,smooth=True):
    o.data.materials.clear(); o.data.materials.append(m); o.parent=P
    for p in o.data.polygons: p.use_smooth=smooth
    return o
def mesh(V,F,m,smooth=True):
    me=bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in V],[],F); o=bpy.data.objects.new('m',me); sc.collection.objects.link(o); return fin(o,m,smooth)
def curve(pts,n=4):
    Q=[pts[0]]+pts+[pts[-1]]; out=[]
    for i in range(1,len(Q)-2):
        for k in range(n):
            t=k/n; out.append(tuple(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3) for a,b,c,d in zip(Q[i-1],Q[i],Q[i+1],Q[i+2])))
    return out+[pts[-1]]
def lathe(prof,m,seg=32,bev=.04):
    n=len(prof); V=[(math.cos(k*math.tau/seg)*r,math.sin(k*math.tau/seg)*r,z) for r,z in prof for k in range(seg)]
    F=[(i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k) for i in range(n-1) for k in range(seg)]+[tuple(reversed(range(seg))),tuple(range((n-1)*seg,n*seg))]
    o=mesh(V,F,m); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=rad(28); return o
def torus(z,R,r,m,loc=(0,0),rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,location=(*loc,z),rotation=rot,major_segments=32,minor_segments=8); return fin(bpy.context.object,m)
def ball(loc,r,m,s=(1,1,1),seg=20,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=max(6,seg//2),radius=r,location=loc,rotation=rot); o=bpy.context.object; o.scale=s; return fin(o,m)
def slab(loc,size,m,rot=(0,0,0),bev=.04):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2; return fin(o,m)
def crown(r0,r1,z0,low,high,n,m,t=.09):
    """a flared ring whose top edge goes up and down n times"""
    seg=n*4; V=[];F=[]
    for k in range(seg):
        a=k*math.tau/seg-math.pi/2; up=[1,.45,0,.45][k%4]; z=low+(high-low)*up; r=r0+(r1-r0)*(z-z0)/(high-z0)
        V+=[(math.cos(a)*r0,math.sin(a)*r0,z0),(math.cos(a)*r,math.sin(a)*r,z)]
    F=[(2*k,2*((k+1)%seg),2*((k+1)%seg)+1,2*k+1) for k in range(seg)]
    o=mesh(V,F,m); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=t; s.offset=0; return o
def start(name):
    global P; P=None; e=bpy.data.objects.new(name,None); sc.collection.objects.link(e); P=e
def foot(R):
    lathe([(R,0),(R,.16),(R*.9,.24)],DARK); torus(.25,R*.9,.055,TRIM); lathe([(R*.88,.22),(R*.86,.34),(R*.7,.46)],BODY)

start('p'); foot(.68)
lathe(curve([(.5,.42),(.36,.62),(.25,.88),(.24,1.02)]),BODY); lathe([(.24,.98),(.4,1.03),(.4,1.1),(.24,1.15)],TRIM,bev=.03); ball((0,0,1.42),.37,BODY,seg=24)

start('r'); foot(.84)
lathe(curve([(.64,.42),(.54,.7),(.52,1.1),(.56,1.35)]),BODY); torus(.5,.62,.055,TRIM); lathe([(.56,1.33),(.72,1.44),(.72,1.66),(.5,1.66)],BODY); torus(1.45,.71,.05,TRIM)
lathe([(.5,1.6),(.5,1.69)],DARK)
for k in range(6):
    a=rad(60*k-90); slab((math.cos(a)*.61,math.sin(a)*.61,1.81),(.22,.36,.42),BODY,(0,0,a))
arch=[(-.15,-.24),(.15,-.24)]+[(.15*math.cos(math.pi*k/8),.06+.17*math.sin(math.pi*k/8)) for k in range(9)]
def plate(pts,y,z,m,t):
    o=mesh([(x,y,z+v) for x,v in pts],[tuple(range(len(pts)))],m,False); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=t; s.offset=0
plate([(x*1.4,v*1.3) for x,v in arch],-.52,.93,TRIM,.12); plate(arch,-.57,.92,ACC,.1)

start('b'); foot(.8)
lathe(curve([(.58,.42),(.4,.68),(.28,1.05),(.25,1.36)]),BODY); lathe([(.25,1.3),(.5,1.37),(.5,1.45),(.25,1.52)],TRIM,bev=.03); torus(.5,.58,.05,TRIM)
lathe(curve([(.22,1.48),(.41,1.68),(.43,1.88),(.31,2.16),(.13,2.42),(.05,2.5)]),BODY)
torus(1.98,.4,.06,ACC,rot=(rad(-24),rad(20),0)); ball((0,0,2.58),.13,TRIM,seg=16)   # the slanted cut of a bishop

start('q'); foot(.88)
lathe(curve([(.66,.42),(.44,.74),(.3,1.2),(.28,1.66)]),BODY); torus(.5,.64,.055,TRIM)
lathe([(.28,1.6),(.52,1.67),(.52,1.76),(.3,1.83)],TRIM,bev=.03); lathe([(.3,1.78),(.36,1.95),(.5,2.2),(.42,2.26)],BODY)
crown(.4,.68,1.98,2.24,2.56,8,TRIM)
for k in range(8):
    a=rad(45*k-90); ball((math.cos(a)*.68,math.sin(a)*.68,2.6),.1,ACC,seg=10)
ball((0,0,2.3),.33,BODY,(1,1,.75)); ball((0,0,2.64),.15,TRIM,seg=14)

start('k'); foot(.9)
lathe(curve([(.7,.42),(.52,.74),(.4,1.2),(.38,1.7)]),BODY); torus(.5,.66,.06,TRIM)
lathe([(.38,1.62),(.62,1.7),(.62,1.8),(.4,1.87)],TRIM,bev=.03); lathe([(.4,1.82),(.46,1.98),(.6,2.3),(.5,2.34)],BODY)
torus(2.3,.6,.085,TRIM); ball((0,0,2.32),.52,ACC,(1,1,.55),seg=24)
t=rad(-32); up=lambda d:(0,-math.sin(t)*d,2.58+math.cos(t)*d)   # leans back, so the cross shows from above
slab(up(.42),(.22,.2,1.0),TRIM,(t,0,0)); slab(up(.56),(.72,.2,.22),TRIM,(t,0,0))

start('n'); foot(.84); torus(.5,.62,.055,TRIM); root=P
def chain(pts,n=7):
    for x,z,r,w in [q for q in curve(pts,n)]: S.append(ball((x,0,z),r,BODY,(1,w,1),seg=14))
S=[]; chain([(.02,.5,.56,1),(.14,.85,.5,.92),(.2,1.25,.45,.8),(.12,1.65,.4,.74),(-.04,1.95,.36,.78)]); chain([(-.06,1.95,.35,.8),(-.36,1.78,.3,.8),(-.68,1.52,.235,.85),(-.84,1.38,.215,.9)])
S.append(ball((-.2,0,1.66),.3,BODY,(1,.78,.9),seg=14))
for y in (-.17,.17):
    bpy.ops.mesh.primitive_cone_add(vertices=14,radius1=.18,radius2=.03,depth=.62,location=(.02,y,2.44),rotation=(rad(-8 if y>0 else 8),rad(6),0)); S.append(fin(bpy.context.object,BODY))
bpy.ops.object.select_all(action='DESELECT')
for o in S: o.select_set(True)
bpy.context.view_layer.objects.active=S[0]; bpy.ops.object.join(); h=bpy.context.object; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
r=h.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.045; r.use_smooth_shade=True
s=h.modifiers.new('s','SMOOTH'); s.iterations=5; s.factor=.5; d=h.modifiers.new('d','DECIMATE'); d.ratio=.22
for x,z,q in ((-.16,2.3,.15),(.12,2.36,.18),(.34,2.17,.2),(.5,1.9,.22),(.6,1.58,.23),(.63,1.24,.22),(.6,.92,.19)): ball((x,0,z),q,TRIM,(1,.72,1.05),seg=12)
for y in (-1,1):
    ball((-.3,y*.235,1.92),.095,INK,(1,.6,1.15),seg=12); ball((-.33,y*.29,1.96),.032,SHINE,seg=8); ball((-.93,y*.12,1.44),.045,INK,seg=8)
torus(1.6,.275,.05,ACC,loc=(-.57,0),rot=(0,rad(51),0))
root.rotation_euler=(0,0,rad(28))   # three quarters, so that the horse profile shows

bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
for e in 'kqbnrp': print('#tris',e,sum(sum(len(f.vertices)-2 for f in o.evaluated_get(dg).data.polygons) for o in bpy.data.objects[e].children))
bpy.ops.export_scene.gltf(filepath=OUT+'/set.glb',export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
