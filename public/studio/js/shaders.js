// What the photo looks like while it's being washed. One shared head, then one short
// body per tool. The idea underneath all of them: a small map that says WHEN each spot
// of the photo gets cleaned. `a` is seconds since that moment (negative = still dirty),
// and everything else (wet ahead of the jet, white water at the front, a sheet of water
// that dries off) is worked out from `a`. So any moment can be drawn on its own.

export const VS_FULL = `#version 300 es
uniform float uFlip;
out vec2 vP;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  vP=vec2(p.x,p.y);
  gl_Position=vec4(p.x*2.-1.,(1.-p.y*2.)*uFlip,0.,1.);
}`;

/* Bakes a photo into the shared frame: bent onto the other photo (the mesh carries where
 * each spot comes from) and with its light evened out. Runs once per photo, so nothing
 * below has to think about either. */
export const VS_MESH = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aU;
out vec2 vU;
void main(){ vU=aU; gl_Position=vec4(aP.x*2.-1.,1.-aP.y*2.,0.,1.); }`;
export const FS_BAKE = `#version 300 es
precision highp float;
in vec2 vU; out vec4 o;
uniform sampler2D uSrc;
uniform vec3 uGain;
uniform float uSat;
void main(){
  vec3 c=texture(uSrc,clamp(vU,.0005,.9995)).rgb*uGain;
  // roll the brightest off instead of clipping, so a lifted photo keeps its window
  c=mix(c,1.-exp(-(c-.8)*5.)*.2,step(.8,c)*step(1.0005,max(uGain.r,max(uGain.g,uGain.b))));
  float l=dot(c,vec3(.299,.587,.114));
  o=vec4(clamp(mix(vec3(l),c,uSat),0.,1.),1.);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vP; out vec4 o;
uniform sampler2D uB,uA,uNA,uNB;
uniform highp sampler2D uT;
uniform vec2 uTs;
uniform mat3 uCam;
uniform float uNow,uAsp,uDur,uClock,uGleam,uSide,uFoam,uTint;
uniform vec2 uRes;
uniform vec3 uDirt;
uniform vec4 uTool,uTool2,uHead;
vec3 B(vec2 p){return texture(uB,p).rgb;}
vec3 A(vec2 p){return texture(uA,p).rgb;}
float Tf(ivec2 i){return min(texelFetch(uT,clamp(i,ivec2(0),ivec2(uTs)-1),0).r,uDur+.12);}
float Tn(vec2 p){return Tf(ivec2(floor(p*uTs)));}
float T(vec2 p){
  vec2 q=p*uTs-.5,i=floor(q),f=q-i; ivec2 k=ivec2(i);
  return mix(mix(Tf(k),Tf(k+ivec2(1,0)),f.x),mix(Tf(k+ivec2(0,1)),Tf(k+ivec2(1,1)),f.x),f.y);
}
vec2 sq(vec2 p){return vec2(p.x*uAsp,p.y);}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
const vec3 L=vec3(-.40,-.56,.72);
vec3 wetDirt(vec3 b){return mix(vec3(lum(b)),b,1.28)*.70;}
// A slow band of light crossing the clean photo once, brightest where the photo already shines.
vec3 gleam(vec3 c,vec2 p){
  if(uGleam<=0.||uGleam>=1.)return c;
  float x=(p.x+p.y*.38)-mix(-.35,1.75,uGleam);
  float g=exp(-x*x*52.)*.55+exp(-(x+.13)*(x+.13)*420.)*.4,l=lum(c);
  // light added to what's still dark enough to take it, so pale trim never burns out to white
  return c+(1.-c)*g*(.09+.62*smoothstep(.10,.55,l)*(1.-.55*smoothstep(.60,.95,l)))*vec3(.92,.96,1.);
}
`;

const TAIL = `
void main(){
  vec3 q=uCam*vec3(vP,1.);
  vec3 c=surf(q.xy);
  c=gleam(c,q.xy);
  o=vec4(clamp(c,0.,1.),1.);
}`;

// Sheet of moving water. Returns slope; w is how much water there is.
const WATER = `
vec2 sheet(vec2 s,float spd){
  vec2 a=texture(uNB,s*vec2(2.3,.9)+vec2(.07*sin(uNow*.7),-uNow*.42*spd)).rg-.5;
  vec2 b=texture(uNB,s*vec2(5.6,2.0)+vec2(.41,-uNow*.95*spd)).rg-.5;
  vec2 c=texture(uNB,s*vec2(11.,3.4)+vec2(.17,-uNow*1.7*spd)).rg-.5;
  return a*1.0+b*.75+c*.45;
}
float glint(vec2 n,float k){return pow(max(dot(normalize(vec3(n*2.3,1.)),normalize(L)),0.),k);}
// Shampoo suds, worked in with a brush: soft clumps full of little bubbles, dragged into
// arcs. x = how much, y = how lit.
vec2 suds(vec2 s){
  vec2 cell=floor(s*1.55),o=s*1.55-cell-.5; float tw=fract(sin(dot(cell,vec2(12.98,78.23)))*437.5);
  float rad=length(o-vec2(tw-.5,fract(tw*7.3)-.5)*.5);
  vec2 q=s+.035*vec2(sin(s.y*9.+s.x*4.),cos(s.x*8.-s.y*3.));
  float a=texture(uNA,q*1.3).r,b=texture(uNA,q*3.6+.37).r;
  float arc=mix(.5,texture(uNA,vec2(rad*2.1+tw,.3+tw)).r,smoothstep(.5,.24,max(abs(o.x),abs(o.y))));
  vec4 b1=texture(uNA,s*2.7+.1),b2=texture(uNA,s*5.3+.6);
  float bub=.34+b1.b*.32+b1.g*.16+b2.b*.20;
  float am=smoothstep(.40,.66,a*.54+b*.24+arc*.22+(bub-.5)*.10);
  vec2 g=(texture(uNB,q*3.6+.37).rg-.5)*.9+(b1.g>.02?(texture(uNB,s*2.7+.1).ba-.5)*.55:vec2(0.));
  float lit=clamp(dot(normalize(vec3(-g*1.3,1.)),normalize(L)),0.,1.);
  return vec2(am,clamp(lit*.70+bub*.42,0.,1.));
}
// Suds as a thin layer with real edges. The middle is soft foam; the edge breaks up into
// single round bubbles, which is what tells the eye it's soap and not fog.
// round_ = 1 scrubbed in circles with a brush, 0 wiped on in long strokes with a mitt.
float sudsH(vec2 s,float round_){
  vec2 q=s+.055*vec2(sin(s.y*6.3+s.x*2.1),cos(s.x*5.1-s.y*2.7));
  float f=texture(uNA,q*1.5+.21).r*.60+texture(uNA,q*4.3+.37).r*.28+texture(uNA,q*9.7+.11).r*.12,st=0.;
  if(round_>.5){
    for(int i=0;i<4;i++){
      vec2 g=q*1.75+vec2(float(i&1)*.5+float(i)*.11,float(i>>1)*.5+float(i)*.07),c=floor(g),o=g-c-.5;
      float h=fract(sin(dot(c+float(i)*17.,vec2(12.98,78.23)))*437.5); o+=(vec2(h,fract(h*91.7))-.5)*.16;
      float r=length(o); st=max(st,smoothstep(.47,.34,r)*(.25+.75*smoothstep(.34,.66,texture(uNA,vec2(r*2.5+h*3.,h)+o*.10).r)));
    }
  } else st=smoothstep(.30,.70,texture(uNA,vec2(q.x*.55+q.y*2.9,q.y*.35-q.x*.22)).r);
  return f*.62+st*.38;
}
vec2 lather(vec2 s,float round_){
  float h=sudsH(s,round_),up=sudsH(s+vec2(-.007,-.010),round_);
  float big=texture(uNA,s*2.3+.1).g,small=texture(uNA,s*3.1+.6).b,bub=max(big*.95,small*.80);
  float e=h-.475+(bub-.52)*.17;
  float cov=smoothstep(-.012,.022,e);
  vec2 g=(texture(uNB,s*2.3+.1).ba-.5);
  float dome=clamp(dot(normalize(vec3(-g*1.8,1.)),normalize(L)),0.,1.);
  float edge=1.-smoothstep(.02,.16,e);                                  // how close to the rim
  float lit=.55+(h-up)*4.6+(dome-.66)*mix(.35,1.1,edge)+(bub-.5)*mix(.14,.42,edge);
  return vec2(cov,clamp(lit,0.,1.));
}
// Shampoo worked in with a brush: thin enough to see the seat through, white where the
// bristles left lines, and only a few real heaps. x = how much covers, y = how lit it is.
vec2 scrubH(vec2 s){
  float top=0.,sum=0.;
  for(int i=0;i<6;i++){
    float fi=float(i); vec2 g=s*1.62+vec2(fi*.371,fi*.637),c=floor(g),o=g-c-.5;
    vec3 h=fract(sin(vec3(dot(c+fi*17.,vec2(12.98,78.23)),dot(c+fi*9.,vec2(39.35,11.13)),dot(c+fi*5.,vec2(73.16,52.23))))*437.585);
    o+=(h.xy-.5)*.26; float r=length(o),R=.17+.13*h.z,w=.082+.034*h.x;
    if(abs(r-R)>w)continue;
    float a=fract(atan(o.y,h.y>.5?o.x:-o.x)/6.2832+h.x),band=smoothstep(w,w*.62,abs(r-R)),sweep=smoothstep(0.,.05,a)*(1.-smoothstep(.30,.88,a));   // on hard, then running out
    sweep*=smoothstep(0.,.07,clamp(uFoam*1.5-h.z*.5,0.,1.)-a);                       // brushed on, one stroke after another
    float bris=texture(uNA,vec2(r*3.4+h.x*3.,a*.55+h.y)).r*.40+texture(uNA,vec2(r*11.+h.y*5.,a*.7+h.z)).r*.60;
    float v=band*sweep*(.10+.90*smoothstep(.30,.62,bris+.10*sweep)); top=max(top,v); sum+=v;
  }
  return vec2(top,sum);
}
vec3 scrubbed(vec2 s){
  vec2 h=scrubH(s),up=scrubH(s+vec2(-.0030,-.0042)),g=texture(uNB,s*4.9+.1).ba-.5;
  float big=texture(uNA,s*4.9+.1).g,small=texture(uNA,s*6.7+.6).b,tiny=texture(uNA,s*11.3+.3).b,mid=texture(uNA,s*2.6+.37).r*.6+texture(uNA,s*7.1+.2).r*.4,bub=max(big*.95,small*.80);
  float thin=smoothstep(.10,.74,h.x+(tiny-.5)*.20*smoothstep(0.,.25,h.x));
  float e=(h.y-1.10)*.26+(mid-.53)*1.05+(h.x-.5)*.16+(bub-.52)*.09,heap=smoothstep(-.014,.030,e),edge=1.-smoothstep(.0,.11,e);
  float dome=clamp(dot(normalize(vec3(-g*1.8,1.)),normalize(L)),0.,1.);
  float lit=mix(.66+(h.x-up.x)*.95+(tiny-.5)*.14,.57+(h.x-up.x)*1.4+(mid-.53)*1.5+(dome-.66)*mix(.26,.90,edge)+(bub-.5)*mix(.16,.36,edge),heap);
  return vec3(thin,heap,clamp(lit,0.,1.));
}
// Hands and water never leave a ruler-straight edge, so the map is read slightly off.
vec2 wander(vec2 p,vec2 s,float k){
  vec2 w=(texture(uNB,s*2.1).rg-.5)*.052+(texture(uNB,s*6.1+.3).rg-.5)*.012;
  return p+w*k*vec2(1./uAsp,1.);
}
// How clean a spot is, feathered the way spray feathers it instead of cut with a knife.
float cleaned(vec2 pj,float a){
  float m=smoothstep(-.014,.030,a)*2.;
  const vec2 k[4]=vec2[4](vec2(.0052,.0021),vec2(-.0024,.0049),vec2(-.0050,-.0026),vec2(.0022,-.0053));
  for(int i=0;i<4;i++)m+=smoothstep(-.02,.03,a+T(pj)-T(pj+k[i]*vec2(1./uAsp,1.)));
  return m/6.;
}
// White water where the fan lands: thrown both ways off the line it hits, past the ends too.
// uTool.xy = middle of that line, uTool2 = its direction, half length, and on or off.
float splash(vec2 s){
  if(uTool2.w<=0.)return 0.;
  vec2 d=s-uTool.xy; float u=dot(d,uTool2.xy)/uTool2.z,v=dot(d,vec2(-uTool2.y,uTool2.x)),av=abs(v);
  float w0=texture(uNA,s*2.1+vec2(uNow*.5,-uNow*.9)).r-.5;
  float ends=1.-smoothstep(.62,1.42,abs(u)+w0*.55);
  if(ends<=0.)return 0.;
  float sd=v>0.?.0:.37;
  float s1=texture(uNA,vec2(u*.42+sd,av*1.7-uNow*1.45)).r,s2=texture(uNA,vec2(u*1.35+sd,av*3.4-uNow*2.6)).r;
  float th=av*(1.+.5*u*u)*(1.+w0*1.1);
  float core=exp(-th*th*1100.)*(.72+.5*s2);
  float skirt=exp(-th*12.)*smoothstep(.40,.80,s1*.62+s2*.46);
  float haze=exp(-th*8.)*.20;
  return uTool2.w*ends*clamp(core+skirt+haze,0.,1.);
}
`;

export const SURF = {
  // Pressure washer: wets ahead, white water where it hits, dirty runoff below, a sheet that dries.
  spray: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p),pj=wander(p,s,1.);
  vec4 n0=texture(uNA,s*1.55);
  float a=uNow-T(pj)-(n0.r-.5)*.07;
  float run=0.;
  vec4 st=texture(uNA,vec2(s.x*7.,s.y*.55-uNow*.30));
  for(int i=1;i<6;i++){
    float k=float(i);
    vec2 up=pj-vec2((n0.r-.5)*.016,k*.030*(.55+st.r));
    float au=uNow-Tn(up);
    run=max(run,step(0.,au)*(1.05-k*.17)*exp(-max(au,0.)*1.5));
  }
  run*=1.-smoothstep(-.04,.03,a);
  float wet=smoothstep(-.12,0.,a)*exp(-max(a,0.)*.95);
  wet=max(wet,run);
  vec2 n=sheet(s,1.);
  vec2 r=n*vec2(.0105/uAsp,.0105)*wet;
  vec3 b=B(p+r), c=A(p+r);
  b=mix(b,wetDirt(b),clamp(wet*1.1,0.,1.));
  b=mix(b,uDirt*(.30+.55*st.r),run*smoothstep(.42,.74,st.r)*.55);
  float m=cleaned(pj,a);
  vec3 col=mix(b,c,m);
  // wet paint is darker and picks up the sky in patches that slide down with the water
  col*=1.-.17*wet*m;
  float sky=texture(uNA,s*vec2(1.7,.62)+vec2(.2,-uNow*.33)).r+n.x*.35;
  col+=smoothstep(.50,.86,sky)*wet*m*vec3(.115,.13,.145);
  col+=glint(n,26.)*wet*vec3(.60,.65,.70)*.75;
  // drips left behind, sliding down and gone in a second or two
  float dr=smoothstep(.62,.72,texture(uNA,vec2(s.x*11.,s.y*1.15-uNow*.42)).r)*m*exp(-max(a,0.)*1.1);
  col+=dr*.13*vec3(.9,.96,1.);
  return mix(col,vec3(.945,.968,.982),splash(s)*.95);
}` + TAIL,

  // Snow foam laid on thick, left to dwell, then rinsed. uFoam is the laying-on clock, uNF the
  // foam itself (makeFoam in gl.js).
  foam: HEAD + WATER + `
uniform sampler2D uNF;
// Where it has landed: top first, in fat drips.
float laid(vec2 s,float go){
  float big=texture(uNA,s*vec2(1.05,.74)+.4).r;
  float drip=texture(uNA,vec2(s.x*1.9+.13,s.y*.34)).r;
  return smoothstep(0.,.17,go*1.32-(s.y*.62+(1.-big)*.46-(drip-.5)*.34));
}
vec3 surf(vec2 p){
  vec2 s=sq(p);
  vec4 n0=texture(uNA,s*1.9);
  float a=uNow-T(wander(p,s,1.15))-(n0.r-.5)*.09;
  float run=texture(uNA,vec2(s.x*2.3+.4,.31)).r;                                   // it sags while it sits, some of it faster
  vec2 f=s-vec2(0.,uClock*(.006+.030*run)+smoothstep(-.16,0.,a)*.03);
  vec4 h=texture(uNF,f+.13); float go=laid(f,uFoam),low=texture(uNF,f+.13+vec2(-.016,-.024)).b;
  float eat=smoothstep(-.085,.035,a);                                                // rinsed away from the creases in
  float b1=texture(uNF,f*2.1+.37).a-.5,b2=texture(uNF,f*3.7+.81).a-.5;                // the edge breaks up along the bubbles
  // The car under it. Foam settles into the gaps and rounds off the edges, so its shape still
  // reads. Without this a covered car is a blank white screen.
  float lv=log2(float(textureSize(uB,0).y)); vec2 q=p+(h.rg-.5)*vec2(.020/uAsp,.020)-vec2(0.,.006);
  float near=lum(textureLod(uB,q,max(0.,lv-7.4)).rgb),far=lum(textureLod(uB,q,max(0.,lv-4.7)).rgb);
  float form=clamp((near-far)*6.5,-1.,1.);
  float th=go*(.55+.75*h.b-.50*max(0.,-form))-eat*1.22+(b1*.55+b2*.35)*.28;
  float cov=smoothstep(.13,.245,th),gone=smoothstep(-.045,.055,a);
  // Light goes into foam and comes back out everywhere, so it has almost no lit side: what you
  // see is the creases between the puffs, a little shade, and the bubbles.
  vec3 nn=normalize(vec3(-(h.rg-.5)*2.,1.));
  float lit=dot(nn,normalize(L)),wide=textureLod(uNF,f+.13,5.).b,mid=textureLod(uNF,f+.13,3.).b;
  float sh=clamp(.66+(h.b-mid)*2.6+(mid-wide)*1.6+(lit-.72)*.62-(1.-smoothstep(.30,.62,th))*.25+form*.42,0.,1.);
  vec3 fm=mix(vec3(.735,.785,.825),vec3(.925,.943,.955),smoothstep(.0,.52,sh));
  fm=mix(fm,vec3(1.),smoothstep(.50,.98,sh));
  fm*=mix(vec3(.80,.832,.864),vec3(1.),smoothstep(.02,.48,near));                       // dark paint makes it look a little darker
  float grain=texture(uNA,s*2.1+.3).a;
  fm*=1.+(grain-.5)*.07; fm+=(b1*.34+b2*.22)*mix(1.,.55,smoothstep(.55,.95,sh));
  if(uTint>.5){                                              // three-colour foam
    float band=fract(s.x*.80+(texture(uNA,s*.9).r-.5)*1.1+s.y*.22);
    vec3 t=mix(vec3(1.,.30,.50),vec3(.22,.58,1.),smoothstep(.28,.40,band)); t=mix(t,vec3(1.,.83,.20),smoothstep(.61,.73,band)); t=mix(t,vec3(1.,.30,.50),smoothstep(.92,1.,band));
    fm=mix(fm,fm*t*1.12+.05,.50);
  }
  float wet=max(smoothstep(0.,.2,go)*.8*(1.-gone),smoothstep(-.05,.02,a)*exp(-max(a,0.)*.95));
  vec2 n=sheet(s,1.1);
  vec2 r=n*vec2(.0105/uAsp,.0105)*wet;
  vec3 b=B(p+r); b=mix(b,wetDirt(b),wet);
  vec3 c=A(p+r);
  vec3 col=mix(b,c,smoothstep(-.02,.04,a));
  col*=1.-.15*wet*gone;
  float sky=texture(uNA,s*vec2(1.7,.62)+vec2(.2,-uNow*.33)).r+n.x*.35;
  col+=smoothstep(.50,.86,sky)*wet*gone*vec3(.115,.13,.145);
  col+=glint(n,26.)*wet*gone*vec3(.6,.65,.7)*.75;
  // suds left behind on the clean side, sliding off
  vec2 fs=s-vec2(0.,uNow*.11);
  float sl=texture(uNA,fs*vec2(2.3,1.15)+.5).r*.70+texture(uNA,fs*vec2(6.5,4.)).r*.38;
  float sud=smoothstep(.62,.80,sl+.20*exp(-max(a,0.)*3.))*gone*exp(-max(a,0.)*1.7);
  col=mix(col,vec3(.955,.97,.985)*(.93+.10*texture(uNA,s*4.).b),sud*.88);
  // the shade under its edge, then the foam itself
  vec2 u=f+vec2(-.010,-.016);
  col*=1.-.34*smoothstep(.10,.5,laid(u,uFoam)*(.55+.75*low)-eat*1.22)*(1.-cov);
  col=mix(col,fm,cov);
  return mix(col,vec3(.96,.98,.99),splash(s)*.92);
}` + TAIL,

  // Soap film with scrub swirls, then a rubber blade that leaves it bone clear.
  squeegee: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  float a=uNow-T(p);
  float soap=smoothstep(0.,1.,uFoam);
  float m=smoothstep(-.004,.006,a);
  vec2 f=s-vec2(0.,uClock*.012);
  vec3 b=vec3(0.);
  if(m<1.){
  vec2 sd=lather(f,0.);
  vec2 n=sheet(s,.30)*soap;
  vec2 r=n*vec2(.012/uAsp,.012)*(1.-m);
  b=B(p+r); b=mix(b,wetDirt(b),soap*.70);
  vec3 fm=mix(vec3(.66,.73,.80),vec3(1.),smoothstep(.22,.78,sd.y));
  b=mix(b,vec3(.86,.90,.93),soap*(.20+.16*texture(uNA,f*vec2(2.6,1.1)).r)); // the thin film everywhere
  b*=1.-.22*soap*lather(f+vec2(-.006,-.010),0.).x*(1.-sd.x);
  b=mix(b,fm,sd.x*soap*.93);                                 // the thick of it
  b+=glint(n,30.)*soap*vec3(.5,.55,.6)*.6;
  }
  vec3 c=A(p);
  // thin lines of water the blade leaves, gone in half a second
  float ln=texture(uNA,vec2(s.x*17.,s.y*.30+uTool.w)).r;
  c+=smoothstep(.66,.80,ln)*m*exp(-max(a,0.)*3.6)*.20;
  c+=exp(-max(a,0.)*6.)*m*.045;
  vec3 col=mix(b,c,m);
  // the roll of dirty water pushed along by the blade
  float roll=smoothstep(-.070,-.010,a)*(1.-smoothstep(-.004,.004,a));
  vec2 rs=suds(s*1.3+vec2(uNow*.10,-uNow*.55));
  col=mix(col,mix(vec3(.78,.83,.87),vec3(1.),rs.y)*mix(vec3(1.),uDirt*1.35+.12,.30),roll*(.55+.40*rs.x));
  return col;
}` + TAIL,

  /* Carpet and seats: shampoo, then a clear extractor head pulling it back out. The head
   * is drawn here rather than on top, so the seat really does bend through the plastic.
   * uHead = half width, how far off its line it is, how hard it's pulling, in frame or not. */
  extract: HEAD + WATER + `
