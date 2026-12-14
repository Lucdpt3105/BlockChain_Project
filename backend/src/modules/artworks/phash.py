import sys
from PIL import Image, ImageOps
import imagehash

with Image.open(sys.argv[1]) as source:
    image = ImageOps.exif_transpose(source)
    print(str(imagehash.phash(image, hash_size=8)))
