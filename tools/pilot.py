"""Build an original flight suit, breathing rig and fallback poster in Blender 5."""
import math
import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent.parent
style = sys.argv[-1] if '--' in sys.argv else 'aster'
variants = json.loads((root/'src/data/pilots.json').read_text(encoding='utf-8'))
config = next((x for x in variants if x['name'].lower() == style), None)
if not config:
    raise ValueError('Unknown flight suit')
extended = 'shell' in config
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(root / '.tenno/dais.glb'))
for part in scene.objects:
    print('Dais', part.name, tuple(round(d, 3) for d in part.dimensions))

def material(name, rgb, metal=.3, rough=.34, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes=True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Emission Color'].default_value=(*rgb,1)
    shader.inputs['Emission Strength'].default_value=glow
    return mat

armor=material('Porcelain',(.82,.78,.68),.32,.24)
black=material('Graphite',(.014,.023,.036),.32,.43)
steel=material('Titanium',(.1,.14,.2),.62,.27)
gold=material('Electrum',(.8,.425,.12),.68,.25)
red=material('Crimson',(.54,.009,.03),.31,.31)
glass=material('Obsidian',(.004,.012,.03),.65,.12)
led=material('Ruby',(1,.01,.035),0,.35,3)
if style == 'nadir':
    armor=material('Abyss',(.018,.046,.12),.61,.26)
    gold=material('Nickel',(.55,.73,.89),.77,.22)
    red=material('Azure',(.035,.32,.56),.46)
    led=material('Polar',(.04,.83,1),0,.24,3)
if style == 'cirrus':
    armor=material('Alabaster',(.96,.93,.8),.28,.28)
    gold=material('Brass',(.65,.39,.07),.77,.27)
    red=material('Jade',(.01,.28,.24),.4)
    led=material('Tidal',(.05,1,.65),0,.25,3)
if extended:
    def color(name):
        return tuple((v/255)**2.2 for v in bytes.fromhex(config[name][1:]))
    armor=material('Enamel',color('shell'),.39,.3)
    gold=material('Trim',color('trim'),.6,.25)
    red=material('Accent',color('accent'),.35,.29)
    led=material('Light',color('light'),0,.28,2.6)
parts=[]
joint='Root'

def piece(mesh, mat, name):
    mesh.materials.append(mat)
    ob=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    group=ob.vertex_groups.new(name=joint)
    group.add(list(range(len(mesh.vertices))),1,'REPLACE')
    parts.append(ob)
    return ob

# Cross-sections are given as height, half width, depth, lateral and fore-aft offsets.
def shell(name, mat, rings, n=16, bevel=.002, angular=1):
    verts=[]
    faces=[]
    def f(x):return math.copysign(abs(x)**angular,x)
    for z,w,d,x,y in rings:
        for i in range(n):
            a=2*math.pi*i/n
            verts.append((x+w*f(math.cos(a)),y+d*f(math.sin(a)),z))
    for i in range(len(rings)-1):
        for j in range(n):
            q=i*n+j
            k=i*n+(j+1)%n
            faces.append((q,k,k+n,q+n))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    ob=piece(mesh,mat,name)
    for p in list(mesh.polygons)[:-2]:p.use_smooth=True
    if bevel:
        m=ob.modifiers.new('Edge glints','BEVEL')
        m.width=bevel
        m.segments=2
        m.angle_limit=.65
    return ob

def disk(name,mat,x,y,z,w,d,h,angle=0):
    ob=shell(name,mat,[(-h,w*.8,d*.8,0,0),(0,w,d,0,0),(h,w*.8,d*.8,0,0)],12,.001,.65)
    ob.location=(x,y,z)
    ob.rotation_euler[1]=angle
    return ob

def torso(name,mat,sections):
    return shell(name,mat,[(z,w,d,0,y) for z,w,d,y in sections],24,.003,.84)

torso('Pelvis',black,[(.845,.074,.076,0),(.91,.139,.1,0),(.997,.155,.107,0),(1.09,.119,.085,0)])
torso('Belt',steel,[(1,.148,.105,0),(1.015,.153,.112,0),(1.051,.143,.103,0)])
disk('Buckle',gold,0,-.111,1.025,.029,.012,.029,math.pi/4)
disk('Buckle core',black,0,-.122,1.025,.016,.005,.016,math.pi/4)

for s in (-1,1):
    y=.065*s
    def limb(mat,name,rings):
        return shell(name,mat,[(z,w,d,s*x,off+y) for z,w,d,x,off in rings],16,.003,.84)
    limb(black,'Boot',[(.004,.072,.139,.188,-.053),(.034,.076,.144,.188,-.055),(.072,.07,.125,.188,-.051),(.127,.055,.064,.185,0),(.23,.042,.048,.179,0)])
    limb(armor,'Toe',[(.032,.072,.082,.189,-.122),(.065,.072,.08,.189,-.122),(.089,.055,.05,.187,-.084)])
    limb(gold,'Sole',[(.021,.076,.144,.188,-.055),(.028,.077,.144,.188,-.055)])
    limb(steel,'Shin',[(.106,.055,.061,.185,0),(.215,.046,.055,.18,.01),(.369,.071,.086,.164,.018),(.407,.07,.079,.16,.016),(.484,.048,.058,.153,-.015)])
    limb(armor,'Greave',[(.119,.038,.021,.186,-.051),(.195,.044,.025,.18,-.044),(.365,.061,.034,.164,-.054),(.438,.063,.03,.158,-.063)])
    limb(red,'Shin edge',[(.151,.004,.012,.185,-.07),(.35,.012,.012,.165,-.085),(.4,.008,.012,.16,-.092)])
    limb(black,'Knee',[(.424,.05,.059,.156,-.011),(.498,.065,.078,.15,-.02),(.552,.056,.059,.145,-.014)])
    limb(armor,'Patella',[(.413,.022,.018,.156,-.085),(.482,.063,.029,.15,-.094),(.534,.06,.026,.144,-.081),(.557,.025,.012,.142,-.071)])
    limb(gold,'Knee seam',[(.506,.056,.009,.15,-.115),(.516,.055,.009,.146,-.113)])
    limb(black,'Thigh',[(.497,.056,.065,.15,-.022),(.58,.073,.076,.14,-.018),(.793,.091,.107,.109,0),(.955,.081,.081,.086,-y*.75)])
    limb(armor,'Thigh guards',[(.55,.035,.033,.164,-.075),(.627,.068,.057,.158,-.065),(.818,.081,.074,.121,-.052),(.88,.052,.049,.119,-.04)])
    limb(red,'Thigh wing',[(.633,.013,.024,.207,-.059),(.785,.026,.072,.182,-.013),(.937,.028,.063,.158,-.016),(.979,.016,.03,.148,-.026)])
    limb(steel,'Hip guard',[(.808,.015,.032,.193,-.02),(.945,.036,.083,.158,-y*.55),(.992,.012,.061,.142,-y*.89)])
    for z in [.885,.908,.931]:
        disk('Vent',gold,s*.19,y*.54-.045,z,.005,.021,.004)

joint='Chest'
torso('Pressure suit',black,[(1.034,.118,.093,0),(1.134,.115,.09,0),(1.285,.165,.103,0),(1.417,.207,.122,0),(1.498,.19,.093,.015),(1.54,.085,.071,.006)])
for i in range(4):
    z=1.065+i*.057
    torso('Abdominal rib',steel,[(z,.118+i*.008,.092+i*.004,0),(z+.045,.128+i*.009,.101+i*.005,0),(z+.054,.12+i*.009,.095+i*.005,0)])
    disk('Abdominal insert',armor,0,-.098-.004*i,z+.022,.052+i*.009,.015,.024)
torso('Cuirass',armor,[(1.206,.069,.04,-.065),(1.296,.174,.108,-.01),(1.418,.223,.146,0),(1.469,.212,.135,.007),(1.534,.106,.09,.007)])
for s in [-1,1]:
    disk('Chevron',red,s*.088,-.127,1.4,.097,.021,.031,-s*.42)
    disk('Lining',gold,s*.103,-.118,1.35,.076,.014,.009,-s*.4)
    disk('Travel pack',steel,s*.097,.125,1.38,.062,.055,.149,s*.1)
    disk('Power cell',led,s*.097,.177,1.375,.01,.007,.086,s*.1)
disk('Sternum',steel,0,-.148,1.39,.05,.016,.05,math.pi/4)
disk('Locator',gold,0,-.165,1.39,.036,.007,.036,math.pi/4)
disk('Core',led,0,-.174,1.39,.022,.005,.022,math.pi/4)
torso('Collar',red,[(1.487,.106,.084,0),(1.52,.158,.118,.007),(1.556,.146,.1,.018)])
torso('Neck',black,[(1.53,.067,.065,0),(1.634,.059,.058,0)])

for s in [-1,1]:
    joint='Shoulder'+str(s)
    def arm(mat,name,rings):
        shell(name,mat,[(z,w,d,s*x,y) for z,w,d,x,y in rings],16,.003,.8)
    arm(black,'Sleeve',[(1.125,.047,.049,.287,0),(1.3,.064,.069,.255,.01),(1.441,.08,.08,.203,0)])
    arm(steel,'Deltoid',[(1.34,.063,.08,.245,0),(1.429,.089,.11,.235,0),(1.501,.062,.07,.217,.015)])
    arm(armor,'Pauldron',[(1.356,.062,.091,.263,0),(1.415,.1,.126,.246,0),(1.484,.082,.11,.226,.005),(1.524,.025,.04,.199,.005)])
    arm(gold,'Pauldron rim',[(1.371,.081,.106,.261,0),(1.385,.09,.114,.258,0)])
    arm(red,'Bicep cuff',[(1.242,.064,.067,.269,.002),(1.281,.069,.074,.261,0)])
    joint='Elbow'+str(s)
    arm(black,'Undersleeve',[(.908,.038,.042,.343,-.117),(1.169,.054,.057,.286,.002)])
    arm(armor,'Vambrace',[(.937,.047,.046,.338,-.101),(1.062,.064,.073,.322,-.047),(1.16,.054,.051,.302,-.007)])
    arm(steel,'Forearm inset',[(.965,.015,.01,.349,-.147),(1.071,.036,.021,.336,-.111),(1.146,.019,.01,.311,-.066)])
    arm(gold,'Wrist band',[(.925,.047,.044,.34,-.107),(.95,.052,.048,.337,-.1)])
    disk('Glove',black,s*.344,-.127,.88,.044,.046,.063)
    disk('Hand plate',steel,s*.377,-.133,.882,.016,.046,.047)
    for i in range(4):
        disk('Finger',black,s*.343,-.164+.024*i,.812+.007*abs(i-1),.017,.012,.042-.004*abs(i-1),s*.2)
    disk('Thumb',black,s*.322,-.176,.866,.019,.018,.045,s*.49)

joint='Head'
torso('Helmet',armor,[(1.562,.05,.06,-.026),(1.607,.088,.102,-.009),(1.735,.116,.13,.006),(1.798,.093,.105,.008),(1.84,.04,.058,.021),(1.845,.01,.02,.022)])
torso('Face',glass,[(1.577,.031,.026,-.087),(1.645,.078,.055,-.077),(1.739,.111,.089,-.054),(1.765,.099,.083,-.042)])
for s in (-1,1):
    disk('Temple',steel,s*.106,0,1.702,.021,.058,.059)
    disk('Comm',gold,s*.124,0,1.705,.009,.034,.035)
    if not extended:
        disk('Brow',red,s*.055,-.122,1.731,.061,.018,.016,-s*.22)
        disk('Visor',led,s*.044,-.137,1.705,.044,.01,.005,-s*.21)
    disk('Jaw',armor,s*.064,-.098,1.622,.022,.024,.058,s*.34)
    if not extended:
        disk('Receiver',gold,s*.113,.038,1.791,.009,.017,.079,s*.11)
if not extended:
    disk('Mask ridge',gold,0,-.141,1.692,.011,.008,.057)

if style == 'nadir':
    # Folded heat exchangers and a split panoramic faceplate.
    for side in [-1,1]:
        joint='Head'
        disk('Eyepiece',glass,side*.052,-.129,1.707,.059,.023,.037,-side*.16)
        disk('Tracker',led,side*.057,-.152,1.708,.023,.004,.01,-side*.16)
        joint='Chest'
        for i in range(3):
            x=side*(.26-i*.045)
            disk('Radiator',steel,x,.172,1.468+i*.035,.053,.032,.168,-side*.46)
            disk('Radiator inlay',led,x,.136,1.468+i*.035,.009,.004,.123,-side*.46)
        joint='Shoulder'+str(side)
        for i in range(3):
            disk('Shoulder band',gold,side*(.315+i*.007),.003,1.464-i*.032,.026,.114,.015,side*.1)
if style == 'cirrus':
    joint='Head'
    for side in [-1,1]:
        disk('Audio array',red,side*.127,.012,1.704,.016,.067,.064)
        disk('Pulse',led,side*.146,.012,1.704,.006,.033,.033)
        joint='Chest'
        shell('Sensor fin',armor,[(1.16,.019,.041,side*.125,.149),
            (1.408,.074,.052,side*.172,.154),(1.64,.053,.032,side*.298,.189),
            (1.779,.01,.009,side*.353,.241)],12,.003,.66)
        disk('Beacon',led,side*.314,.174,1.665,.012,.013,.075,side*.53)
        for i in range(4):
            disk('Chest seam',gold,side*(.065+i*.019),-.126+i*.005,1.449+i*.008,.005,.008,.025,side*.33)
        joint='Root'
        disk('Hip fairing',red,side*.201,.022,.906,.025,.078,.121,-side*.22)
        joint='Head'

if extended:
    # A shared pressure suit carries different helmets, shoulder assemblies and packs.
    def arc(name,mat,radius,start,end,width,depth,z=1.51,y=.211,x=0):
        count=max(8,int(abs(end-start)/4))
        verts=[]
        faces=[]
        for i in range(count+1):
            a=math.radians(start+(end-start)*i/count)
            for dr,dy in [(-width,-depth),(width,-depth),(width,depth),(-width,depth)]:
                verts.append((x+math.sin(a)*(radius+dr),y+dy,z+math.cos(a)*(radius+dr)))
        for i in range(count):
            for j in range(4):
                u=i*4+j
                v=i*4+(j+1)%4
                faces.append((u,v,v+4,u+4))
        faces.extend([(3,2,1,0),tuple(range(4*count,4*count+4))])
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        piece(mesh,mat,name)

    # Differently cut visors, beacons and breathing assemblies.
    joint='Head'
    if style in ('vela','strato','solace'):
        torso('Panorama',glass,[(1.653,.072,.037,-.094),(1.706,.124,.106,-.051),(1.766,.109,.089,-.054)])
        disk('Optical band',led,0,-.157,1.706,.084,.005,.006)
        for side in (-1,1):
            disk('Glare shield',red,side*.058,-.134,1.76,.066,.016,.014,side*.04)
            disk('Gasket',gold,side*.104,-.084,1.695,.018,.049,.048,side*.22)
    elif style=='sable':
        for i in (-1,0,1):
            x=i*.059
            z=1.701+abs(i)*.027
            disk('Sensor mount',black,x,-.138,z,.034,.029,.035)
            arc('Iris',gold,.025,0,360,.004,.006,z,-.167,x)
            disk('Sensor',led,x,-.166,z,.013,.009,.014)
        disk('Hood',armor,0,.025,1.776,.152,.162,.087)
    elif style=='relay':
        arc('Survey dial',gold,.067,0,360,.009,.012,1.701,-.143)
        arc('Inner reticle',led,.044,0,360,.003,.006,1.701,-.147)
        disk('Eye',glass,0,-.155,1.701,.036,.016,.036)
        disk('Light',led,0,-.171,1.701,.012,.004,.012)
    else:
        disk('Hardened visor',steel,0,-.128,1.716,.12,.029,.043)
        disk('Window',glass,0,-.156,1.716,.103,.018,.024)
        for side in (-1,1):
            disk('Light',led,side*.044,-.175,1.717,.042,.006,.006)
            disk('Respirator',red,side*.066,-.13,1.631,.036,.036,.039,side*.33)
            for n in range(3):
                disk('Filter slit',black,side*.066,-.165,1.618+n*.013,.023,.004,.003)

    for s in (-1,1):
        joint='Chest'
        if style=='vela':
            for i in range(3):
                x=s*(.199+.018*i)
                end=s*(.55+.049*i)
                z=1.86-.205*i
                shell('Solar foil',armor if i!=1 else red,[(1.274-i*.015,.02,.021,x,.174),
                    (1.407-i*.053,.061,.036,s*.311,.205),(z-.062,.035,.019,end-s*.03,.235),
                    (z,.006,.01,end,.238)],12,.002,.63)
                disk('Panel tracery',gold,s*(.423+.023*i),.177,1.57-.124*i,.009,.005,.134,s*(.5+i*.23))
            disk('Arc harness',red,s*.166,-.084,1.443,.023,.028,.073,-s*.5)
        elif style=='strato':
            for i in range(2):
                disk('Air intake',red,s*(.164+.079*i),.167,1.474,.046,.073,.23-i*.04,s*.26)
                disk('Collector',steel,s*(.191+.079*i),.132,1.613-i*.04,.027,.045,.069,s*.26)
            joint='Head'
            disk('Helmet stripe',red,s*.017,0,1.819,.014,.095,.034)
            joint='Elbow'+str(s)
            disk('Stabilizer',red,s*.396,-.055,1.084,.02,.053,.141,s*.23)
        elif style=='sable':
            if s==1:
                torso('Mantle',red,[(1.417,.22,.147,.022),(1.506,.263,.141,.027),(1.58,.176,.119,.028)])
            disk('Cloak clasp',gold,s*.125,-.128,1.481,.027,.013,.022)
            shell('Folded sail',armor,[(.6,.026,.028,s*.25,.215),(.84,.09,.031,s*.183,.204),
                (1.26,.096,.042,s*.134,.153),(1.5,.072,.048,s*.161,.145)],12,.003,.57)
        elif style=='quarry':
            disk('Sampling cylinder',red,s*.168,.165,1.411,.082,.085,.237)
            for h in [1.26,1.53,1.59]:
                disk('Steel clamp',black,s*.168,.166,h,.085,.092,.018)
            joint='Shoulder'+str(s)
            for i in range(3):
                disk('Shield plate',red if i==1 else armor,s*(.307-.01*i),.003,1.351+i*.064,.094,.159,.048,-s*.14)
        elif style=='relay':
            for i in range(3):
                radius=.293+i*.069
                arc('Receiver',gold if i==2 else red,radius,s*30,s*144,.013,.017,1.398)
                arc('Signal',led,radius,s*57,s*78,.005,.005,1.398,.19)
            disk('Array anchor',steel,s*.283,.198,1.389,.208,.022,.025)
            joint='Head'
            disk('Adapter',red,s*.128,.008,1.715,.021,.048,.08)
        elif style=='solace':
            arc('Rescue beacon',gold,.365,s*1,s*168,.017,.022)
            arc('Marker',led,.336,s*4,s*166,.004,.009)
            for n in range(6):
                a=math.radians(s*(15+n*25))
                disk('Beacon tab',red,.4*math.sin(a),.206,1.51+.4*math.cos(a),.013,.013,.028,a)
            joint='Head'
            disk('Pod',red,s*.123,-.004,1.705,.024,.063,.072)
        elif style=='bastion':
            disk('Raised collar',gold,s*.18,.054,1.528,.042,.13,.146,s*.47)
            joint='Shoulder'+str(s)
            shell('Plastron',armor,[(1.273,.06,.112,s*.313,0),(1.435,.146,.173,s*.271,0),
                (1.546,.097,.129,s*.247,.013),(1.59,.052,.098,s*.235,.016)],12,.004,.53)
            for n in range(3):
                disk('Plastron edging',gold,s*.308,-.155,1.391+n*.034,.077,.014,.009,s*.18)
        joint='Root'
        for i in range(3):
            disk('Cell',gold if i==1 else red,s*(.057+.029*i),-.097+i*.009,.985,.013,.019,.045,s*.11)
        joint='Elbow'+str(s)
        for i in range(3):
            disk('Readout',led,s*.335,-.132,1.013+i*.019,.019,.004,.003,s*.2)

bpy.ops.object.select_all(action='DESELECT')
for ob in parts:
    bpy.context.view_layer.objects.active=ob
    for mod in ob.modifiers:
        bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.select_set(True)
bpy.ops.object.join()
actor=bpy.context.object
actor.name=style.title()
rig=bpy.data.armatures.new('Suit skeleton')
skeleton=bpy.data.objects.new(style.title()+' Rig',rig)
scene.collection.objects.link(skeleton)
bpy.context.view_layer.objects.active=skeleton
skeleton.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,start,end,parent=None):
    b=rig.edit_bones.new(name)
    b.head=start
    b.tail=end
    if parent:b.parent=rig.edit_bones[parent]

