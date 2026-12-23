"""Emit the clay_build recipe for an embossed lacquer blossom on Filigree."""
import json


def blossom():
    # Rest position picked at (186,500) on the twice-refined Front part 87.
    tip = dict(part=87, brush='Stamp', path=[[.0532861843, .7083198657, .1118062309]],
               pattern='Bloom', angle=17, radius=.018)
    return dict(demo='Filigree', subdivisions=2, refinePart=87, recordLayer='Petal relief',
                strokes=[dict(tip, strength=.42),
                         dict(tip, strength=.87, target='Paint', rgb=[166, 31, 62]),
                         dict(tip, strength=1, pattern='Star', radius=.005,
                              target='Paint', rgb=[255, 224, 117])],
                focusPart=87, frames=[0, 32, 45, 65])


if __name__ == '__main__':
    print(json.dumps(blossom()))
