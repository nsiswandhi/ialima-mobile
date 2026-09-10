from PIL import Image, ImageDraw, ImageFont

ROOT = "E:/IA52023/IALIMA-APPS/ialima-mobile"

# --- 1. Play Store listing icon: downscale 1024x1024 -> 512x512 -------------
icon = Image.open(f"{ROOT}/assets/icon.png").convert("RGB")
icon_512 = icon.resize((512, 512), Image.LANCZOS)
icon_512.save(f"{ROOT}/store-assets/icon-512.png")
print("icon-512.png saved", icon_512.size)

# --- 2. Feature graphic: 1024x500 --------------------------------------------
W, H = 1024, 500
PRIMARY = (76, 122, 106)      # #4C7A6A
SECONDARY = (230, 194, 122)   # #E6C27A gold

img = Image.new("RGB", (W, H), PRIMARY)
draw = ImageDraw.Draw(img, "RGBA")

# subtle circular motif echoing the logo's badge, top-right
draw.ellipse([W - 480, -240, W + 260, 480], fill=(255, 255, 255, 16))

logo = Image.open(f"{ROOT}/assets/logo.png").convert("RGBA")
logo_h = 380
scale = logo_h / logo.height
logo_w = int(logo.width * scale)
logo_resized = logo.resize((logo_w, logo_h), Image.LANCZOS)
logo_x = 60
logo_y = (H - logo_h) // 2
img.paste(logo_resized, (logo_x, logo_y), logo_resized)

title_font = ImageFont.truetype(f"{ROOT}/ds-bundle/fonts/Nunito_700Bold.ttf", 88)
tagline_font = ImageFont.truetype(f"{ROOT}/ds-bundle/fonts/Inter_500Medium.ttf", 30)

title_text = "Lima Circle"
tagline_text = "Ikatan Alumni SMA Negeri 5 Bandung"

text_x = logo_x + logo_w + 50
max_x = W - 40

title_bbox = draw.textbbox((0, 0), title_text, font=title_font)
title_w = title_bbox[2] - title_bbox[0]
title_h = title_bbox[3] - title_bbox[1]
while text_x + title_w > max_x and title_font.size > 40:
    title_font = ImageFont.truetype(f"{ROOT}/ds-bundle/fonts/Nunito_700Bold.ttf", title_font.size - 4)
    title_bbox = draw.textbbox((0, 0), title_text, font=title_font)
    title_w = title_bbox[2] - title_bbox[0]
    title_h = title_bbox[3] - title_bbox[1]

tagline_bbox = draw.textbbox((0, 0), tagline_text, font=tagline_font)
tagline_h = tagline_bbox[3] - tagline_bbox[1]

gap = 18
block_h = title_h + gap + tagline_h
start_y = (H - block_h) // 2

draw.text((text_x, start_y - title_bbox[1]), title_text, font=title_font, fill=(255, 255, 255, 255))
draw.text((text_x, start_y + title_h + gap - tagline_bbox[1]), tagline_text, font=tagline_font, fill=(*SECONDARY, 255))

img.save(f"{ROOT}/store-assets/feature-graphic-1024x500.png")
print("feature-graphic-1024x500.png saved", img.size)
