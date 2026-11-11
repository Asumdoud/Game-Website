"""Generate original 13x13 sliding-key boards, retaining only BFS-solvable routes.
Run from repository root. Does not read or copy reference puzzle layouts.
"""
import random,json,collections
from pathlib import Path
rng=random.Random(61120261111)
size=13
directions={'up':-size,'right':1,'down':size,'left':-1}
def slide(walls,keys,exit,pos,k,direction):
 start=pos
 while True:
  nxt=pos+directions[direction]
  if nxt in walls or (nxt==exit and k<3):break
  pos=nxt
  if k<3 and pos==keys[k]:k+=1
  if pos==exit:return pos,k,True
 return pos,k,False

def solve(walls,keys,exit,start):
 initial=(start,0);q=collections.deque([initial]);seen={initial:None}
 while q:
  pos,k=q.popleft()
  for direction in directions:
   nxt,nk,won=slide(walls,keys,exit,pos,k,direction)
   state=(nxt,nk)
   if state==(pos,k) or state in seen:continue
   seen[state]=((pos,k),direction)
   if won:
    path=[]
    while seen[state] is not None:
     state,step=seen[state];path.append(step)
    return path[::-1]
   q.append(state)
 return None
out=[];counts=collections.Counter()
for attempt in range(10000):
 exit=rng.randrange(1,12)*13+12
 walls={i for i in range(size*size)if i//size in (0,12)or i%size in(0,12)}-{exit}
 walls|=set(rng.sample([i for i in range(size*size)if i not in walls and i!=exit],rng.randrange(15,24)))
 free=[i for i in range(size*size)if i not in walls and i!=exit]
 start,*keys=rng.sample(free,4)
 solution=solve(walls,keys,exit,start)
 if not solution or len(solution)<10:continue
 level=0 if len(solution)<15 else 1 if len(solution)<21 else 2
 if counts[level]>=4:continue
 counts[level]+=1
 out.append(dict(id=f'ice-{level}-{counts[level]}',level=level,size=size,walls=sorted(walls),start=start,keys=keys,exit=exit,solution=solution))
 print('Original board',out[-1]['id'],'slides',len(solution),flush=True)
 if len(out)==12:break
assert len(out)==12,counts
Path('shared/air-puzzles.json').write_text(json.dumps(out,indent=2)+'\n')
