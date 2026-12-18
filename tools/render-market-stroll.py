"""Render 街角好买卖 (Market Stroll), an original acoustic tabletop swing.

Authoring only; no Python, network, or sampler runs in the game.
Requires numpy, ffmpeg, and the *v5.flac piano notes in the range F#2–F#5
from https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404/Samples
(Alexander Holm, CC BY 3.0). See public/audio/piano-credits.txt.

Usage: python render-market-stroll.py path/to/Samples path/to/output.m4a [--ffmpeg path]
"""
import argparse
from functools import lru_cache
from pathlib import Path
import subprocess
import numpy as np


SR = 44100
BPM = 112
BEATS = 4
# A / A' / B / A'' in G major. Lead-sheet triples are beat, pitch, duration.
# The answering rests leave the dice and transaction sounds breathing room.
MELODY = [
    [(.5,71,.29),(1,74,.52),(2,76,.61),(3,74,.35),(3.5,71,.31)],
    [(0,69,.86),(1.5,71,.36),(2,74,1.18)],
    [(.5,72,.30),(1,76,.56),(2,79,.73),(3.5,76,.29)],
    [(0,74,1.35),(2,72,.36),(2.5,71,.35),(3,69,.64)],
    [(0,71,.54),(1,74,.36),(1.5,76,.70),(3,79,.52)],
    [(.5,78,.30),(1,76,.38),(1.5,74,.40),(2,72,1.16)],
    [(0,71,.62),(1,69,.52),(2,67,1.25)],
    [(0,69,.36),(1,74,.71),(3,69,.32),(3.5,70,.28)],

    [(0,71,.34),(.5,74,.29),(1.5,76,.35),(2,74,.75),(3.5,71,.28)],
    [(0,69,.85),(1.5,71,.27),(2,74,.62),(3,78,.55)],
    [(0,79,.64),(1.5,76,.28),(2,72,.68),(3.5,71,.30)],
    [(0,69,.95),(1.5,72,.29),(2,74,1.32)],
    [(.5,71,.30),(1,74,.60),(2,76,.32),(2.5,74,.32),(3,71,.58)],
    [(0,72,.59),(1,76,.58),(2,78,.64),(3.5,74,.27)],
    [(0,71,.69),(1.5,69,.37),(2,67,1.36)],
    [(.5,67,.40),(1.5,71,.38),(2,72,.78)],

    [(0,76,1.48),(2,79,.55),(3,77,.60)],
    [(0,76,.92),(1.5,72,.35),(2,69,1.33)],
    [(.5,74,.27),(1,78,.62),(2,76,.91),(3.5,74,.26)],
    [(0,71,1.50),(2.5,69,.27),(3,67,.60)],
    [(0,72,.87),(1.5,76,.36),(2,79,1.32)],
    [(0,77,.62),(1,76,.50),(2,74,1.45)],
    [(.5,72,.34),(1,69,.72),(2.5,74,.40),(3,78,.62)],
    [(0,74,1.33),(2.5,69,.35),(3,70,.55)],

    [(0,71,.32),(.5,74,.30),(1.5,76,.36),(2,74,.62),(3.5,71,.28)],
    [(0,69,.84),(1.5,71,.39),(2,74,1.25)],
    [(.5,72,.32),(1,76,.66),(2,79,.65),(3.5,76,.28)],
    [(0,74,1.09),(1.5,72,.30),(2,71,.64),(3,69,.58)],
    [(0,71,.57),(1,74,.37),(1.5,76,.61),(3,79,.64)],
    [(0,78,.62),(1,74,.55),(2,72,.57),(3,69,.62)],
    [(0,71,.72),(1,69,.64),(2,67,1.28)],
    [(0,67,.25),(.5,69,.29),(1,71,.54),(2,67,.65)],
]
# Root/fifth/guide tones for the walking left hand and clipped off-beat chords.
G=(43,50,59,62); D=(50,45,54,60); C=(48,55,59,64); EM=(52,47,55,62)
AM=(45,52,55,60); B7=(47,54,57,63); A7=(45,52,55,61); CM=(48,55,58,63)
CHORDS=[G,EM,C,D, G,AM,G,D, G,EM,C,D, G,A7,G,G,
        C,AM,D,G, C,CM,AM,D, G,EM,C,D, G,D,G,G]
assert len(MELODY) == len(CHORDS) == 32


