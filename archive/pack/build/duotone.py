# Раскладывает цветную картинку на две краски. python duotone.py кит.png итог.raw просмотр.png
import sys, numpy as np; from PIL import Image
P,N,L=(np.array(c,float)/255 for c in((250,248,243),(20,29,82),(255,197,86))); im=Image.open(sys.argv[1]).convert('RGBA'); a=np.asarray(im).astype(float)/255; A=a[...,3:]; T=a[...,:3]*A+P*N*(1-A)
g=np.linspace(0,1,65); n,l=np.meshgrid(g,g,indexing='ij'); ink=lambda n,l:P*(1-n[...,None]*(1-N))*(1-l[...,None]*(1-L)); W=np.array([.55,.95,.5]); G=(ink(n,l)*W).reshape(-1,3)
q=np.linspace(0,1,25); C=np.stack(np.meshgrid(q,q,q,indexing='ij'),-1).reshape(-1,3)*W; best=np.concatenate([np.argmin(((c[:,None]-G[None])**2).sum(-1),1) for c in np.array_split(C,40)]); lut=np.stack([n.ravel()[best],l.ravel()[best]],-1).reshape(25,25,25,2)
# плавная выборка из таблицы, чтобы на градиенте не было ступенек
p=np.clip(T,0,1)*24; i=np.minimum(p.astype(int),23); f=p-i; R=0
for d in range(8):
    b=[(d>>k)&1 for k in(2,1,0)]; w=np.prod([f[...,k] if b[k] else 1-f[...,k] for k in range(3)],0); R=R+w[...,None]*lut[i[...,0]+b[0],i[...,1]+b[1],i[...,2]+b[2]]
R=np.where(A<.004,np.array([1.,0.]),R); Q=(np.clip(R,0,1)*255+.5).astype(np.uint8); Q.tofile(sys.argv[2]); q=Q/255.; Image.fromarray((ink(q[...,0],q[...,1])*255+.5).astype(np.uint8)).save(sys.argv[3]); print(im.size)
