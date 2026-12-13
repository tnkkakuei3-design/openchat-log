"""Rebuild OC2 from the supplied screen recording's extracted frames and OCR TSV.
Usage: python scripts/restore-oc2.py /path/to/video-check
No year or missing messages are inferred. Search text is unverified OCR.
"""
from pathlib import Path
from collections import defaultdict
from difflib import SequenceMatcher
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import numpy as np,csv,json,re,math,sys
r=Path(sys.argv[1]);repo=Path(__file__).resolve().parent.parent
names={}
for line in '''PRX127 やーちゃん
POA191 EY
PQA104 かっぱ巻き
REX138 かぼす
REX115 りみ
PQR100 サカイ
SRT189 ニカちゃん
PQA163 サキ
PQH108 ごろう丸
AZS157 ミサ
BE126 ぶる
PQA106 ハル
PQA179 ほのか
TGJ107 ナカタ
VIP117 ムギ
PQA139 じっち
REX109 すけ
VIP111 （表示名は原画面参照）
PRX104 マミ
PQA110 しなもん
ACT123 ノブアキ
HAJ109 田中大貴
ACT115 ローズ
PRX123 奏真
VIP101 まりん
ITJ101 サメ
ACT100 愛
REX156 mitsu
XDS135 ナナ
VIP105 れあん
ACT112 ミエコミエコ
DMG125 ピカ
CBP110 きゃなで
PQA117 うさまる
PQA231 こう
ACT114 めぐみ
ACT101 ナギ
PQA164 ゴリさん
CVC115 富士さん
HQQ125 あかね
VIP102 ニコちゃん
MNB132 けむけむ
PQA155 あや
PQA132 うるちゃん
REX139 ラン
PQA128 まさゆき
FP126 TK
REX101 カヴァロ
PQA199 にも犬
VIP114 むぎ
AQS117 武田
PQA221 みーちゃん
AZN109 麗奈
REX159 なる
ACT108 レブ
POI114 かいと
PQA108 ごんざ
HIB111 晴菜
REX104 まゆまゆ
PRX111 大ちゃん
REX135 ♡なお♡
PRX117 あや
VIP126 キョウコ
VIP144 ちゃむ
PRX116 かれん
REX129 けいこ
ACT104 ゆき
PQA152 わか
AQA116 わかな
PQA153 れん
ACT118 ちゃも
PRX126 りこちゃん
PQA228 アルト
PQA134 F-25
PQA200 メタモン
ACT128 まなえ
PRX105 papa61
ACT106 ムチムチ
VIP119 ミノリん
MD568 しのぶ
REX126 ゆん
PRX119 ミカエル
PQA188 ケン
REX107 ごお
ACT119 しょうちゃん
REX157 まお'''.splitlines():names[line.split()[0]]=line
for k,v in {'ITJ191':'ITJ101','FEX104':'REX104','REX116':'REX115','CBRB110':'CBP110','CPPT10':'CBP110','ACTI08':'ACT108','POA163':'PQA163','AQA11':'AQA116','SMD568':'MD568'}.items():names[k]=names[v]
names.update({x:x for x in ['中林代表','Auto-reply','じょん']})
def canonical(t):
 if t in names:return names[t]
 m=re.match(r'^([A-Z]{2,4}[0-9]{2,3})',t)
 if m and m[1] in names:return names[m[1]]
 if t.startswith('X104'):return names['REX104']
 if t.startswith(('SRT1I89','SRT1H9')):return names['SRT189']
 if t.startswith('PQAIG3'):return names['PQA163']
 if 'MD568' in t:return names['MD568']
 return None
records=[]
for path in sorted((r/'ocr-seconds').glob('*.tsv')):
 pixels=np.array(Image.open(r/'seconds'/f'{path.stem}.jpg'));lines=defaultdict(list)
 for w in csv.DictReader(path.open(),delimiter='\t'):
  if w['level']=='5' and w['text'].strip():
   for k in ['left','top','width','height']:w[k]=int(w[k])
   lines[(w['block_num'],w['par_num'],w['line_num'])].append(w)
 ls=[]
 for words in lines.values():
  words.sort(key=lambda w:w['left']);text=''.join(w['text'] for w in words)
  ls.append({'text':text,'x':min(w['left'] for w in words),'y':min(w['top'] for w in words),'bottom':max(w['top']+w['height'] for w in words),'words':words})
 ls.sort(key=lambda l:l['y']);anchors=[]
 for l in ls:
  if not 230<l['y']<1680:continue
  ww=[w for w in l['words'] if w['left']>=95]
  if not ww:continue
  x=ww[0]['left'];t=''.join(w['text'] for w in ww)
  blue=float(np.mean(np.all(pixels[l['y']:l['y']+22,110:700]>225,axis=2)))<.08
  if blue and 95<=x<=150 and canonical(t):anchors.append({**l,'text':canonical(t)})
 for i,l in enumerate(anchors):
  bottom=anchors[i+1]['y']-12 if i+1<len(anchors) else 1715
  text='\n'.join(x['text'] for x in ls if x['y']>l['y']+20 and x['bottom']<bottom)
  times=re.findall(r'(?<!\d)(1[789]:[0-5]\d)(?!\d)',text)
  complete=i+1<len(anchors) or (times and ls and max((x['bottom'] for x in ls if x['y']>l['y']+20 and x['bottom']<bottom),default=0)<1665)
  if bottom-l['y']<80 or not complete:continue
  name=l['text'];code=re.match(r'^([A-Z]{2,4}\d{2,3})',name);frame=int(path.stem)
  date='日付未確認（8/28より前）' if frame<21 else ('8月31日（月）' if frame>=371 and (name=='Auto-reply' or frame>=372 and l['y']>1250) else '8月28日（金）')
  records.append({'frame':frame,'firstFrame':frame,'firstTop':l['y']-14,'top':l['y']-14,'bottom':bottom,'author':name,'time':times[-1] if times else '', 'text':text,'dateLabel':date,'code':code[1] if code else name})