vec3 fabric(vec2 p){
  vec2 s=sq(p);
  float a=uNow-T(wander(p,s,.16));
  float m=smoothstep(-.008,.016,a);
  float soap=smoothstep(0.,1.,uFoam);
  vec3 b=B(p);
  if(m<1.&&soap>0.){
  vec3 sd=scrubbed(s);
  b=mix(b,wetDirt(b),soap*.75);
  vec3 fm=mix(vec3(.70,.72,.735),vec3(1.),smoothstep(.20,.80,sd.z));
  fm=mix(fm,uDirt*1.1+.30,.12);
  b=mix(b,vec3(.88,.885,.89),soap*.09);                                   // wet and soapy all over
  b=mix(b,fm,soap*max(sd.x*.70,sd.y*.90));
  }
  vec3 c=A(p);
  // damp behind the head, then the nap lies one way, then the other: fresh vacuum lines. They're
  // gone by the last look, because that one has to be his photo and nothing else.
  c*=1.-.17*exp(-max(a,0.)*1.1);
  c*=1.+uTool2.x*.05*clamp(sin((s.x-uTool2.y)*3.14159/uTool2.z)*5.,-1.,1.)*smoothstep(.1,.6,a)*(1.-smoothstep(.8,2.4,a));
  return mix(b,c,m);
}
float half_(float v){return mix(1.,.250,smoothstep(.02,1.,pow(clamp(v,0.,1.),.80)));}
float inside(vec2 d,float soft){float v=d.y/(uHead.x*1.46),u=abs(d.x)/uHead.x;return smoothstep(-soft,soft,half_(v)-u)*smoothstep(-.03-soft,-.03+soft,v)*(1.-smoothstep(1.-soft,1.+soft,v));}
vec3 surf(vec2 p){
  vec3 col=fabric(p);
  if(uHead.w<.5)return col;
  vec2 s=sq(p),d=s-vec2(uTool.x,uTool.y+uHead.y); float c=cos(uTool.z),n=sin(uTool.z); d=vec2(d.x*c+d.y*n,-d.x*n+d.y*c);
  col*=1.-.46*inside(d-uHead.x*vec2(.07,.13),.16);
  float al=inside(d,.012); if(al<=0.)return col;
  float v=d.y/(uHead.x*1.46),w=half_(v),u=d.x/uHead.x,q=u/w,e=w-abs(u);
  // seen through thick plastic: pulled toward the middle, a touch cooler
  vec2 off=vec2(-q*abs(q)*.030,.012)*smoothstep(0.,.3,v+.1);
  vec3 g=fabric(p+vec2((off.x*c-off.y*n)/uAsp,off.x*n+off.y*c))*vec3(.86,.905,.93)+vec3(.030,.036,.040);
  float t=uNow*1.15;
  vec2 fl=vec2(q*.30+.35,v*.36);
  float n1=texture(uNA,fl*vec2(1.7,.9)+vec2(0.,t*.52)).r,n2=texture(uNA,fl*vec2(5.2,1.5)+vec2(.3,t*.95)).r,n3=texture(uNA,fl*vec2(12.,2.6)+vec2(.7,t*1.7)).r;
  float murk=smoothstep(.30,.74,n1*.55+n2*.40+n3*.12);
  vec3 dirty=mix(uDirt,vec3(lum(uDirt)),-.25)*vec3(.66,.57,.46),froth=vec3(.90,.875,.83);
  vec3 wc=mix(dirty,froth,smoothstep(.56,.80,n2*.52+n3*.55));
  wc*=.86+.28*n3;
  float wa=uHead.z*(.34+.60*murk)*smoothstep(-.02,.10,v);
  g=mix(g,wc,clamp(wa,0.,.96));
  // moulded ribs, edges and the light running down it
  float rib=min(abs(q-.34),abs(q+.34)); g*=1.-.20*(1.-smoothstep(.0,.035,rib))*smoothstep(.1,.3,v); g+=.13*(1.-smoothstep(.0,.03,abs(rib-.035)))*smoothstep(.1,.3,v);
  g*=1.-.34*(1.-smoothstep(.03,.13,e));
  g+=(1.-smoothstep(.0,.045,abs(e-.045)))*vec3(.50,.54,.56);
  g+=((1.-smoothstep(0.,.13,abs(q+.60)))*.26+(1.-smoothstep(0.,.05,abs(q+.36)))*.16+(1.-smoothstep(0.,.07,abs(q-.66)))*.15)*smoothstep(.06,.24,v)*vec3(.95,.98,1.);
  // the lip that rides on the seat
  float lip=smoothstep(-.045,-.035,v)*(1.-smoothstep(.055,.070,v));
  float lv=(v+.04)/.105;
  g=mix(g,mix(vec3(.80,.84,.87),vec3(.30,.34,.38),smoothstep(.25,1.,lv))+.35*(1.-smoothstep(0.,.16,abs(lv-.22))),lip*.94);
  return mix(col,g,al);
}` + TAIL,

  // Polisher: milky compound under the pad, depth and gloss behind it.
  polish: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  vec4 n0=texture(uNA,s*2.4);
  float a=uNow-T(wander(p,s,.8))-(n0.r-.5)*.16;
  float m=smoothstep(-.02,.50,a);
  vec3 b=B(p), c=A(p);
  float haze=smoothstep(-.10,.02,a)*exp(-max(a-.04,0.)*3.2);
  float sw=texture(uNA,s*vec2(5.,5.)+vec2(uNow*.15,0.)).a;
  vec3 col=mix(b,c,m);
  col=mix(col,vec3(.93,.94,.95),haze*(.16+.34*smoothstep(.35,.8,sw)));
  float gl=exp(-max(a,0.)*2.2)*m;
  col+=gl*.10*smoothstep(.15,.8,lum(c));
  return col;
}` + TAIL,

  /* Steam: a gun held close. The cloud stands on the spot he's working and climbs away
   * from it, and what it leaves is damp for a second. uTool.xy = where it lands, uHead =
   * where it was a moment ago and a moment before that, uTool2 = radius and how strong each is. */
  steam: HEAD + WATER + `
float puff(vec2 s,float t){
  float a=texture(uNA,s*1.05+vec2(t*.05,t*.36)).r;
  float b=texture(uNA,s*2.5+vec2(-t*.09,t*.62)+a*.17).r;
  float c=texture(uNA,s*6.3+vec2(t*.12,t*1.05)+b*.11).r;
  return a*.54+b*.33+c*.13;
}
// Tight where it lands, wide and thin above.
float plume(vec2 s,vec2 at,float r){
  vec2 d=(s-at)/r; float up=-d.y,w=.86+max(up,0.)*.44;
  return exp(-d.x*d.x/(w*w)*1.35)*(up<0.?exp(-up*up*1.5):exp(-up*.62));
}
vec3 surf(vec2 p){
  vec2 s=sq(p);
  vec4 n0=texture(uNA,s*2.1);
  float a=uNow-T(wander(p,s,.8))-(n0.r-.5)*.16;
  float m=smoothstep(-.03,.26,a);
  vec3 b=B(p), c=A(p);
  b=mix(b,wetDirt(b),smoothstep(-.12,.02,a)*.85);            // dirt goes dark and lets go
  float damp=exp(-max(a,0.)*1.5)*m;
  c*=1.-.15*damp;
  c+=smoothstep(.60,.80,texture(uNA,s*8.5).a)*damp*.17*vec3(.92,.97,1.);   // the shine of fine beads
  c+=smoothstep(.55,.88,n0.r)*damp*.07;
  vec3 col=mix(b,c,m);
  float r=uTool2.x,k=0.;
  if(uTool2.w+uTool2.y+uTool2.z>.01){
    k=max(uTool2.w*plume(s,uTool.xy,r),max(uTool2.y*.84*plume(s,uHead.xy-vec2(0.,r*.30),r*1.12),uTool2.z*.58*plume(s,uHead.zw-vec2(0.,r*.75),r*1.36)));
    float f=puff(s,uClock),up=puff(s+vec2(.013,.020),uClock);
    float den=smoothstep(.22,.92,f*.62+k*.60)*smoothstep(.02,.42,k);
    vec3 fc=mix(vec3(.80,.84,.88),vec3(1.),clamp(.62+(f-up)*4.2,0.,1.));
    col=mix(col,fc,clamp(den*1.04,0.,.90));
  }
  return col;
}` + TAIL,

  // No tool effect: a clean edge that follows the map. Used by the tape and the wipe.
  plain: HEAD + `
vec3 surf(vec2 p){
  float a=uNow-T(p);
  float m=smoothstep(-.004,.006,a);
  vec3 col=mix(B(p),A(p),m);
  col+=exp(-max(a,0.)*6.)*m*.10*(.3+lum(A(p)));
  return col;
}` + TAIL,

  // The dirty photo is a sticker. uTool.xy = how far the peel has got (along dir), uTool.zw = dir.
  peel: HEAD + `
uniform sampler2D uBack;
uniform float uCurl;
vec4 sticker(vec2 s){vec2 p=vec2(s.x/uAsp,s.y);float in_=step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);return vec4(B(p),in_);}
vec3 surf(vec2 p){
  vec2 s=sq(p); vec2 d=uTool.zw; float R=uCurl;
  float x=dot(s,d)-uTool.x;      // signed distance past the fold line, in photo heights
  vec3 under=A(p);
  // shadow the lifted sheet throws on the clean photo
  float sh=smoothstep(R*3.4,0.,x)*step(0.,x);
  under*=1.-.50*sh*sh;
  vec3 col=under;
  if(x>R)return col;
  float th=x>0.?asin(clamp(x/R,0.,1.)):0.;
  // the part of the sheet still on its way up
  vec2 f=s+d*(th*R-max(x,0.));
  if(x<=0.)f=s;
  vec4 fr=sticker(f);
  if(fr.a>.5){
    float k=x>0.?cos(th):1.;
    col=fr.rgb*(.42+.58*k);
    float near=smoothstep(-R*1.5,0.,x);
    col*=1.-.0*near;
  }
  // the part that has gone over the top, showing its back
  float arc=x>0.?(3.14159-th)*R:3.14159*R-x;
  vec2 g=s+d*(arc-x);
  vec4 bk=sticker(g);
  if(bk.a>.5){
    float k=x>0.?th/1.5708:1.;
    vec3 pat=texture(uBack,vec2(g.x,-g.y)*1.9).rgb;
    vec3 pc=pat*(x>0.?mix(.52,.95,pow(k,.6)):(.95-.10*smoothstep(0.,R*4.,-x)));
    pc+=x>0.?pow(max(1.-abs(k-.62)*2.2,0.),3.)*.16:0.;
    // soft line of shadow where the flap ends
    col=pc;
  } else if(x<=0.){
    // shadow of the flap's edge on the sheet still stuck down
    float e=0.;
    for(int i=1;i<5;i++){vec2 q=s+d*(arc-x)-vec2(d)*float(i)*R*.42; e+=sticker(q).a*.25*(1.2-float(i)*.2);}
    col*=1.-.42*e*step(-R*6.,x);
  }
  return col;
}` + TAIL,
};