def render(sample_dir, output, ffmpeg):
    rng = np.random.default_rng(1124306)
    duration = len(MELODY) * BEATS * 60 / BPM
    n = round(duration * SR)
    mix = np.zeros((n, 2), dtype=np.float64)
    # A small breath at cadences, within an exactly loopable total length.
    lengths = np.array([1 + .013*np.cos(i*.74) + (.058 if i%8==7 else 0)
                        for i in range(len(MELODY))])
    starts = np.r_[0, np.cumsum(lengths)] * (duration / sum(lengths))
    layers = [("F#2",42),("A2",45),("C3",48),("D#3",51),("F#3",54),("A3",57),
              ("C4",60),("D#4",63),("F#4",66),("A4",69),("C5",72),("D#5",75),("F#5",78)]

    @lru_cache(None)
    def recorded(name):
        raw = subprocess.check_output([ffmpeg, "-nostdin", "-v", "error", "-i",
            str(sample_dir/(name+"v5.flac")), "-t","5","-ar",str(SR),"-ac","2","-f","f32le","-"])
        sam = np.frombuffer(raw, dtype="<f4").reshape((-1,2))
        threshold = np.max(np.abs(sam))*.012
        first = np.flatnonzero(np.max(np.abs(sam), axis=1)>threshold)[0]
        sam = sam[max(0,first-round(.009*SR)):]
        # Preserve the piano's attack/decay, stereo image, and register,
        # but even out recording-level differences between individual keys.
        level = np.sqrt(np.mean(sam[:round(SR*.28)]**2))
        return sam / max(.001,level)**.8

    def strike(bar, beat, key, held, strength, melody=False):
        secs = (starts[bar+1]-starts[bar])/BEATS
        # A light lilt, rather than fully dotted or grid-quantized eighths.
        beat += .071 if abs(beat % 1 - .5) < .01 else 0.
        at = starts[bar]+beat*secs + (.047 if melody else .018) + rng.uniform(-.010,.010)
        start = max(0,round(at*SR))
        name, root = min(layers, key=lambda pair: abs(key-pair[1]))
        assert abs(key-root)<=1
        sample = recorded(name)
        held *= secs
        release = .16 if melody else .12
        count = min(n-start, round((held + 4*release)*SR))
        pos = np.arange(count) * (2**((key-root)/12))
        grid = np.arange(len(sample))
        st = np.column_stack([np.interp(pos,grid,sample[:,i],right=0) for i in (0,1)])
        t = np.arange(count)/SR
        env = np.exp(-np.maximum(t-held,0)/release)
        env[-min(count,1024):] *= np.linspace(1,0,min(count,1024))
        mix[start:start+count] += st * (strength * rng.uniform(.96,1.04) * env[:,None])

    for bar, (melody, chord) in enumerate(zip(MELODY, CHORDS)):
        root, fifth, low, high = chord
        intensity = [1., 1.02, .93, 1.04][bar//8] * (1 + .035*np.cos(bar*.85))
        # Two-beat bass and soft guitar-like chord chops; the bridge opens
        # into a legato question and answer before returning to the skip.
        strike(bar, 0, root, .66 if bar//8 != 2 else 1.2, .38*intensity)
        if bar != 31:
            strike(bar, 2, fifth, .55 if bar//8 != 2 else .83, .29*intensity)
            if bar%8 in (1,5):
                strike(bar, 3.5, CHORDS[bar+1][0]-1, .30, .23*intensity)
        for beat in ([1] if bar%8==7 else ([1, 2.5] if bar%4==2 else [1,3])):
            for i,key in enumerate((low,high)):
                strike(bar, beat+i*.029, key, .27 if bar//8!=2 else .55,
                       (.21 if i==0 else .19)*intensity)
        if bar == 31:
            for i,key in enumerate((43,55,59,62)):
                strike(bar, 2+i*.024, key, .69, .21 if i==0 else .155)
        for i,(offset,key,length) in enumerate(melody):
            emphasis = (1.04 if i == 0 else .90 if length < .48 else 1.)
            strike(bar,offset,key,length,.66*intensity*emphasis,True)
    # Small room reflections, filtered to keep attacks intimate. The samples
    # themselves already contain sympathetic string resonance and stereo space.
    dry = mix.copy()
    for ms,vol in [(32,.055),(47,.056),(72,.040),(101,.027),(147,.018),(217,.016),(279,.011)]:
        d=round(SR*ms/1000)
        mix[d:]+=dry[:-d,::-1]*vol
    ramp=round(SR*.25)
    mix[-ramp:] *= np.linspace(1,0,ramp)[:,None]
    # Match the existing music bus loudness, without limiting key attacks.
    mix *= .43 / np.max(np.abs(mix))
    subprocess.run([ffmpeg, "-nostdin", "-v","error","-y","-f","f32le","-ar",str(SR),
                    "-ac","2","-i","-", "-af","highpass=f=36,lowpass=f=9400",
                    "-c:a","aac","-b:a","112k","-movflags","+faststart",
                    "-metadata","title=街角好买卖 · Market Stroll",
                    "-metadata","comment=Piano samples: Salamander Grand Piano v3 by Alexander Holm (CC BY 3.0).",
                    str(output)],input=mix.astype("<f4").tobytes(),check=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sample_dir",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--ffmpeg",default="ffmpeg")
    args=parser.parse_args()
    render(args.sample_dir,args.output,args.ffmpeg)
