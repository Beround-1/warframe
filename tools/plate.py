"""Fit a new set of layered shells to the project's three Sculta mannequins.
Rebuild from the project root with blender -b --factory-startup -P tools/plate.py.
The source GLBs are left intact. Coordinates in the profiles are glTF metres.
"""
from collections import defaultdict
from math import cos, sin, tau
from pathlib import Path
import bpy
from mathutils import Vector

folder = Path(__file__).resolve().parents[1] / 'public' / 'models'
channels = {
    'Primary': ((.56, .61, .68), .37, .31),
    'Secondary': ((.023, .03, .054), .33, .43),
    'Trim': ((.6, .38, .14), .76, .24),
    'Energy': ((.04, .82, 1), .12, .21),
    'Carbon': ((.008, .013, .021), .27, .42),
    'Lens': ((.008, .028, .041), .62, .13),
}
P, S, T, E, C, G = channels


def make_material(name):
    color, metal, roughness = channels[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = roughness
    if name == E:
        bsdf.inputs['Emission Color'].default_value = (*color, 1)
        bsdf.inputs['Emission Strength'].default_value = 1.85
    return mat


def shell(channel, rows):
    vertices, faces = parts[channel]
    start, n = len(vertices), len(rows[0])
    for row in rows:
        vertices.extend((x, -z, y) for x, y, z in row)
    faces.append(tuple(start+i for i in reversed(range(n))))
    for j in range(len(rows)-1):
        base = start + n*j
        for i in range(n):
            a, b = base+i, base+(i+1)%n
            faces.append((a, b, b+n, a+n))
    faces.append(tuple(range(len(vertices)-n, len(vertices))))


def plate(channel, levels, side=1, lift=0, keel=0, n=16):
    # Cross sections are (elevation, lateral offset, depth, half width, half depth).
    # Lateral sweep and a raised medial ridge break up the circular profiles.
    rows = []
    for h, x, z, w, d in levels:
        row = []
        for i in range(n):
            a = i*tau/n
            v = cos(a)
            row.append((side*x+w*sin(a), h+lift*(1-v)*.5,
                        z+d*v+keel*max(v, 0)**12))
        rows.append(row)
    shell(channel, rows)


def fillet(channel, path, radius, side=1, n=7):
    points = [Vector((x*side, y, z)) for x, y, z in path]
    axis = Vector((0, 0, 1))
    rows = []
    for i, p in enumerate(points):
        tangent = (points[min(i+1, len(points)-1)]-points[max(0, i-1)]).normalized()
        if abs(tangent.dot(axis)) > .98:
            axis = Vector((1, 0, 0))
        u = tangent.cross(axis).normalized()
        axis = u.cross(tangent).normalized()
        r = radius[i] if isinstance(radius, list) else radius
        rows.append([p+r*(u*cos(j*tau/n)-axis*sin(j*tau/n)) for j in range(n)])
    shell(channel, rows)


def hull(style):
    # Preserve each loadout's original equipment, proportions, and helmet.
    # Shape the undersuit and widen its stance before fitting the plates.
    bpy.ops.import_scene.gltf(filepath=str(folder/f'frame_{style}.glb'))
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH':
            continue
        name = o.name.split('.')[0]
        channel = o.active_material.name.split('.')[0]
        if name in ('legs', 'gauntlets', 'boots', 'thighs', 'shins', 'chest', 'pelvis', 'forearms'):
            channel = C if name in ('boots', 'legs', 'pelvis') else S
        if name in ('head', 'visor_dome', 'helmet'):
            channel = G
        vertices, faces = parts[channel]
        start = len(vertices)
        for point in o.data.vertices:
            x, minus_z, h = o.matrix_world @ point.co
            z = -minus_z
            if name == 'exalted_blade':
                # Taper the luminous strip towards the tip and seat it in a guard.
                t = min(max((h-.78), 0), 1)
                x = x*(1-t**3) + (-.30+.66*t)*t**3
                z -= .09
            elif name == 'exalted_hilt':
                z -= .09
            else:
                if not blade:
                    h *= 1.082 if magnet else 1.056
                if name in ('legs', 'boots', 'thighs','knees','shins'):
                    x += (1 if x>0 else -1) * max(.0, .92-h) * (.061 if magnet else .044)
                if name in ('arms','gauntlets','forearms','hands','coils_1','coils_2','palm_glows'):
                    x *= 1.03 if magnet else .997
                if name == 'chest' and blade:
                    x *= .92
                    z *= .88
                if name == 'visor_dome':
                    z *= .93
                # Tuck the coarse visor and crown inside the new curved shell.
                if name in ('helm_crest','helm_visor','helmet'):
                    x *= .78
                    h = 1.688 + (h-1.688)*.72
                    z *= .57 if z > 0 else .94
                if name == 'head':
                    h = 1.702 + (h-1.702)*.79
                if name == 'horn':
                    h = 1.7+(h-1.7)*.88
                    z -= .04
            vertices.append((x, -z, h))
        faces.extend(tuple(start+i for i in face.vertices) for face in o.data.polygons)
        bpy.data.objects.remove(o, do_unlink=True)


def greave(s):
    foot = .165 if not magnet else .15
    plate(C, [(0,foot,.055,.063,.13),(.016,foot,.055,.073,.14),
              (.047,foot,.047,.071,.14),(.104,foot,-.006,.059,.08)],s,n=12)
    plate(T, [(.022,foot,.056,.073,.142),(.029,foot,.056,.074,.143)],s,n=12)
    plate(P, [(.042,foot,.072,.073,.121),(.056,foot,.075,.073,.122),
              (.092,foot,.054,.067,.11),(.145,foot,.008,.057,.065),
              (.19,foot,-.016,.05,.045)],s,.008,.006)
    plate(S, [(.09,foot,.002,.057,.064),(.21,.155,-.015,.061,.062),
              (.36,.143,-.025,.079,.09),(.435,.14,-.012,.072,.074),
              (.525,.134,.015,.058,.06)],s)
    # Scalloped shin guard, inlay and heel spur.
    plate(P, [(.102,foot,.067,.012,.015),(.17,foot,.044,.054,.038),
              (.345,.154,.016,.079,.075),(.436,.14,.024,.077,.073),
              (.472,.139,.049,.047,.039)],s,.036,.017)
    fillet(T,[(foot,.127,.09),(.158,.265,.103),(.154,.35,.107),(.14,.442,.114)],
           [.001,.007,.009,.002],s)
    fillet(E,[(.15,.337,.119),(.144,.391,.121),(.14,.425,.12)],[.001,.0035,.001],s)
    plate(T,[(.15,.175,-.065,.024,.022),(.29,.2,-.081,.022,.029),
             (.424,.226,-.12,.002,.003)],s,.02)
    plate(C,[(.465,.14,.02,.062,.05),(.52,.137,.01,.072,.078),(.595,.13,.007,.06,.06)],s)
    plate(T,[(.44,.141,.096,.01,.012),(.49,.14,.078,.075,.047),
             (.537,.139,.052,.082,.068),(.57,.137,.066,.036,.043)],s,.025,.009)
    plate(P,[(.454,.141,.115,.008,.013),(.507,.14,.1,.062,.041),
             (.555,.136,.076,.076,.057),(.596,.13,.07,.018,.035)],s,.009,.012)
    plate(S,[(.53,.135,.009,.057,.065),(.68,.12,.005,.089,.085),
             (.82,.116,0,.098,.09),(.938,.1,0,.072,.068)],s)
    plate(P,[(.561,.135,.054,.018,.028),(.628,.133,.047,.067,.049),
             (.777,.117,.015,.099,.095),(.866,.112,.011,.094,.09),
             (.902,.116,.004,.079,.067)],s,.025,.012)
    fillet(T,[(.147,.599,.095),(.163,.747,.115),(.178,.832,.092),(.196,.858,.06)],
           [.001,.006,.009,.001],s)
    for k in range(3):
        fillet(C,[(.181,.662+k*.028,.084),(.197,.689+k*.028,.066),(.21,.711+k*.028,.035)],
               [.002,.006,.002],s)
    plate(S,[(.695,.194,.002,.013,.021),(.84,.18,.014,.071,.072),
             (.914,.151,-.004,.065,.076),(.945,.138,-.013,.03,.066)],s,.03)
    plate(T,[(.74,.216,.019,.002,.003),(.877,.216,.005,.036,.069),
             (.916,.19,.014,.022,.046)],s,.014)
    fillet(E,[(.204,.814,.07),(.224,.865,.069),(.232,.889,.056)],[.001,.005,.002],s)


def cuirass():
    plate(C,[(.81,0,.01,.065,.055),(.868,0,0,.158,.099),(.93,0,0,.162,.106),
             (1.07,0,0,.123,.09),(1.247,0,0,.17,.12),(1.448,0,0,.15,.10)],n=24)
    for k in range(5):
        y = .909 + .068*k
        w = .128 + .007*abs(k-2)
        plate(S,[(y,0,.01,w*.63,.098),(y+.026,0,0,w,.11),
                 (y+.063,0,0,w+.002,.115),(y+.079,0,0,w-.018,.108)],lift=.05,keel=.008)
        plate(P if k%2==0 else T,[(y+.006,0,.108,.011,.008),(y+.048,0,.111,.064,.023),
                                   (y+.078,0,.103,.056,.021)],lift=.021,keel=.005,n=10)
    plate(S,[(1.13,0,0,.115,.117),(1.326,0,.002,.189,.142),
             (1.444,0,.004,.211,.134),(1.522,0,0,.13,.10)],n=24)
    plate(T,[(1.453,0,0,.122,.111),(1.475,0,0,.15,.119),
             (1.5,0,0,.14,.1),(1.542,0,-.016,.092,.086)],lift=.038)
    plate(C,[(1.455,0,0,.076,.074),(1.586,0,-.009,.072,.076),(1.639,0,0,.064,.065)])
    for k in range(4):
        h=1.532+k*.018
        plate(T if k==1 else S,[(h,0,-.007,.077,.075),(h+.01,0,-.007,.076,.077)],lift=.015)
    for s in [-1,1]:
        for k in range(3):
            h = 1.069 + k*.071
            fillet(T if k==2 else S,[(.035,h,.123),(.115,h+.044,.079),(.137+k*.01,h+.098,.003),
                                      (.125+k*.008,h+.14,-.062),(.044,h+.184,-.108)],
                   [.002,.014,.019,.012,.003],s)
        plate(P,[(1.164,.021,.118,.011,.016),(1.26,.067,.097,.067,.067),
                 (1.373,.103,.051,.107,.119),(1.437,.12,.023,.097,.113),
                 (1.484,.11,.019,.062,.084),(1.5,.072,.011,.029,.071)],s,.04,.017,n=20)
        fillet(T,[(.012,1.207,.155),(.035,1.266,.181),(.098,1.328,.192),
                  (.171,1.387,.153),(.228,1.457,.092)],[.002,.009,.013,.008,.001],s)
        fillet(C,[(.022,1.319,.155),(.083,1.4,.181),(.152,1.461,.121),
                  (.193,1.487,.09)],[.003,.013,.008,.002],s)
        fillet(E,[(.033,1.335,.17),(.084,1.405,.194),(.151,1.462,.132)],[.002,.005,.002],s)
        # Back plates and spinal rails.
        plate(P,[(1.09,.039,-.082,.014,.02),(1.324,.092,-.091,.076,.061),
                 (1.445,.113,-.065,.09,.082),(1.521,.097,-.066,.044,.063)],s)
        fillet(T,[(.019,1.039,-.1),(.052,1.322,-.156),(.066,1.483,-.145),(.089,1.57,-.114)],
               [.003,.014,.013,.002],s)
    for k in range(9):
        h=.948+.061*k
        plate(T if k==8 else S,[(h,0,-.109,.017,.026),(h+.04,0,-.12,.045,.039),
                                  (h+.061,0,-.12,.034,.028)],n=8)
    for ch,w,z in [(C,.06,.151),(T,.043,.178),(E,.024,.194)]:
        plate(ch,[(1.347-w*2,0,z,.004,.003),(1.342,0,z,w,.019),(1.341+w*2,0,z,.004,.004)],n=6)

def bracer(s):
    spread=.302 if magnet else .325
    span=.208 if magnet else .233
    plate(S,[(1.115,.293,.009,.055,.052),(1.236,.267,.003,.072,.074),
             (1.348,.23,-.01,.08,.082),(1.442,span,0,.069,.071)],s)
    for k in range(3):
        h=1.195+k*.064
        x=.284-.017*k
        plate(T if k==1 else C,[(h,x,0,.068,.071),(h+.025,x,0,.071,.072),
                                (h+.037,x-.004,0,.065,.068)],s,.017)
    w = .082 if magnet else .115 if blade else .102
    for k,ch in enumerate([T,S,P]):
        h=1.326+k*.034
        plate(ch,[(h,span+.026,0,w*.91,w),(h+.043,span+.018,-.005,w,w*1.06),
                  (h+.097,span+.001,-.011,w*.91,w),(h+.137,span,-.008,w*.47,w*.57),
                  (h+.157,span+.012,-.012,.007,.023)],s,.028,.016)
    for k in range(2):
        x=span+.04*k
        fillet(T if k==0 else E,[(x+.04,1.405,.12),(x+.02,1.47,.13-k*.011),
                                  (x+.009,1.54,.067-k*.021),(x-.011,1.55,-.041)],
               [.001,.008-k*.004,.007-k*.003,.001],s)
    if not blade:
        for k in range(2 if magnet else 3):
            fillet(T if k==1 else P,[(span+.07,1.41,-.032),
                                      (span+.093+k*.011,1.478,-.07+k*.054),
                                      (span+.142,1.603-k*.036,-.14+k*.056)],
                   [.014,.027,.001],s,n=9)
    plate(C,[(.853,spread,.094,.052,.052),(.992,spread,.055,.064,.072),
             (1.127,.298,.02,.069,.071),(1.196,.286,.002,.052,.064)],s)
    plate(P,[(.879,spread,.102,.025,.051),(.948,spread+.003,.067,.062,.085),
             (1.059,spread+.004,.037,.078,.089),(1.127,spread+.002,.014,.062,.069),
             (1.218,spread+.034,-.006,.007,.023)],s,.015,.011)
    fillet(T,[(spread,.904,.166),(spread+.017,.986,.156),(spread+.033,1.077,.125),
              (spread+.04,1.184,.05)],[.001,.012,.013,.002],s)
    for k in range(3):
        h=.862+k*.024
        plate(T if k==1 else C,[(h,spread,.09,.054,.062),(h+.016,spread,.09,.059,.064)],s)
    # Palm with curled phalanges, thumb and knuckle inlays.
    plate(S,[(.762,spread,.09,.029,.048),(.793,spread,.092,.042,.066),
             (.87,spread,.086,.051,.067),(.899,spread,.075,.038,.051)],s)
    for k in range(4):
        z=.055+.027*k
        h=.768-.01*sin(k)
        fillet(C,[(spread+.019,.827,z),(spread+.034,h+.001,z),
                  (spread+.011,h-.038,z),(spread-.019,h-.03,z-.01)],
               [.015,.016,.013,.01],s)
        fillet(T,[(spread+.039,.805,z),(spread+.044,h,z),(spread+.025,h-.026,z)],
               [.004,.01,.003],s)
    fillet(S,[(spread,.838,.136),(spread-.032,.809,.15),(spread-.042,.772,.134)],
           [.024,.023,.014],s)


def collar():
    # An enamel gorget with side vents, a dark inset and illuminated seams.
    if magnet:
        plate(G,[(1.54,0,.03,.041,.037),(1.615,0,.023,.095,.103),
                 (1.698,0,.017,.108,.12),(1.779,0,.004,.082,.085),
                 (1.812,0,-.004,.035,.055)],n=28)
    else:
        plate(G,[(1.565,0,.085,.031,.041),(1.661,0,.056,.101,.091),
                 (1.72,0,.009,.109,.13),(1.774,0,-.018,.097,.106)],keel=.008,n=24)
    for s in [-1,1]:
        plate(P,[(1.549,.012,.094,.014,.014),(1.59,.049,.081,.035,.045),
                 (1.665,.088,.013,.029,.085),(1.728,.089,-.009,.033,.098),
                 (1.801,.059,-.029,.034,.089),(1.851,.03,-.027,.023,.055)],s,.017,.004)
        for k in range(3):
            fillet(T if k==0 else C,[(.016,1.554+.019*k,.115),(.067,1.602+.022*k,.115),
                                      (.106,1.652+.025*k,.072),(.121,1.673+.025*k,.009)],
                   [.002,.007,.006,.001],s)
        if not magnet:
            fillet(P,[(.003,1.687,.166),(.064,1.732,.136),(.109,1.76,.04),
                      (.083,1.81,-.072),(.037,1.813,-.16)],
                   [.014,.027,.021,.019,.002],s,n=10)
            fillet(E,[(.008,1.666,.16),(.056,1.7,.145),(.103,1.726,.08)],
                   [.002,.006,.001],s)
        else:
            fillet(E,[(.008,1.558,.112),(.067,1.633,.114),(.102,1.696,.065),
                      (.066,1.789,.054),(.021,1.814,.004)],
                   [.002,.004,.004,.004,.002],s)
        fillet(T,[(.11,1.657,.012),(.125,1.722,-.031),(.112,1.813,-.109),
                  (.063,1.888,-.191)],[.007,.02,.018,.001],s)
    if not magnet:
        plate(P,[(1.703,0,.113,.013,.028),(1.769,0,.027,.077,.11),
                 (1.809,0,-.022,.077,.113),(1.841,0,-.042,.052,.092),(1.86,0,-.059,.016,.053)],keel=.012,n=16)
        fillet(T,[(0,1.679,.173),(0,1.782,.161),(0,1.82,.076),(0,1.858,-.071)],
               [.001,.012,.013,.002])


def equipment():
    if blade:
        fillet(S,[(-.35,.72,-.346),(-.12,1.04,-.3),(.29,1.68,-.165),
                  (.365,1.78,-.141),(.397,1.871,-.14)],[.034,.048,.044,.03,.001],n=8)
        fillet(T,[(-.31,.78,-.31),(.25,1.576,-.146),(.363,1.767,-.115),
                  (.397,1.871,-.14)],[.021,.018,.012,.001],n=8)
        fillet(T,[(-.465,.827,-.324),(-.326,.768,-.335),(-.216,.624,-.326)],
               [.002,.042,.002],n=10)
        fillet(E,[(0,1.668,.161),(0,1.723,.164),(0,1.8,.12)],[.002,.005,.001])
        return
    if magnet:
        # Split induction rings around the wrists and a six-layer recessed coil.
        for s in [-1,1]:
            for k in range(4):
                h=.938+.047*k
                r=.089+.009*sin(k)
                points=[(.302+r*cos(i*tau/24),h+.028*cos(i*tau/24),
                         .075-.011*k+r*sin(i*tau/24)) for i in range(25)]
                fillet(E if k%2 else T,points,.005 if k%2 else .009,s)
            fillet(P,[(.127,1.005,.028),(.162,.906,.035),(.217,.752,-.022),(.225,.57,-.114)],
                   [.002,.038,.029,.001],s,n=10)
        for k in range(6):
            r=.073-.013*k
            points=[(r*cos(i*tau/28),1.34+r*sin(i*tau/28),.197+.005*k) for i in range(29)]
            fillet([S,T,E,G,G,E][k],points,.008)
    else:
        # Swept instrument vanes, three sets of bus bars, and a forked visor.
        for s in [-1,1]:
            for k in range(3):
                x=.228+k*.031
                fillet([P,T,S][k],[(x,1.359,-.082),(x+.05,1.48,-.118),
                                    (x+.132,1.703-.05*k,-.242),(x+.166,1.765-.054*k,-.291)],
                       [.04,.043-.006*k,.011,.001],s,n=8)
                fillet(E,[(x+.018,1.47,-.09),(x+.079,1.545,-.107),(x+.154,1.745-.052*k,-.26)],
                       [.002,.006,.001],s)
                fillet(T,[(.325,.91,.122),(.38+.012*k,1.017,.086-k*.04),
                           (.385+.012*k,1.183,.005-k*.04),(.425,1.28,-.019-k*.04)],
                       [.01,.018,.009,.001],s,n=8)
            fillet(P,[(.065,.949,.102),(.169,.84,.095),(.217,.651,.041),(.237,.434,-.136)],
                   [.004,.036,.029,.001],s,n=10)
            fillet(T,[(.039,1.688,.164),(.076,1.747,.154),(.123,1.84,-.068),
                       (.139,1.903,-.184)],[.006,.021,.014,.001],s,n=10)
        # Inlaid forehead line follows the compound curvature of the lens.
        fillet(T,[(0,1.575,.13),(0,1.669,.16),(0,1.708,.17),(0,1.765,.161),(0,1.821,.091)],
               [.001,.013,.019,.012,.001],n=9)
        fillet(E,[(0,1.599,.148),(0,1.669,.174),(0,1.708,.189),(0,1.765,.174),(0,1.82,.095)],
               [.001,.005,.006,.005,.001])


for style in ('excalibur','mag','volt'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blade, magnet = style == 'excalibur', style == 'mag'
    parts = defaultdict(lambda: ([], []))
    hull(style)
    equipment()
    cuirass()
    collar()
    for side in [-1,1]:
        greave(side)
        bracer(side)
    for channel,(vertices,faces) in parts.items():
        existing = bpy.data.materials.get(channel)
        if existing:
            existing.name = 'Source_'+channel
        mesh = bpy.data.meshes.new(channel)
        mesh.from_pydata(vertices,[],faces)
        mesh.validate()
        mesh.update()
        mesh.shade_smooth()
        mesh.materials.append(make_material(channel))
        obj = bpy.data.objects.new(channel, mesh)
        bpy.context.collection.objects.link(obj)
    dest = folder/'atelier'
    dest.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(dest/f'{style}.glb'),export_format='GLB',
                              export_animations=False,export_texcoords=False,export_extras=False)
