"""Generate a clay_build request for an original clockwork moth. No input assets."""
import json


def copperwing():
    parts, changes = [], []
    dark, shell, gold = '211d3d', '493572', 'ffb552'
    mint, jade, white = '92ffeb', '139baf', 'fff1cf'

    def add(name, shape, color, center, size, angle=0):
        parts.append(dict(name=name, shape=shape, rgb=list(bytes.fromhex(color)),
                          center=center, size=size, rotate=[0, 0, angle]))

    def bind(name, start, parent, pivot, axis, keys):
        changes.append(dict(name=name, parts=list(range(start+1, len(parts)+1)),
                            parent=parent, pivot=pivot, axis=axis, keys=keys))

    # The unbound pieces remain fixed to root 0.
    add('Violet base', 'Cylinder', shell, [0,-.87,0], [1.14,.15,.71])
    add('Gilt edge', 'Cylinder', gold, [0,-.85,0], [1.16,.022,.72])
    add('Socket', 'Cylinder', dark, [0,-.77,0], [.43,.10,.4])
    add('Spindle', 'Cylinder', gold, [0,-.60,0], [.055,.35,.055])
    start = len(parts)
    add('Abdomen', 'Capsule', shell, [0,-.23,0], [.42,.67,.41])
    add('Collar', 'Cylinder', gold, [0,.015,0], [.48,.10,.43])
    add('Clock rim', 'Torus', gold, [0,-.235,.19], [.34,.34,.07])
    add('Clock jewel', 'Sphere', jade, [0,-.235,.22], [.19,.19,.09])
    add('Glint', 'Sphere', mint, [-.024,-.206,.265], [.05,.05,.025])
    bind('Balance',start,0,[0,-.5,0],'Z',[[25,7],[57,0],[85,-7],[110,-3]])

    start = len(parts)
    add('Helmet', 'Sphere', shell, [0,.32,0], [.91,.73,.66])
    add('Visor rim', 'Sphere', gold, [0,.30,.15], [.83,.58,.47])
    add('Visor', 'Sphere', dark, [0,.30,.19], [.79,.54,.47])
    for sign in (-1,1):
        add('Eye', 'Sphere', mint, [sign*.164,.31,.398], [.087,.183,.043])
        add('Catchlight', 'Sphere', white, [sign*.164-.012,.355,.42], [.035,.048,.02])
        add('Cheek', 'Sphere', 'fc8191', [sign*.243,.222,.369], [.09,.036,.025])
        add('Antenna', 'Capsule', gold, [sign*.213,.746,0], [.032,.368,.032], -sign*29)
        add('Beacon', 'Sphere', mint, [sign*.305,.91,0], [.105,.105,.105])
        add('Ear', 'Sphere', gold, [sign*.43,.313,0], [.11,.27,.27])
    add('Beak', 'Box', gold, [0,.219,.417], [.056,.056,.031],45)
    bind('Head',start,1,[0,.05,0],'Y',[[18,16],[41,9],[71,-17],[98,-9]])

    for sign, side in [(-1,'Left'),(1,'Right')]:
        start = len(parts)
        for y, tilt, span in [(.17,53,1.14),(-.33,118,.91)]:
            x = .64 if y>0 else .545
            for layer, color in enumerate((gold,dark,jade)):
                width = (.49 if y>0 else .4)-layer*.067
                add(side+' enamel', 'Sphere', color, [sign*x,y,-.136+layer*.038],
                    [width,span-layer*.094,.116], -sign*tilt)
            add(side+' inlay', 'Sphere', mint, [sign*x,y,-.04], [.088,span*.65,.041], -sign*tilt)
        add(side+' hinge', 'Sphere', gold, [sign*.225,-.093,.026], [.152,.152,.15])
        bind(side+' wing',start,1,[sign*.225,-.093,0],'Z',
             [[i,sign*a] for i,a in [(13,19),(30,-11),(46,20),(63,-9),(84,15),(103,-13)]])
    return dict(primitives=parts, changes=changes, frames=[0,13,30,84])


if __name__ == '__main__':
    print(json.dumps(copperwing()))