bone('Root',(0,0,0),(0,0,1.03))
bone('Chest',(0,0,1.03),(0,0,1.53),'Root')
bone('Head',(0,0,1.53),(0,0,1.84),'Chest')
for s in [-1,1]:
    bone('Shoulder'+str(s),(s*.218,0,1.44),(s*.287,0,1.17),'Chest')
    bone('Elbow'+str(s),(s*.287,0,1.17),(s*.34,-.11,.93),'Shoulder'+str(s))
bpy.ops.object.mode_set(mode='OBJECT')
actor.parent=skeleton
actor.modifiers.new('Armour rig','ARMATURE').object=skeleton
scene.render.fps=24
scene.frame_start=1
scene.frame_end=145
for frame in range(1,146,6):
    t=(frame-1)/144*math.tau
    wave=math.sin(t*2)
    def pose(name,angles):
        b=skeleton.pose.bones[name]
        b.rotation_mode='XYZ'
        b.rotation_euler=tuple(math.radians(a) for a in angles)
        b.keyframe_insert('rotation_euler',frame=frame)
    pose('Chest',(wave*1.3,-5+math.sin(t)*2,math.cos(t)*.7))
    yaw={'aster':12,'nadir':7,'cirrus':16,'vela':14,'strato':9,'sable':21,'relay':15,'quarry':6,'solace':10,'bastion':7}[style]
    pose('Head',(-2+math.sin(t*2-.55)*1.5,yaw*math.sin(t+.3),math.sin(t)*1.6))
    for s in [-1,1]:
        pose('Shoulder'+str(s),(wave*.9,0,s*math.sin(t*2-.2)*1.1))
        focus=(1-math.cos(t))*.5 if style=='nadir' and s==1 else 0
        if extended and s==(-1 if style in ('sable','quarry','strato') else 1):
            focus=(1-math.cos(t))*.5*(.38 if style in ('bastion','quarry') else .83)
        pose('Elbow'+str(s),(math.sin(t*2-.6)*1.7-28*focus,0,4*focus))
skeleton.animation_data.action.name='Idle'
scene.frame_set(1)
bpy.ops.export_scene.gltf(filepath=str(root/'public/models'/(style+'.glb')),export_format='GLB',export_animations=True,export_frame_step=2,export_yup=True)

def aim(ob,point):
    ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()

bpy.ops.object.camera_add(location=(1.4,-4.55,1.86))
scene.camera=bpy.context.object
scene.camera.data.lens=76
aim(scene.camera,(0,0,.86))
for loc,color,power in [((-2,-3,4),(1,.89,.79),270),((3,-2,2),(.65,.77,1),140),((1,2,2),(1,.3,.22),270)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.data.energy=power
    light.data.color=color
    light.data.size=2
    aim(light,(0,0,1))
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.render.film_transparent=True
scene.render.resolution_x=544
scene.render.resolution_y=744
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(root/'.tenno'/(style+'.png'))
bpy.ops.render.render(write_still=True)
