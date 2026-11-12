"""Convert the CC BY-NC-SA2.0 official printable classic into attributed card data.
Read-only input. Requires pdfplumber in a separate tooling environment, not production.
"""
import argparse,hashlib,json,re
from pathlib import Path
import pdfplumber
args=argparse.ArgumentParser();args.add_argument('pdf',type=Path);args.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'server/data/cah-classic.json');opt=args.parse_args()
answers=[];prompts=[]
with pdfplumber.open(opt.pdf) as pdf:
    assert len(pdf.pages)==17,'This importer is for the17-page classic printable only.'
    for index,page in enumerate(pdf.pages):
        rectangles=sorted([r for r in page.rects if 140<r['width']<145 and 140<r['height']<145],key=lambda r:(round(r['top']),round(r['x0'])))
        for r in rectangles:
            text=page.crop((r['x0']+5,r['top']+5,r['x1']-5,r['bottom']-17)).extract_text(x_tolerance=1,y_tolerance=3) or ''
            text=' '.join(text.split())
            if not text:continue
            if index<14:answers.append(text)
            else:
                blanks=len(re.findall(r'_{3,}',text));haiku=text.lower()=='make a haiku.'
                prompts.append({'text':re.sub(r'_{3,}','____',text),'pick':3 if haiku else max(1,blanks),'draw':2 if haiku or blanks==3 else 0})
assert len(answers)==500 and len(prompts)==80,(len(answers),len(prompts))
assert all(1<=p['pick']<=3 for p in prompts)
result={'name':'CAH printable classic','author':'Cards Against Humanity LLC','edition':'Official17-page printable;500white/80black cards, not the latest retail edition','source':'https://s3.amazonaws.com/cah/CAH_MainGame.pdf','sourceSha256':hashlib.sha256(opt.pdf.read_bytes()).hexdigest(),'license':'CC BY-NC-SA2.0','licenseUrl':'https://creativecommons.org/licenses/by-nc-sa/2.0/','modifications':'Whitespace and blank runs normalized; pick/draw metadata added. Game code is independent.','prompts':prompts,'answers':answers}
opt.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('Imported',len(prompts),'prompts and',len(answers),'answers; pick counts:',{n:sum(p['pick']==n for p in prompts) for n in [1,2,3]})
