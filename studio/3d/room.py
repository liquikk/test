"""Детская ночью: тумба, книги, окно. python room.py shot stage out w h samples"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
import random
NPZ='/opt/lab/work/whale.npz'
STAGES={0:(0,0),1:(1.1,14),2:(2.4,42),3:(4.4,95)}   # свечение силикона, мощность света в комнату

def book(w,d,h,loc,rz,color,page='#efe6d2'):
    c=mat('b'+color,color,0.6); g=mat('pg',page,0.8)
    a=math.radians(rz); R=lambda x,y:(loc[0]+x*math.cos(a)-y*math.sin(a), loc[1]+x*math.sin(a)+y*math.cos(a))
    t=0.022
    for z in (t/2,h-t/2): box('c',(w,d,t),(*R(0,0),loc[2]+z),c,0.008,(0,0,a))
    box('sp',(w,t,h),(*R(0,-d/2+t/2),loc[2]+h/2),c,0.008,(0,0,a))
    box('p',(w-0.07,d-0.06,h-2*t),(*R(0,0.015),loc[2]+h/2),g,0.004,(0,0,a))

def star(r,th,loc,rot,m):
    pts=[]; n=10
    for i in range(n):
        rr=r if i%2==0 else r*0.52; a=math.pi/2+i*math.pi*2/n; pts.append((rr*math.cos(a),rr*math.sin(a)))
    v=[(x,y,-th/2) for x,y in pts]+[(x,y,th/2) for x,y in pts]
    f=[list(range(n))[::-1],list(range(n,2*n))]+[[i,(i+1)%n,(i+1)%n+n,i+n] for i in range(n)]
    me=bpy.data.meshes.new('star'); me.from_pydata(v,[],f); me.update(); o=add(bpy.data.objects.new('star',me),m); o.location=loc; o.rotation_euler=rot
    b=o.modifiers.new('b','BEVEL'); b.width=0.05; b.segments=5; shade(o); return o

def room(stage, palette='fog', rz=198, pos=(1.35,0,0), moon=1.0, props=True):
    glow,pw=STAGES[stage]
    s=reset(); world('#1b2b5e',0.22*moon+0.02)
    wall=mat('wall','#4a5f8f',0.85); trim=mat('trim','#52689a',0.6)
    box('wall',(24,0.2,14),(0,2.7,3),wall,0)
    for i in range(-9,10): box('pan',(0.05,0.05,2.6),(i*1.15,2.58,-0.2),trim,0.02)
    box('rail',(24,0.14,0.13),(0,2.55,1.12),trim,0.04)
    top=wood('top','#8a6a4c','#6d5038',1.1,0.42); box('table',(13,4.4,0.22),(0,0.2,-0.88),top,0.08)
    r=whale(NPZ,palette,glow); r.location=pos; r.rotation_euler=(0,0,math.radians(rz))
    if pw:
        point('l',(pos[0]-0.1,pos[1]-1.35,pos[2]+0.0),pw*0.42,'#ffae57',0.45)
        point('l2',(pos[0],pos[1]+1.25,pos[2]+0.55),pw*0.75,'#ffa64d',0.55)
        point('l3',(pos[0],pos[1]-0.2,pos[2]+1.5),pw*0.16,'#ffb765',0.5)
    if props:
        book(1.55,1.1,0.20,(-1.55,0.95,-0.77),14,'#d97b6a'); book(1.38,1.0,0.16,(-1.50,0.93,-0.57),4,'#e6b861'); 
        star(0.27,0.13,(-1.42,0.62,-0.18),(math.radians(80),0,math.radians(8)),wood('sw','#e2c79c','#caa673',2,0.5))
        sphere('ball',0.17,(-0.52,-0.55,-0.60),mat('ballm','#7fa38f',0.5))
        sphere('ball2',0.11,(-0.16,-0.85,-0.66),wood('bw','#dcbd8e','#c6a271',3,0.5))
    # луна в окне: узкий луч и переплёт
    if moon:
        src=Vector((-7.5,-9.5,8.5)); tgt=Vector((-2.2,2.6,1.9))
        l=bpy.data.lights.new('moon','SPOT'); l.energy=5200*moon; l.color=srgb('#c3d3f5'); l.spot_size=math.radians(22); l.spot_blend=0.05; l.shadow_soft_size=0.10
        o=add(bpy.data.objects.new('moon',l)); o.location=src; q=(tgt-src).to_track_quat('-Z','Y'); o.rotation_euler=q.to_euler()
        blk=mat('blk','#000000',1); mid=src+(tgt-src)*0.45; M=q.to_matrix()
        def bar(u,v,wu,hv):
            c=mid+M@Vector((u,v,0)); b=box('bar',(wu,hv,0.03),c,blk,0); b.rotation_euler=q.to_euler(); b.visible_camera=False
        for u in (-1.55,1.55): bar(u,0,1.7,6)
        for v in (-1.9,1.9): bar(0,v,6,1.7)
        bar(0,0,0.10,4); bar(0,0.25,4,0.09)
        area('fill',(-4,-7,4),(0.5,0,0),4,120*moon,'#a9bff0'); area('rim',(4.5,1.8,3.2),(1.4,0,0.2),1.6,130*moon,'#bcd0ff').data.spread=math.radians(35)
    return r

SHOTS={
 'hero':  dict(cam=((0.45,-9.6,1.25),(0.18,0,0.50)),lens=46),
 'mob':   dict(cam=((0.9,-9.4,1.35),(0.98,0,0.62)),lens=52),
 'macro': dict(cam=((-0.9,-3.6,0.35),(0.92,0,-0.12)),lens=75,f=2.2,focus=(0.75,-0.6,-0.1)),
}
if __name__=='__main__':
    shot,stage,out,w,h,sp=sys.argv[1],int(sys.argv[2]),sys.argv[3],int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6])
    room(stage); S=SHOTS[shot]; camera(*S['cam'],S['lens'],S.get('f'),S.get('focus'))
    render(out,w,h,sp)
