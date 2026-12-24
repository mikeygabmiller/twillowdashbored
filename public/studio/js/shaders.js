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
uniform vec4 uTool;
uniform vec4 uTool2;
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
  float g=exp(-x*x*52.)*.55+exp(-(x+.13)*(x+.13)*420.)*.4;
  return c+g*(.10+.75*smoothstep(.12,.75,lum(c)))*vec3(.52,.55,.58);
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

  // Snow foam laid on thick, left to dwell, then rinsed. uFoam is the laying-on clock.
  foam: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  float drip=texture(uNA,vec2(s.x*2.7+.13,s.y*.22)).r;
  float lump=texture(uNA,s*1.25+.4).r;
  float tf=p.y*.80+.05-(drip-.42)*.62-(lump-.5)*.16;
  float cov=smoothstep(0.,.20,uFoam-tf);
  vec4 n0=texture(uNA,s*1.9), n1=texture(uNA,s*5.1+.21);
  float a=uNow-T(wander(p,s,1.4))-(n0.r-.5)*.14-(n1.g-.4)*.06;
  float gone=smoothstep(-.03,.05,a);
  float slip=uClock*.010+smoothstep(-.55,0.,a)*.05;
  vec2 f=s-vec2(0.,slip);
  vec4 c1=texture(uNA,f*1.6), b1=texture(uNA,f*2.5+.3), b2=texture(uNA,f*5.2+.7);
  float h=c1.r*.44+b1.g*.28+b1.b*.18+b2.b*.10;
  vec4 g1=texture(uNB,f*1.6)-.5, g2=texture(uNB,f*2.5+.3)-.5, g3=texture(uNB,f*5.2+.7)-.5;
  vec2 sl=g1.rg*.9+g2.ba*1.5+g3.ba*.8;
  float th=cov*(1.-gone)*(.66+.55*c1.r);
  float al=smoothstep(.16,.50,th*(.55+.95*h));
  float edge=smoothstep(.0,.55,cov)*(1.-smoothstep(.55,1.,cov));
  float lit=clamp(dot(normalize(vec3(-sl*1.5,1.)),normalize(L)),0.,1.);
  vec3 fm=mix(vec3(.63,.70,.78),vec3(1.),smoothstep(.36,.96,lit*.76+h*.40));
  fm=mix(fm,vec3(.70,.77,.84),edge*.30);
  fm+=pow(lit,22.)*.10;
  if(uTint>.5){ // three-colour foam
    float band=fract(s.x*.62+c1.r*.55+s.y*.18);
    vec3 t=band<.33?vec3(1.,.36,.52):band<.66?vec3(.30,.62,1.):vec3(1.,.86,.28);
    fm*=mix(vec3(1.),t,.42*smoothstep(.25,.7,c1.r+.15));
  }
  float wet=max(cov*.8*(1.-gone),smoothstep(-.05,.02,a)*exp(-max(a,0.)*1.1));
  vec2 n=sheet(s,1.1);
  vec2 r=n*vec2(.013/uAsp,.013)*wet;
  vec3 b=B(p+r); b=mix(b,wetDirt(b),wet);
  vec3 c=A(p+r);
  vec3 col=mix(b,c,smoothstep(-.02,.03,a));
  col+=glint(n,30.)*wet*gone*vec3(.6,.65,.7)*.9;
  // suds left on the clean side, sliding off
  vec2 fs=s-vec2(0.,uNow*.10);
  float sud=smoothstep(.60,.78,texture(uNA,fs*vec2(2.2,1.3)+.5).r*.72+texture(uNA,fs*6.).b*.34)*gone*exp(-max(a,0.)*2.1);
  col=mix(col,vec3(.96,.98,1.),sud*.85);
  float sh=smoothstep(.10,.55,al)*(1.-smoothstep(.55,.95,al));
  col*=1.-sh*.22;
  col=mix(col,fm,al);
  return mix(col,vec3(.96,.98,.99),splash(s)*.92);
}` + TAIL,

  // Soap film with scrub swirls, then a rubber blade that leaves it bone clear.
  squeegee: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  float a=uNow-T(p);
  float soap=smoothstep(0.,1.,uFoam);
  float m=smoothstep(-.004,.006,a);
  vec4 n0=texture(uNA,s*1.35+vec2(0.,-uClock*.014)), n1=texture(uNA,s*3.3+.2), n2=texture(uNA,s*7.);
  // arcs left by a scrub pad
  vec2 g=fract(s*2.1+vec2(.5*step(1.,mod(s.y*2.1,2.)),0.))-.5;
  float ring=sin(length(g)*46.+n0.r*7.)*.5+.5;
  float sud=clamp((n0.r-.36)*1.25+ring*.20+(n1.b-.5)*.44+(n2.b-.5)*.20,0.,1.)*soap;
  vec2 n=sheet(s,.32)*soap+(texture(uNB,s*3.3+.2).ba-.5)*.6*sud;
  vec2 r=n*vec2(.026/uAsp,.026)*(1.-m);
  vec3 b=B(p+r); b=mix(b,wetDirt(b),soap*.75);
  vec3 fm=mix(vec3(.74,.80,.87),vec3(1.),clamp(dot(normalize(vec3(-n*2.6,1.)),normalize(L))*.7+n1.b*.42,0.,1.));
  b=mix(b,fm,smoothstep(.16,.80,sud)*.86);
  b+=glint(n,34.)*soap*vec3(.5,.55,.6)*.7;
  vec3 c=A(p);
  // thin lines of water the blade leaves, gone in half a second
  float ln=texture(uNA,vec2(s.x*24.,s.y*.35+uTool.w)).a;
  c+=smoothstep(.70,.82,ln)*m*exp(-max(a,0.)*4.2)*.26;
  c+=exp(-max(a,0.)*7.)*m*.05;
  vec3 col=mix(b,c,m);
  // the roll of dirty water pushed along by the blade
  float roll=smoothstep(-.075,-.012,a)*(1.-smoothstep(-.004,.004,a));
  vec2 rr=(texture(uNB,s*4.+vec2(uNow*.3,-uNow*.5)).ba-.5);
  col=mix(col,mix(fm,uDirt*.8+.25,.22+.2*n1.r)*(.90+rr.y*.5),roll*.88);
  return col;
}` + TAIL,

  // Carpet and seats: shampoo, then a clear extractor head pulling it back out.
  extract: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  float a=uNow-T(p);
  float m=smoothstep(-.006,.012,a);
  float soap=smoothstep(0.,1.,uFoam);
  vec4 n0=texture(uNA,s*2.0+.1), n1=texture(uNA,s*5.2);
  float sud=clamp((n0.r-.42)*1.5+(n1.b-.45)*.6,0.,1.)*soap;
  vec3 b=B(p+(texture(uNB,s*5.2).ba-.5)*.006*soap);
  b=mix(b,wetDirt(b),soap*.8);
  vec3 fm=mix(vec3(.80,.80,.78),vec3(1.),n1.b);
  b=mix(b,mix(fm,uDirt+.35,.20),smoothstep(.10,.75,sud)*.62);
  vec3 c=A(p);
  // damp behind the head, then the nap lies one way, then the other: fresh vacuum lines
  float damp=exp(-max(a,0.)*1.3);
  c*=1.-.16*damp;
  c*=1.+uTool2.x*.055*sign(sin((s.x-uTool2.y)*3.14159/uTool2.z))*smoothstep(.1,.5,a);
  return mix(b,c,m);
}` + TAIL,

  // Polisher: milky compound under the pad, depth and gloss behind it.
  polish: HEAD + WATER + `
