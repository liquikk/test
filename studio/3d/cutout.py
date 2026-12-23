"""Кит на прозрачном фоне. python cutout.py palette glow out w h samples [angle]"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
pal,glow,out,w,h,sp=sys.argv[1],float(sys.argv[2]),sys.argv[3],int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6]); ang=float(sys.argv[7]) if len(sys.argv)>7 else 205
reset(); world('#dfe8f5' if glow<=0 else '#3a4c86',0.75 if glow<=0 else 0.35)
r=whale('/opt/lab/work/whale.npz',pal,glow); r.rotation_euler=(0,0,math.radians(ang))
g=box('catch',(14,14,0.1),(0,0,-0.815),mat('c','#ffffff',0.9),0); g.is_shadow_catcher=True
if glow<=0:
    area('key',(-3.5,-5,5),(0,0,0),3.2,420,'#fff3e2'); area('rim',(4,3,3.5),(0,0,0.2),2,260,'#d5e4ff'); area('fill',(4,-5,1.5),(0,0,0),4,90,'#e8f0ff')
else:
    area('key',(-3.5,-5,5),(0,0,0),3.5,110,'#a9c0ff'); area('rim',(4,3,3.5),(0,0,0.2),2,240,'#a9c4ff'); point('l',(0,-1.45,-0.1),14,'#ffae57',0.4)
camera((0,-9.4,1.7),(0.02,0,0.13),62); render(out,w,h,sp,transparent=True)
