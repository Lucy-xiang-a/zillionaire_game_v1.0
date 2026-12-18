"""Reconstruct source card artwork as standalone vector paths; preserve printed art and values.
Requires Pillow and vtracer. Original reference files are never changed.
"""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor, as_completed
import json, re
from PIL import Image
import vtracer
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/game/cards'

def convert(path):
 p=Path(path)
 with Image.open(p) as original:
  image=original.convert('RGBA')
  width,height=image.size
  svg=vtracer.convert_pixels_to_svg(list(image.getdata()),image.size,colormode='color',hierarchical='stacked',mode='spline',filter_speckle=3,color_precision=6,layer_difference=12,corner_threshold=60,length_threshold=3,max_iterations=10,splice_threshold=45,path_precision=2)
 svg=re.sub(r'<\?xml[^>]*>','',svg).strip()
 svg=re.sub(r'<!--.*?-->','',svg,flags=re.S)
 svg=svg.replace(f'height="{height}"',f'height="{height}" viewBox="0 0 {width} {height}"',1)
 svg=svg.replace('><path','>\n<path')
 output=OUT/(p.stem+'.svg');output.write_text(svg)
 return {'id':p.stem,'path':'/game/cards/'+output.name,'width':width,'height':height,'bytes':len(svg),'paths':svg.count('<path')}

if __name__=='__main__':
 OUT.mkdir(parents=True,exist_ok=True)
 files=[]
 for folder in ['properties','investments','mortgages','events']:
  files.extend(sorted((ROOT/'public/game'/folder).glob('*.webp')))
 files.append(ROOT/'public/game/investment-mortgage-back.webp')
 records=[]
 with ProcessPoolExecutor(max_workers=3) as executor:
  for future in as_completed([executor.submit(convert,str(p)) for p in files]):
   record=future.result();records.append(record);print(record['id'],record['bytes'],flush=True)
 (OUT/'manifest.json').write_text(json.dumps(sorted(records,key=lambda x:x['id']),ensure_ascii=False,indent=2))
 print('TOTAL',len(records),sum(r['bytes'] for r in records),flush=True)
