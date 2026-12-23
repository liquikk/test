"""Общая сцена «Лумеки»: кит, материалы, свет, рендер (Blender 5 как модуль bpy)."""
import bpy, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in c)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True
    return bpy.context.scene

def world(color, strength):
    n=bpy.context.scene.world.node_tree.nodes['Background']
    n.inputs[0].default_value=(*srgb(color),1); n.inputs[1].default_value=strength

def mat(name, color=None, rough=0.5, sss=0.0, emission=None, estr=0.0, metallic=0.0, coat=0.0, sheen=0.0, trans=0.0, ior=1.45, sssr=(1,.6,.4)):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes['Principled BSDF']
    if color: p.inputs['Base Color'].default_value=(*srgb(color),1)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metallic
    p.inputs['Subsurface Weight'].default_value=sss; p.inputs['Subsurface Radius'].default_value=sssr; p.inputs['Subsurface Scale'].default_value=0.08
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Sheen Weight'].default_value=sheen
    p.inputs['Transmission Weight'].default_value=trans; p.inputs['IOR'].default_value=ior
    if emission: p.inputs['Emission Color'].default_value=(*srgb(emission),1); p.inputs['Emission Strength'].default_value=estr
    return m

def wood(name, c1, c2, scale=3.0, rough=0.45, axis='X', stretch=9):
    m=mat(name,c1,rough); nt=m.node_tree; p=nt.nodes['Principled BSDF']
    tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping')
    s=[scale]*3; s['XYZ'.index(axis)]=scale/stretch; mp.inputs['Scale'].default_value=s
    nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=5; nz.inputs['Detail'].default_value=8; nz.inputs['Roughness'].default_value=0.62; nz.inputs['Distortion'].default_value=1.4
    cr=nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=.32; cr.color_ramp.elements[1].position=.7
    cr.color_ramp.elements[0].color=(*srgb(c1),1); cr.color_ramp.elements[1].color=(*srgb(c2),1)
    b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=0.06
    L=nt.links.new; L(tc.outputs['Object'],mp.inputs[0]); L(mp.outputs[0],nz.inputs['Vector']); L(nz.outputs[0],cr.inputs[0]); L(cr.outputs[0],p.inputs['Base Color']); L(nz.outputs[0],b.inputs['Height']); L(b.outputs[0],p.inputs['Normal'])
    return m

def shade(o, s=True):
    for p in o.data.polygons: p.use_smooth=s
    return o

