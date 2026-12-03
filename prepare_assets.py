from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from scipy.ndimage import binary_propagation, binary_fill_holes, gaussian_filter
from pathlib import Path
import sys
src=Path(sys.argv[1]); out=Path(__file__).parent/'assets';out.mkdir(exist_ok=True)
def crop(sheet,box,preview=(900,600)):
 im=Image.open(src/sheet).convert('RGB');sx,sy=im.width/preview[0],im.height/preview[1];return im.crop(tuple(round(v*(sx if i%2==0 else sy)) for i,v in enumerate(box)))
def key(im,black=False):
 a=np.asarray(im.convert('RGB')).astype(float); mx=a.max(2);mn=a.min(2); eligible=(mx<45) if black else ((mn>207)&((mx-mn)<27));seed=np.zeros(eligible.shape,bool);seed[[0,-1],:]=eligible[[0,-1],:];seed[:,[0,-1]]=eligible[:,[0,-1]];bg=binary_propagation(seed,mask=eligible);alpha=gaussian_filter((~bg).astype(float),.5);return Image.fromarray(np.dstack((a,alpha*255)).astype('uint8'),'RGBA')
def save(im,name):
 if im.mode=='RGBA': im=im.crop(im.getbbox())
 im.save(out/(name+'.webp'),quality=92,method=6)
def poly(im,pts,ref):
 m=Image.new('L',im.size);d=ImageDraw.Draw(m);d.polygon([(round(x*im.width/ref[0]),round(y*im.height/ref[1])) for x,y in pts],fill=255);im=im.convert('RGBA');im.putalpha(m.filter(ImageFilter.GaussianBlur(.55)));return im
p='asset_sheets/01_player.png';f='asset_sheets/04_field.png'
# Source rear view, remove arms by tracing the head/body/scarf silhouette.
im=Image.open(src/p).crop((0,123,485,478));save(poly(im,[(92,526),(123,477),(184,416),(188,380),(171,363),(154,335),(150,290),(159,247),(177,205),(179,150),(190,98),(210,45),(226,28),(243,26),(273,40),(319,83),(345,72),(403,69),(436,78),(488,36),(526,16),(545,27),(563,62),(571,109),(573,164),(571,193),(590,224),(602,269),(605,304),(590,337),(610,343),(650,354),(693,379),(726,402),(718,419),(682,442),(643,462),(658,486),(678,526)],(728,533)),'player')
save(key(crop(p,(17,322,96,421))),'paw_left');save(key(crop(p,(99,322,177,421))),'paw_right');save(key(crop(p,(591,320,741,440))),'paw_fx')
# Hole, cropped with matching front overlay; use the same bounding box for both.
h=key(crop(f,(11,259,114,316)));h=h.crop(h.getbbox());h.save(out/'hole.webp',quality=94);a=np.array(h);yy,xx=np.indices(a.shape[:2]);center=a.shape[1]/2;cut=a.shape[0]*(.74-.25*((xx-center)/center)**2);a[:,:,3]=np.where(yy>=cut,a[:,:,3],0);Image.fromarray(a).save(out/'hole_front.webp',quality=94)
# Mouse sheet absent; trace approved normal master (left foreground mouse).
im=Image.open(src/'master_visuals/normal.png').crop((60,550,290,755));save(poly(im,[(150,273),(116,260),(90,232),(75,199),(71,159),(78,125),(91,95),(119,66),(157,48),(198,40),(235,46),(269,63),(292,89),(309,121),(312,154),(303,194),(343,198),(388,210),(392,174),(405,140),(428,119),(460,104),(495,99),(532,106),(566,121),(599,149),(625,185),(639,222),(639,255),(628,287),(607,315),(578,335),(546,346),(503,347),(500,403),(499,437),(513,485),(520,526),(462,548),(405,564),(341,575),(288,578),(213,575),(149,566),(153,534),(126,536),(97,526),(79,510),(70,489),(76,475),(93,461),(118,455),(134,458),(116,428),(107,398),(106,365),(118,329),(132,299)],(690,615)),'mouse')
save(key(Image.open(src/'assets/logo_original.png'),True),'logo')
# Field is the approved art, without holes. Use the supplied crop directly.
save(Image.open(src/'assets/field_meadow_crop.png'),'meadow')
# Grain from an unobstructed grass area in approved master. Mirror into a seamless texture.
g=crop('master_visuals/normal.png',(30,375,112,399),preview=(594,650));g=g.resize((164,48));tile=Image.new('RGB',(328,96));tile.paste(g,(0,0));tile.paste(g.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(164,0));tile.paste(g.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(0,48));tile.paste(g.transpose(Image.Transpose.ROTATE_180),(164,48));save(tile,'grass')
# Original decorations, cut independently (non-interactive scenery).
save(key(crop(f,(426,258,507,305))),'fence');save(key(crop(f,(575,256,643,302))),'flowers')
