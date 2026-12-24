"""Коробка «Тихона». python box.py сетка.json лицо.png изнанка.png night|day выход w h samples"""
import sys,json; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
src,tout,tin,mode,out,w,h,sp=sys.argv[1:6]+[int(v) for v in sys.argv[6:9]]; night=mode=='night'
D=json.load(open(src)); reset(); world('#101a44' if night else '#dfe8f5',.055 if night else .8); S=.01
def paper(name,img,rough):
    m=mat(name,'#ffffff',rough); nt=m.node_tree; t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img); t.interpolation='Cubic'; nt.links.new(t.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color']); return m
M={'out':paper('face',tout,.46),'in':paper('back',tin,.85),'edge':mat('cut','#d9cbb2',.9)}
root=bpy.data.objects.new('box',None); add(root)
for p in D['parts']:
    me=bpy.data.meshes.new(p['id']); me.from_pydata([((x-D['mid'])*S,-(z+D['depth']/2)*S,(y+D['foot'])*S) for x,y,z in p['v']],[],p['f'])
    if 'uv' in p:
        u=me.uv_layers.new(); [setattr(u.data[l.index],'uv',p['uv'][l.vertex_index]) for l in me.loops]
    me.update(); o=add(bpy.data.objects.new(p['id'],me),M[p['side']]); o.parent=root
k=whale('/opt/lab/work/whale.npz','fog',5.5 if night else 0); K=1.7/3.137; k.scale=(K,)*3; k.rotation_euler=(0,0,math.radians(180)); k.location=(-.243,0,K*.765+.03) # длина ночника 17 см
if night:
    for x in (-.62,-.2,.25,.66): point('in',(x,.1,1.12),13,'#ffb35c',.1)
    point('low',(.62,-.35,.3),9,'#ffb35c',.08); point('low',(-.68,-.3,.35),7,'#ffb35c',.08)
    box('table',(16,9,.2),(0,1.2,-.1),wood('oak','#6b4630','#4a2d1d',1.1,.62,'X',10),.03); box('wall',(20,.2,12),(0,4.6,5),mat('wall','#33427c',.95),0)
    area('moon',(-3.4,-4.6,4.6),(0,-.4,.6),3.2,330,'#a9bdff'); area('rim',(4.2,3.0,3.4),(0,0,.9),1.4,110,'#8fa8ff'); area('wash',(-3,1.5,4.5),(-1.5,4.5,2.2),1.5,60,'#6f86e0')
    camera((-1.9,-5.6,1.95),(.02,0,.62),58,5.6,(0,-.7,.6)); render(out,w,h,sp,exposure=.5)
else:
    box('floor',(400,400,.1),(0,0,-.05),mat('floor','#b9c8dc',.95),0); k.rotation_euler=(0,0,math.radians(205)); k.location=(1.72,-.55,K*.765); root.location=(-.62,.25,0); root.rotation_euler=(0,0,math.radians(198))
    area('key',(-3.6,-3.4,6),(0,0,.4),2.6,520,'#fff1dd'); area('fill',(5,-5,2),(0,0,.5),4,130,'#e4eeff'); camera((.35,-9.2,4.6),(.3,0,1.08),52); render(out,w,h,sp)
