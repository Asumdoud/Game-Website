import random,json,collections,time
from pathlib import Path
rng=random.Random(41820261111)
def moves(cars,blocks,state):
 occ=set(blocks)
 for c,p in zip(cars,state):
  occ.update((p+i+6*c['lane']) if c['axis']=='h' else (c['lane']+6*(p+i)) for i in range(c['length']))
 for j,(c,p) in enumerate(zip(cars,state)):
  own={(p+i+6*c['lane']) if c['axis']=='h' else (c['lane']+6*(p+i)) for i in range(c['length'])}; other=occ-own
  for d in (-1,1):
   q=p+d
   while 0<=q<=6-c['length']:
    cells={(q+i+6*c['lane']) if c['axis']=='h' else (c['lane']+6*(q+i)) for i in range(c['length'])}
    if cells & other:break
    nxt=list(state);nxt[j]=q;yield j,q,tuple(nxt);q+=d

def solve(cars,blocks):
 start=tuple(c['pos'] for c in cars);todo=collections.deque([start]);seen={start:None}
 while todo and len(seen)<30000:
  s=todo.popleft(); occ=set(blocks)
  for c,p in zip(cars[1:],s[1:]):occ.update((p+i+6*c['lane']) if c['axis']=='h' else (c['lane']+6*(p+i)) for i in range(c['length']))
  if not any(12+x in occ for x in range(s[0]+2,6)):
   path=[]
   while seen[s] is not None:
    prev,j,q=seen[s];path.append([cars[j]['id'],q]);s=prev
   return path[::-1]+[['R',6]]
  for j,q,nxt in moves(cars,blocks,s):
   if nxt not in seen:seen[nxt]=(s,j,q);todo.append(nxt)
 return None
out=[]; buckets=collections.Counter();started=time.time()
for attempt in range(5000):
 cars=[dict(id='R',axis='h',lane=2,length=2,pos=0)];occ={12,13};blocks=set(rng.sample([i for i in range(36)if i not in occ and i//6!=2],2));occ|=blocks
 for n in range(rng.randint(8,11)):
  for _ in range(20):
   axis=rng.choice(['h','v']);lane=rng.randrange(6);length=rng.choice([2,2,3]);pos=rng.randrange(7-length)
   cells={(pos+i+6*lane)if axis=='h'else(lane+6*(pos+i))for i in range(length)}
   if not cells&occ:
    cars.append(dict(id=chr(65+n),axis=axis,lane=lane,length=length,pos=pos));occ|=cells;break
 sol=solve(cars,blocks)
 if not sol or len(sol)<4:continue
 level=0 if len(sol)<7 else 1 if len(sol)<10 else 2
 if buckets[level]>=4:continue
 buckets[level]+=1
 out.append(dict(id=f'club-{level}-{buckets[level]}',level=level,blocks=sorted(blocks),cars=cars,par=len(sol),solution=sol))
 print(attempt,'level',level,'moves',len(sol),'total',len(out),flush=True)
 if len(out)==12:break
assert len(out)==12,(len(out),buckets)
Path('shared/traffic-puzzles.json').write_text(json.dumps(out,indent=2)+'\n')
print('Original generated puzzles saved',round(time.time()-started,1),'seconds')
