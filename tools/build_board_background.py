"""Render the existing vector board paper into a mobile-friendly texture."""
from pathlib import Path
from io import BytesIO
import cairosvg
from PIL import Image
root=Path(__file__).resolve().parents[1]
source=(root/'public/game/board-paper.svg').read_text().replace('Microsoft YaHei,Noto Sans CJK SC,sans-serif','Noto Sans CJK SC')
png=cairosvg.svg2png(bytestring=source.encode())
with Image.open(BytesIO(png)) as image:
 image.convert('RGB').save(root/'public/game/board-paper.webp',format='WEBP',quality=95,method=6)
