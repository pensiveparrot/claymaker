"""Emit one clay_build job comparing constant and tapered brush pressure."""
import json
import math


def study():
    slab = dict(shape='Box', name='Pressure study', size=[1.5, 1, .15], detail=3,
                rgb=[225, 218, 202])
    strokes = []
    for row in range(2):
        samples = [i / 80 for i in range(81)]
        path = [[1.16 * (t - .5), .21 - .42 * row + .075 * math.sin(2 * math.pi * t), .075]
                for t in samples]
        pressure = [round(math.sin(math.pi * t) ** 2, 5) if row else 1 for t in samples]
        common = dict(part=1, path=path, pressure=pressure, radius=.105, strength=.95)
        strokes.append(dict(common, brush='Paint', rgb=[22, 100, 107]))
        strokes.append(dict(common, brush='Layer', height=.46, falloff='Firm'))
    return dict(primitives=[slab], strokes=strokes, recordLayer='Relief')


if __name__ == '__main__':
    print(json.dumps(study()))