def add(o, m=None, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    if m: o.data.materials.append(m)
    return o

def box(name, size, loc, m, bevel=0.03, rot=(0,0,0), seg=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o=bpy.context.object; o.name=name; o.scale=size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=seg; b.limit_method='ANGLE'
        shade(o)
    if m: o.data.materials.append(m)
    return o

def cyl(name, r, h, loc, m, bevel=0.03, rot=(0,0,0), v=128, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=loc, rotation=rot); o=bpy.context.object; o.name=name
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=5; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
    shade(o)
    if m: o.data.materials.append(m)
    return o

def sphere(name, r, loc, m, scale=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc); o=bpy.context.object; o.name=name; o.scale=scale; shade(o)
    if m: o.data.materials.append(m)
    return o

PALETTES={ # спинка, брюшко
 'fog':('#8fb0cf','#f3f1ea'), 'milk':('#f1ebdf','#fbf8f1'), 'powder':('#e3b1a6','#f8ece6'), 'moss':('#93a888','#f2f0e2')}

def whale(npz, palette='fog', glow=0.0, warm='#ffb35c', back=None, belly=None, puck=True, collection=None):
    """Возвращает пустышку-родителя. glow — яркость подсветки (0 = выключен)."""
    d=np.load(npz); v,f=d['v'],d['f']
    me=bpy.data.meshes.new('tikhon'); me.from_pydata(v.tolist(),[],f.tolist()); me.update()
    o=add(bpy.data.objects.new('tikhon',me)); shade(o)
    cs=o.modifiers.new('s','SMOOTH'); cs.factor=.5; cs.iterations=3
    b1,b2=PALETTES.get(palette,PALETTES['fog']); back=back or b1; belly=belly or b2
    x,y,z=v.T
    # граница брюшка: ниже улыбки спереди, уходит к хвосту
    line=-0.17+0.10*np.clip((-x-0.2)/1.4,0,1)+0.62*np.clip((-x-0.85)/0.9,0,1)**1.6
    t=np.clip((z-line)/0.10+0.5,0,1); t=t*t*(3-2*t)
    c1,c2=np.array(srgb(back)),np.array(srgb(belly))
    col=c2+(c1-c2)*t[:,None]
    chk=np.array(srgb('#ef8f80'))
    for s in (1,-1):
        dd=np.sqrt((x-0.62)**2+(y-s*0.665)**2+((z+0.085)*1.15)**2)
        w=np.clip(1-dd/0.175,0,1); w=(w*w*(3-2*w)*0.80)[:,None]
        col=col*(1-w)+chk*w
    # карта свечения: ярче у светодиода, темнее к хвосту и плавникам
    r=np.sqrt(((x-0.10)/1.25)**2+(y/1.02)**2+((z+0.12)/1.0)**2)
    g=np.clip(1.25-0.62*r,0.03,1.0)**1.5
    g*=1-0.80*np.clip((-x-0.75)/0.95,0,1)
    g*=1-0.62*np.clip((np.abs(y)-0.80)/0.35,0,1)
    g*=0.30+0.70*(1-t)+0.25*np.exp(-(((x-0.45)/0.5)**2+((z-0.05)/0.35)**2))*t
    a=me.color_attributes.new('col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype(np.float32).ravel())
    a=me.color_attributes.new('glow','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[g,g,g,np.ones(len(g))].astype(np.float32).ravel())
    m=mat('silicone','#ffffff',0.42,sss=0.35,sheen=0.12); nt=m.node_tree; p=nt.nodes['Principled BSDF']; L=nt.links.new
    ca=nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name='col'; ga=nt.nodes.new('ShaderNodeVertexColor'); ga.layer_name='glow'
    L(ca.outputs[0],p.inputs['Base Color'])
    if glow>0:
        lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=0.35
        inv=nt.nodes.new('ShaderNodeMath'); inv.operation='SUBTRACT'; inv.inputs[0].default_value=1.12; L(lw.outputs['Facing'],inv.inputs[1])
        mu=nt.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; L(ga.outputs[0],mu.inputs[0]); L(inv.outputs[0],mu.inputs[1])
        st=nt.nodes.new('ShaderNodeMath'); st.operation='MULTIPLY'; L(mu.outputs[0],st.inputs[0]); st.inputs[1].default_value=glow
        # цвет свечения = теплый * оттенок силикона
        mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=0.42
        mx.inputs[6].default_value=(*srgb(warm),1); L(ca.outputs[0],mx.inputs[7])
        L(mx.outputs[2],p.inputs['Emission Color']); L(st.outputs[0],p.inputs['Emission Strength'])
    o.data.materials.append(m)
    root=bpy.data.objects.new('root',None); add(root); o.parent=root
    # закрытые глаза и точка-кнопка на спинке
    bvh=BVHTree.FromPolygons([Vector(p) for p in v.tolist()],f.tolist())
    ink=mat('ink','#26304f',0.35)
    C=Vector((0.10,0,0.0))
    for s in (1,-1):
        cu=bpy.data.curves.new('eye','CURVE'); cu.dimensions='3D'; cu.bevel_depth=0.0175; cu.bevel_resolution=6; cu.use_fill_caps=True
        n=17; sp=cu.splines.new('POLY'); sp.points.add(n-1)
        for i in range(n):
            t=-1+2*i/(n-1); az=math.radians(s*(43+9.0*t)); el=math.radians(6.5-6.2*(1-t*t))
            dr=Vector((math.cos(az)*math.cos(el),math.sin(az)*math.cos(el),math.sin(el)))
            hit=bvh.ray_cast(C+dr*3,-dr)[0]
            sp.points[i].co=(*(hit+dr*0.003),1); sp.points[i].radius=0.55+0.45*(1-abs(t)**2.5)
        e=add(bpy.data.objects.new('eye',cu),ink); e.parent=root
    if puck:
        w=wood('birch','#d9b98f','#c79f70',2.2,0.5); k=cyl('puck',0.80,0.17,(0.0,0,-0.68),w,0.035); k.parent=root; k.scale=(1.12,0.92,1)
    return root

def area(name, loc, target, size, power, color='#ffffff', shape='DISK'):
    l=bpy.data.lights.new(name,'AREA'); l.shape=shape; l.size=size; l.energy=power; l.color=srgb(color)
    o=add(bpy.data.objects.new(name,l)); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o

def point(name, loc, power, color, r=0.2):
    l=bpy.data.lights.new(name,'POINT'); l.energy=power; l.color=srgb(color); l.shadow_soft_size=r
    o=add(bpy.data.objects.new(name,l)); o.location=loc; return o

def camera(loc, target, lens=60, fstop=None, focus=None, shift=(0,0)):
    c=bpy.data.cameras.new('cam'); c.lens=lens; c.shift_x,c.shift_y=shift; o=add(bpy.data.objects.new('cam',c)); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=(Vector(focus or target)-Vector(loc)).length
    return o

def render(path, w, h, samples=64, transparent=False, exposure=0.0, look='AgX - Medium High Contrast', fmt=None, view='AgX'):
    s=bpy.context.scene; r=s.render; r.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=0.03
    s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'; s.cycles.max_bounces=6; s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    s.cycles.sample_clamp_indirect=4
    r.resolution_x=w; r.resolution_y=h; r.resolution_percentage=100; r.film_transparent=transparent
    s.view_settings.view_transform=view
    try: s.view_settings.look=look
    except Exception: pass
    s.view_settings.exposure=exposure
    r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA' if transparent else 'RGB'; r.image_settings.color_depth='8'
    r.filepath=path; bpy.ops.render.render(write_still=True)
