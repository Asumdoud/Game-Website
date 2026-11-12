"""Make playable30s PCM excerpts from the existing authorized MP3 copies only."""
import hashlib,json,subprocess,wave
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'private-media'
out=root/'songless';out.mkdir(exist_ok=True)
for t in json.loads((root/'manifest.json').read_text())['tracks']:
    dest=out/(t['id']+'.wav')
    if not dest.exists():
        subprocess.run(['ffmpeg','-v','error','-n','-i',str(root/'audio'/t['file']),'-t','30','-ac','1','-ar','22050','-c:a','pcm_s16le','-map_metadata','-1',str(dest)],check=True)
    with wave.open(str(dest)) as f:
        assert f.getnchannels()==1 and f.getsampwidth()==2 and f.getframerate()==22050
        assert f.getnframes()==661500
    print(t['id'],dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest())
