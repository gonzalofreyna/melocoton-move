"""Create layered professional yoga mat models in Blender, in metres.
Run: blender -b -t 2 --python scripts/build_mat_studio_models.py
GLB top UVs cover the full printable bounding rectangle. Blender +Y is
the head of the mat (glTF -Z). No external assets or plug-ins required.
"""
import bpy
import math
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
            materials.append(2 if k<3 else 1)
    faces.append(tuple((len(rings)-1)*n+i for i in range(n)))
    materials.append(0)
    mesh=bpy.data.meshes.new(name+'_mesh')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    for m in (pu,edge,rubber):
        mesh.materials.append(m)
    uv=mesh.uv_layers.new(name='Print')
    for poly, idx in zip(mesh.polygons,materials):
        poly.material_index=idx
        poly.use_smooth=idx!=0 and len(poly.vertices)==4
        for li in poly.loop_indices:
            v=mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv=(v.x/width+.5,v.y/length+.5)
    # Keep flat faces crisp; along the rounded edge the normals are smooth.
    obj['width_cm']=width*100
    obj['length_cm']=length*100
    obj['thickness_mm']=5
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
# Blender authoring file is outside public/ to avoid serving it to customers.
source = ROOT/'assets/mat-studio'
source.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(source/'mat-models.blend'), compress=True)
