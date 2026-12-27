/**
 * Ce qu'Hélios voit dehors : la forêt (fin 1), le regard (fin 2), et la cime,
 * qui tourne dans son écran après son retour. Peint en gros points, avec les trames de l'écran des IA.
 * WebGL 2, sur une seule toile. Sans lui, la porte et l'écran des IA s'en passent.
 */
import { G } from './dream';

const VERTEX = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

/** R : taille en points ; O : décalage des carreaux ; T : le temps qui anime ; K : secondes depuis l'ouverture. */
const HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec2 R,O;uniform float T,K;uniform sampler2D masque,trames;out vec4 o;
#define rot(a) mat2(cos(a),-sin(a),sin(a),cos(a))
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float seg(vec2 p,float L){p.y-=clamp(p.y,0.,L);return length(p);}
const vec3 INK=vec3(.078,.075,.067),PAPER=vec3(.941,.922,.875),BLUE=vec3(.149,.337,.627),GREEN=vec3(.094,.478,.251),RED=vec3(.839,.094,.094),YELLOW=vec3(.992,.722,.153),
 ORANGE=vec3(.95,.42,.13),PINK=vec3(.95,.58,.74),TURQ=vec3(.10,.65,.66),VIOLET=vec3(.40,.22,.60),LIME=vec3(.66,.79,.22),NIGHT=vec3(.09,.13,.34);
