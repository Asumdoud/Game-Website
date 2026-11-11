#!/usr/bin/env python3
"""Copy/transcode the owner's selected, cleared recordings. Never edits source media."""
from pathlib import Path
import subprocess, json, hashlib, argparse
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source-dir',required=True,type=Path,help='Directory of verified staged copies')
source=parser.parse_args().source_dir
selections=[
 ('abba-dancing-queen','02 - Dancing Queen.m4a','Dancing Queen','ABBA'),
 ('eminem-lose-yourself','Lose Yourself.mp3','Lose Yourself','Eminem'),
 ('queen-bohemian-rhapsody','01-01 - Bohemian Rhapsody.opus','Bohemian Rhapsody','Queen'),
 ('queen-dont-stop-me-now',"01-07 - Don't Stop Me Now.opus","Don't Stop Me Now",'Queen'),
 ('nirvana-smells-like-teen-spirit','Smells Like Teen Spirit.mp3','Smells Like Teen Spirit','Nirvana'),
 ('linkin-park-in-the-end','In the End.mp3','In the End','Linkin Park'),
 ('michael-jackson-billie-jean','06 - Billie Jean.opus','Billie Jean','Michael Jackson'),
 ('coldplay-yellow','05 - Yellow.opus','Yellow','Coldplay'),
]
manifest=[]
for ident, filename,title,artist in selections:
 src=source/filename;dest=root/'private-media/audio'/f'{ident}.mp3'
 if not src.is_file():raise SystemExit(f'Missing staged copy: {filename}')
 before=(src.stat().st_size,hashlib.sha256(src.read_bytes()).hexdigest())
 if not dest.exists():subprocess.run(['ffmpeg','-v','error','-nostdin','-n','-i',str(src),'-vn','-c:a','libmp3lame','-b:a','160k','-map_metadata','-1',str(dest)],check=True)
 probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-of','json',str(dest)]))
 if before!=(src.stat().st_size,hashlib.sha256(src.read_bytes()).hexdigest()):raise SystemExit('Staged source changed during copy')
 if dest.stat().st_size>=50*1024*1024:raise SystemExit(f'Unexpectedly large output: {dest.name}')
 manifest.append({'id':ident,'name':title,'artist':artist,'file':dest.name,'duration':float(probe['format']['duration']),'bytes':dest.stat().st_size,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()})
 print(f'{artist} — {title}: {dest.stat().st_size/1048576:.1f} MiB')
(root/'private-media/manifest.json').write_text(json.dumps({'version':1,'tracks':manifest},indent=2)+'\n')
print(f'Total: {sum(t["bytes"] for t in manifest)/1048576:.1f} MiB; {len(manifest)} tracks')
