# Salem Admin icon: the Salem Daily icon with a red "ADMIN" ribbon, so it is easy to tell apart.
from PIL import Image, ImageDraw, ImageFont
import os

def badge(img):
    img = img.copy(); w, h = img.size; d = ImageDraw.Draw(img)
    bh = int(h * 0.24); d.rectangle((0, h - bh, w, h), fill=(185, 28, 28, 255))
    try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', int(bh * 0.62))
    except Exception: f = ImageFont.load_default()
    t = 'ADMIN'; b = d.textbbox((0, 0), t, font=f)
    d.text(((w - (b[2] - b[0])) / 2 - b[0], h - bh + (bh - (b[3] - b[1])) / 2 - b[1]), t, font=f, fill='white')
    return img

src = badge(Image.open('../public/icons/icon.png').convert('RGBA').resize((512, 512), Image.LANCZOS))
res = 'android/app/src/main/res'
for dname, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    folder = f'{res}/mipmap-{dname}'; os.makedirs(folder, exist_ok=True)
    icon = src.resize((px, px), Image.LANCZOS); icon.save(f'{folder}/ic_launcher.png')
    mask = Image.new('L', (px, px), 0); ImageDraw.Draw(mask).ellipse((0, 0, px - 1, px - 1), fill=255)
    rnd = Image.new('RGBA', (px, px), (0, 0, 0, 0)); rnd.paste(icon, (0, 0), mask); rnd.save(f'{folder}/ic_launcher_round.png')
    fg = px * 108 // 48; inner = int(fg * 0.66)
    canvas = Image.new('RGBA', (fg, fg), (0, 0, 0, 0)); canvas.paste(src.resize((inner, inner), Image.LANCZOS), ((fg - inner) // 2, (fg - inner) // 2)); canvas.save(f'{folder}/ic_launcher_foreground.png')
os.makedirs(f'{res}/values', exist_ok=True)
open(f'{res}/values/ic_launcher_background.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0B0F</color>\n</resources>\n')
src.save('icon-preview.png'); print('icons done')