/** Un arbre : un tronc qui se divise. x : distance au bois, y : distance au bout des branches, z : hauteur dans l'arbre. */
vec3 arbre(vec2 p,float seed,float vent,float ouv){
 float d=1e9,s=1.,tip=1e9,L=.30,w=.030;
 for(int i=0;i<8;i++){
  d=min(d,(seg(p,L)-w)/s);p.y-=L;
  float g=p.x<0.?-1.:1.;p.x=abs(p.x);
  p*=rot(ouv+g*.22*(h1(seed+float(i))-.4)+g*vent*(.3+float(i)*.12));p*=1.36;s*=1.36;w*=.93;
  if(i>3)tip=min(tip,length(p)/s);
 }
 return vec3(d,tip,s);
}
float trame(float k,vec2 px){float n=clamp(floor(k*10.),0.,9.);return texelFetch(trames,ivec2(int(n)*8+int(mod(px.x,8.)),int(mod(px.y,8.))),0).r;}
`;

/** Le masque dit où la vision est arrivée, carreau par carreau ; entre 0 et 1, elle vient point par point. */
const TAIL = `
void main(){
 vec2 px=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);px=floor(px);
 float m=texelFetch(masque,ivec2((px+O)/8.),0).r;if(m<=h2(px+.5)*.996){o=vec4(0);return;}
 vec2 q=(px-.5*R)/min(R.x,R.y);q.y=-q.y;
 o=vec4(vision(q,px),1.);
}`;

/** On avance dans un bois sans fin, plié en miroir comme la ville d'Hélios, doublé dans l'eau. */
const FORET = HEAD + `
vec3 roue(float h){h=fract(h)*8.;return h<1.?RED:h<2.?ORANGE:h<3.?YELLOW:h<4.?LIME:h<5.?GREEN:h<6.?TURQ:h<7.?BLUE:h<7.5?VIOLET:PINK;}
vec3 vision(vec2 q,vec2 px){
 float t=T,HZ=-.07;vec2 q0=q;
 bool eau=q.y<HZ;float prof=HZ-q.y;
 if(eau){q.y=2.*HZ-q.y;float rip=sin(prof*150./(1.+prof*7.)-t*2.2);q.x+=.012*rip*(1.+prof*3.);q.y+=.010*rip;}
 q.x=abs(q.x);
 q+=.012*vec2(sin(q.y*11.+t*.8),sin(q.x*9.-t*.7));
 vec2 sc=vec2(0.,.075);vec2 v=q-sc;float r=length(v),a=atan(v.x,v.y);
 vec3 c1,c2;float k;
 // Le soleil est un œil : l'iris bat, le ciel en sort par anneaux.
 float cil=vn(vec2(a*14.,r*9.-t*.6)),anneau=r*15.-t*.55+1.1*sin(a*6.+t*.3)*r+1.3*fbm(q*3.+t*.05);
 float n=floor(anneau);
 c1=roue(n*.125+.02*t);c2=roue((n+1.)*.125+.02*t);k=smoothstep(.35,1.,fract(anneau));
 if(r<.135){c1=cil>.52?YELLOW:ORANGE;c2=PAPER;k=smoothstep(.135,.05,r)*.9;if(r<.046+.006*sin(t*1.7)){c1=c2=INK;}if(r>.128){c1=c2=INK;}}
 // Huit rangs d'arbres, du fond vers nous.
 float av=t*.17,fr=fract(av),base=floor(av);
 for(int i=7;i>=0;i--){
  float z=(float(i)+1.-fr)/8.,id=float(i)+base;
  float S=.15/(z*z*.85+.055*z+.012);if(S>7.)continue;
  vec2 p=(q-vec2(0.,HZ))/S;
  float pas=.50,cx=floor(p.x/pas);float dd=1e9,tp=1e9,sd=0.;
  for(int j=-1;j<=1;j++){float c=cx+float(j);float s=h2(vec2(c,id));if(c<0.||(c<.5&&s<.35))continue;
   float ht=.62+.45*h1(s*91.);vec2 b=vec2((c+.5+.45*(s-.5))*pas,-.012);
   vec3 w=arbre((p-b)/ht,s*50.,.05*sin(t*.9+s*20.),.47+.12*s);w.xy*=ht;if(w.x<dd){dd=w.x;sd=s;}tp=min(tp,w.y);}
  float loin=smoothstep(.0,1.,z);
  float un=1./(S*min(R.x,R.y));
  float fleur=tp-(.030+.012*sin(t*1.3+sd*40.));
  float hue=id*.29+sd*.4+.03*t;
  if(fleur<.034&&dd>0.){float e=fleur/.034; // le feuillage : des halos emboîtés
   if(fleur<0.){c1=roue(hue+.30+floor(tp*90.)*.125);c2=PAPER;k=tp<.010?.8:.0;}
   else{c1=roue(hue);c2=roue(hue+.125);k=e*.8;}
   if(abs(fleur)<un*1.0&&S>.35){c1=c2=INK;}}
  if(dd<0.){c1=i<3?INK:mix(NIGHT,VIOLET,step(.5,h1(id)));c2=roue(hue+.5);k=i<3?.18*step(.6,vn(p*vec2(60.,9.))):.35*loin;}
  else if(dd<un*2.2&&S>.5){c1=c2=roue(hue+.5);k=0.;}
 }
 if(eau){float s=sin(prof*150./(1.+prof*7.)-t*2.2+3.*vn(vec2(q0.x*5.,prof*20.)));if(s>.35){c2=s>.8?PAPER:BLUE;k=.16+.42*(s-.35);}else if(s<-.6){c2=NIGHT;k=.5;}}
 return trame(clamp(k,0.,.999),px)>.5?c2:c1;
}` + TAIL;

/** Des arbres morts : des doigts tordus, sans feuilles. */
const MORT = `
const vec3 OS=vec3(.70,.68,.61),CENDRE=vec3(.40,.385,.34),SALE=vec3(.29,.27,.20);
float griffe(vec2 p,float seed,float ouv,float croc){
 float d=1e9,s=1.,L=.30,w=.034;
 for(int i=0;i<7;i++){
  float f=float(i);p.x+=croc*(h1(seed+f*1.7)-.5)*sin(p.y*9.)*.12;
  d=min(d,(seg(p,L)-w*(1.-.55*clamp(p.y/L,0.,1.)))/s);p.y-=L*(.72+.28*h1(seed+f));
  float g=p.x<0.?-1.:1.;if(h1(seed+f*3.3)>.25)p.x=abs(p.x);
  p*=rot(ouv*(.6+.9*h1(seed+f*2.1))+g*.35*(h1(seed+f)-.5));p*=1.42;s*=1.42;w*=.90;
 }
 return d;
}
`;

/** Une aube pâle se lève derrière le bois mort. Ce n'est pas l'aube, c'est une paupière ; on tombe dans la pupille. */
const REGARD = HEAD + MORT + `
vec3 vision(vec2 q,vec2 px){
 float t=T,HZ=-.17;
 // La plongée : tout grandit autour de la pupille, de plus en plus vite, jusqu'à ce que son noir couvre l'écran.
 float Z=exp(2.75*pow(clamp((K-9.)/11.4,0.,1.),2.2));q=vec2(0.,.088)+(q-vec2(0.,.088))/Z;vec2 q0=q;
 bool eau=q.y<HZ;float prof=HZ-q.y;
 if(eau){q.y=2.*HZ-q.y;q.x+=.010*sin(prof*150./(1.+prof*7.)-t*1.3)*(1.+prof*4.);q.y*=1.+prof*.25;}
 vec2 w=q+(vec2(.02,.06)*vec2(vn(vec2(q.y*7.,t*.5))-.5,vn(vec2(q.x*4.5+3.,t*.25+9.))-.5)+.018*vec2(0.,vn(vec2(q.x*17.,t*.3))-.5))/Z;w.y+=.10*w.x;
 // L'œil : il s'ouvre, cille une fois, fixe, et il ne se referme plus : c'est lui qui vient.
 float cil=1.-.96*exp(-pow((K-11.2)*7.,2.))-.9*exp(-pow((K-11.75)*8.,2.));
 float ouv=smoothstep(3.,8.5,K)*cil;
 vec2 v=w-vec2(0.,.068);float ax=abs(v.x),b=pow(max(0.,1.-pow(ax/.66,2.2)),.85);
 float haut=b*(.004+.275*ouv),basl=b*(.004+.185*ouv);
 float bord=v.y>0.?haut-v.y:basl+v.y; // positif : entre les paupières
 float k=0.;
 if(bord>0.&&b>0.){
  float sac=t*.62;vec2 g0=vec2(sin(floor(sac)*2.4),.6*cos(floor(sac)*1.7)),g1=vec2(sin(ceil(sac)*2.4),.6*cos(ceil(sac)*1.7));
  vec2 re=mix(g0,g1,smoothstep(.90,1.,fract(sac)))*vec2(.20,.07)*(1.-smoothstep(11.4,11.9,K))+.0022/Z*vec2(sin(t*31.),sin(t*27.));
  vec2 e=v-re-vec2(0.,.02);float r=length(e),a=atan(e.x,e.y);
  float RI=.180,pu=.060+.010*sin(t*2.1)+.055*smoothstep(8.,13.,K);
  k=1.02-.62*pow(ax/.66,1.3)-.24*fbm(v*9.);k*=smoothstep(0.,.11,bord)*.85+.15;
  {float g=pow(max(r-RI,0.),.7)*24.+t*1.3+.9*fbm(v*7.),f=fract(g);k*=mix(1.,f<.16?0.:.35+.75*f,smoothstep(8.5,12.5,K));} // le blanc de l'œil
  float ve=griffe(vec2(v.y*1.15+.02*sin(ax*22.),.66-ax)/.66,v.x<0.?3.:8.,.50,2.6);if(ve<.004&&r>RI)k=0.;
  float ve2=griffe(vec2(v.y*1.3-.07,.60-ax)/.55,v.x<0.?21.:14.,.55,2.6);if(ve2<.002&&r>RI)k=0.;
  if(r<RI){float u=(r-pu)/(RI-min(pu,.17)),f=fract(r*46.+t*1.1+.9*vn(vec2(a*9.,r*8.))+.6*sin(a*12.));
   float fib=.55*vn(vec2(a*19.,r*16.-t*.2))+.45*vn(vec2(a*47.,r*30.));
   k=(.10+.85*fib)*(.35+.65*smoothstep(.05,.9,f))*smoothstep(0.,.35,u);if(r>RI-.016)k=0.;}
  if(r<pu)k=0.;
  if(bord<.008)k=0.;
 }else{ // La peau du ciel : des plis serrés autour de la fente.
  float F=max(-bord,0.)+max(ax-.60,0.)*.55,g=pow(F,.62)*19.-t*.32+.7*fbm(w*vec2(5.,9.))+.25*sin(ax*9.),f=fract(g);
  float jour=smoothstep(.0,3.5,K);
  k=(.22+.95*exp(-F*4.5))*jour*(.5+.5*h1(floor(g+t*.32)))*smoothstep(.0,.9,f)*smoothstep(1.0,.30,length(q0*vec2(.95,1.)));if(f<.18)k=0.;
 }
 // On marche entre les troncs ; ils se raréfient, et on reste seul devant lui.
 float av=t*.15,fr=fract(av),base=floor(av),vide=smoothstep(7.,17.5,K);
 for(int i=6;i>=0;i--){
  float z=(float(i)+1.-fr)/7.,id=float(i)+base,S=.17/(z*z*.8+.06*z+.014);if(S>6.)continue;
  vec2 p=vec2(q.x,q.y-HZ)/S;float cx=floor(p.x/.42),dd=1e9;
  for(int j=-1;j<=1;j++){float c=cx+float(j),s=h2(vec2(c,id));if(h2(vec2(id,c+9.))<.10+vide*.85||abs(c+.5)<.6&&s<.6)continue;
   float ht=.80+.7*h1(s*91.);dd=min(dd,griffe((p-vec2((c+.5+.5*(s-.5))*.42,-.015))/ht,s*50.,.55,1.4)*ht);}
  if(dd<0.)k=.05*z;else if(dd<1.5/(S*min(R.x,R.y))&&S>.3)k=min(k,.0);
 }
 if(eau){float s=sin(prof*150./(1.+prof*7.)-t*1.3+3.*vn(vec2(q0.x*5.,prof*20.)));k*=(.62-.25*s)*smoothstep(.45,.0,prof);}
 k*=1.-smoothstep(20.4,21.,K);
 vec3 c2=mix(mix(SALE,CENDRE,.6),OS,smoothstep(.15,.75,k));
 return trame(clamp(k,0.,.999),px)>.5?c2:INK;
}` + TAIL;

/** Huit palettes de six couleurs, de l'ombre à la lumière. ENCRE : le bois et les traits. CLAIR : les éclats. */
const COULEURS = `
#define C(r,g,b) vec3(r,g,b)/255.
const vec3 PAL[48]=vec3[48](
 RED,ORANGE,YELLOW,GREEN,BLUE,PINK, // l'arc-en-ciel
 C(92,10,60),C(168,16,40),C(226,52,24),C(246,124,20),C(254,196,60),C(255,240,190), // la braise
 C(12,20,84),C(20,60,160),C(20,128,196),C(40,196,200),C(170,240,226),C(96,60,190), // l'abysse
 C(255,40,150),C(250,240,40),C(30,220,120),C(255,120,20),C(120,30,220),C(20,210,240),  // l'acide
 C(20,19,17),C(240,235,223),C(20,19,17),C(240,235,223),C(214,24,24),C(240,235,223), // l'encre et le sang
 C(255,150,190),C(255,206,160),C(180,150,240),C(130,210,240),C(255,250,225),C(240,90,150), // le sucre
 C(10,60,50),C(20,130,80),C(130,220,90),C(80,30,120),C(200,80,210),C(180,255,210), // l'aurore
 C(60,20,80),C(150,30,110),C(20,30,90),C(230,170,40),C(255,226,130),C(30,110,140)); // l'or
