"""Exercise the actual stdio server, disposable browser and artifact round trips."""
import base64
import json
from pathlib import Path
import subprocess
import sys
import tempfile

server = Path(__file__).resolve().parents[1] / 'tools' / 'clay_mcp.py'
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    (root/'pair.obj').write_text('v 0 0 0\nv 1 0 0\nv 0 1 0\nv 2 0 0\nv 3 0 0\nv 2 1 0\nf 1 2 3\nf 4 5 6\n')
    with subprocess.Popen([sys.executable, str(server), '--workspace', folder], text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        def rpc(method, params=None, notify=False):
            req = dict(jsonrpc='2.0', method=method, params=params or {})
            if not notify:
                req['id'] = 7
            print(json.dumps(req), file=proc.stdin, flush=True)
            if notify:
                return
            response = json.loads(proc.stdout.readline())
            assert response['id'] == 7 and 'result' in response, response
            return response['result']

        rejected=[]
        def call(name, fail=False, **args):
            result = rpc('tools/call', dict(name=name, arguments=args))
            assert result.get('isError', False) == fail, result['content'][0]
            if fail:
                rejected.append(name)
            else:
                return json.loads(result['content'][0]['text']), result['content'][1:]

        try:
            assert rpc('initialize', {'protocolVersion':'2025-06-18','capabilities':{},'clientInfo':{'name':'test','version':'1'}})['protocolVersion']=='2025-06-18'
            rpc('notifications/initialized', notify=True)
            assert rpc('ping') == {}
            assert {t['name'] for t in rpc('tools/list')['tools']} == {'clay_inspect','clay_build','clay_pick'}
            for bad in [{'source':'../secret.obj'}, {'source':'C:/secret.obj'}, {'frame':True}, {'script':'alert(1)'}, {'changes':[{'joint':0,'keys':[[20,5],[20,8]]}]}, {'changes':[{'joint':99}]}]:
                call('clay_build', fail=True, **bad)
            assert not list(root.glob('job-*'))
            info,_=call('clay_inspect',filigree=True)
            assert len(info['joints'])==28 and all(j['parent']==5 and j['boundPoints']==662 for j in info['joints'][26:])
            for flag in ['bow','atelier','kingfisher','expressive']:
                call('clay_inspect',filigree=True,fail=True,**{flag:True})
            seed=dict(shape='Box',size=[2,1,.5],name='Base',rgb=[80,45,180])
            for bad in [dict(source='pair.obj',primitives=[seed]),dict(primitives=[dict(seed,size=[1,0,1])]),
                        dict(primitives=[dict(seed,detail=3)]*16),dict(transforms=[dict(part=999,move=[1,0,0])])]:
                call('clay_build',fail=True,**bad)
            assert not list(root.glob('job-*'))
            emblem=dict(part=1,brush='Stamp',pattern='Rake',radius=.35,strength=.5,path=[[0,0,.25]])
            for invalid in [dict(angle=181),dict(pattern='Custom'),dict(pattern=None),dict(falloff='Soft'),dict(target='Paint'),dict(target='Mask',rgb=[1,2,3]),dict(path=emblem['path']*2),dict(brush='Move',delta=[0,0,1])]:
                call('clay_build',fail=True,primitives=[seed],strokes=[dict(emblem,**invalid)])
            block=[dict(seed,detail=3)]
            seal,_=call('clay_build',primitives=block,strokes=[emblem],recordLayer='Seal')
            assert seal['effects'][0]>0 and seal['layers'][0]['points']==seal['effects'][0]
            spun,_=call('clay_build',primitives=block,strokes=[dict(emblem,angle=90)])
            assert (root/spun['files']['image']).read_bytes()!=(root/seal['files']['image']).read_bytes()
            tinted,_=call('clay_build',primitives=block,strokes=[dict(emblem,target='Paint',rgb=[215,150,20]),dict(emblem,target='Mask')])
            assert min(tinted['effects'])>0
            print('Stamp on box: relief, paint and mask effects',seal['effects']+tinted['effects'])
            spheres=[dict(shape='Sphere',size=[1,1,1],detail=3,center=[i*2,0,0]) for i in range(11)]
            ceiling,_=call('clay_build',primitives=spheres)
            assert (ceiling['vertices'],ceiling['triangles'])==(180246,360448)
            assert ceiling['remaining']==dict(points=0,triangles=0,levels=3)
            for field in ['project','glb']:
                restored,_=call('clay_inspect',source=ceiling['files'][field])
                assert restored['vertices']==180246 and restored['triangles']==360448 and restored['parts']==11
            print('Eleven spheres: 180246 vertices / 360448 triangles, project and GLB reopened')
            full,_=call('clay_build',expressive=True,subdivisions=1,focusJoint=3,frames=[0,30,45,65])
            assert full['vertices']==131148 and full['triangles']==261136
            assert full['remaining']==dict(points=49098,triangles=99312,levels=2)
            for field in ['project','glb']:
                reopened,_=call('clay_inspect',source=full['files'][field])
                assert reopened['joints']==full['joints'] and reopened['layers']==full['layers']
                assert reopened['remaining']==dict(points=49098,triangles=99312,levels=2 if field=='project' else 3)
            print('Full Glance: 131148 points / 261136 triangles, project and GLB bytes:',*( (root/full['files'][field]).stat().st_size for field in ['project','glb']))
            pieces=[seed]+[dict(shape=s,name=s,center=[0,i+1,0],size=[.6,.8,.3])
                           for i,s in enumerate(['Sphere','Torus','Cylinder','Capsule'])]
            atelier,_=call('clay_build',atelier=True,frames=[0,30,45,65])
            assert len(atelier['joints'])==24 and atelier['parts']==307
            pin=dict(brush='Move',part=87,path=[atelier['components'][86]['front']],strength=.5,radius=.012,delta=[0,.005,0])
            dense,_=call('clay_build',bow=True,refinePart=87,subdivisions=2,focusJoint=4,follow=True,frames=[0,30,45,65])
            assert (dense['vertices'],dense['triangles'],dense['layers'][0]['points'])==(71700,142172,2362)
            for field in ['project','glb']:
                reopened,_=call('clay_inspect',source=dense['files'][field])
                assert reopened['layers']==dense['layers'] and reopened['joints']==dense['joints']
            dense_pull,_=call('clay_build',source=dense['files']['project'],strokes=[pin])
            # 64 selected, but vertex 60062's 1.06e-8 Y change rounds away in Float32.
            assert dense_pull['effects']==[63] and dense_pull['strokeBytes']==64*12
            print('Dense Bow: 71700 vertices / 142172 triangles, project and GLB controls reopened, face Move %d points' % dense_pull['effects'][0])
            touch,_=call('clay_build',atelier=True,strokes=[pin])
            assert 0<touch['effects'][0]<20 and touch['strokeBytes']==12*touch['effects'][0],(touch['effects'],touch['strokeBytes'])
            print('Atelier face Move: %d points, %d copied bytes vs %d for the whole part' % (touch['effects'][0],touch['strokeBytes'],12*atelier['components'][86]['points']))
            assert atelier['layers'][0]['points']==229
            assert atelier['joints'][1]['paintedPoints']==dict(parent=1879,shared=127,child=3962)
            foot=dict(atelier=True,focusPart=5,view='Left',frames=[0,30,60,90])
            close,_=call('clay_build',**foot)
            assert (root/close['files']['glb']).read_bytes()==(root/atelier['files']['glb']).read_bytes()
            sample,_=call('clay_pick',**foot,pixels=[[192+384*i,192] for i in range(4)])
            assert all(h and h['part']==5 and h['joint']==1 and h['parentWeight']==1 and h['rest']==h['posed']==sample['hits'][0]['rest'] for h in sample['hits']),sample
            for invalid in [dict(focusPart=0),dict(focusPart=308),dict(focusPart=5,focusJoint=1),dict(focusPart=5,follow=True)]:
                call('clay_build',atelier=True,fail=True,**invalid)
            assert [l['pulse'][0] for l in atelier['layers']]==[65,45,48,54]
            # Bow: a neutral controller owns no vertices, but its subtree does.
            bow_camera=dict(focusJoint=3,includeChildren=True,follow=True,frames=[0,30,45,65])
            bow_edit=dict(insertAxis=dict(joint=3,axis='X'),changes=[dict(joint=3,keys=[[30,-8],[45,14],[65,-6],[95,3]])])
            bow,_=call('clay_build',atelier=True,**bow_camera,**bow_edit)
            assert bow['joints'][3]['boundPoints']==0 and bow['joints'][4]['parent']==3 and bow['layers']==atelier['layers']
            quick,_=call('clay_build',bow=True,**bow_camera)
            assert (root/quick['files']['glb']).read_bytes()==(root/bow['files']['glb']).read_bytes()
            turn,_=call('clay_build',bow=True,insertAxis=dict(joint=4,axis='Z'),
                        changes=[dict(joint=4,keys=[[18,-4],[32,-7],[45,5],[65,8],[82,-3],[102,2]])],
                        focusJoint=5,follow=True,frames=[0,18,32,45,59,65,82,102])
            assert len(turn['joints'])==26 and turn['layers']==bow['layers']
            assert [j['parent'] for j in turn['joints'][3:6]]==[2,3,4]
            for field in ['glb','project']:
                restored,_=call('clay_inspect',source=turn['files'][field])
                assert restored['joints']==turn['joints'] and restored['layers']==turn['layers']
            print('Three-axis turn: 26 joints and four layers reopened from project and GLB')
            large,_=call('clay_build',source=turn['files']['project'],subdivisions=1,focusJoint=5,follow=True,frames=[0,32,45,65])
            assert (large['vertices'],large['triangles'])==(169758,338288)
            for field in ['project','glb']:
                restored,_=call('clay_inspect',source=large['files'][field])
                assert restored['joints']==large['joints'] and restored['layers']==large['layers']
            print('Full Turn: project and animated GLB reopened, bytes:',*((root/large['files'][k]).stat().st_size for k in ['project','glb']))
            jewels=dict(filigree=True,focusJoint=5,follow=True,frames=[0,32,45,65,45,32])
            sheet,_=call('clay_build',**jewels)
            assert sheet['uniquePoses']==4 and sheet['frames']==jewels['frames']
            assert (root/sheet['files']['glb']).read_bytes()==(server.parents[1]/'filigree.glb').read_bytes()
            study,_=call('clay_build',source=sheet['files']['project'],changes=[dict(joint=27,copyFrom=26,frameOffset=8)],
                         focusJoint=27,follow=True,frames=[30,38,42,50])
            assert study['joints'][27]['keys']==[[f+8,a] for f,a in sheet['joints'][26]['keys']]
            assert study['joints'][:27]==sheet['joints'][:27] and study['layers']==sheet['layers']
            samples,_=call('clay_pick',pixels=[[960,192],[192,576]],**jewels)
            assert samples['indexedTiles']==2 and samples['indexedPoses']==1 and samples['hits'][0] and samples['hits'][0]==samples['hits'][1]
            for field in ['project','glb']:
                readback,_=call('clay_inspect',source=sheet['files'][field])
                assert readback['joints']==sheet['joints'] and readback['layers']==sheet['layers']
            blossom=json.loads(subprocess.check_output([sys.executable,server.with_name('blossom.py')]))
            portrait,_=call('clay_build',**blossom)
            assert portrait['vertices']==74380 and portrait['triangles']==147444 and len(portrait['joints'])==28
            assert portrait['effects']==[148,141,9] and portrait['layers'][-1]==dict(name='Petal relief',amount=1,points=148)
            assert (root/portrait['files']['project']).read_bytes()==(server.parents[1]/'blossom.clay.obj').read_bytes()
            for field in ['glb','project']:
                check,_=call('clay_inspect',source=portrait['files'][field])
                assert check['joints']==portrait['joints'] and check['layers']==portrait['layers'][:5 if field=='project' else 4]
            print('Blossom: relief, petals and center',portrait['effects'],'copied bytes',portrait['strokeBytes'])
            print('Filigree:',sheet['vertices'],'points,',sheet['triangles'],'triangles,',sheet['parts'],'parts; 6 tiles / 4 poses, duplicate frame picks match')
            quick_info,_=call('clay_inspect',bow=True)
            assert quick_info['joints']==bow['joints']
            for flag in ['expressive','kingfisher','atelier']:
                call('clay_inspect',fail=True,bow=True,**{flag:True})
            wide,_=call('clay_build',atelier=True,**bow_edit)
            assert (root/bow['files']['glb']).read_bytes()==(root/wide['files']['glb']).read_bytes()
            assert (root/bow['files']['image']).read_bytes()!=(root/wide['files']['image']).read_bytes()
            pixels=[[192+384*i,192] for i in range(4)]
            for path in ['glb','project']:
                hits,_=call('clay_pick',source=bow['files'][path],**bow_camera,pixels=pixels)
                assert all(h and h['frame']==frame for h,frame in zip(hits['hits'],bow_camera['frames'])),hits
                if path=='glb':glb_hits=hits['hits']
                else:assert hits['hits']==glb_hits
            call('clay_build',fail=True,atelier=True,focusJoint=3,**bow_edit)
            call('clay_pick',fail=True,atelier=True,includeChildren=True,pixels=[[0,0]])
            tips,_=call('clay_inspect',source=atelier['files']['glb'])
            assert tips['layers']==atelier['layers']
            delayed,_=call('clay_build',atelier=True,changes=[dict(joint=12,copyFrom=11,frameOffset=5)])
            assert (root/delayed['files']['glb']).read_bytes()==(root/atelier['files']['glb']).read_bytes()
            assert delayed['joints'][12]['paintedPoints']==dict(parent=208,shared=391,child=479)
            early,_=call('clay_build',atelier=True,changes=[dict(joint=11,copyFrom=12,frameOffset=-5)])
            assert early['joints']==atelier['joints']
            for bad in [dict(joint=12,frameOffset=4),dict(joint=12,copyFrom=11,frameOffset=-12),dict(joint=12,copyFrom=11,frameOffset=9),dict(joint=12,copyFrom=11,frameOffset=.5),dict(joint=12,copyFrom=0,frameOffset=1)]:
                call('clay_build',atelier=True,changes=[bad],fail=True)
            soft,_=call('clay_build',atelier=True,strokes=[dict(pin,strength=1,pressure=[.5])])
            assert (root/soft['files']['project']).read_bytes()==(root/touch['files']['project']).read_bytes()
            for bad in [[],[1,0],[-.1],[1.1],[True]]:
                call('clay_build',atelier=True,strokes=[dict(pin,pressure=bad)],fail=True)
            for brush in ['Paint','Layer','Crease']:
                sample=dict(brush=brush,part=1,path=[[0,0,.25]],radius=.32,strength=.4)
                if brush=='Paint':sample['rgb']=[10,185,155]
                uniform,_=call('clay_build',primitives=[seed],strokes=[sample])
                varied,_=call('clay_build',primitives=[seed],strokes=[dict(sample,path=[[.5,0,.25],[0,0,.25],[0,0,.25]],strength=.8,pressure=[0,.5,0])])
                assert uniform['effects'][0] and (root/uniform['files']['project']).read_bytes()==(root/varied['files']['project']).read_bytes(),brush
            assert sum(j['boundPoints'] for j in atelier['joints'])==atelier['vertices']
            page,_=call('clay_inspect',source=atelier['files']['project'],firstPart=201)
            assert page['joints']==atelier['joints'] and page['joints'][13]['boundPoints']==4350
            assert all(j['boundPoints']==sum(j['paintedPoints'].values()) for j in page['joints'] if j['blendFromMask'])
            assert atelier['joints'][13]['paintedPoints']==dict(parent=746,shared=1717,child=1887)
            assert atelier['joints'][23]['paintedPoints']==dict(parent=529,shared=264,child=795)
            assert atelier['joints'][22]['paintedPoints']['shared']==220
            assert atelier['joints'][14]['paintedPoints']==dict(parent=195,shared=2097,child=410)
            sash,_=call('clay_build',source=atelier['files']['glb'],maskFromJoint=14,focusJoint=14,frames=[0,33,57,78])
            assert sash['joints']==atelier['joints']
            ramp=dict(joint=14,blendAlong=[[0,65/246,0],[0,5/246,0]])
            rebound,_=call('clay_build',atelier=True,changes=[dict(joint=14,blendRadius=0),ramp,
                dict(joint=13,blendRadius=0),dict(joint=13,blendAlong=[[-96/246,-94/246,0],[-135/246,-145.5/246,0]])])
            assert (root/rebound['files']['glb']).read_bytes()==(root/atelier['files']['glb']).read_bytes(),'reconstructed fabric binding'
            for bad in [dict(ramp,blendAlong=[[0,0,0]]*2),dict(ramp,blendRadius=.2),dict(ramp,blendFromMask=True),dict(ramp,joint=0)]:
                call('clay_build',atelier=True,changes=[bad],fail=True)
            assert atelier['joints'][23]['parent']==6 and atelier['joints'][23]['blendFromMask']
            knee,_=call('clay_build',source=atelier['files']['glb'],maskFromJoint=23,focusJoint=23,view='Right',frames=[0,30,80])
            assert knee['joints']==atelier['joints']
            assert atelier['joints'][22]['blendFromMask'] and atelier['joints'][22]['parent']==9
            elbow,_=call('clay_build',source=atelier['files']['glb'],maskFromJoint=22,focusJoint=22,frames=[0,30,80])
            assert elbow['joints']==atelier['joints']
            assert (root/atelier['files']['glb']).read_bytes()==(server.parents[1]/'atelier.glb').read_bytes()
            call('clay_inspect',atelier=True,kingfisher=True,fail=True)
            tip=dict(path=[[-.667,-.748,.203]],radius=.29,strength=.9)
            curls=[dict(tip,part=p,brush='Move',delta=[-.045,.018,0],falloff='Firm') for p in range(201,216)]
            wash=[dict(tip,part=p,brush='Paint',rgb=[19,104,120],falloff='Soft') for p in range(201,216)]
            curl,_=call('clay_build',kingfisher=True,strokes=wash+curls,recordLayer='Brush flex')
            assert all(curl['effects']) and curl['layers'][2]['points']==sum(curl['effects'][15:])
            tide,_=call('clay_build',source=curl['files']['project'],layerEdit=dict(index=2,amount=0),layerPulse=dict(index=2,frame=38,amount=1,start=10,end=67,keys=[[86,.65],[110,0]]),focusJoint=13,follow=True,frames=[0,38,67,86])
            clip=(root/tide['files']['glb']).read_bytes()
            controls=json.loads(clip[20:20+int.from_bytes(clip[12:16],'little')])['extras']['clayMotion']
            dx=controls['layers'][2]['delta'][1::4]
            assert len(dx)==522 and abs(min(dx)+.045*.9)<1e-6 and max(dx)<0,'each strand moves once'
            assert clip==(server.parents[1]/'tide.glb').read_bytes()
            back,_=call('clay_inspect',source=tide['files']['glb'])
            assert back['layers']==tide['layers'] and len(back['joints'])==23
            call('clay_build',fail=True,strokes=[dict(curls[0],falloff='Fast')])
            centers=[[0,0,.25],[.13,.04,.25]]
            crease=dict(part=1,brush='Crease',strength=.85,radius=.42,path=centers)
            multi,_=call('clay_build',primitives=[seed],strokes=[crease])
            split,_=call('clay_build',primitives=[seed],strokes=[dict(crease,path=[c]) for c in centers])
            assert multi['effects'][0]>0 and (root/multi['files']['project']).read_bytes()==(root/split['files']['project']).read_bytes(),'live normals between crease centers'
            rim=dict(part=1,brush='Smooth',strength=.8,radius=2,path=[[0,0,0]],pinBorder=True)
            protected,_=call('clay_build',source='pair.obj',strokes=[rim,dict(rim,brush='Relax'),dict(rim,brush='Move',delta=[0,0,.1]),dict(rim,pinBorder=False)])
            assert protected['effects']==[0,0,0,3]
            call('clay_build',source='pair.obj',fail=True,strokes=[dict(rim,brush='Clay')])
            bird,_=call('clay_build',kingfisher=True,focusJoint=3,frames=[0,30,45,65])
            assert sum(j['boundPoints'] for j in bird['joints'])==bird['vertices']
            assert len(bird['joints'])==23 and bird['parts']>310 and len(bird['layers'])==2
            assert (root/bird['files']['glb']).read_bytes()==(server.parents[1]/'kingfisher.glb').read_bytes()
            call('clay_build',kingfisher=True,expressive=True,fail=True)
            face,_=call('clay_build',expressive=True,focusJoint=3,frames=[0,30,65,95])
            assert face['layers'][0]['pulse']==[65,1] and face['layers'][1]['pulse']==[45,1,39,51,[[55,0],[59,.85],[64,0]]]
            lifts=[dict(part=87,brush='Move',connected=True,core=.35,strength=.8,radius=.035,
                        path=[[x,.701,.128]],delta=[0,.008,.006]) for x in [.06,.176]]
            cheeks,_=call('clay_build',expressive=True,strokes=lifts,recordLayer='Cheek lift',focusJoint=3,frames=[0,30,65])
            assert min(cheeks['effects'])>5 and len(cheeks['layers'])==3
            grin,_=call('clay_build',source=cheeks['files']['project'],layerEdit=dict(index=2,amount=0),layerPulse=dict(index=2,frame=65,amount=1),focusJoint=3,frames=[0,30,65])
            grin_back,_=call('clay_inspect',source=grin['files']['glb'])
            assert grin_back['layers']==grin['layers'] and len(grin_back['joints'])==21
            assert cheeks['effects']==[38,37] and grin_back['layers'][2]['points']==75
            assert (root/grin['files']['glb']).read_bytes()==(server.parents[1]/'cheek-lift.glb').read_bytes()
            hair=[dict(part=i,brush='Move',connected=True,edgeDistance=True,core=.45,strength=.9,radius=.1,path=[xyz],delta=[.02,0,.005])
                  for i,xyz in [(281,[.0849,.8595,.159]),(282,[.0788,.841,.1657])]]
            swept,_=call('clay_build',source=grin['files']['glb'],recordLayer='Breeze',strokes=hair)
            assert swept['effects']==[188,114]
            breeze,_=call('clay_build',source=swept['files']['project'],layerEdit=dict(index=3,amount=0),
                          layerPulse=dict(index=3,start=12,frame=32,end=48,amount=1,keys=[[60,.25],[72,0]]),focusJoint=3,frames=[0,32,45,65])
            breeze_back,_=call('clay_inspect',source=breeze['files']['glb'])
            assert breeze_back['layers']==breeze['layers'] and len(breeze_back['layers'])==4 and breeze_back['joints']==grin_back['joints']
            assert (root/breeze['files']['glb']).read_bytes()==(server.parents[1]/'breeze.glb').read_bytes()
            blush=[dict(part=87,brush='Paint',connected=True,strength=.33,radius=.027,rgb=[233,103,114],
                        path=[[x,.707,.132],[x,.698,.13]]) for x in [.056,.18]]
            rose,_=call('clay_build',source=breeze['files']['glb'],strokes=blush,focusJoint=3,frames=[0,32,45,65])
            assert rose['effects']==[21,21] and (root/rose['files']['glb']).read_bytes()==(server.parents[1]/'rose.glb').read_bytes()
            rose_back,_=call('clay_inspect',source=rose['files']['glb'])
            assert rose_back['layers']==breeze_back['layers'] and rose_back['joints']==breeze_back['joints']
            nose=dict(brush='Move',part=87,connected=True,path=[[.118,.704,.153]],radius=.018,strength=.7,delta=[0,-.002,.006])
            tint=dict(brush='Paint',part=87,connected=True,path=[[.118,.705,.157]],radius=.014,strength=.36,rgb=[243,155,137])
            portrait,_=call('clay_build',source=rose['files']['glb'],subdivisions=1,refinePart=87,strokes=[nose,tint],frames=[0,32,45,65],focusJoint=3)
            assert portrait['effects']==[26,13] and portrait['layers'][2]['points']==349
            for key,file in [('project','porcelain.clay.obj'),('glb','porcelain.glb')]:
                assert (root/portrait['files'][key]).read_bytes()==(server.parents[1]/file).read_bytes()
                reopened,_=call('clay_inspect',source=portrait['files'][key])
                assert reopened['layers']==portrait['layers'] and len(reopened['joints'])==21 and reopened['parts']==290
            extra=dict(index=1,start=39,frame=45,end=51,amount=1,keys=[[70,0],[75,.8],[80,0]])
            repeated,_=call('clay_build',expressive=True,layerPulse=extra,focusJoint=3,frames=[45,70,75,80])
            restored,_=call('clay_inspect',source=repeated['files']['glb'])
            assert restored['layers'][1]['pulse'][4]==extra['keys']
            for invalid in [[[45,.5]],[[70,1],[69,0]],[[70,1],[70,.9]],[[75,2]]]:
                call('clay_build',fail=True,expressive=True,layerPulse=dict(extra,keys=invalid))
            pair_pulses=[dict(index=0,frame=30,amount=.75),dict(index=1,start=50,frame=55,end=62,amount=.9)]
            duo,_=call('clay_build',expressive=True,layerPulses=pair_pulses)
            duo_back,_=call('clay_inspect',source=duo['files']['glb'])
            assert [l['pulse'] for l in duo_back['layers']]==[[30,.75],[55,.9,50,62]]
            for bad in [[pair_pulses[0]]*2,[dict(pair_pulses[1],start=55)],[dict(pair_pulses[1],end=51)]]:
                call('clay_build',fail=True,expressive=True,layerPulses=bad)
            assert len(face['joints'])==21 and face['joints'][17]['axis']=='Y'
            facial,_=call('clay_inspect',source=face['files']['glb']);assert facial['joints']==face['joints']
            gaze,_=call('clay_pick',expressive=True,focusJoint=3,frames=[0,30,65,95],pixels=[[192,192]])
            assert gaze['hits'][0]['joint']==3
            for args in [dict(primitives=pieces),dict(source=face['files']['project'])]:
                call('clay_build',fail=True,expressive=True,**args)
            built,_=call('clay_build',primitives=pieces,changes=[dict(part=5,parent=0,name='Arm',keys=[[30,25]])])
            assert [c['name'] for c in built['components']]==[p['name'] for p in pieces]
            assert built['components'][0]['min']==[-1,-.5,-.25]
            for i,c in enumerate(built['components'][1:]):
                assert max(abs(a-b) for a,b in zip(c['max'],[.3,i+1.4,.15]))<1e-6
            moved,_=call('clay_build',source=built['files']['project'],transforms=[dict(part=1,move=[1,0,0],scale=[.5,1,1],rotate=[0,0,90])])
            assert moved['components'][0]['min']==[.5,-.5,-.25] and moved['components'][0]['max']==[1.5,.5,.25]
            assert moved['components'][1:]==built['components'][1:] and moved['joints']==built['joints']
            roundtrip,_=call('clay_inspect',source=moved['files']['glb'])
            assert roundtrip['parts']==5 and roundtrip['joints']==moved['joints']
            grouped,_=call('clay_build',source=built['files']['project'],changes=[
                dict(parts=[2,3,4],name='Wing',parent=0,keys=[[30,12]]),dict(part=4,parent=2,name='Tip')])
            assert [c['joint'] for c in grouped['components']]==[0,2,2,3,1]
            assert grouped['joints'][3]['parent']==2
            check_rig,_=call('clay_inspect',source=grouped['files']['glb'])
            assert check_rig['joints']==grouped['joints']
            axis_job=dict(source=grouped['files']['project'],insertAxis=dict(joint=2,axis='X'),changes=[dict(joint=2,keys=[[30,15],[90,-15]])])
            compound,_=call('clay_build',**axis_job)
            assert compound['joints'][2]['boundPoints']==0,'new axis drives descendants only'
            assert compound['joints'][2]['axis']=='X' and compound['joints'][3]['parent']==2 and compound['joints'][4]['parent']==3
            compound_back,_=call('clay_inspect',source=compound['files']['glb']);assert compound_back['joints']==compound['joints']
            for bad in [dict(joint=127,axis='X'),dict(joint=2,axis=grouped['joints'][2]['axis'])]:
                call('clay_build',fail=True,source=axis_job['source'],insertAxis=bad)
            linked,_=call('clay_build',source=grouped['files']['project'],changes=[dict(joint=3,name='Fin',parent=1)])
            assert linked['joints'][3]==dict(grouped['joints'][3],parent=1,name='Fin')
            assert linked['components']==grouped['components']
            relinked,_=call('clay_inspect',source=linked['files']['glb'])
            assert relinked['joints']==linked['joints']
            curves,_=call('clay_build',source=linked['files']['project'],changes=[dict(joint=1,curve='Hold'),dict(joint=2,curve='Linear')])
            via_glb,_=call('clay_inspect',source=curves['files']['glb'])
            assert [j['curve'] for j in via_glb['joints']]==[None,'Hold','Linear',None]
            weighted,_=call('clay_build',source=curves['files']['project'],changes=[dict(joint=1,blendFromMask=True)])
            assert weighted['joints'][1]['blendFromMask'] is True
            again,_=call('clay_inspect',source=weighted['files']['glb']);assert again['joints']==weighted['joints']
            for edit in [dict(joint=0,blendFromMask=True),dict(joint=1,blendRadius=.5,blendFromMask=True)]:
                call('clay_build',fail=True,changes=[edit])
            soft,_=call('clay_build',source=curves['files']['project'],changes=[dict(joint=1,blendRadius=.42)])
            assert soft['joints'][1]['blendRadius']==.42
            for key in ['glb','project']:
                again,_=call('clay_inspect',source=soft['files'][key]);assert again['joints']==soft['joints']
            for edit in [dict(joint=0,blendRadius=.5),dict(joint=1,blendRadius=-1),dict(joint=1,blendRadius=21)]:
                call('clay_build',fail=True,changes=[edit])
            mirrored,_=call('clay_build',source=curves['files']['project'],changes=[dict(joint=3,copyFrom=1,invert=True)])
            assert mirrored['joints'][3]==dict(curves['joints'][3],curve='Hold',keys=[[30,-25]])
            for edit in [dict(joint=1,copyFrom=1),dict(joint=1,invert=True),dict(joint=1,copyFrom=2,keys=[])]:
                call('clay_build',fail=True,changes=[edit])
            call('clay_build',fail=True,changes=[dict(joint=0,curve='Linear')])
            call('clay_build',fail=True,source='pair.obj',strokes=[dict(part=1,brush='Smooth',strength=-1,radius=.1,path=[[0,0,0]])])
            for parent in [2,3]:
                call('clay_build',source=grouped['files']['project'],fail=True,changes=[dict(joint=2,parent=parent)])
            pressure_study=json.loads(subprocess.check_output([sys.executable,server.with_name('pressure.py')]))
            relief,_=call('clay_build',**pressure_study)
            assert relief['effects']==[432,437,388,429] and relief['layers'][0]['points']==866
            recipe=json.loads(subprocess.check_output([sys.executable,server.with_name('copperwing.py')]))
            moth,_=call('clay_build',**recipe)
            assert (moth['vertices'],moth['triangles'],moth['parts'])==(43444,86720,43)
            assert [p['joint'] for p in moth['components']]==[0]*4+[1]*5+[2]*16+[3]*9+[4]*9
            reopened,_=call('clay_inspect',source=moth['files']['project'])
            assert reopened['components']==moth['components'] and reopened['joints']==moth['joints']
            jobs_before=set(root.glob('job-*'))
            for bad in [dict(changes=[dict(parts=[2,2],parent=0)]),dict(changes=[dict(part=1,parts=[2],parent=0)])]:
                call('clay_build',fail=True,**bad)
            info,_ = call('clay_inspect', source='pair.obj')
            assert info['parts']==2 and not info['joints']
            hits,_ = call('clay_pick',source='pair.obj',pixels=[[600,440],[0,0],[100,440]])
            right,miss,left=hits['hits']
            assert right['part']==2 and left['part']==1 and miss is None and right['joint'] is None
            expected=[216.5/345.6,-56.5/345.6,0]
            assert max(abs(x-y) for x,y in zip(right['rest'],expected))<1e-6
            assert set(root.glob('job-*'))==jobs_before
            call('clay_pick',fail=True,pixels=[[768,0]])
            anchor = info['components'][1]['front']
            stroke = dict(part=2, brush='Standard', path=[anchor], radius=0.2, strength=1)
            attachment,_=call('clay_build',source='pair.obj',strokes=[dict(stroke,brush='Mask')],changes=[dict(part=2,parent=0,blendFromMask=True)])
            for fmt in ['project','glb']:
                query,_=call('clay_pick',source=attachment['files'][fmt],pixels=[[499,498]])
                h=query['hits'][0];assert h['joint']==1 and h['parentWeight']>.98
                assert abs(h['parentWeight']-h['mask'])<1e-5 if fmt=='project' else h['mask']==0
            def vertices(report):
                lines=(root/report['files']['project']).read_text().splitlines()
                return [list(map(float,line.split()[1:])) for line in lines if line.startswith('v ')]
            restored,_=call('clay_build',source=attachment['files']['glb'],maskFromJoint=1)
            query,_=call('clay_pick',source=restored['files']['project'],pixels=[[499,498]])
            assert query['hits'][0]['mask']>.98 and restored['joints']==attachment['joints']
            for source,joint in [('pair.obj',0),(attachment['files']['glb'],0),(attachment['files']['glb'],127)]:
                call('clay_build',fail=True,source=source,maskFromJoint=joint)
            sampled,_=call('clay_build',source='pair.obj',strokes=[stroke])
            points=vertices(sampled)
            original,_=call('clay_build',source='pair.obj')
            baseline=vertices(original)
            study,_=call('clay_build',source='pair.obj',recordLayer='Relief',strokes=[stroke,stroke])
            assert study['layers']==[dict(name='Relief',amount=1,points=1)]
            pulse,_=call('clay_build',source=study['files']['project'],layerPulse=dict(index=0,frame=30,amount=0),frames=[0,30,60])
            assert pulse['layers'][0]['pulse']==[30,0]
            pulse_return,_=call('clay_inspect',source=pulse['files']['glb']);assert pulse_return['layers']==pulse['layers']
            for peak in [dict(index=0,frame=0,amount=1),dict(index=7,frame=10,amount=0)]:
                call('clay_build',fail=True,source=study['files']['project'],layerPulse=peak)
            renamed,_=call('clay_build',source=study['files']['project'],layerEdit=dict(index=0,amount=.625,name='Brow · 眉'))
            assert renamed['layers']==[dict(name='Brow · 眉',amount=.625,points=1)]
            for bad in [dict(name=' '),dict(name='Lost',bake=True)]:
                call('clay_build',fail=True,source=study['files']['project'],layerEdit=dict(index=0,amount=1,**bad))
            hidden,_=call('clay_build',source=renamed['files']['project'],layerVisibility=dict(index=0,visible=False))
            assert hidden['layers'][0]['restoreAmount']==.625 and hidden['layers'][0]['amount']==0
            shown,_=call('clay_build',source=hidden['files']['project'],layerVisibility=dict(index=0,visible=True))
            assert shown['layers']==renamed['layers']
            resumed,_=call('clay_build',source=study['files']['project'],resumeLayer=0,strokes=[stroke])
            assert resumed['layers']==study['layers'] and vertices(resumed)!=vertices(study)
            for args in [dict(resumeLayer=0,strokes=[stroke]),dict(layerEdit=dict(index=0,amount=1)),dict(layerVisibility=dict(index=7,visible=True))]:
                call('clay_build',fail=True,source=hidden['files']['project'],**args)
            reset,_=call('clay_build',source=study['files']['project'],layerEdit=dict(index=0,amount=0))
            assert all(abs(a-b)<1e-6 for u,v in zip(vertices(reset),baseline) for a,b in zip(u,v))
            for batch in [[],[dict(stroke,brush='Mask')],[dict(stroke,strength=0)]]:
                call('clay_build',fail=True,source='pair.obj',recordLayer='Empty',strokes=batch)
            mix=dict(source=original['files']['project'],shapeMix=dict(source=sampled['files']['project'],amount=.5))
            halfway,_=call('clay_build',**mix)
            layered,_=call('clay_build',source=mix['source'],shapeMix=dict(mix['shapeMix'],layer='Detail'))
            assert layered['layers']==[dict(name='Detail',amount=.5,points=1)]
            joint_layer,_=call('clay_build',source=mix['source'],shapeMix=dict(mix['shapeMix'],layer='Tip'),changes=[dict(part=2,parent=0,name='Fin')])
            assert len(joint_layer['joints'])==2,'rig lost in combined shape layer and bind job'
            glb_rig,_=call('clay_inspect',source=joint_layer['files']['glb']);assert glb_rig['joints']==joint_layer['joints']
            local,_=call('clay_build',source=layered['files']['project'],subdivisions=2,refinePart=2)
            assert local['vertices']==18 and local['triangles']==17 and local['layers'][0]['points']==10
            local_back,_=call('clay_inspect',source=local['files']['project'])
            assert local_back['layers']==local['layers'] and [p['points'] for p in local_back['components']]==[3,15]
            for bad in [dict(refinePart=2),dict(refinePart=0,subdivisions=1),dict(refinePart=3,subdivisions=1)]:
                call('clay_build',fail=True,source='pair.obj',**bad)
            refined,_=call('clay_build',source=layered['files']['project'],subdivisions=2)
            assert refined['vertices']==30 and refined['triangles']==32 and refined['layers'][0]['points']==10
            flat,_=call('clay_build',source=refined['files']['project'],layerEdit=dict(index=0,amount=0,bake=True))
            assert not flat['layers'] and all(abs(v[2])<1e-6 for v in vertices(flat))
            for n in [3,4]:
                call('clay_build',fail=True,source=refined['files']['project'],subdivisions=n)
            faded,_=call('clay_build',source=layered['files']['project'],layerEdit=dict(index=0,amount=0))
            assert abs(vertices(faded)[3][2])<1e-6 and faded['layers'][0]['amount']==0
            for edit in [dict(index=1,amount=0),dict(index=0,amount=-1)]:
                call('clay_build',fail=True,source=layered['files']['project'],layerEdit=edit)
            assert halfway['mixedPoints']==1 and abs(vertices(halfway)[3][2]-points[3][2]/2)<1e-6
            for bad in [dict(source='pair.obj',amount=2),dict(source='../pair.obj',amount=1),dict(source=built['files']['project'],amount=.5)]:
                call('clay_build',fail=True,source='pair.obj',shapeMix=bad)
            assert points[:3]==baseline[:3] and points[4:]==baseline[4:] and 0.02778<points[3][2]<0.02779
            assert sampled['effects']==[1]
            pull=dict(stroke,brush='Move',delta=[0,0,.1],strength=.5)
            pulled,_=call('clay_build',source='pair.obj',strokes=[pull])
            assert pulled['effects']==[1] and abs(vertices(pulled)[3][2]-.075)<1e-6 and vertices(pulled)[:3]==baseline[:3]
            (root/'fold.obj').write_text('v 0 0 0\nv .1 0 0\nv 0 .1 0\nv 0 0 .04\nv .1 0 .04\nv 0 .1 .04\nv 1 0 0\nv 1 0 .04\nf 1 2 3\nf 4 6 5\nf 2 7 3\nf 7 8 3\nf 8 5 6\n')
            fold=dict(pull,part=1,path=[[-1,-.1,.04]],radius=.3)
            both,_=call('clay_build',source='fold.obj',strokes=[fold]);near,_=call('clay_build',source='fold.obj',strokes=[dict(fold,connected=True)])
            assert both['effects']==[6] and near['effects']==[3],(both['effects'],near['effects'])
            assert near['strokeBytes']==36 and both['strokeBytes']==72
            wide=dict(fold,connected=True,radius=2,path=[[-.8,-.1,.04]])
            radial,_=call('clay_build',source='fold.obj',strokes=[wide]);along,_=call('clay_build',source='fold.obj',strokes=[dict(wide,edgeDistance=True)])
            assert radial['effects'][0]>along['effects'][0] and along['effects']==[5],(radial['effects'],along['effects'])
            for bad in [dict(pull,edgeDistance=True),dict(stroke,edgeDistance=True),dict(pull,connected=True,edgeDistance=1)]:call('clay_build',fail=True,source='pair.obj',strokes=[bad])
            for brush in ['Standard','Clay','Layer','Paint','Mask','Smooth','Relax','Flatten','Polish','Crease','Pinch']:
                stroke_fold=dict(fold,brush=brush,connected=True,path=[fold['path'][0]]*2);del stroke_fold['delta']
                if brush=='Paint':stroke_fold['rgb']=[12,78,172]
                local,_=call('clay_build',source='fold.obj',strokes=[stroke_fold])
                assert local['effects'][0]<=3 and (brush in ['Flatten','Polish','Relax'] or local['effects'][0]>0),(brush,local['effects'])
            for bad in [dict(pull,connected=1),dict(stroke,connected=True,edgeDistance=True)]:
                call('clay_build',fail=True,source='pair.obj',strokes=[bad])
            core,_=call('clay_build',source='pair.obj',strokes=[dict(pull,core=.6,path=[[anchor[0]+.1,*anchor[1:]]])])
            assert vertices(core)==vertices(pulled),'full travel inside Move core'
            for bad in [dict(stroke,core=.5),dict(pull,core=.95),dict(pull,core=-.1),dict(pull,path=[anchor,anchor]),dict(stroke,brush='Move'),dict(stroke,delta=[0,0,1])]:
                call('clay_build',fail=True,source='pair.obj',strokes=[bad])
            layer=dict(stroke,brush='Layer',height=.2)
            stamp,_=call('clay_build',source='pair.obj',strokes=[layer])
            repeat,_=call('clay_build',source='pair.obj',strokes=[dict(layer,path=[anchor]*8)])
            assert vertices(stamp)==vertices(repeat) and abs(vertices(stamp)[3][2]-.06)<1e-6
            call('clay_build',fail=True,source='pair.obj',strokes=[dict(stroke,height=.2)])
            protected,_=call('clay_build',source='pair.obj',strokes=[dict(stroke,brush='Mask'),stroke])
            assert protected['effects']==[1,0] and vertices(protected)==baseline
            assert protected['strokeBytes']==3*(4+12), 'only selected triangle needs a before image'
            for brush in ['Pinch','Crease','Flatten','Polish','Smooth','Relax']:
                study,_=call('clay_build',primitives=[dict(shape='Sphere',size=[1,1,1])]*2,
                             strokes=[dict(stroke,brush=brush,path=[[0,0,.5]],radius=.3,strength=.6)])
                assert 0<study['effects'][0]<1026 and study['strokeBytes']==1026*12
                assert study['components'][0]['max']==[.5,.5,.5]
            color=dict(stroke,brush='Paint',rgb=[21,98,185])
            colored,_=call('clay_build',source='pair.obj',strokes=[color])
            assert colored['effects']==[1] and vertices(colored)==vertices(protected)
            def pixel(scene):
                result,_=call('clay_pick',source=scene['files']['project'],pixels=[[499,498]])
                return result['hits'][0]
            paint_hit=pixel(colored)
            assert max(abs(x-y) for x,y in zip(paint_hit['rgb'],color['rgb']))<=2 and paint_hit['mask']==0
            masked_hit=pixel(protected)
            assert .99<masked_hit['mask']<=1 and masked_hit['rgb']==right['rgb']
            assert (root/colored['files']['image']).read_bytes()!=(root/protected['files']['image']).read_bytes()
            call('clay_build',fail=True,source='pair.obj',strokes=[dict(stroke,part=3)])
            call('clay_build',fail=True,source='pair.obj',strokes=[dict(stroke,brush='Paint')])
            edit = {'part':2,'parent':0,'name':'Wing','axis':'Y','pivot':[0,0,0],'keys':[[30,25],[90,-25]]}
            report,images = call('clay_build',source='pair.obj',frame=30,changes=[edit])
            files = report['files']
            png = (root/files['image']).read_bytes()
            assert png.startswith(b'\x89PNG') and base64.b64decode(images[0]['data'])==png
            assert (root/files['glb']).read_bytes()[:4]==b'glTF'
            for key in ('project','glb'):
                again,_ = call('clay_inspect',source=files[key])
                assert again['joints']==report['joints'] and again['joints'][1]['keys']==edit['keys']
                assert again['components'][1]['joint']==1
            picks,_=call('clay_pick',source=files['project'],frames=[0,30],pixels=[[684,220],[300,220],[685,221]])
            bent,flat,near=picks['hits']
            assert bent['frame']==30 and flat['frame']==0 and bent['joint']==near['joint']==1
            assert abs(bent['posed'][2])>.1 and abs(bent['rest'][2])<1e-6 and flat['posed']==flat['rest']
            assert abs(bent['rest'][0]*0.906307787-bent['posed'][0])<1e-6
            assert picks['indexedTiles']==2
            dancer,preview = call('clay_build',frame=20,view='Isometric')
            fitting,_=call('clay_inspect',source=dancer['files']['project'],firstPart=217)
            trim=fitting['components'][0]
            assert trim['part']==217 and trim['joint']==8
            revised,_=call('clay_build',source=dancer['files']['project'],strokes=[dict(color,part=217,radius=2,path=[trim['front']])],frames=[0,20,86])
            assert revised['effects']==[trim['points']] and revised['joints']==dancer['joints']
            # A whole batch should pay for one rig render, not a browser per strand.
            detail,_=call('clay_inspect',firstPart=190)
            strands=[p for p in detail['components'] if p['joint']==13]
            strokes=[dict(color,part=p['part'],path=[[-.667,-.748,.203]],radius=.38,rgb=[8,145,156]) for p in strands]
            ink,_=call('clay_build',frames=[0,20,59,86],strokes=strokes)
            aimed,_=call('clay_pick',frames=[0,20,59,86],pixels=[[1266,300],[5,5],[90,300],[471,300],[862,300]])
            tip,background,*others=aimed['hits']
            assert background is None and tip['posed']!=tip['rest']
            assert [p['frame'] for p in [tip,*others]]==[86,0,20,59]
            assert all(p['joint']==13 for p in [tip,*others])
            guided,_=call('clay_build',strokes=[dict(color,part=tip['part'],path=[tip['rest']],radius=.1)])
            assert guided['effects'][0]>0 and guided['joints']==dancer['joints']
            after,_=call('clay_pick',source=guided['files']['project'],frames=[0,20,59,86],pixels=[[1266,300]])
            painted_tip=after['hits'][0]
            assert painted_tip['part']==tip['part'] and painted_tip['rgb']!=tip['rgb']
            print('Ink Dancer frame 86, pixel (1266,300): part',tip['part'],'joint',tip['joint'],'RGB',tip['rgb'],'->',painted_tip['rgb'])
            assert len(strands)==15 and all(n>0 for n in ink['effects']) and ink['joints']==dancer['joints']
            assert ink['strokeBytes']==4*sum(p['points'] for p in strands)
            print('Bristles: %d changed points, %d before-image bytes vs %d for full snapshots' % (sum(ink['effects']), ink['strokeBytes'], 20*dancer['vertices']*len(strokes)))
            restored,_=call('clay_inspect',source=revised['files']['glb'])
            assert restored['joints']==dancer['joints']
            close,portrait=call('clay_build',focusJoint=3,frames=[0,24])
            assert close['parts']==290 and (root/close['files']['glb']).read_bytes()==(root/dancer['files']['glb']).read_bytes()
            face,_=call('clay_pick',focusJoint=3,frames=[0,24],pixels=[[192,192],[576,192]])
            assert [hit['joint'] for hit in face['hits']]==[3,3]
            call('clay_pick',fail=True,focusJoint=99,pixels=[[384,384]])
            follow=dict(focusJoint=13,follow=True,frames=[0,20,59,86])
            tracking,_=call('clay_build',**follow)
            centers,_=call('clay_pick',**follow,pixels=[[192+i*384,192] for i in range(4)])
            assert [p['joint'] for p in centers['hits']]==[13]*4
            assert (root/tracking['files']['project']).read_bytes()==(root/dancer['files']['project']).read_bytes()
            call('clay_build',fail=True,follow=True)
            assert dancer['parts']==290 and len(dancer['joints'])==17 and len(preview[0]['data'])>10000
            assert (root/dancer['files']['glb']).read_bytes()==(server.parents[1]/'ink-dancer.glb').read_bytes()
            updated,_ = call('clay_build',source=dancer['files']['project'],changes=[{'joint':13,'keys':[[20,10]]}],frame=20,view='Isometric')
            assert updated['joints'][13]['keys']==[[20,10]]
            assert (root/updated['files']['image']).read_bytes()!=(root/dancer['files']['image']).read_bytes()
            panel,images = call('clay_build',source=dancer['files']['project'],frames=[0,20,38,86])
            pixels = base64.b64decode(images[0]['data'])
            assert int.from_bytes(pixels[16:20],'big')==1536 and int.from_bytes(pixels[20:24],'big')==384
            assert (root/panel['files']['project']).read_bytes()==(root/dancer['files']['project']).read_bytes()
            call('clay_build',fail=True,frame=1,frames=[2,3])
            print('PASS: stdio negotiation, tool discovery,',len(rejected),'invalid jobs, Bow preset byte match, Bow subtree close-up and project/GLB picks, part camera fit and planted boot picks, delayed pendant motion, per-center brush pressure, directional skin gradient, Atelier bristles, brocade, knee and elbow weight recovery and byte match, pinned Move, Tide brush flex byte match, live Crease normals, pinned Smooth and Relax borders, Kingfisher byte match, Porcelain project and GLB byte match, local part subdivision, Rose paint and animated GLB byte match, eleven connected freehand brushes, four-track Breeze byte match, edge-distance Move, three-layer Glance cheek animation, connected Move on a folded sheet, Move core, multi-key and overlapping layer morphs, facial rig and pick, compound rotation, layer visibility and resumption, layer naming, direct stroke recording, topology-aware sculpt layers and selective bake, shape mixing, GLB weight recovery, painted and radial parent blending, mirrored tracks, curve and parent editing, tracked bristles and joint portrait pick and byte-equivalent GLB, Copperwing (43 parts / 5 joints), five primitive types, scoped transform, grouped bindings and animated assembly return, pixel-to-rest and guided paint, twelve scoped brushes including capped Layer, local before images, OBJ binding, PNG, project/GLB returns, Ink Dancer byte match, visible re-key, 15-part ink batch and 4-frame sheet')
        finally:
            proc.stdin.close()
