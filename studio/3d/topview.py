"""Включённый кит сверху, на прозрачном фоне: для кадра с книгой. python topview.py out w h samples [наклон камеры] [поворот кита]"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
out,w,h,sp=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); tilt=math.radians(float(sys.argv[5]) if len(sys.argv)>5 else 52); ang=float(sys.argv[6]) if len(sys.argv)>6 else 205
reset(); world('#3a4c86',0.28)
r=whale('/opt/lab/work/whale.npz','fog',1.5); r.rotation_euler=(0,0,math.radians(ang))
area('key',(-3,2.5,7),(0,0,0),3.5,34,'#a9c0ff'); area('rim',(4,3,3.5),(0,0,0.2),2,90,'#a9c4ff'); point('l',(0,-1.45,-0.3),12,'#ffae57',0.4)
camera((0,-9.4*math.cos(tilt),9.4*math.sin(tilt)),(0.05,0,0.05),62); render(out,w,h,sp,transparent=True,view='Standard',look='None',exposure=-.1)
