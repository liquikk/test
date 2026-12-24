"""Кит для браузера: упрощает сетку и пишет компактный двоичный файл. python export_web.py whale.npz out.bin треугольников"""
import sys, bpy, numpy as np, struct
src,out,tri=sys.argv[1],sys.argv[2],int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True); d=np.load(src); me=bpy.data.meshes.new('w'); me.from_pydata(d['v'].tolist(),[],d['f'].tolist()); me.update()
o=bpy.data.objects.new('w',me); bpy.context.scene.collection.objects.link(o); s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=4; k=o.modifiers.new('k','DECIMATE'); k.ratio=tri/len(d['f'])
m=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles(); n=len(m.vertices)
v=np.empty(n*3,np.float32); m.vertices.foreach_get('co',v); v=v.reshape(-1,3); nr=np.empty(n*3,np.float32); m.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3)
f=np.empty(len(m.loop_triangles)*3,np.int32); m.loop_triangles.foreach_get('vertices',f); assert n<65536; t=f.reshape(-1,3)
if np.einsum('ij,ij->i',v[t[:,0]],np.cross(v[t[:,1]],v[t[:,2]])).sum()<0: f=t[:,::-1].ravel(); nr=-nr  # сетка вывернута: разворачиваем грани и нормали
lo,hi=v.min(0),v.max(0); q=np.round((v-lo)/(hi-lo)*65535).astype('<u2'); nn=np.round(np.clip(nr,-1,1)*127).astype('i1')
with open(out,'wb') as w: w.write(struct.pack('<II6f',n,len(f),*lo,*hi)); w.write(np.c_[q,np.zeros((n,1),'<u2')].tobytes()); w.write(np.c_[nn,np.zeros((n,1),'i1')].tobytes()); w.write(f.astype('<u2').tobytes())
print(n,len(f)//3,lo,hi)
