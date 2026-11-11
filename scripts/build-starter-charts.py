#!/usr/bin/env python3
"""Generate editable beginner chart drafts from energy onsets in the private starter audio."""
from pathlib import Path
from array import array
import subprocess,json,math,statistics,sys
root=Path(__file__).resolve().parents[1]
tracks=json.loads((root/'private-media/manifest.json').read_text())['tracks']
output=root/'private-media/charts';output.mkdir(exist_ok=True)
for track in tracks:
 pcm=array('h',subprocess.check_output(['ffmpeg','-v','error','-nostdin','-i',str(root/'private-media/audio'/track['file']),'-ac','1','-ar','16000','-f','s16le','-']))
 if sys.byteorder!='little':pcm.byteswap()
 hop=512;energy=[math.sqrt(sum(x*x for x in pcm[i:i+hop])/hop) for i in range(0,len(pcm)-hop,hop)]
 flux=[0]+[max(0,energy[i]-energy[i-1]) for i in range(1,len(energy))]
 candidates=[]
 for i in range(4,len(flux)-4):
  time=(i+.5)*hop/16000
  if time<2 or time>track['duration']-1:continue
  window=flux[max(0,i-60):i+1];mean=statistics.fmean(window);variance=statistics.fmean((v-mean)**2 for v in window)
  threshold=mean+.65*math.sqrt(variance)
  if flux[i]>max(8,threshold) and flux[i]==max(flux[i-2:i+3]):
   if not candidates or time-candidates[-1][0]>.32:candidates.append((time,flux[i]))
   elif flux[i]>candidates[-1][1]:candidates[-1]=(time,flux[i])
 if len(candidates)>700:candidates=candidates[::math.ceil(len(candidates)/700)]
 pattern=[0,1,2,3,2,1,0,2,3,1]
 notes=[{'lane':pattern[i%len(pattern)],'time':round(t,3),'duration':0} for i,(t,_) in enumerate(candidates)]
 for i,n in enumerate(notes):
  if i%17!=9:continue
  next_same=next((q['time'] for q in notes[i+1:] if q['lane']==n['lane']),track['duration'])
  length=min(.6,next_same-n['time']-.06)
  if length>.25:n['duration']=round(length,3)
 chart={'version':1,'title':track['name'],'artist':track['artist'],'notes':notes}
 (output/(track['id']+'.json')).write_text(json.dumps(chart,indent=2)+'\n')
 track['chartStatus']='automatic-draft'
 print(f'{track["name"]}: {len(notes)} notes, {sum(bool(n["duration"]) for n in notes)} holds')
(root/'private-media/manifest.json').write_text(json.dumps({'version':1,'tracks':tracks},indent=2)+'\n')
