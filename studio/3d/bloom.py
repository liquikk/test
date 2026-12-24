"""Свечение вокруг ярких мест, как в объективе. python bloom.py вход.png выход.jpg [сила]"""
import sys,numpy as np; from PIL import Image,ImageFilter
i=Image.open(sys.argv[1]).convert('RGB'); a=np.asarray(i).astype(float)/255; k=float(sys.argv[3]) if len(sys.argv)>3 else 1; w=i.width/1440
m=np.clip((a.max(2)-.72)/.28,0,1)[...,None]*(a[...,:1]>=a[...,2:]); s=Image.fromarray((a*m*255).astype('uint8')); out=a
for r,g in ((7,.55),(22,.75),(70,1.1)): b=np.asarray(s.filter(ImageFilter.GaussianBlur(r*w))).astype(float)/255*np.array([1,.68,.34])*g*k; out=1-(1-out)*(1-np.clip(b,0,1))
Image.fromarray((np.clip(out,0,1)*255).round().astype('uint8')).save(sys.argv[2],quality=90)
