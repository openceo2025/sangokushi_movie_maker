"""Optional authoring tool: original emblems for the vignette (runtime needs no Python/Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parents[1] / 'web' / 'src' / 'assets'
out.mkdir(exist_ok=True)
S=4
def make(name, ink, middle, motifs):
    im=Image.new('RGB',(96*S,96*S),ink); d=ImageDraw.Draw(im)
    cream='#f4e6bf'; gold='#dcbf87'
    def line(pts,fill=cream,width=2):
        d.line([(int(x*S),int(y*S)) for x,y in pts],fill=fill,width=int(width*S),joint='curve')
    def poly(pts,fill=cream):
        d.polygon([(int(x*S),int(y*S)) for x,y in pts],fill=fill)
    d.ellipse((5*S,5*S,91*S,91*S),fill=middle,outline=gold,width=1*S)
    d.ellipse((9*S,9*S,87*S,87*S),outline=ink,width=1*S)
    if motifs=='reed':
        # Reed and a tied letter: an emissary carrying the first message.
        line([(33,64),(46,48),(56,33),(64,23)],gold,2.3)
        for pts in [[(50,43),(48,29),(55,35)],[(54,37),(68,29),(63,38)],[(44,50),(37,37),(45,40)],[(41,54),(55,46),(52,53)]]:
            poly(pts,cream)
        poly([(23,59),(56,54),(62,69),(29,75)],cream)
        line([(24,60),(44,66),(55,55)],ink,1.8);line([(48,56),(52,70)],gold,2)
    else:
        # A junk sail above two current lines, for the river pilot.
        line([(48,24),(48,65)],gold,2.3)
        poly([(45,27),(45,56),(26,54),(32,42)],cream)
        poly([(51,32),(63,38),(69,51),(70,56),(51,54)],gold)
        for y,start in [(40,36),(46,32),(51,29)]:line([(start,y),(44,y+2)],middle,1.1)
        for y,end in [(41,62),(47,66),(52,68)]:line([(52,y),(end,y+1)],middle,1.1)
        poly([(21,58),(72,59),(63,69),(35,69)],cream)
        line([(26,73),(40,74),(54,72),(66,73)],gold,1.7)
    im=im.resize((86,86),Image.Resampling.LANCZOS).quantize(colors=40,dither=Image.Dither.NONE)
    im.save(out/(name+'.png'),optimize=True)
make('reed-seal','#304a3b','#436348','reed')
make('sail-seal','#613d34','#875645','sail')
