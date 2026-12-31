# Builds the silent shop part of the film (14.4 s) from the photographs here and ../items.
# In this folder: npm pack @fontsource/assistant, unpack it into f/<name-version>/, node text.js, python3 render.py,
# then: ffmpeg -f concat -i l.txt -c:v libx264 -crf 21 -pix_fmt yuv420p -movflags +faststart shop-silent.mp4
# python3 render.py 1 8 16 draws just those seconds of the film into sheet.png.
import sys,math,random,subprocess,numpy as np
from PIL import Image,ImageFilter,ImageDraw,ImageChops,ImageEnhance
from multiprocessing import Pool
W,H,FPS,DUR=1080,1920,30,14.4
# The scene is written on its own clock (17 s). PACE says when each moment is seen in the film, so waits can be cut in one place.
PACE=[(0,0),(3.4,2.9),(6.3,5.1),(10.9,8.8),(11.3,9.1),(12.7,10.3),(15.2,12.6),(17.0,14.4)]
def scene(t):return float(np.interp(t,[b for a,b in PACE],[a for a,b in PACE]))
S=2                      # the front is composed at twice its photographed size
I='../items/'
names=['drink','food','shopping','transport','fun','other'];price=dict(drink=16,food=60,shopping=120,transport=35,fun=45,other=25)
def load(p):return Image.open(p).convert('RGBA')
def fit(im,w):return im.resize((int(w),max(1,round(im.height*w/im.width))),Image.LANCZOS)
def tint(im,m):
    a=np.asarray(im).astype(np.float32);a[...,:3]*=m;return Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
def ease(x):x=min(1,max(0,x));return x*x*(3-2*x)
def fade(im,k):
    im=im.copy();im.putalpha(im.getchannel('A').point(lambda v:int(v*k)));return im
def blur(im,r):return im.filter(ImageFilter.GaussianBlur(r))
def up(p,s):
    im=Image.open(p).convert('RGB');return im.resize((im.width*s,im.height*s),Image.LANCZOS).filter(ImageFilter.UnsharpMask(2,60,2))
front=up('front.jpg',S);street=up('street.jpg',2);ring=up('ring.jpg',2)
tx={k:load(f't/{k}.png') for k in ['title','demo','brand','neon','neonglow','sum']}
cards={n:load(f't/c{n}.png') for n in price.values()}
# --- shelves: y of the top front edge in the photo
Y=[403,483,566,646,724,801,878,954,1031,1099]
art={}
for k in names:
    im=load(I+k+'.webp');art[k]=im.crop(im.getbbox())
spots=[]
rnd=random.Random(4)
kinds=[names[(c*5+r*2+r%3)%6] for r in range(10) for c in range(10)]
assert sum(price[k] for k in kinds)==4550
for _ in range(500):       # mixed like a real window: no two alike side by side or stacked
    rnd.shuffle(kinds)
    for _ in range(4000):
        bad=[i for i in range(100) if (i%10 and kinds[i]==kinds[i-1]) or (i>9 and kinds[i]==kinds[i-10])]
        if not bad:break
        i,j=rnd.choice(bad),rnd.randrange(100);kinds[i],kinds[j]=kinds[j],kinds[i]
    if not bad:break
for r in range(10):
    for c in range(10):
        kind=kinds[r*10+c];im=art[kind]
        if rnd.random()<.45:im=im.transpose(Image.FLIP_LEFT_RIGHT)
        mh=(54 if r==0 else 60);sc=min(61/im.width,mh/im.height)*rnd.uniform(.95,1.0)*S
        im=im.resize((round(im.width*sc),round(im.height*sc)),Image.LANCZOS)
        lit=(1.0 if r==0 else .86-.012*r)*rnd.uniform(.94,1.03)
        im=tint(im,np.array([1.16,1.0,.80])*lit)
        # light comes from above: the foot of each thing is a little darker
        a=np.asarray(im).astype(np.float32);a[...,:3]*=np.linspace(1.08,.72,a.shape[0])[:,None,None];im=Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
        x=(146+c*64.2+rnd.uniform(-2,2))*S;y=(Y[r]+5)*S if r<9 else (Y[r]+2)*S
        p=price[kind];cd=fit(cards[p],46*S*.98).rotate(rnd.uniform(-5,5),Image.BICUBIC,expand=True);cd=tint(cd,np.array([1.0,.86,.66])*.93)
        spots.append(dict(kind=kind,im=im,x=x,y=y,cd=cd,r=r,c=c,order=((r*10+c)*37+11)%100))
