"""Create layered professional yoga mat models in Blender, in metres.
Run: blender -b -t 2 --python scripts/build_mat_studio_models.py
GLB top UVs cover the full printable bounding rectangle. Blender +Y is
the head of the mat (glTF -Z). No external assets or plug-ins required.
"""
import bpy
import bmesh
import math
import numpy as np
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/models/mat-studio"
OUT.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

def material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = (*color, 1)
    node.inputs['Roughness'].default_value = roughness
    return mat

pu = material('PU_Surface', (0.32, 0.035, 0.065), .68)
edge = material('PU_Edge', (0.32, 0.035, 0.065), .72)
rubber = material('Natural_Rubber', (.027, .024, .022), .91)
rubber_edge = material('Rubber_Edge', (.022, .020, .018), .86)

def contour(width, length, upper, lower, inset):
    w, l = width / 2, length / 2
    points = []
    # Four quarter arcs in CCW order. Capsule joints meet at x=0.
    for cx, cy, r, start in [(w-upper,l-upper,upper,0),
                              (-w+upper,l-upper,upper,90),
                              (-w+lower,-l+lower,lower,180),
                              (w-lower,-l+lower,lower,270)]:
        radius = max(.0001, r-inset)
        for i in range(33):
            a = math.radians(start + i*90/32)
            p = (cx+radius*math.cos(a), cy+radius*math.sin(a))
            if not points or math.dist(points[-1],p)>1e-7:
                points.append(p)
    if math.dist(points[0],points[-1])<1e-7:
        points.pop()
    return points

def create_mat(name, width, length, upper, lower):
    # 4 mm rubber + approximately 1 mm coloured polyurethane;
    # roundover of 0.35 mm, never exaggerate thickness to fake depth.
    profile = [(0,.00035),(.0001,.00010),(.00035,0),(.004,0),
               (.00465,0),(.0049,.00010),(.005,.00035)]
    rings = [contour(width,length,upper,lower,offset) for z,offset in profile]
    n = len(rings[0])
    assert all(len(r)==n for r in rings)
    verts = [(x,y,profile[k][0]) for k,ring in enumerate(rings) for x,y in ring]
    faces = [tuple(reversed(range(n)))]
    materials = [2]
    for k in range(len(rings)-1):
        for i in range(n):
            j=(i+1)%n
            faces.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
            materials.append(3 if k<3 else 1)
    faces.append(tuple((len(rings)-1)*n+i for i in range(n)))
    materials.append(0)
    mesh=bpy.data.meshes.new(name+'_mesh')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for material_slot in (pu,edge,rubber,rubber_edge):
        mesh.materials.append(material_slot)
    for poly, idx in zip(mesh.polygons,materials):
        poly.material_index=idx
        poly.use_smooth=idx!=0 and len(poly.vertices)==4
    # Longitudinal sections for continuous rolling in Three.js. Cutting the
    # actual closed solid keeps the engraving UV, all material slots and the
    # 5 mm cross-section, rather than bending a flat rectangular card.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    steps=math.ceil(length/.012)
    for i in range(1,steps):
        y=-length/2+i*length/steps
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
            dist=1e-7, plane_co=(0,y,0), plane_no=(0,1,0),
            clear_inner=False, clear_outer=False)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    uv=mesh.uv_layers.new(name='Print')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v=mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv=(v.x/width+.5,v.y/length+.5)
    # Keep flat faces crisp; along the rounded edge the normals are smooth.
    obj['width_cm']=width*100
    obj['length_cm']=length*100
    obj['thickness_mm']=5
    obj['roll_section_mm']=12
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), export_format='GLB',
                              use_selection=True, export_yup=True)
    return obj

models = [
    create_mat('clasico', .69, 1.82, .025, .025),
    create_mat('bala', .69, 1.82, .345, .02),
    create_mat('capsula', .68, 1.81, .34, .34),
]
for i,obj in enumerate(models):
    obj.location.x=(i-1)*.85
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=models[1]
models[1].select_set(True)
# Seamless procedural material microstructures. Built from periodic noise
# instead of pretending that an unmeasured material scan is an exact sample.
def png_rgb(path, rgb):
    h,w,_=rgb.shape
    def chunk(kind, data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
    raw=b''.join(b'\x00'+row.tobytes() for row in rgb)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))
                    +chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))

def periodic_noise(size, sigma, seed):
    rng=np.random.default_rng(seed)
    f=np.fft.fftfreq(size)
    fy,fx=np.meshgrid(f,f,indexing='ij')
    filtered=np.fft.ifft2(np.fft.fft2(rng.normal(size=(size,size))) *
                         np.exp(-2*math.pi**2*sigma**2*(fx*fx+fy*fy))).real
    return filtered/max(filtered.std(),1e-7)

def normal_from_height(height, strength):
    dx=(np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))*strength
    dy=(np.roll(height,-1,axis=0)-np.roll(height,1,axis=0))*strength
    v=np.stack([-dx,dy,np.ones_like(height)],axis=-1)
    v/=np.linalg.norm(v,axis=-1,keepdims=True)
    return np.clip(np.round((v*.5+.5)*255),0,255).astype(np.uint8)

size=256
y,x=np.mgrid[0:size,0:size]
pu_height=periodic_noise(size,1.65,112)*.8+periodic_noise(size,5.0,461)*.35+periodic_noise(size,.7,29)*.13
rubber_height=periodic_noise(size,2.1,67)*.95+periodic_noise(size,6.2,88)*.35
# Irregular stipple and subdued woven-like relief, not fabricated branding.
rubber_height+=.30*np.sin(2*math.pi*(x+y)*12/size)*np.sin(2*math.pi*(x-y)*12/size)
for name,height,strength in [('pu-normal',pu_height,.32),('rubber-normal',rubber_height,.68)]:
    png_rgb(OUT/(name+'.png'), normal_from_height(height,strength))

def install_source_normal(mat, filename, repeat, strength):
    nodes=mat.node_tree.nodes
    links=mat.node_tree.links
    texture=nodes.new('ShaderNodeTexImage')
    texture.image=bpy.data.images.load(str(OUT/filename),check_existing=True)
    texture.image.colorspace_settings.name='Non-Color'
    texture.image.pack()
    coord=nodes.new('ShaderNodeTexCoord')
    mapping=nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value=(repeat[0],repeat[1],1)
    normal=nodes.new('ShaderNodeNormalMap')
    normal.inputs['Strength'].default_value=strength
    links.new(coord.outputs['UV'],mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'],texture.inputs['Vector'])
    links.new(texture.outputs['Color'],normal.inputs['Color'])
    links.new(normal.outputs['Normal'],nodes.get('Principled BSDF').inputs['Normal'])

install_source_normal(pu,'pu-normal.png',(8,21),.5)
install_source_normal(rubber,'rubber-normal.png',(7,18),.7)
# Blender authoring file is outside public/ to avoid serving it to customers.
source = ROOT/'assets/mat-studio'
source.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(source/'mat-models.blend'), compress=True)