/* The fan of water between the nozzle and the paint. Worked out per pixel from three
 * points, so it stays a true fan at any angle. */
export const VS_BOX = `#version 300 es
uniform vec4 uBox; uniform vec2 uRes; uniform float uFlip;
out vec2 vX;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
  vX=mix(uBox.xy,uBox.zw,q);
  vec2 n=vX/uRes*2.-1.;
  gl_Position=vec4(n.x,-n.y*uFlip,0.,1.);
}`;
export const FS_JET = `#version 300 es
precision highp float;
in vec2 vX; out vec4 o;
uniform sampler2D uNA;
uniform vec2 uTip,uE1,uE2;
uniform float uNow,uOn,uSteam;
void main(){
  vec2 M=(uE1+uE2)*.5-uTip,H=(uE1-uE2)*.5,q=vX-uTip;
  float det=M.x*H.y-M.y*H.x; if(abs(det)<1e-3)discard;
  float v=(q.x*H.y-q.y*H.x)/det, k=(M.x*q.y-M.y*q.x)/det;
  if(v<=0.||v>1.12)discard;
  float u=k/v; float au=abs(u); if(au>1.25)discard;
  float s1=texture(uNA,vec2(u*.23+.1,v*.16-uNow*2.3)).r;
  float s2=texture(uNA,vec2(u*.9+.5,v*.07-uNow*3.9)).a;
  float s3=texture(uNA,vec2(u*2.1,v*.05-uNow*5.1)).a;
  float edge=1.-smoothstep(.70+.25*s1,1.02+.18*s2,au);
  float d=(.30+.55*smoothstep(.25,.75,s1)+.55*smoothstep(.45,.72,s2)*(.4+.6*s3))*edge;
  float al=d*mix(1.05,.50,smoothstep(0.,.9,v))*smoothstep(0.,.02,v)*(1.-smoothstep(.98,1.12,v));
  if(uSteam>.5){float p=texture(uNA,vec2(u*.35,v*.5-uNow*.9)).r;al=smoothstep(.2,.8,p)*edge*(1.-smoothstep(.2,1.1,v))*.8;}
  al=clamp(al*uOn,0.,.93);
  o=vec4(vec3(.955,.975,.99)*al,al);
}`;

