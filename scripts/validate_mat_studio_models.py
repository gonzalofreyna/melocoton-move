"""Regression check for the Blender GLBs shipped with Mat Studio.
Run with standard Python: python scripts/validate_mat_studio_models.py
"""
import json
import math
import struct
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]/'public/models/mat-studio'
DIMENSIONS={'clasico':(.69,1.82),'bala':(.69,1.82),'capsula':(.68,1.81)}
REQUIRED={'PU_Surface','PU_Edge','Natural_Rubber','Rubber_Edge'}

def read_glb(path):
    data=path.read_bytes()
    assert data[:4]==b'glTF'
    version,total=struct.unpack_from('<II',data,4)
    assert version==2 and total==len(data)
    n,kind=struct.unpack_from('<I4s',data,12)
    assert kind==b'JSON'
    j=json.loads(data[20:20+n])
    m,kind=struct.unpack_from('<I4s',data,20+n)
    assert kind==b'BIN\0'
    body=data[28+n:28+n+m]
    def accessor(index):
        a=j['accessors'][index]; v=j['bufferViews'][a['bufferView']]
        fmt={5126:'f',5123:'H',5125:'I',5121:'B'}[a['componentType']]
        count={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        size=struct.calcsize('<'+fmt*count)
        start=v.get('byteOffset',0)+a.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*count,body,start+i*v.get('byteStride',size))
                for i in range(a['count'])]
    return j,accessor

for name,(width,length) in DIMENSIONS.items():
    j,read=read_glb(ROOT/(name+'.glb'))
    all_positions=[]
    surfaces=set()
    triangles=0
    max_z_span=0
    for p in j['meshes'][0]['primitives']:
        mat=j['materials'][p['material']]['name']
        surfaces.add(mat)
        verts=read(p['attributes']['POSITION'])
        normals=read(p['attributes']['NORMAL'])
        uvs=read(p['attributes']['TEXCOORD_0'])
        assert len(verts)==len(normals)==len(uvs)
        assert all(abs(math.sqrt(sum(n*n for n in norm))-1)<.005 for norm in normals)
        all_positions+=verts
        indices=[i[0] for i in read(p['indices'])]
        assert len(indices)%3==0
        assert all(0<=i<len(verts) for i in indices)
        triangles+=len(indices)//3
        for i in range(0,len(indices),3):
            zs=[verts[indices[i+j]][2] for j in range(3)]
            max_z_span=max(max_z_span,max(zs)-min(zs))
        if mat=='PU_Surface':
            for (x,y,z),(u,v) in zip(verts,uvs):
                assert abs(y-.005)<1e-5
                assert abs(u-(x/width+.5))<1e-5 and abs(v-(z/length+.5))<1e-5
    assert surfaces==REQUIRED
    sizes=[max(v[i] for v in all_positions)-min(v[i] for v in all_positions) for i in range(3)]
    assert all(abs(a-b)<1e-4 for a,b in zip(sizes,(width,.005,length))),sizes
    assert max_z_span<.0121,max_z_span
    print(f'{name}: {sizes[0]*100:.0f} x {sizes[2]*100:.0f} cm, {sizes[1]*1000:.1f} mm, {triangles} triangles, max longitudinal step {max_z_span*1000:.2f} mm')