seq=sorted(range(100),key=lambda i:spots[i]['order'])
last=next(i for i in reversed(seq) if spots[i]['kind']=='drink');seq.remove(last);seq.append(last)
first=[i for i in seq if spots[i]['r'] in(3,4,5) and 2<spots[i]['c']<8][:3]
for i in reversed(first):seq.remove(i);seq.insert(0,i)
when={}
for n,i in enumerate(seq[:99]):when[i]=[4.3,5.1,5.8][n] if n<3 else 6.3+4.6*((n-3)/95)**.8
when[last]=12.0
def shadow(canvas,w,x,y,k=1.):
    w=int(w);pad=int(w*.3);s=Image.new('L',(w+2*pad,int(w*.22)+2*pad),0)
    ImageDraw.Draw(s).ellipse([pad,pad,pad+w,pad+int(w*.16)],fill=int(150*k));s=blur(s,w*.055)
    canvas.paste((38,18,4),(int(x-s.width/2),int(y-pad-w*.08)),s)
def putitem(cv,s,k=1.):
    im=s['im'];x,y=int(s['x']-im.width/2),int(s['y']-im.height)
    if k>=1:
        ws=blur(im.getchannel('A').point(lambda v:int(v*.34)),7);cv.paste((50,24,6),(x+9,y+5),ws)
        shadow(cv,im.width*.86,s['x'],s['y'])
    cv.paste(im,(x,y),im if k>=1 else fade(im,k))
def putcard(cv,s,k=1.):
    im=s['cd'];x,y=int(s['x']-im.width/2),int(s['y']-im.height);shadow(cv,im.width*.9,s['x'],s['y'],.8*k);cv.paste(im,(x,y),im if k>=1 else fade(im,k))