vec3 surf(vec2 p){
  vec2 s=sq(p);
  vec4 n0=texture(uNA,s*2.4);
  float a=uNow-T(p)-(n0.r-.5)*.05;
  float m=smoothstep(-.02,.10,a);
  vec3 b=B(p), c=A(p);
  float haze=smoothstep(-.10,.02,a)*exp(-max(a-.04,0.)*3.2);
  float sw=texture(uNA,s*vec2(5.,5.)+vec2(uNow*.15,0.)).a;
  vec3 col=mix(b,c,m);
  col=mix(col,vec3(.93,.94,.95),haze*(.16+.34*smoothstep(.35,.8,sw)));
  float gl=exp(-max(a,0.)*2.2)*m;
  col+=gl*.10*smoothstep(.15,.8,lum(c));
  return col;
}` + TAIL,

  // Steam: hot fog rolls across and what's behind it is clean.
  steam: HEAD + WATER + `
float fog(vec2 s,float t){
  float a=texture(uNA,s*.75+vec2(-t*.10,t*.13)).r;
  float b=texture(uNA,s*1.6+vec2(-t*.19,t*.22)+a*.12).r;
  float c=texture(uNA,s*3.7+vec2(-t*.30,t*.36)+b*.10).r;
  return a*.52+b*.32+c*.16;
}
vec3 surf(vec2 p){
  vec2 s=sq(p);
  float f=fog(s,uClock);
  float a=uNow-T(p)-(f-.5)*.55;
  float m=smoothstep(-.10,.16,a);
  vec3 b=B(p), c=A(p);
  float wet=exp(-max(a,0.)*1.6)*m;
  c*=1.-.10*wet;
  vec3 col=mix(b,c,m);
  float d=smoothstep(-.62,-.02,a)*exp(-max(a-.10,0.)*2.1);
  float den=smoothstep(.26,.74,f+d*.30)*d;
  float up=fog(s+vec2(.035,.05),uClock);
  vec3 fc=mix(vec3(.80,.84,.88),vec3(1.),clamp(.55+(f-up)*3.6,0.,1.));
  return mix(col,fc,clamp(den*1.12,0.,.97));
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
    float n=texture(uNA,vQ*.10+vD.w).b; al=(1.-smoothstep(.62+.3*n,.98,r)); c=mix(vC*.80,vec3(1.),n*.7+.3*(1.-vQ.y)*.5);
  } else {                // grit
    float n=texture(uNA,vQ*.08+vD.w).a; al=1.-smoothstep(.42+.5*n,.62+.5*n,r); c=vC*(.75+.5*n);
  }
  al*=vD.y; o=vec4(c*al,al);
}`;
