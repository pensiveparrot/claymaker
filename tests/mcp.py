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

        def call(name, fail=False, **args):
            result = rpc('tools/call', dict(name=name, arguments=args))
            assert result.get('isError', False) == fail, result['content'][0]
            if not fail:
                return json.loads(result['content'][0]['text']), result['content'][1:]

        try:
            assert rpc('initialize', {'protocolVersion':'2025-06-18','capabilities':{},'clientInfo':{'name':'test','version':'1'}})['protocolVersion']=='2025-06-18'
            rpc('notifications/initialized', notify=True)
            assert rpc('ping') == {}
            assert {t['name'] for t in rpc('tools/list')['tools']} == {'clay_inspect','clay_build'}
            for bad in [{'source':'../secret.obj'}, {'source':'C:/secret.obj'}, {'frame':True}, {'script':'alert(1)'}, {'changes':[{'joint':0,'keys':[[20,5],[20,8]]}]}, {'changes':[{'joint':99}]}]:
                call('clay_build', fail=True, **bad)
            assert not list(root.glob('job-*'))
            info,_ = call('clay_inspect', source='pair.obj')
            assert info['parts']==2 and not info['joints']
            anchor = info['components'][1]['front']
            stroke = dict(part=2, brush='Standard', path=[anchor], radius=0.2, strength=1)
            def vertices(report):
                lines=(root/report['files']['project']).read_text().splitlines()
                return [list(map(float,line.split()[1:])) for line in lines if line.startswith('v ')]
            sampled,_=call('clay_build',source='pair.obj',strokes=[stroke])
            points=vertices(sampled)
            original,_=call('clay_build',source='pair.obj')
            baseline=vertices(original)
            assert points[:3]==baseline[:3] and points[4:]==baseline[4:] and 0.02778<points[3][2]<0.02779
            assert sampled['effects']==[1]
            protected,_=call('clay_build',source='pair.obj',strokes=[dict(stroke,brush='Mask'),stroke])
            assert protected['effects']==[1,0] and vertices(protected)==baseline
            color=dict(stroke,brush='Paint',rgb=[21,98,185])
            colored,_=call('clay_build',source='pair.obj',strokes=[color])
            assert colored['effects']==[1] and vertices(colored)==vertices(protected)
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
            assert len(strands)==15 and all(n>0 for n in ink['effects']) and ink['joints']==dancer['joints']
            assert ink['strokeBytes']==4*sum(p['points'] for p in strands)
            print('Bristles: %d changed points, %d before-image bytes vs %d for full snapshots' % (sum(ink['effects']), ink['strokeBytes'], 20*dancer['vertices']*len(strokes)))
            restored,_=call('clay_inspect',source=revised['files']['glb'])
            assert restored['joints']==dancer['joints']
            assert dancer['parts']==278 and len(dancer['joints'])==14 and len(preview[0]['data'])>10000
            assert (root/dancer['files']['glb']).read_bytes()==(server.parents[1]/'ink-dancer.glb').read_bytes()
            updated,_ = call('clay_build',source=dancer['files']['project'],changes=[{'joint':13,'keys':[[20,10]]}],frame=20,view='Isometric')
            assert updated['joints'][13]['keys']==[[20,10]]
            assert (root/updated['files']['image']).read_bytes()!=(root/dancer['files']['image']).read_bytes()
            panel,images = call('clay_build',source=dancer['files']['project'],frames=[0,20,38,86])
            pixels = base64.b64decode(images[0]['data'])
            assert int.from_bytes(pixels[16:20],'big')==1536 and int.from_bytes(pixels[20:24],'big')==384
            assert (root/panel['files']['project']).read_bytes()==(root/dancer['files']['project']).read_bytes()
            call('clay_build',fail=True,frame=1,frames=[2,3])
            print('PASS: stdio negotiation, tool discovery, 9 invalid jobs, isolated sculpt/mask/paint, OBJ binding, PNG, project/GLB returns, Ink Dancer byte match, visible re-key, 15-part ink batch and 4-frame sheet')
        finally:
            proc.stdin.close()