unique=[]
for rec in records:
 normalized=re.sub(r'\W','',rec['text']);match=None
 for prev in unique[-35:]:
  if rec['frame']-prev['frame']>12 or rec['code']!=prev['code']:continue
  p=re.sub(r'\W','',prev['text']);sim=SequenceMatcher(None,normalized,p).ratio()
  if (rec['time']==prev['time'] and sim>.66) or sim>.85:match=prev;break
 if match:
  if len(normalized)>len(re.sub(r'\W','',match['text'])):match.update({k:v for k,v in rec.items() if k not in ('firstFrame','firstTop')})
 else:unique.append(rec)
groups=unique
# Preserve long leader messages with no repeated author heading.
def add(frame,top,bottom,time,text,date='8月28日（金）',author='中林代表'):
 groups.append({'frame':frame,'firstFrame':frame,'firstTop':top,'top':top,'bottom':bottom,'author':author,'time':time,'text':text,'dateLabel':date,'continuation':True})
add(363,1090,1715,'19:45','⑧🟥\n以上となります。\nまた月曜日もよろしくお願いいたします。\n本日もお疲れ様でした。\n※ここからはチャット禁止になります。')
add(367,235,1175,'19:48','［画像］Strike.Lab スポット賞与\n毎日の作業と同じ／即日出金可能／最低3〜6倍保証／参加は一度きり／最低参加金額は10万円から\n8/28〜9/18\n※画像内に記載された主張です。詳細は原画面参照。')
add(370,1090,1695,'19:48','皆様のご要望にお応えし\n上記のスポット賞与を実施いたします。\nスポット賞与ついての問い合わせはパートナー経由で私のLINEにご連絡下さい。\n参加期限に関しましては\n8月28日から9月18日までとなります。')
add(374,1590,1715,'17:45','よろしくお願いします！','8月31日（月）','ITJ101 サメ')
groups.sort(key=lambda g:(g['firstFrame'],g['firstTop']));unique=[];thumbs=[]
for g in groups:
 arr=np.array(Image.open(r/'seconds'/f'{g["frame"]:03}.jpg').crop((90,g['top'],790,g['bottom'])).convert('L').resize((64,128)),dtype=float);dup=None
 for j in range(len(unique)-1,max(-1,len(unique)-45),-1):
  p=unique[j]
  if abs(g['firstFrame']-p['firstFrame'])>12 or g['author']!=p['author'] or g['time']!=p['time'] or g['dateLabel']!=p['dateLabel']:continue
  h=g['bottom']-g['top'];ph=p['bottom']-p['top']
  if abs(h-ph)<max(12,h*.04) and np.abs(arr-thumbs[j]).mean()<8:dup=j;break
 if dup is None:unique.append(g);thumbs.append(arr)
 elif len(g['text'])>len(unique[dup]['text']):
  old=unique[dup];g['firstFrame']=old['firstFrame'];g['firstTop']=old['firstTop'];unique[dup]=g;thumbs[dup]=arr
files=sorted((r/'seconds').glob('*.jpg'));dest=repo/'oc2-media';dest.mkdir(exist_ok=True);sources=[];W,H=590,1280
for i,f in enumerate(files):
 sources.append({'second':0 if i==0 else min(373.5,i+.5),'capture':{'src':f'oc2-media/sheet-{i//16+1:02}.webp','x':i%4*W,'y':i%16//4*H,'width':W,'height':H,'sheetWidth':W*4,'sheetHeight':H*4}})
def make_sheet(index):
 canvas=Image.new('RGB',(W*4,H*4),(139,167,208))
 for i in range(index*16,min(len(files),(index+1)*16)):
  image=Image.open(files[i]).resize((W,H),Image.Resampling.LANCZOS);canvas.paste(image,((i%4)*W,((i%16)//4)*H))
 canvas.save(dest/f'sheet-{index+1:02}.webp',quality=88,method=4)
with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(make_sheet,range(math.ceil(len(files)/16))))
messages=[]
for i,g in enumerate(unique):
 cap=dict(sources[g['frame']-1]['capture']);top=round(g['top']*H/1922);bottom=round(g['bottom']*H/1922);cap['y']+=top;cap['height']=bottom-top
 date={'8月28日（金）':'08-28','8月31日（月）':'08-31'}.get(g['dateLabel'],'undated')
 messages.append({'id':f'n{i+1:04}','date':date,'time':g['time'],'author':g['author'],'text':g['text'],'kind':'capture','capture':cap,'frame':g['frame'],'continuation':g.get('continuation',False)})
data={'title':'OC② · 中林代表','storageKey':'openchat-oc2-nakabayashi-v1','reviewStorageKey':'openchat-oc2-nakabayashi-private-reviews-v1','dateLabels':{'undated':'日付未確認（8/28より前）','08-28':'8月28日（金）','08-31':'8月31日（月）'},'messages':messages}
(repo/'oc2-data.js').write_text('window.OPENCHAT_ARCHIVE = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
(repo/'oc2-sources.js').write_text('window.OPENCHAT_SOURCES = '+json.dumps(sources,separators=(',',':'))+';\n')
print('messages',len(messages),'authors',len(set(m['author'] for m in messages)),'frames',len(sources))
