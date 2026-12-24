"""Четыре цвета силикона в ряд на светлой полке. python lineup.py out w h samples"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
out,w,h,sp=sys.argv[1],*map(int,sys.argv[2:5])
reset(); world('#dbe6f2',0.55)
wall=mat('w','#c3d3e6',0.9); box('wall',(60,0.2,20),(0,4.2,3),wall,0); box('shelf',(60,20,0.2),(0,-6,-0.87),mat('sh','#b4c5da',0.8),0.05)
for i,(p,x,a) in enumerate((('fog',-4.35,206),('milk',-1.45,200),('powder',1.45,208),('moss',4.35,202))):
    r=whale('/opt/lab/work/whale.npz',p,0); r.location=(x,0.25*(i%2),0); r.rotation_euler=(0,0,math.radians(a)); r.scale=(.84,)*3; r.location.z=-0.12
area('key',(-6,-7,8),(0,0,0),3.5,1500,'#fff1dd'); area('fill',(7,-6,3),(0,0,0),5,260,'#dbe8ff')
camera((0,-17,2.6),(0,0,0.12),46); render(out,w,h,sp,view='Standard',look='None',exposure=-.3)