# lettering painted on the board: it takes the grain of the wood
board=np.asarray(front.convert('L')).astype(np.float32)
def paint(cv,im,cx,cy):
    x,y=int(cx-im.width/2),int(cy-im.height/2);g=board[y:y+im.height,x:x+im.width];g=(g/max(g.mean(),1)).clip(.55,1.5)
    a=np.asarray(im).astype(np.float32);a[...,:3]*=(g*.80)[...,None];cv.paste(Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA'),(x,y),im)
brand=fit(tx['brand'],300*S)
counters={i:fit(load(f't/n{i}.png'),load(f't/n{i}.png').width*.27*S/1) for i in range(101)}
counters={i:v if v.width<=230*S else fit(v,230*S) for i,v in counters.items()}
# moving street reflection in the glass
refl=blur(ImageEnhance.Brightness(street.crop((0,300,520,1700)).transpose(Image.FLIP_LEFT_RIGHT)).enhance(.8),5).resize((900,1700))
GX0,GY0,GX1,GY1=101*S,335*S,767*S,1105*S
def glass(cv,sh,k=.17):
    box=(GX0,GY0,GX1,GY1);g=cv.crop(box);L=Image.new('RGB',g.size,0);L.paste(refl,(int(g.width-760+sh),-60));m=Image.linear_gradient('L').rotate(90).resize(g.size)
    L=ImageChops.multiply(L,Image.merge('RGB',[m]*3));L=L.point(lambda v:int(v*k*2.2));cv.paste(ImageChops.screen(g,L),box)
# shutter
SX0,SX1,SY0,SY1=88*S,782*S,302*S,1107*S
sht=fit(Image.open('shutter.jpg').convert('RGB'),SX1-SX0).crop((0,0,SX1-SX0,10**4)) if 0 else None
_s=Image.open('shutter.jpg').convert('RGB').crop((0,0,960,1274));sht=_s.resize((SX1-SX0,int(1274*(SX1-SX0)/960)),Image.LANCZOS)
sht=Image.fromarray((np.asarray(sht)*np.array([.66,.70,.78])).astype(np.uint8))
def fall(t):
    u=(t-12.75)/2.45
    if u<=0:return 0.
    if u>=1:return 1-.006*math.exp(-(t-15.2)*9)*abs(math.sin((t-15.2)*30))
    return .06*min(1,u*8)*(1-u)+ (u**1.25)*(1-.03*math.sin(u*40)*(1-u)*u)
# how much of the scene's warmth comes from the window
fa=np.asarray(front).astype(np.float32);yy,xx=np.mgrid[0:front.height,0:front.width].astype(np.float32)
inside=((xx>94*S)&(xx<774*S)&(yy>330*S)&(yy<1107*S)).astype(np.uint8)*255
near=np.exp(-(((xx-432*S)/(430*S))**2+(((yy-1420*S)/(330*S))**2)))*.95
edge=np.exp(-(((xx-432*S)/(420*S))**4+((yy-720*S)/(560*S))**4))*.35
warm=Image.fromarray((np.maximum(near,edge).clip(0,1)*255).astype(np.uint8)).convert('L')
warm.paste(0,(0,0),Image.fromarray(inside))
glow=np.exp(-(((xx-432*S)/(360*S))**2+((yy-1330*S)/(190*S))**2))[...,None]*(yy>1262*S)[...,None]
fa=(fa*(1+glow*np.array([1.25,.72,.22]))).clip(0,255);front=Image.fromarray(fa.astype(np.uint8));fa0=np.asarray(up('front.jpg',S)).astype(np.float32)
darkf=Image.fromarray((fa0*np.array([.30,.40,.60])+np.array([2,4,9])).clip(0,255).astype(np.uint8))
neon=fit(tx['neon'],640*S);ng=blur(fit(tx['neonglow'],640*S),26);ng2=blur(fit(tx['neonglow'],640*S),8)
summ=tint(fit(tx['sum'],250*S),np.array([.80,.76,.74])).rotate(-1.6,Image.BICUBIC,expand=True)
def neonk(t):
    if t<15.25:return 0
    for a,b,k in [(15.25,15.31,.8),(15.31,15.42,.05),(15.42,15.47,.6),(15.47,15.58,.1)]:
        if a<=t<b:return k
    return .96+.04*math.sin(t*41)
state={}
def frontscene(t):
    gone=[i for i in seq if t>=when[i]];key=len(gone);busy=[i for i in gone if t-when[i]<.2]
    # keep a settled copy so each frame only draws what changed
    if state.get('key')!=(key,bool(busy)) or busy:
        cv=front.copy()
        for i in range(100):
            s=spots[i];d=t-when[i]
            if d<0:putitem(cv,s)
            elif d<.067:putitem(cv,s,.5)
            elif d<.1:pass
            else:putcard(cv,s,1 if d>.17 else .6)
        paint(cv,brand,432*S,172*S);paint(cv,counters[100-key],432*S,214*S)
        state['cv']=cv;state['key']=(key,bool(busy))
    cv=state['cv'].copy();glass(cv,(t-3)*16)
    f=fall(t)
    if f>0:
        k=ease(f*1.02);cv=Image.composite(Image.blend(cv,Image.composite(darkf,cv,warm),k),cv,warm)
        h=int((SY1-SY0)*f);p=sht.crop((0,sht.height-h,sht.width,sht.height))
        a=np.asarray(p).astype(np.float32);v=np.arange(h,dtype=np.float32);a*=(.42+.58*np.clip(v/(70*S),0,1))[:,None,None]
        n=neonk(t)
        if n:
            gy=np.exp(-((v-(SY1-SY0)*.33)/(150*S))**2)[:,None]*np.exp(-((np.arange(p.width)-p.width/2)/(330*S))**2)[None];a*=1+gy[...,None]*np.array([1.7,.55,.12])*n
        p=Image.fromarray(a.clip(0,255).astype(np.uint8));cv.paste(p,(SX0,SY0))
        if f<.985:   # shade the shutter throws on the shelves just under it
            y0=SY0+h;hh=min(46*S,SY1-y0)
            if hh>4:
                g=Image.linear_gradient('L').transpose(Image.FLIP_TOP_BOTTOM).resize((SX1-SX0,hh)).point(lambda q:int(q*.6));cv.paste((14,8,4),(SX0,y0),g)
        # the roller box and the side posts stay in front
        for b in [(74*S,250*S,798*S,310*S),(60*S,300*S,95*S,1110*S),(774*S,300*S,800*S,1110*S)]:
            z=front.crop(b);cv.paste(Image.blend(z,darkf.crop(b),.35*f),b[:2])
        cx=432*S;ny=int(SY0+(SY1-SY0)*.33)
        if n:
            for g,kk in((ng,1),(ng,1),(ng2,1)):
                L=Image.new('RGB',g.size,0);L.paste(g.convert('RGB'),(0,0),fade(g,n*kk));b=(cx-g.width//2,ny-g.height//2);b=b+(b[0]+g.width,b[1]+g.height);cv.paste(ImageChops.screen(cv.crop(b),L),b)
            q=fade(neon,n);cv.paste(q,(cx-q.width//2,ny-q.height//2),q)
        if t>15.25:
            k=ease((t-15.3)/.35);q=fade(summ,k);x,y=cx-q.width//2,int(SY0+(SY1-SY0)*.52);cv.paste((8,10,14),(x+8,y+12),blur(q.getchannel('A').point(lambda v:int(v*.55)),10));cv.paste(q,(x,y),q)
    return cv
cup=art['drink'];cup=fit(cup,335*2);cup=tint(cup,np.array([.98,.84,.66])*.93)
_a=np.asarray(cup).astype(np.float32);_a[...,:3]*=np.linspace(1.06,.74,_a.shape[0])[:,None,None];cup=Image.fromarray(_a.clip(0,255).astype(np.uint8),'RGBA')
def ringscene(t):
    cv=ring.copy();d=t-12.0
    if d<.067:
        k=1 if d<0 else .5;x,y=int(562*2-cup.width*.40),int(812*2-cup.height)
        s=Image.new('L',cv.size,0);dr=ImageDraw.Draw(s);dr.ellipse([450*2,762*2,680*2,822*2],fill=150);dr.polygon([(560*2,770*2),(840*2,815*2),(800*2,860*2),(560*2,815*2)],fill=70)
        s=blur(s,20).point(lambda v:int(v*k));cv.paste((36,18,6),(0,0),s);q=cup if k==1 else fade(cup,k);cv.paste(q,(x,y),q)
    return cv
def cam(im,cx,cy,z,t):
    # z=1 shows the photo's full width; slight hand-held drift
    w=im.width/z;h=w*H/W;cx+=math.sin(t*1.1)*im.width*.0016+math.sin(t*2.7+1)*im.width*.0007;cy+=math.sin(t*.9+2)*im.width*.0018
    cx=min(im.width-w/2,max(w/2,cx));cy=min(im.height-h/2,max(h/2,cy))
    return im.resize((W,H),Image.BICUBIC,box=(cx-w/2,cy-h/2,cx+w/2,cy+h/2),reducing_gap=2.0)
vy,vx=np.mgrid[0:H,0:W].astype(np.float32);vig=(1-.26*(((vx-W/2)/(W/2))**2*.5+((vy-H/2)/(H/2))**2*.5)**1.4)[...,None]
grain=[np.random.default_rng(i).normal(0,2.3,(H,W,1)).astype(np.float32) for i in range(6)]
demo=fit(tx['demo'],270);title=fit(tx['title'],900)
def frame(n):
    t=scene(n/FPS)
    def A(t):
        u=ease(t/3.9)*.55+t/3.7*.45;return cam(street,street.width*(.50+.13*u),street.height*(.50-.045*u),1.04+.42*u,t)
    def B(t):
        u=ease((t-5.6)/2.2);z=1.62+(1.03-1.62)*u+.03*max(0,t-7.8)/9;return cam(frontscene(t),front.width*.5,front.height*(.462+.0*u+.02*u),z,t)
    def C(t):return cam(ring,0,0,1,t) if 0 else cam(ringscene(t),ring.width*(.62),ring.height*.47,1.28+.05*(t-11.3),t)
    if t<3.4:im=A(t)
    elif t<3.75:im=Image.blend(A(t),B(t),ease((t-3.4)/.35))
    elif t<11.3 or t>=12.7:im=B(t)
    else:im=C(t)
    a=np.asarray(im).astype(np.float32)*vig+grain[n%6];im=Image.fromarray(a.clip(0,255).astype(np.uint8))
    im.paste(demo,(W-demo.width-40,70),demo)
    k=ease((t-.25)/.5)*(1-ease((t-3.0)/.4))
    if k>0:q=fade(title,k);im.paste(q,((W-q.width)//2,1270),q)
    return im
def work(a):
    k,N=a;s,e=N*k//PARTS,N*(k+1)//PARTS
    p=subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s {W}x{H} -r {FPS} -i - -c:v libx264 -crf 14 -preset veryfast -threads 1 -pix_fmt yuv420p part{k:02d}.mp4',shell=True,stdin=subprocess.PIPE)
    for n in range(s,e):p.stdin.write(frame(n).tobytes())
    p.stdin.close();p.wait()
if __name__=='__main__':
    if len(sys.argv)>1:
        ts=[float(x) for x in sys.argv[1:]];ims=[frame(int(t*FPS)).resize((432,768)) for t in ts];o=Image.new('RGB',(432*4,768*((len(ts)+3)//4)))
        for i,m in enumerate(ims):o.paste(m,(432*(i%4),768*(i//4)))
        o.save('sheet.png')
    else:
        PARTS=16
        with Pool(4) as p:p.map(work,[(k,int(DUR*FPS)) for k in range(PARTS)],1)
        open('l.txt','w').write(''.join(f"file part{k:02d}.mp4\n" for k in range(PARTS)))
