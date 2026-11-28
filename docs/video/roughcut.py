"""Rough cut: footage segments per scene + cleaned voice clips + ducked music -> footage/roughcut.mp4.
Run from docs/video: python3 roughcut.py. Inputs are gitignored (footage/, audio/)."""
import subprocess

def dur(p):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]))

HS, GP = 'footage/hover-shake-1080p.mp4', 'footage/gameplay-1080p.mp4'
HC = 'footage/heart-clean.mp4'  # GP 28.5-34.0 with the unused gospel banner patched out
# (voice clips, [(source, start[, seconds])]); without seconds, a second shot starts 3 s before the first clip ends.
# No two scenes share footage, so no popup shows twice.
SCENES = [
    (['v01a'], [(HS, 0)]),
    (['v02a'], [(HS, 26)]),
    (['v03a'], [(HS, 33)]),          # title card goes on top in Canva
    (['v04a'], [(HS, 12.9)]),        # shake (ends before the HS banner at 18.25)
    (['v05a'], [(GP, 2.2)]),         # rest (HS rest has a banner; GP 0-2 shows Chrome's debugging bar)
    (['v06a'], [(GP, 8.9)]),         # click an ant
    (['v07a'], [(GP, 42)]),          # priest log, after the heart bubble is gone
    (['v08a', 'v08b'], [(GP, 50.5, 'until', 65.6)]),  # meter close-up in Canva; slowed ~0.9x to end before scene 11
    (['v09a'], [(GP, 15.5)]),        # BRING ME SUGAR
    (['v10a'], [(HC, 0, 5.5), (GP, 37.25)]),  # heart, then the priest reads it (banner gone at 37)
    (['v11a', 'v11b'], [(GP, None)]),  # gospel banner and scroll; start set so it ends at the E press
    (['v12a', 'v12b'], [(GP, 88.3), (GP, 103.5)]),  # E + chronicle opening once, then the temple
    (['v13a', 'v13b'], [(GP, 122.5)]),  # offline, after the third banner has fallen
    (['v14a'], [(GP, 145)]),         # wide shot, end card in Canva
]
E_PRESS = 88.3
LEAD, GAP, TAIL = 0.35, 0.45, 0.7
MIN_SCENE = 3.0

inputs, vf, af, t = [], [], [], 0.0
src_idx = {}
for p in (HS, GP, HC):
    src_idx[p] = len(src_idx); inputs += ['-i', p]
vparts, aparts = [], []
for si, (clips, shots) in enumerate(SCENES):
    lens = [dur(f'audio/clean/{c}.wav') for c in clips]
    length = max(MIN_SCENE, LEAD + sum(lens) + GAP * (len(lens) - 1) + TAIL)
    if len(shots) == 1: cuts = [length]
    else:
        first = shots[0][2] if len(shots[0]) == 3 else LEAD + lens[0] - 3.0
        cuts = [first, length - first]
    for k, (shot, d) in enumerate(zip(shots, cuts)):
        src, start = shot[:2]
        if start is None: start = E_PRESS - length
        lbl = f'v{si}_{k}'
        if len(shot) == 4:  # (src, start, 'until', end): stretch that footage over the scene
            vf.append(f'[{src_idx[src]}:v]trim=start={start}:end={shot[3]},setpts=(PTS-STARTPTS)*{d / (shot[3] - start):.4f},fps=30,trim=duration={d:.3f}[{lbl}]')
        else:
            vf.append(f'[{src_idx[src]}:v]trim=start={start}:duration={d:.3f},setpts=PTS-STARTPTS[{lbl}]')
        vparts.append(f'[{lbl}]')
    at = t + LEAD
    for c, L in zip(clips, lens):
        idx = len(inputs) // 2; inputs += ['-i', f'audio/clean/{c}.wav']
        ms = int(at * 1000)
        af.append(f'[{idx}:a]adelay={ms}|{ms}[a{c}]'); aparts.append(f'[a{c}]')
        at += L + GAP
    print(f'scene {si + 1:2} {t:6.1f}s  {length:5.1f}s')
    t += length

music = len(inputs) // 2; inputs += ['-stream_loop', '1', '-i', 'audio/music.mp3']
fc = ';'.join(vf + [f'{"".join(vparts)}concat=n={len(vparts)}:v=1:a=0[v]'] + af + [
    f'{"".join(aparts)}amix=inputs={len(aparts)}:normalize=0,apad,atrim=0:{t:.3f}[voice]',
    '[voice]asplit[vo][key]',
    f'[{music}:a]atrim=0:{t:.3f},volume=0.32,afade=t=in:d=1,afade=t=out:st={t - 3:.3f}:d=3[m]',
    '[m][key]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450[duck]',
    '[vo][duck]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5,aresample=48000[a]',
])
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]',
                '-c:v', 'h264_videotoolbox', '-b:v', '10M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
                'footage/roughcut.mp4'], check=True)
print(f'total {t:.1f}s -> footage/roughcut.mp4')
