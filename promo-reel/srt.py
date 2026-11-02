"""Writes rabona-reel.srt from the cue list in timeline.js."""
import os, re, json, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.environ['LIB']
src = open(os.path.join(HERE, 'timeline.js')).read()
cues = [{'t0': float(a), 't1': float(b), 'text': c.replace("\\'", "'")} for a, b, c in re.findall(r"\{ t0: ([\d.]+), t1: ([\d.]+), text: '((?:[^'\\]|\\.)*)' \}", src)]
json.dump(cues, open(os.path.join(HERE, 'out/cues.json'), 'w'))
subprocess.run([os.path.join(LIB, '.venv/bin/python'), os.path.join(LIB, 'core/render/srt.py'), os.path.join(HERE, 'out/cues.json'), os.path.join(HERE, 'rabona-reel.srt')], check=True)