/* Mist, drops, suds and grit. One small square each. */
export const VS_BIT = `#version 300 es
layout(location=0) in vec4 aP;  // x, y, half width, half height (px)
layout(location=1) in vec4 aQ;  // angle, alpha, kind, seed
layout(location=2) in vec3 aC;
uniform vec2 uRes; uniform float uFlip;
out vec2 vQ; out vec4 vD; out vec3 vC;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float c=cos(aQ.x),s=sin(aQ.x);
  vec2 r=q*aP.zw; r=vec2(r.x*c-r.y*s,r.x*s+r.y*c);
  vec2 n=(aP.xy+r)/uRes*2.-1.;
  gl_Position=vec4(n.x,-n.y*uFlip,0.,1.);
  vQ=q; vD=aQ; vC=aC;
}`;
export const FS_BIT = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vD; in vec3 vC; out vec4 o;
uniform sampler2D uNA;
void main(){
  float r=length(vQ); if(r>1.)discard;
  float al=0.; vec3 c=vC;
  if(vD.z<.5){            // mist
    float n=texture(uNA,vQ*.13+vD.w).r; float f=1.-r; al=f*f*(3.-2.*f)*smoothstep(.18,.85,n+f*.25);
  } else if(vD.z<1.5){    // a drop in flight: a short bright streak, brightest up front
    float f=1.-r; al=smoothstep(0.,.55,f)*(.55+.45*smoothstep(-1.,.8,vQ.x)); c=mix(vC,vec3(1.),smoothstep(.5,.95,f));
  } else if(vD.z<2.5){    // suds
    float n=texture(uNA,vQ*.055+vD.w).g,m=texture(uNA,vQ*.05+vD.w+.4).r; al=1.-smoothstep(.40+.42*n+.18*m,.52+.42*n+.18*m,r);
    c=mix(vC*.90,vec3(1.),smoothstep(-.7,.5,n*.7-vQ.x*.35-vQ.y*.62));
  } else {                // grit
    float n=texture(uNA,vQ*.08+vD.w).a; al=1.-smoothstep(.42+.5*n,.62+.5*n,r); c=vC*(.75+.5*n);
  }
  al*=vD.y; o=vec4(c*al,al);
}`;
