"""Emit one of the two clay_build jobs for the Tide bristle study."""
import json
import sys


def tide(source=None):
    if source:
        return dict(source=source, layerEdit=dict(index=2, amount=0),
                    layerPulse=dict(index=2, frame=38, amount=1, start=10, end=67,
                                    keys=[[86, .65], [110, 0]]),
                    focusJoint=13, follow=True, frames=[0, 38, 67, 86])
    tip = dict(path=[[-.667, -.748, .203]], radius=.29, strength=.9)
    parts = range(201, 216)
    wash = [dict(tip, part=p, brush='Paint', rgb=[19, 104, 120], falloff='Soft') for p in parts]
    curls = [dict(tip, part=p, brush='Move', delta=[-.045, .018, 0], falloff='Firm') for p in parts]
    return dict(demo='Kingfisher', strokes=wash + curls, recordLayer='Brush flex')


if __name__ == '__main__':
    print(json.dumps(tide(*sys.argv[1:])))
