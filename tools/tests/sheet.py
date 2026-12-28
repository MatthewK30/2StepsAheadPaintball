import sys
from PIL import Image,ImageDraw
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);fs=sys.argv[4:]
ims=[Image.open(f).convert('RGB') for f in fs];ims=[i.resize((w,int(i.height*w/i.width)),Image.LANCZOS) for i in ims]
h=max(i.height for i in ims);S=Image.new('RGB',(cols*w,h*((len(ims)+cols-1)//cols)))
for k,i in enumerate(ims):S.paste(i,(k%cols*w,k//cols*h))
S.save(out,quality=88)
