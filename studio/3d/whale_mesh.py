"""Геометрия ночника «Тихон»: гладкая форма из функций расстояния -> сетка.
Запуск: python whale_mesh.py out.npz [шаг]"""
import sys, numpy as np
from skimage import measure

def rot(ax, a):
    c, s = np.cos(a), np.sin(a)
    return {'x': np.array([[1,0,0],[0,c,-s],[0,s,c]]),
            'y': np.array([[c,0,s],[0,1,0],[-s,0,c]]),
            'z': np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]

def ell(P, c, r, R=None):
    q = P - np.array(c, dtype=np.float32)
    if R is not None: q = q @ np.asarray(R, dtype=np.float32)
    r = np.array(r, dtype=np.float32)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r*r), axis=-1) + 1e-6
    return k0 * (k0 - 1.0) / k1

def smin(a, b, k):
    h = np.clip(0.5 + 0.5*(b-a)/k, 0, 1)
    return b*(1-h) + a*h - k*h*(1-h)

def smax(a, b, k): return -smin(-a, -b, k)

def field(P):
    # тело: большая круглая голова и мягкое сужение
    d = ell(P, (0.10,0,0.0), (1.02,0.86,0.80))
    d = smin(d, ell(P, (-0.45,0,-0.06), (0.80,0.66,0.60)), 0.30)
    # хвостовой стебель дугой вверх
    t = np.linspace(0,1,9)
    for u in t:
        x = -0.85 - 0.76*u
        z = -0.10 + 0.92*u**2.0
        r = 0.47*(1-u)**1.1 + 0.08
        d = smin(d, np.linalg.norm(P-np.array((x,0,z),dtype=np.float32),axis=-1)-r, 0.16)
    # лопасти хвоста: две капли под углом, между ними выемка
    T = np.array((-1.60,0,0.84)); tilt = rot('y', 0.72)
    fl = None
    for s in (1,-1):
        e = ell(P, T + tilt @ np.array((-0.24, s*0.30, 0.0)), (0.44,0.225,0.070), tilt @ rot('z', -s*0.98))
        fl = e if fl is None else smin(fl, e, 0.05)
    d = smin(d, fl, 0.13)
    # боковые плавники
    for s in (1,-1):
        R = rot('z', s*0.55) @ rot('x', s*0.62) @ rot('y', 0.18)
        d = smin(d, ell(P, (0.16, s*0.93, -0.40), (0.23,0.36,0.075), R), 0.09)
    # плоское дно
    d = smax(d, -0.60 - P[...,2], 0.10)
    # улыбка: тонкая бороздка по бокам головы
    x,y,z = P[...,0],P[...,1],P[...,2]
    front = np.clip((x-0.42)/0.25,0,1)
    zz = -0.16 - 0.10*np.exp(-((np.abs(y)-0.0)/0.42)**2) 
    groove = np.exp(-((z-zz)/0.016)**2) * front * np.clip((0.66-np.abs(y))/0.06,0,1)
    d = d + 0.022*groove
    # складки на брюшке
    belly = np.clip((-0.27-z)/0.05,0,1)*np.clip((x-0.05)/0.25,0,1)
    d = d + 0.011*belly*(0.5+0.5*np.cos(y*2*np.pi/0.155))**6
    return d

def build(step=0.014):
    lo, hi = np.array((-2.35,-1.4,-0.75)), np.array((1.3,1.4,1.6))
    ax = [np.arange(l,h,step,dtype=np.float32) for l,h in zip(lo,hi)]
    vol = np.empty([len(a) for a in ax], dtype=np.float32)
    Y,Z = np.meshgrid(ax[1],ax[2],indexing='ij')
    n=16
    for i in range(0,len(ax[0]),n):
        xs = ax[0][i:i+n]
        P = np.empty((len(xs),)+Y.shape+(3,),dtype=np.float32)
        P[...,0]=xs[:,None,None]; P[...,1]=Y; P[...,2]=Z
        vol[i:i+n]=field(P)
    v,f,nrm,_ = measure.marching_cubes(vol,0.0,spacing=(step,)*3)
    v = v + lo
    return v.astype(np.float32), f[:, ::-1].astype(np.int32)

if __name__=='__main__':
    step = float(sys.argv[2]) if len(sys.argv)>2 else 0.014
    v,f = build(step)
    np.savez_compressed(sys.argv[1], v=v, f=f)
    print(v.shape, f.shape, v.min(0), v.max(0))