const vec3 ENCRE[8]=vec3[8](INK,C(38,4,28),C(4,8,40),C(28,6,60),C(240,235,223),C(92,30,110),C(6,18,30),C(22,8,34));
const vec3 CLAIR[8]=vec3[8](PAPER,C(255,246,214),C(224,255,248),C(255,255,255),C(214,24,24),C(255,255,250),C(236,255,220),C(255,244,200));
vec3 cou(int p,float h){return PAL[p*6+int(mod(floor(h*6.),6.))];}
/** Chaque palette naît au centre et chasse la précédente, en anneau. x : palette, y : avancée depuis le front. */
vec2 onde(float r,float a,float duree,float vit){float f=K/duree-r*vit-.03*sin(a*6.+K*.8);return vec2(mod(floor(f)+8.,8.),fract(f)*duree);}
`;

/** Couché dans la forêt, on monte sans fin entre les arbres vers l'œil du ciel. */
const CIME = HEAD + COULEURS + `
vec3 vision(vec2 q,vec2 px){
 float t=T;q*=1.+.05*sin(t*.5);
 float r=length(q),a=atan(q.x,q.y);
 vec2 on=onde(r,a,4.5,.55);int P=int(on.x);vec3 enc=ENCRE[P],cla=CLAIR[P],c1,c2;float k;
 // Au fond, l'œil : une spirale d'anneaux.
 float g=log(max(r,.004))*5.-t*1.6+.6*sin(a*8.+t*.7);float m=floor(g);c1=cou(P,m/6.);c2=cou(P,(m+1.)/6.);k=smoothstep(.4,1.,fract(g));
 float av=t*.26,fr=fract(av),base=floor(av);
 for(int i=6;i>=0;i--){
  float id=float(i)+base,S=2.6*pow(1.75,-(float(i)+1.-fr));
  float sens=mod(id,2.)<.5?1.:-1.,n=6.+2.*mod(id,3.),w=3.14159/n;
  vec2 p=q/S*rot(sens*t*.10+id*.7);
  float rr=length(p),aa=atan(abs(p.x),p.y)+.18*sin(rr*5.-t*.9)*sens;
  aa=abs(mod(aa+w,2.*w)-w);
  float y=1.-rr*cos(aa),x=rr*sin(aa);bool sol=y<0.;float hue=id*.29;
  float un=1./(S*min(R.x,R.y));
  if(sol){ // Passé les racines, la terre : les mêmes arbres, à l'envers.
   float e=(rr-1.)*16.-t*.8+.5*sin(aa*n*2.);c1=cou(P,hue+floor(e)/6.);c2=cou(P,hue+(floor(e)+1.)/6.);k=smoothstep(.4,1.,fract(e));if(fract(e)<.10)c1=c2=enc;y=-y*1.1;}
  float s=h1(id*3.1);
  vec3 A=arbre(vec2(x,y)/.74,id*7.,.10*sin(t*.8+id*2.),.50+.10*s);A.xy*=.74;
  float x2=rr*sin(w-aa),y2=abs(1.-rr*cos(w-aa));vec3 B=arbre(vec2(x2,y2)/.46,id*5.+2.,-.10*sin(t*1.1+id),.56);B.xy*=.46;
  float dd=min(A.x,B.x),tp=min(A.y,B.y);
  float bord=.052+.016*sin(t*1.5+id*1.9);
  if(tp<bord&&dd>0.){float e=tp*64.-t*1.4;c1=cou(P,hue+.5+floor(e)/6.);c2=cou(P,hue+.5+(floor(e)+1.)/6.);k=smoothstep(.3,1.,fract(e))*.8;
   if(tp<.010){c1=cla;c2=cou(P,hue);k=.2;}if((bord-tp<un*2.6||fract(e)<.12)&&S>.16)c1=c2=enc;}
  if(dd<0.){c1=enc;c2=cou(P,hue+.17);k=.25*step(.55,vn(vec2(x*60.,y*9.+t)));}
  else if(dd<un*2.4&&S>.2){c1=c2=cou(P,hue+.17);k=0.;}
 }
 if(r<.052){c1=c2=enc;if(r>.044)c1=c2=cla;if(r<.016+.004*sin(t*1.7))c1=c2=cla;}
 if(on.y<.05)return cla;if(on.y<.12)return enc;
 return trame(clamp(k,0.,.999),px)>.5?c2:c1;
}` + TAIL;

const SOURCES = { foret: FORET, regard: REGARD, cime: CIME };
export type Vision = keyof typeof SOURCES;

export interface Shot {
  /** Taille de l'image, en points. */
  w: number;
  h: number;
  t: number;
  k: number;
  /** Un octet par carreau de 8 points, et le décalage du premier. */
  mask: Uint8Array;
  mw: number;
  mh: number;
  ox?: number;
  oy?: number;
}

interface Painter {
  canvas: HTMLCanvasElement;
  launch(v: Vision): void;
  ready(v: Vision): boolean;
  paint(v: Vision, s: Shot): void;
}

/** undefined : pas encore essayé ; null : pas de WebGL 2 ici. */
let painter: Painter | null | undefined;

function get(): Painter | null {
  if (painter === undefined) {
    try {
      painter = create();
    } catch {
      painter = null;
    }
  }
  return painter;
}

/** Une erreur de la carte graphique ne doit jamais arrêter la fin : on continue sans la vision. */
function safely<R>(f: (p: Painter) => R, otherwise: R): R {
  const p = get();
  if (!p) return otherwise;
  try {
    return f(p);
  } catch {
    painter = null;
    return otherwise;
  }
}

/** Prépare une vision en arrière-plan, bien avant qu'on la voie. */
export const prepare = (v: Vision): void => safely((p) => p.launch(v), undefined);
/** Prête, ou jamais : dans les deux cas, la fin peut avancer. */
export const settled = (v: Vision): boolean => safely((p) => p.ready(v), true);
/** Peint la vision et rend la toile ; null si ce navigateur ne sait pas. */
export const paint = (v: Vision, s: Shot): HTMLCanvasElement | null =>
  safely<HTMLCanvasElement | null>((p) => {
    p.paint(v, s);
    return p.canvas;
  }, null);

function create(): Painter | null {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!g) return null;
  // La carte graphique peut s'absenter : la prochaine image repart d'une toile neuve.
  canvas.addEventListener('webglcontextlost', () => (painter = undefined));
  const parallel = g.getExtension('KHR_parallel_shader_compile');
  const programs = new Map<Vision, { p: WebGLProgram; ready: boolean }>();
  const launch = (v: Vision) => {
    if (programs.has(v)) return;
    const p = g.createProgram();
    for (const [kind, text] of [[g.VERTEX_SHADER, VERTEX], [g.FRAGMENT_SHADER, SOURCES[v]]] as const) {
      const x = g.createShader(kind)!;
      g.shaderSource(x, text);
      g.compileShader(x);
      g.attachShader(p, x);
    }
    g.bindAttribLocation(p, 0, 'a');
    g.linkProgram(p);
    programs.set(v, { p, ready: false });
  };
  const ready = (v: Vision) => {
    launch(v);
    const e = programs.get(v)!;
    if (e.ready) return true;
    if (parallel && !g.getProgramParameter(e.p, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!g.getProgramParameter(e.p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(e.p) ?? v);
    return (e.ready = true);
  };

  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  for (const unit of [g.TEXTURE0, g.TEXTURE1]) {
    g.activeTexture(unit);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  }
  // Dix trames de l'écran des IA, du vide au plein.
  const weaves = [null, G.sparse, G.speck, G.weave, G.fine, G.check, G.links, G.hollow, G.dice, G.full];
  const tiles = new Uint8Array(80 * 8);
  weaves.forEach((w, n) => w?.forEach((on, i) => (tiles[Math.floor(i / 8) * 80 + n * 8 + (i % 8)] = on ? 255 : 0)));
  g.texImage2D(g.TEXTURE_2D, 0, g.R8, 80, 8, 0, g.RED, g.UNSIGNED_BYTE, tiles);

  return {
    canvas,
    launch,
    ready,
    paint(v, s) {
      if (canvas.width !== s.w || canvas.height !== s.h) {
        canvas.width = s.w;
        canvas.height = s.h;
      }
      g.viewport(0, 0, s.w, s.h);
      if (!ready(v)) {
        g.clear(g.COLOR_BUFFER_BIT);
        return;
      }
      const { p } = programs.get(v)!;
      const at = (name: string) => g.getUniformLocation(p, name);
      g.useProgram(p);
      g.activeTexture(g.TEXTURE0);
      g.texImage2D(g.TEXTURE_2D, 0, g.R8, s.mw, s.mh, 0, g.RED, g.UNSIGNED_BYTE, s.mask);
      g.uniform1i(at('masque'), 0);
      g.uniform1i(at('trames'), 1);
      g.uniform2f(at('R'), s.w, s.h);
      g.uniform2f(at('O'), -(s.ox ?? 0), -(s.oy ?? 0));
      g.uniform1f(at('T'), s.t);
      g.uniform1f(at('K'), s.k);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
}
