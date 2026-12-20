# Contact sheet: python3 tools/sheet.py out.png cols scale img1 img2 ...
import sys
from PIL import Image, ImageDraw
out, cols, scale = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
w = max(int(i.width * scale) for i in ims); h = max(int(i.height * scale) for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * (h + 16)), (20, 20, 24))
d = ImageDraw.Draw(sheet)
for k, (im, f) in enumerate(zip(ims, files)):
    im = im.resize((int(im.width * scale), int(im.height * scale)))
    x, y = (k % cols) * w, (k // cols) * (h + 16)
    sheet.paste(im, (x, y + 16))
    d.text((x + 4, y + 2), f.split('/')[-1][:60], fill=(230, 230, 230))
sheet.save(out)
print(out, sheet.size)
