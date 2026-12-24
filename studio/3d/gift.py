"""Главный образ новогодней графики: кит светится среди подарков. python gift.py wide|tall|strip out w h samples [off|clay]"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
from room import star, NPZ
import random

def paper(name,c1,c2,kind,scale):
    """Обёрточная бумага с рисунком: полосы, горох или гладкая"""
    m=mat(name,c1,0.55); nt=m.node_tree; p=nt.nodes['Principled BSDF']; L=nt.links.new
    if kind=='plain': return m
    tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; L(tc.outputs['Object'],mp.inputs[0])
    if kind=='stripe':
        t=nt.nodes.new('ShaderNodeTexWave'); t.inputs['Scale'].default_value=1; t.bands_direction='X'; L(mp.outputs[0],t.inputs['Vector']); out=t.outputs[1]; e=(.49,.51)
    else:
        t=nt.nodes.new('ShaderNodeTexVoronoi'); t.inputs['Randomness'].default_value=0; L(mp.outputs[0],t.inputs['Vector']); out=t.outputs[0]; e=(.20,.23)
    r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position,r.color_ramp.elements[1].position=e
    r.color_ramp.elements[0].color=(*srgb(c2),1); r.color_ramp.elements[1].color=(*srgb(c1),1); L(out,r.inputs[0]); L(r.outputs[0],p.inputs['Base Color']); return m

def bow(loc,s,m):
    """Бант из двух петель и двух хвостиков"""
    for k in (1,-1):
        for (pts,w) in (([(0,0,.02),(.16*k,.05,.16),(.36*k,.02,.20),(.40*k,-.02,.08),(.20*k,-.03,.02),(0,0,.02)],.075),([(0,0,.03),(.14*k,-.16,.05),(.24*k,-.34,.02),(.34*k,-.46,.03)],.07)):
            c=bpy.data.curves.new('bow','CURVE'); c.dimensions='3D'; c.extrude=w*s; c.bevel_depth=.006*s; c.resolution_u=16; sp=c.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
            for b,q in zip(sp.bezier_points,pts): b.co=tuple(x*s for x in q); b.handle_left_type=b.handle_right_type='AUTO'; b.tilt=0
            o=add(bpy.data.objects.new('bow',c),m); o.location=loc
    sphere('knot',.055*s,(loc[0],loc[1],loc[2]+.05*s),m,(1.2,.9,.9))

def gift(w,d,h,x,y,rz,pm,rm,floor=-.77,b=True):
    a=math.radians(rz); box('g',(w,d,h),(x,y,floor+h/2),pm,.018,(0,0,a)); t=.012; r=.11
    box('r1',(r,d+t,h+t),(x,y,floor+h/2),rm,.004,(0,0,a)); box('r2',(w+t,r,h+t),(x,y,floor+h/2),rm,.004,(0,0,a))
    if b: bow((x,y,floor+h+.005),1.05*max(.75,min(w,d)),rm)

def scene(kind,lit=True):
    reset(); world('#16244f',0.20)
    wall=mat('wall','#33467c',0.88); box('wall',(40,.2,22),(0,3.4,5),wall,0)
    top=wood('top','#7a5b42','#5c4230',1.1,.42); box('table',(26,12,.22),(0,-2.4,-.88),top,.08)
    r=whale(NPZ,'fog',2.7 if lit else 0); r.rotation_euler=(0,0,math.radians(203))
    if lit: point('l',(-.1,-1.45,.05),46,'#ffae57',.45); point('l2',(.1,1.5,.75),110,'#ffa64d',.55); point('l3',(0,-.2,1.55),12,'#ffb765',.5)
    navy=paper('pn','#26386f','#f3e6cb','dot',5.2); milk=paper('pm','#f1e7d3','#c9503f','stripe',2.6); red=paper('pr','#b8473a','#b8473a','plain',1); moss=paper('pg','#5f7a62','#f3e6cb','dot',6.5)
    gold=mat('rg','#e6b45a',.32,metallic=.35,sheen=.3); cream=mat('rc','#f4ead6',.4,sheen=.4); crim=mat('rr','#c4473a',.38,sheen=.4)
    gift(1.55,1.2,.95,2.35,.95,-12,navy,gold); gift(1.05,.95,.62,3.55,-.05,18,milk,crim); gift(.92,.8,.5,2.05,-.75,8,red,cream)
    if kind!='tall': gift(1.5,1.2,1.35,4.35,1.35,6,moss,cream); gift(.8,.7,.42,-2.55,.75,-16,milk,crim)
    else: gift(1.25,1.0,.8,-2.35,.95,14,moss,cream); gift(.78,.7,.42,-1.95,-.55,-14,milk,crim)
    st=wood('sw','#ecca97','#d3a86c',2,.5); pap=mat('sp','#f6ecd9',.7)
    random.seed(4); S=[(-3.6,2.2,2.6,.34),(-2.0,1.5,3.5,.26),(-.4,2.3,2.75,.38),(1.3,1.6,3.2,.24),(2.7,2.2,2.5,.3),(4.4,1.8,3.3,.36),(-5.3,2.0,3.3,.28),(6.2,2.1,2.7,.3)] if kind!='tall' else [(2.45,1.8,2.75,.28)]
    for i,(x,y,z,q) in enumerate(S):
        star(q,.10,(x,y,z),(math.radians(90),0,math.radians(random.uniform(-24,24))),st if i%2 else pap); cyl('th',.006,12,(x,y,z+q+6),pap,0,v=8)
    for x,y,q in ((-1.45,-1.35,.13),(1.25,-1.5,.10)): star(q*1.5,.06,(x,y,-.735),(0,0,random.random()),st)
    area('fill',(-5,-8,5),(0,0,0),5,190,'#a9bff0'); area('rim',(5,2,4),(0,0,.3),2,150,'#bcd0ff').data.spread=math.radians(40)
if __name__=='__main__':
    kind,out,w,h,sp=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:6]); scene(kind,'off' not in sys.argv)
    if kind=='wide': camera((-1.45,-13.2,2.0),(-1.45,0,.80),50)
    elif kind=='strip': camera((-2,-14.5,2.0),(-2,0,.95),29)
    else: camera((.05,-13.5,2.0),(.05,0,1.75),47)
    if 'clay' in sys.argv: bpy.context.view_layer.material_override=mat('clay','#c9c9c9',.9)
    render(out,w,h,sp)
