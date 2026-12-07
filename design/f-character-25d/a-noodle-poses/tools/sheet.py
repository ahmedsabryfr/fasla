# contact sheet of SVGs via librsvg. python3 sheet.py <svgdir> <out.png> [height] [cols] [filter-substring]
import sys,os,gi,tempfile
gi.require_version('Rsvg','2.0'); gi.require_version('GdkPixbuf','2.0')
from gi.repository import GdkPixbuf
from PIL import Image, ImageDraw
d,out=sys.argv[1],sys.argv[2]; h=int(sys.argv[3]) if len(sys.argv)>3 else 300; cols=int(sys.argv[4]) if len(sys.argv)>4 else 6
flt=sys.argv[5] if len(sys.argv)>5 else ''
names=sorted(n for n in os.listdir(d) if n.endswith('.svg') and flt in n)
ims=[]
for n in names:
    pb=GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(d,n),-1,h,True)
    tmp=os.path.join(tempfile.gettempdir(),'_noodle_sheet_%d.png'%os.getpid()); pb.savev(tmp,'png',[],[])
    ims.append((n,Image.open(tmp).convert('RGBA')))
w=max(i.width for _,i in ims); rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*w,rows*(h+18)),(58,40,70))
dr=ImageDraw.Draw(S)
for k,(n,i) in enumerate(ims):
    x,y=(k%cols)*w,(k//cols)*(h+18); S.paste(i,(x,y+18),i); dr.text((x+4,y+3),n[:-4],fill=(255,255,255))
S.save(out); print(out,S.size,len(ims))
