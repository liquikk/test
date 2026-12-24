"""Кит на прозрачном фоне. python cutout.py palette glow out w h samples [angle]"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
pal,glow,out,w,h,sp=sys.argv[1],float(sys.argv[2]),sys.argv[3],int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6]); ang=float(sys.argv[7]) if len(sys.argv)>7 else 205
reset(); world('#dfe8f5' if glow<=0 else '#3a4c86',0.75 if glow<=0 else 0.35)
r=whale('/opt/lab/work/whale.npz',pal,glow); r.rotation_euler=(0,0,math.radians(ang))
g=box('catch',(14,14,0.1),(0,0,-0.815),mat('c','#ffffff',0.9),0); g.is_shadow_catcher=True
if glow<=0: # день: мягкий свет сверху, короткая тень
    area('key',(-2.2,-3.6,7.5),(0,0,0),3.6,430,'#fff4e6'); area('rim',(4,3,3.5),(0,0,0.2),2,170,'#d5e4ff'); area('fill',(-5,-7,1.6),(0,0,0),5,150,'#eaf2ff')
else:
    area('key',(-2.2,-3.6,7),(0,0,0),3.5,60,'#a9c0ff'); area('rim',(4,3,3.5),(0,0,0.2),2,230,'#a9c4ff'); point('l',(0,-1.45,-0.1),16,'#ffae57',0.4)
for o in bpy.data.objects: # тень даёт только верхний свет, иначе она упирается в край кадра
    if o.type=='LIGHT' and o.name!='key': o.data.use_shadow=False
camera((0,-9.4,1.7),(0.02,0,0.13),62); render(out,w,h,sp,transparent=True,view='Standard',look='None',exposure=0 if glow<=0 else -.55)
