import sys,math; sys.path.insert(0,sys.argv[1])
from shapely.geometry import LineString,box
from shapely.ops import unary_union
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
# The S of the mark: 18 wide, 22.5 tall, bars 5.5, gaps 3, outer corner 7. Centre lines at x 2.75/15.25, y 2.75/11.25/19.75, corner 4.25.
R=4.25
def arc(cx,cy,a0,a1,n=24): return [(cx+R*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+R*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
tr=arc(11,7,-90,0); rt=arc(11,7,-90,90); rb=arc(11,15.5,-90,90); lt=arc(7,7,-90,-270); lb=arc(7,15.5,-90,-270)
tl=arc(7,7,-90,-180); bl=arc(7,15.5,180,90); br=arc(11,15.5,90,0)
def glyphs(E):
  e=E # end trim so ends stay flush with the edges
  return {
  'zero':(18,[tl+bl+br+tr[::-1]+[tl[0]]]),
  'one':(12.4,[[(0.4,2.75),(8.9,2.75),(8.9,22.5)]]),
  'two':(18,[[(0.6,2.75)]+rt+lb+[(17.6,19.75)]]),
  'three':(18,[[(0.6,2.75)]+rt+[(4.6,11.25)],[(4.6,11.25)]+rb+[(0.6,19.75)]]),
  'four':(18.4,[[(2.75,0),(2.75,14.4),(18.4,14.4)],[(13,7.2),(13,22.5)]]),
  'five':(18,[[(17,2.75),(2.75,2.75),(2.75,11.25)]+rb+[(0.6,19.75)]]),
  'six':(18,[[(16.4,2.75)]+tl+bl+rb[::-1]+[(2.75,11.25)]]),
  'seven':(17.4,[[(0,2.75)]+tr+[(15.25,22.5)]]),
  'eight':(18,[lt+rt[::-1]+[lt[0]],lb+rb[::-1]+[lb[0]]]),
  'nine':(18,[[(1.6,19.75)]+br+tr[::-1]+lt+[(15.25,11.25)]]),
  }
U=40; H=22.5
def build(w,name,style,weight,out):
  adv={};pens={}
  def add(g,width,geom,side=1.35):
    p=TTGlyphPen(None)
    for poly in (geom.geoms if hasattr(geom,'geoms') else [geom]):
      for ring,cw in [(poly.exterior,True)]+[(r,False) for r in poly.interiors]:
        c=list(ring.coords)[:-1]
        if ring.is_ccw==cw: c=c[::-1]
        q=[(round((x+side)*U),round((H-y)*U)) for x,y in c]
        q=[q[i] for i in range(len(q)) if q[i]!=q[i-1]]
        if cw != False or True:
          p.moveTo(q[0]); [p.lineTo(t) for t in q[1:]]; p.closePath()
    pens[g]=p.glyph(); adv[g]=(round((width+2*side)*U),0)
  for g,(width,lines) in glyphs(w).items():
    add(g,width,unary_union([LineString(l).buffer(w/2,cap_style='flat',join_style='mitre',mitre_limit=5) for l in lines]).simplify(.012))
  d=w
  add('colon',d,unary_union([box(0,4.2,d,4.2+d*.86),box(0,H-3.2-d*.86,d,H-3.2)]),1.2)
  add('hyphen',9,box(0,11.25-w/2,9,11.25+w/2),1.6)
  for g,a in(('.notdef',10),('space',7)): pens[g]=TTGlyphPen(None).glyph(); adv[g]=(a*U,0)
  order=['.notdef','space','zero','one','two','three','four','five','six','seven','eight','nine','colon','hyphen']
  fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(order)
  fb.setupCharacterMap({32:'space',58:'colon',45:'hyphen',0x2013:'hyphen',**{48+i:order[2+i] for i in range(10)}})
  fb.setupGlyf(pens); fb.setupHorizontalMetrics({g:(adv[g][0],fb.font['glyf'][g].xMin if hasattr(fb.font['glyf'][g],'xMin') else 0) for g in order})
  fb.setupHorizontalHeader(ascent=950,descent=-50); fb.setupNameTable({'familyName':name,'styleName':style})
  fb.setupOS2(sTypoAscender=950,sTypoDescender=-50,usWinAscent=950,usWinDescent=50,usWeightClass=weight,sCapHeight=900); fb.setupPost()
  fb.font.flavor='woff2'; fb.save(out)
build(5.5,'Scrim Figures','Bold',800,'figs-bold.woff2'); build(3.9,'Scrim Figures','Medium',500,'figs-mid.woff2')
