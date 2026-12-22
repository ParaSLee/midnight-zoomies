import * as T from 'three';
import { breedSurface } from './breed.js';
import { groom } from './groom.js';
import { litCode } from './graphics.js';
import { texture } from './rig.js';
import coatTexture from './assets/cat.webp';

const vary = `
varying vec3 vRest;
varying vec3 vNormalW;
varying vec3 vPos;
varying float shell;
varying vec2 st;
flat varying int bodyPart;
`;
const vertex =
  vary +
  `
attribute vec3 rest;
attribute float part;
uniform float shellCount;
uniform float liftHair;
uniform int coat;
uniform float arch;
uniform float wind;

void main(){
  shell=float(gl_InstanceID)/shellCount;
  vec3 n=normalize(normal);
  bodyPart=int(part+.1);
  vec3 p=rest;
  float face=smoothstep(.28,.36,p.y)*smoothstep(.138,.219,-p.z);
  float leg=1.-smoothstep(.04,.19,p.y);
  float len=mix(.0064,.0031,leg);
  len=mix(len,mix(.0039,.0017,smoothstep(.22,.27,-p.z)),face);
  float eye=length((vec2(abs(p.x),p.y)-vec2(.034,.403))*vec2(.9,1.23));
  len*=1.-.96*(1.-smoothstep(.011,.025,eye))*step(.238,-p.z);
  vec3 groom=mix(vec3(.01,-.18,.98),vec3(0.,-.97,.24),leg);
  vec3 radial=normalize(vec3(p.x,p.y-.379,p.z+.29)+vec3(.0001,0.,0.));
  groom=mix(groom,radial,face);
  if(bodyPart==5){len=.0075;groom=vec3(0.,-.08,1.);}
  if(coat==4)len*=.812;
  if(coat==5){
    float bib=(1.-smoothstep(.332,.392,p.y))*smoothstep(.081,.22,p.y);
    float fluff=bib*smoothstep(.032,.078,abs(p.x)+.031)+smoothstep(.049,.078,abs(p.x))*face;
    float fringe=1.-smoothstep(.415,.448,p.y);
    len*=1.+(.36+2.69*fluff)*fringe;
    groom.y-=.78*fluff;
    if(bodyPart==5)len=.023;
  }
  len*=1.+arch*(1.-leg)*.61;
  float back=smoothstep(.172,.329,p.y)*(1.-smoothstep(.146,.205,-p.z));
  float raised=liftHair*(bodyPart==5?.516:back);
  len+=raised*(.031+.011*sin(p.z*168.+p.x*74.));
  if(coat==3){
    float curl=sin(297.*p.z+sin(p.x*123.)*.531+p.y*131.);
    len*=.815+.371*curl;
  }
  groom=mix(groom,vec3(0.,.527,.261),raised);
  vec3 direction=n*(.82-.17*shell)+(groom-n*dot(groom,n))*(.63+wind*.48)*(.43+shell);
  vec4 wp=modelMatrix*vec4(position+direction*shell*len,1.);
  vNormalW=(vec4(normalMatrix*n,0.)*viewMatrix).xyz;
  vPos=wp.xyz;
  vRest=rest;
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const fragment =
  vary +
  litCode +
  breedSurface +
  `
#ifdef STRAND
 varying float shift;
 varying float fade;
#endif
uniform int coat;
uniform sampler2D surfaceTex;
uniform float posture;
uniform float closed;
uniform float call;
uniform samplerCube roomCube;
uniform float probeLevel;
uniform float peek;
uniform float pupil;
uniform vec2 glance;
uniform mat3 headBasis;
float edge(float d){return smoothstep(-.00165,.00165,d);}
float oval(vec3 q,vec3 c,vec3 size){
  return (1.-length((q-c)/size))*.086;
}

vec3 eyeColor(vec2 xy,float side,vec3 p,vec3 V){
  vec2 a=xy-vec2(side*.0003,.00011);
  vec2 cornea=a/vec2(.0166,.0158);
  float zz=sqrt(max(.028,1.-dot(cornea,cornea)));
  vec3 normal=normalize(headBasis*vec3(cornea+vec2(side*.217,.046),-zz));
  vec3 localView=V*headBasis;
  // The iris sits behind a convex, wet cornea. Shift the pupil less than
  // the reflected window when the viewer moves across the room.
  vec2 uv=(a-glance)*vec2(72.2,79.8)-localView.xy*.147;
  float theta=atan(uv.y,uv.x);
  if(coat==4)uv*=.908;
  float rad=length(uv);
  float ray=n2(vec2(theta*57.,rad*9.))-.5;
  float beam=n2(vec2(theta*127.,rad*.9))-.5;
  float fil=n2(vec2(theta*26.,rad*2.2))-.5;
  vec3 iris=coat==0?vec3(.876,.637,.253):coat==1?vec3(.675,.739,.411):
            coat==2?vec3(.475,.833,.706):coat==3?vec3(.392,.721,1.01):coat==4?vec3(1.042,.717,.149):
            coat==5?vec3(.687,.683,.327):vec3(.774,.823,.298);
  iris=mix(iris,vec3(.493,.32,.109),.514*(1.-smoothstep(.42,.81,rad)));
  float web=n2(vec2(theta*74.+3.9*fil,rad*4.3+beam*1.6))-.5;
  float ring=1.-smoothstep(.0,.08,abs(rad-.67+.037*fil));
  iris+=.168*ray+.216*beam+.103*fil+.237*web;
  iris+=vec3(.058,.074,.083)*ring;
  iris*=.387+.681*(1.-smoothstep(-.65,.231,uv.y+side*uv.x*-.127));
  iris*=.694+.285*smoothstep(.289,.782,rad);
  vec2 lens=uv/vec2(pupil,coat==4?.708:coat==5?.713:.768);
  // A constricted pupil tapers to a point at both ends in bright rooms.
  float shape=length(lens)+.428*(1.-smoothstep(.185,.51,pupil))*abs(lens.x*lens.y);
  vec3 black=vec3(.016,.019,.024)+vec3(.009,.014,.018)*zz;
  vec3 eye=mix(black,iris,smoothstep(.957,1.064,shape+ray*.051));
  eye=mix(eye,black,smoothstep(.771,1.021,rad+beam*.044));
  vec3 R=reflect(-V,normal);
  vec3 refl=R*headBasis;
  vec2 r=refl.xy+vec2(.052,-.016)*side;
  r.x+=.103*R.y;
  r.y-=.082*R.x;
  // A softbox catchlight plus the actual room reflected in the cornea.
  // Only the few visible eye pixels pay for the cube sample.
  vec3 room=vec3(0.);
  if(probeLevel>.01)room=textureLod(roomCube,R,.681).rgb;
  vec3 shine=room*(room*room*.733+.096)*probeLevel;
  float pane=(1.-smoothstep(.218,.301,abs(r.x+.239)))*(1.-smoothstep(.243,.299,abs(r.y-.467)));
  pane*=.318+.682*smoothstep(.008,.042,min(abs(r.x+.33),abs(r.y-.411)));
  float catchLight=1.-smoothstep(.039,.137,length(r-vec2(.336,.467)));
  float secondary=1.-smoothstep(.011,.062,length(r-vec2(.484,.417)));
  float edge=pow(1.-sat(dot(normal,V)),2.1);
  vec3 spec=pane*(skyStyle==0?vec3(.517,.692,.893):vec3(.874,.842,.753))*(.745-probeLevel*.389);
  spec+=shine+(catchLight+.81*secondary)*vec3(1.39,1.27,1.04);
  spec+=vec3(.121,.19,.272)*smoothstep(.083,.738,r.y)*.591;
  spec+=vec3(.056,.092,.173)*edge+vec3(.156,.133,.127)*pow(sat(-r.y),11.)*edge;
  float street=smoothstep(.76,.865,r.x)*smoothstep(-.441,-.031,r.y)*(1.-smoothstep(.096,.257,r.y));
  spec+=vec3(.247,.155,.064)*street;
  float horizon=(1.-smoothstep(.041,.263,abs(r.y-.061)))*smoothstep(.41,.921,abs(r.x));
  spec+=horizon*vec3(.157,.213,.229);
  float caustic=(1.-smoothstep(.018,.097,abs(rad-.782)))*smoothstep(.324,.734,-uv.y);
  spec+=caustic*vec3(.258,.167,.084)*(.914+fil*.41);
  // A lid shadows the upper limbus, particularly on the squinting calico.
  if(coat==2||coat==3){
    float shade=smoothstep(-.042,.77,uv.y);
    spec*=mix(.837,.42,shade);
    eye*=1.-.283*shade;
  }
  if(coat>=4){
    float shade=smoothstep(-.17,.729,uv.y);
    spec*=mix(.62,.29,shade);
    eye*=1.-.21*shade;
  }
  return eye*(.91+.07*mood)+spec*(1.-.77*smoothstep(.48,.878,uv.y));
}
void main(){
  vec3 p=vRest;
  bool tail=bodyPart==5;
  vec3 n=normalize(vNormalW);
  vec3 v=normalize(cameraPosition-vPos);
  vec3 grain=texture2D(randomTex,st*7.36+vec2(.324,.863)).rgb;
  float detail=1.-smoothstep(1.8,5.3,distance(cameraPosition,vPos));
  #ifdef STRAND
    vec3 tex=textureLod(surfaceTex,st,0.).rgb;
  #else
    if(shell>0. && grain.r<.11+.794*shell)discard;
    vec3 tex=texture2D(surfaceTex,st).rgb;
  #endif
  float face=tail?0.:smoothstep(.296,.355,p.y)*smoothstep(.149,.218,-p.z);
  float leg=tail?0.:1.-smoothstep(.055,.19,p.y);
  float coatShade=dot(tex,vec3(.40,.51,.09));
  float side=sign(p.x);
  float ax=abs(p.x);
  float cheek=face*smoothstep(.017,.032,ax)*(1.-smoothstep(.046,.069,ax))*
      (1.-smoothstep(.009,.024,abs(p.y-.363)))*smoothstep(.239,.261,-p.z);
  vec3 faceN=headBasis*normalize(vec3(p.x*21.9,(p.y-.369)*30.,-1.));
  n=normalize(mix(n,faceN,cheek*.941));
  float eyeGate=face*step(.242,-p.z);
  float lids=max(0.,closed-peek*(side<0.?.857:.278));
  vec2 xy=vec2(ax-.0342,p.y-.4033);
  if(coat==2)xy=vec2(ax-.0344,p.y-.402)*vec2(1.018,1.053);
  if(coat==3)xy=vec2(ax-.0351,p.y-.4017)*vec2(1.017,1.022);
  if(coat==4)xy=vec2(ax-.0311,p.y-.4008)*vec2(1.243,1.213);
  if(coat==5)xy=vec2(ax-.0326,p.y-.4016)*vec2(1.191,1.182);
  xy.x*=side;
  vec2 lid=vec2(xy.x*side,xy.y-xy.x*side*(coat==5?.076:.133));
  if(coat==2)lid.y-=lid.x*.079;
  if(coat==3)lid.y*=.956;
  if(coat==4)lid.y*=.864;
  if(coat==5)lid.y*=1.141;
  float w=lid.x/.01535;
  float arch=pow(max(0.,1.-w*w),.713);
  float top=arch*mix(coat==5?.0097:.01167,-.003,lids);
  float bottom=arch*mix(-.00983,-.0035,lids);
  float socket=min(min(top-lid.y,lid.y-bottom),.01535-abs(lid.x));
  float eye=eyeGate*smoothstep(-.00033,.00033,socket)*(1.-smoothstep(.765,.91,lids));
  float orbit=length(lid/vec2(.0164,.0117));
  float seam=lid.y+.0032*arch;
  float seamDistance=mix(abs(socket),abs(seam),smoothstep(.733,.931,lids));
  float lash=eyeGate*(1.-smoothstep(.00057,.0017,seamDistance))*(1.-smoothstep(.941,1.086,abs(w)));
  if(eye+lash>.1 && shell>0.)discard;

  // Short directional undercoat, a guard-hair layer, and longer cheek tufts.
  vec2 fur=vec2(p.x+p.y*.861,p.z);
  fur=mix(fur,vec2(p.x+p.z*.84,p.y),leg);
  fur=mix(fur,vec2(atan(p.y-.379,p.x)*.062,length(vec3(p.xy-vec2(0.,.379),p.z+.289))),face);
  if(tail)fur=st*vec2(.139,.38);
  float fiber=texture2D(randomTex,fur*vec2(8.71,1.22)).g-.5;
  float clump=texture2D(randomTex,fur*vec2(2.11,.48)).b-.5;
  vec3 q=p+(n3(p*101.)-.5)*.010+(fiber+.42*clump)*.0046;
  float bib=.122-q.y+max(-q.z-.147,0.)*1.87;
  float mask=1.-edge(bib);
  float tip=0.;
  if(tail){
    float ring=.5+.5*cos(st.y*46.+sin(st.x*6.283)*.39);
    tip=max(smoothstep(.85,.96,st.y),smoothstep(.276,.9,ring)*.92);
    mask=1.;
    coatShade=.64-.42*tip;
  }else if(coat==0){
    float saddle=max(oval(q,vec3(-.006,.328,-.098),vec3(.143,.097,.102)),
                     oval(q,vec3(.026,.292,.127),vec3(.129,.143,.126)));
    saddle=max(saddle,oval(q,vec3(-.078,.223,-.024),vec3(.028,.044,.033)));
    saddle=max(saddle,oval(q,vec3(-.059,.202,.185),vec3(.063,.069,.094)));
    saddle=max(saddle,oval(q,vec3(.076,.186,-.17),vec3(.033,.045,.058)));
    float blaze=abs(q.x+.002)-.021+(q.y-.397)*.47;
    float cap=max(blaze,q.z+.246);
    cap=min(cap,q.y-.382-.09*q.x);
    cap=max(cap,min(q.x-.004,q.y-.427));
    mask=mix(edge(saddle),edge(cap),smoothstep(.304,.361,p.y)*smoothstep(.093,.17,-p.z));
  }else{
    float sock=p.z<0.?.077:.058;
    mask*=edge(q.y-sock+side*.012);
  }
  float grainLight=.56*(fiber+clump)+.51*(grain.g-.5);
  vec3 milk=vec3(.93,.918,.887);
  vec3 dark=vec3(.082,.081,.095)*(.58+.75*coatShade);
  vec3 col;
  if(coat==1){
    vec3 amber=mix(vec3(.422,.183,.067),vec3(1.,.719,.411),smoothstep(.113,.73,coatShade));
    {
      // Curving mackerel stripes on the flanks turn into bracelets on the legs.
      float t=q.z*106.+sin(q.y*21.+side*.7)*1.64+sin(q.z*54.)*.59+side*1.24;
      float band=sin(t+sin(q.z*67.+q.y*33.)*.31);
      float fadePattern=smoothstep(.134,.291,p.y+sin(7.*t*.042)*.025);
      float stripes=smoothstep(.44,.92,band)*fadePattern;
      float bracelets=smoothstep(.17,.81,sin((q.y+.136*q.z)*174.+side*.8));
      stripes=mix(stripes,bracelets,1.-smoothstep(.131,.206,p.y));
      float base=.41+.23*smoothstep(.13,.72,coatShade)+.027*clump;
      vec3 ginger=mix(vec3(.628,.287,.095),vec3(1.,.761,.468),smoothstep(.163,.73,base-.259*stripes));
      dark=tail?amber:mix(ginger,amber,.245+face*.755);
    }
    col=mix(milk,dark,mask);
    col=mix(col,mix(amber,tex,step(.75,coatShade)),face);
  }else{
    float crease=smoothstep(.063,.411,coatShade);
    vec3 trim=mix(vec3(.583,.495,.423),milk,.877+.123*crease);
    col=mix(trim*(.872+.189*coatShade),dark,mask);
    // The warm translucent ear lining shows through a dark coat.
    float inner=face*smoothstep(.427,.449,p.y)*smoothstep(.029,.046,ax)*smoothstep(.198,.232,-p.z);
    col=mix(col,tex*vec3(.75,.677,.699)+vec3(.011,.004,.008),inner*smoothstep(.16,.411,tex.r)*.76);
  }
  float skinSpec=0.;
  if(coat==2 || coat==3){
    float grizzle=n3(p*103.)-.5;
    float cloud=n3(p*36.)-.5;
    float haze=n3(p*16.)-.5;
    float earPanel=smoothstep(.427,.442,p.y)*smoothstep(.023,.052,ax)*smoothstep(.172,.214,-p.z);
    float cartilage=earPanel*(.17+.8*smoothstep(.237,.698,tex.r));
    if(coat==2){
      // Warm skin through slate points. Thin cartilage transmits the warm
      // key, and grazing angles show a peach rim instead of guard hairs.
      float colorZone=max(oval(p,vec3(.051,.324,.115),vec3(.126,.1,.111)),
                    oval(p,vec3(-.056,.274,-.102),vec3(.093,.126,.103)));
      float cap=(p.y-.409)+p.x*.134+min(.03,(p.z+.266)*.36);
      cap=max(cap,min((ax-.021)+(p.y-.395)*.832,p.y-.389-.389*p.x));
      float pigment=mix(colorZone,cap,face);
      float dusk=smoothstep(-.009,.016,pigment+.027*haze+.011*cloud+.003*grizzle);
      if(tail)dusk=.51+.44*smoothstep(.169,.82,st.y);
      vec3 rose=vec3(.922,.696,.633);
      vec3 slate=vec3(.539,.456,.482);
      col=mix(rose,slate,dusk);
      col+=vec3(.058,.033,.028)*(haze+.44*cloud+grizzle*.16);
      col=mix(col,mix(vec3(.708,.371,.361),vec3(.963,.631,.513),tex.r),cartilage);
      if(!tail){
        float whisker=length((vec2(ax,p.y)-vec2(.018,.365))/vec2(.02,.014));
        float follicle=smoothstep(.824,.96,n2(floor(p.xy*212.+p.z*41.)));
        follicle*=smoothstep(.263,.287,-p.z)*(1.-smoothstep(.7,1.,whisker));
        col*=1.-follicle*.169;
        float archLine=1.-smoothstep(.031,.18,abs(orbit-1.453-.044*cloud));
        col*=1.-eyeGate*archLine*(.125+.143*grizzle);
        col+=vec3(.119,.061,.035)*cartilage*max(0.,.71-grizzle);
      }
      float fold=tail?.04:folds(p,face,leg,posture,grizzle+.55*cloud);
      float pores=(n3(p*1460.)-.5)*.159+grizzle*.029;
      float raised=fold*(.71+.17*cloud)*detail;
      n=microNormal(n,vPos,-.00176*raised+pores*.000486);
      col*=1.-.29*raised+pores*.447*detail;
      col*=1.-.081*eyeGate*(1.-smoothstep(1.23,2.26,orbit));
      mask=dusk;dark=milk=col;
      grainLight*=.11;
      skinSpec=1.;
    }else{
      float points=face*(1.-smoothstep(.028,.098,length(vec3(p.x,(p.y-.383)*1.43,(p.z+.286)*1.07))));
      points=max(points,smoothstep(.406,.456,p.y)*(1.-smoothstep(.178,.219,p.z)));
      float foot=(1.-smoothstep(.021,.135,p.y+cloud*.017));
      float coatMask=tail?.866+.127*st.y:max(points,foot);
      coatMask=clamp(coatMask+.16*cloud+.09*grizzle+.116*haze,0.,1.);
      float whorl=waves(p,detail);
      float ringlet=(tail?.619:(1.-face*.921)*(1.-leg*.712));
      #ifndef STRAND
      n=microNormal(n,vPos,.00136*whorl*ringlet*detail);
      #endif
      milk=vec3(.985,.855,.697);
      dark=vec3(.282,.167,.144);
      mask=coatMask;
      col=mix(milk,dark,coatMask);
      col*=1.+(.089*haze+.14*cloud+.086*grizzle+.232*(whorl-.674)*ringlet);
      col=mix(col,vec3(.831,.484,.425),cartilage*.872);
    }
  }
  if(coat==4){
    // A cool sheen across a very dark base, a tiny tuft on the chest.
    float tuft=tail?0.:edge(oval(q,vec3(.004,.255,-.207),vec3(.0045,.0061,.016)));
    vec3 velvet=vec3(.069,.065,.067)*(.675+.618*coatShade+.129*fiber);
    col=mix(velvet,vec3(.361,.346,.33),tuft*.74);
    mask=1.;
    dark=velvet;
  }
  if(coat==5){
    // Split mask, white blaze and a separate apricot spot on the muzzle.
    // The cat faces local -Z, so +X is the left side of a front portrait.
    vec3 cream=vec3(.974,.954,.913)*(.912+.123*coatShade);
    vec3 soot=vec3(.085,.074,.082)*(.767+.554*coatShade);
    float stripe=.54+.46*cos(q.y*258.+sin(21.*q.z+5.3)*.64+q.x*59.);
    vec3 apricot=mix(vec3(.635,.341,.153),vec3(.992,.714,.436),
       clamp(coatShade*.91+.237-.278*stripe+.189*clump,.0,1.));
    float hood=smoothstep(.315,.364,p.y)*smoothstep(.098,.183,-p.z);
    float blaze=abs(q.x-.004)-.020+(q.y-.393)*.41;
    float maskEdge=min(max(blaze,q.z+.231),q.y-.38+.044*q.x);
    float part=edge(q.x-.005-.426*(q.y-.433));
    float muzzleSpot=edge(oval(q,vec3(-.014,.363,-.285),vec3(.015,.009,.016)));
    float saddle=oval(q,vec3(.065,.299,.051),vec3(.085,.086,.09));
    float ginger=max(oval(q,vec3(-.062,.308,-.037),vec3(.086,.084,.064)),
                     oval(q,vec3(.012,.295,.157),vec3(.097,.086,.093)));
    float gingerMask=max(mix(edge(ginger),edge(maskEdge)*(1.-part),hood),muzzleSpot);
    float inkMask=mix(edge(saddle),edge(maskEdge)*part,hood);
    if(tail) {
      gingerMask=1.-smoothstep(.07,.51,st.y);
      inkMask=smoothstep(.35,.48,st.y)*(1.-smoothstep(.83,.958,st.y));
      apricot*=1.-.37*tip;
    }
    col=mix(mix(cream,apricot,gingerMask),soot,inkMask);
    mask=max(gingerMask,inkMask);
    dark=col;
    milk=cream;
  }
  float ear=face*smoothstep(.418,.447,p.y)*smoothstep(.027,.054,ax)*smoothstep(.192,.237,-p.z);
  ear*=smoothstep(.028,.18,tex.b-tex.g+.105)*smoothstep(.245,.57,tex.r);
  float nose=1.-smoothstep(.0079,.0102,length(vec2(ax*.75,(p.y-.3759)*1.26)));
  nose*=face*smoothstep(.284,.291,-p.z);
  float mouth=face*smoothstep(.266,.273,-p.z)*(1.-smoothstep(.36,.372,p.y))*
      (1.-smoothstep(.16,.45,coatShade))*(1.-smoothstep(.019,.027,ax));
  if(coat==4)col=mix(col,tex*vec3(.331,.216,.231),max(nose,ear*.59));
  else if(coat==2||coat==3)col=mix(col,tex*vec3(.863,.664,.593),max(nose,mouth));
  else col=mix(col,tex*vec3(1.,.849,.821),max(max(nose,mouth),ear));
  float wet=0.;
  if(nose>.018){
    vec2 uvN=vec2(ax/.0126,(p.y-.3762)/.0066);
    if(coat>=4)uvN*=vec2(1.165,1.065);
    float s=uvN.x,h=uvN.y;
    float d=max(h+.38*s*s-.86,max(-h-1.+.794*pow(s,1.54),s-.957));
    float skin=nose*(1.-smoothstep(-.06,.17,d));
    if(shell>0.&&skin>.5)discard;
    float pores=n2(p.xy*1640.)-.5;
    float line=abs(h+.58-.594*s-1.62*pow(max(s-.66,0.),2.));
    float nostril=1.-smoothstep(.043,.224,line);
    nostril*=smoothstep(.23,.51,s)*(1.-smoothstep(.79,.965,s));
    nostril=max(nostril,1.-smoothstep(.63,1.17,length((uvN-vec2(.683,-.124))/vec2(.162,.259))));
    float groove=(1.-smoothstep(.018,.085,s))*(1.-smoothstep(-.63,-.18,h));
    vec3 leather=coat==4?vec3(.057,.044,.047):coat==5?vec3(.844,.538,.515):coat==3?vec3(.164,.101,.112):vec3(.789,.415,.421);
    leather*=.82+.21*h+.148*pores-.21*s*s;
    leather=mix(leather,vec3(.066,.033,.038),max(nostril,groove*.69));
    col=mix(col,leather,skin);
    float shine=length((uvN-vec2(.374,.428))/vec2(.46,.161));
    wet=(1.-smoothstep(.036,1.,shine))*max(.0,.75+1.6*pores)*skin;
    wet+=.47*skin*nostril*(1.-smoothstep(.11,.443,abs(h-.073)))*s;
  }
  if(eyeGate>0.&&orbit<1.52){
    vec3 lidTint=coat==1?vec3(.874,.544,.25):coat==2?col*vec3(.864,.79,.788):coat==3?col*.89:mask>.53?dark:milk;
    col=mix(col,lidTint,1.-smoothstep(1.,1.31,orbit));
    if(tex.g>tex.r*1.13 && tex.g>tex.b) col=lidTint;
    float fold=(1.-smoothstep(.00034,.00468,abs(seam-.00071)))*smoothstep(.51,.991,lids);
    col*=1.-fold*(.28+.151*clump);
    col=mix(col,vec3(.044,.029,.023),lash*(1.-fold*(.087+.131*fiber)));
  }

  // Subtle clefts between the toes. Keep the same pad positions on the
  // undersides so they line up when the cat extends a paw or goes airborne.
  if(!tail&&p.y<.043){
    float front=(p.z<0.?-.158:.164)-p.z;
    float x=ax-.0527+.051*(p.y-.017)+.085*(front-.023);
    float a=x/(.0122+.084*front);
    float split=abs(a-clamp(floor(a+.5),-1.,1.));
    float fade=smoothstep(.008,.024,front)*(1.-smoothstep(.021,.036,p.y));
    float hollow=(1.-smoothstep(.013,.201,split+.064*fiber))*fade;
    col*=1.-.247*hollow;
    col*=.76+.24*smoothstep(.001,.013,p.y);
    n=normalize(n+vec3(side*.233*fade*sin(a*6.283),0.,0.));
  }
  if (!tail && p.y<.012){
    vec2 pad=vec2(abs(p.x)-.0523,p.z<0.?p.z+.163:p.z-.156);
    float sole=length((pad-vec2(0.,.009))/vec2(.014,.01));
    for(int i=0; i<4;i++){
      float x=(float(i)-1.5)*.0119;
      sole=min(sole,length((pad-vec2(x,-.011+abs(x)*.39))/vec2(.0049,.0063)));
    }
    if(sole<1.){
      if(shell>0.)discard;
      col=mix(col,coat==4?vec3(.113,.089,.097):vec3(.563,.337,.31),1.-smoothstep(.76,1.,sole));
    }
  }
  col*=1.+detail*(grainLight*.163+shell*.056);
  col+=max(0.,grainLight)*.031*detail;
  float rim=pow(1.-sat(dot(v,n)),3.);
  vec3 nn=normalize(n+(grain-.5)*.074*detail);
  float roots=.929+.071*shell;
  float ao=(.76+.24*smoothstep(.0,.193,p.y))*roots;
  vec3 shade=lightSurface(col,nn,vPos,.017+nose*.36+skinSpec*.113,ao,.47+shell*.23-skinSpec*.29);
  if(coat==4 && mood<.99){
    // At grazing angles the guard hairs on a black coat reflect the
    // window even in shade. Let the central undercoat stay dark.
    vec3 sky=normalize(vec3(-.52,.82,-.54));
    float sheen=pow(sat(dot(nn,normalize(v+sky))),8.);
    float edge=pow(1.-sat(dot(nn,v)),1.76);
    shade+=vec3(.126,.148,.183)*(.77*sheen+edge*(.31+.96*sat(dot(n,sky))))*
      (1.-mood)*(.81+clamp(grainLight,-.42,.79)*detail);
  }
  if(coat==2){
    float gloss=pow(sat(dot(nn,normalize(v+normalize(vec3(-.687,.938,.315))))),23.);
    shade+=vec3(.161,.129,.104)*gloss*(.56+mood*.47);
    shade+=vec3(.133,.05,.023)*(.21+ear)*rim;
  }
  shade+=rim*vec3(.17,.15,.11)*shell*(.75+grainLight)+vec3(.28,.236,.211)*wet;
  if(!tail){
    float jaw=exp(-abs((p.y-.305)*36.))*smoothstep(.102,.193,-p.z);
    float bridge=1.-smoothstep(.165,.238,-p.z);
    shade*=1.-.377*jaw-.04*bridge;
    float brow=1.-smoothstep(.87,1.769,orbit);
    shade*=1.-brow*eyeGate*.28;
    float fuzz=pow(sat(.36+n.y*.44+n.z*.226),2.)*(.1+.15*grainLight);
    shade+=fuzz*vec3(.471,.567,.762)*mood*(coat==4?.39:1.);
    if(coat==4)shade+=vec3(.018,.021,.027)*rim*(1.+clump);
  }
  // The mouth follows the jaw skin weights. Shade the wet lip, tongue
  // and tips of the canines on that surface instead of projecting a plane.
  if(call>.006&&face>.85&&p.z<-.268&&ax<.021&&abs(p.y-.356)<.011){
    float x=p.x/.0174;
    float arch=max(.0,1.-x*x);
    float mid=.35781-.00387*pow(abs(x),.767)+.00021*x;
    float gap=call*pow(arch,.68);
    float top=mid+.00241*gap+.00009*arch;
    float base=mix(mid,.35395-.0061*arch+.00017*x,call);
    base-=.00123*(1.-smoothstep(0.,.728,abs(x)))*sin(3.14159*call);
    float edge=min(p.y-base,top-p.y);
    float amount=smoothstep(.0,.126,call)*smoothstep(.0,.193,arch);
    if(shell>0.&&edge>-.00058&&gap>.057)discard;
    float y=clamp((p.y-base)/max(.0001,top-base),.0,1.);
    float gloss=1.-smoothstep(.0,.00036,abs(edge+.00027));
    vec3 lip=vec3(.238,.117,.116)*(.67+gloss*.43);
    lip+=vec3(.081,.055,.037)*gloss*(1.-y);
    vec3 throat=vec3(.052,.013,.028)+vec3(.164,.044,.032)*(1.-y)*x*x;
    float tongue=length(vec2((x-.043)/.575,(p.y-base-.00057*gap)/(.0002+.00347*gap)));
    vec3 pink=mix(vec3(.338,.077,.104),vec3(.829,.392,.387),smoothstep(.032,.372,y));
    pink+=.131*smoothstep(.51,.85,tongue)*(1.-smoothstep(.85,1.,tongue));
    pink*=.796+.204*smoothstep(.01,.154,abs(x+.022));
    throat=mix(throat,pink,(1.-smoothstep(.839,1.12,tongue))*smoothstep(.0,.078,y)*smoothstep(.265,.686,call));
    float fang=abs(abs(x)-.681+.074*(1.-y))-(y-.568)*.211;
    throat=mix(throat,vec3(.719,.665,.571)*(.63+.37*(1.-smoothstep(.772,.993,y))),
      (1.-smoothstep(-.006,.044,fang))*smoothstep(.543,.825,y)*smoothstep(.394,.834,call));
    throat*=.58+.42*smoothstep(.0,.00072,edge);
    shade=mix(shade,lip,amount*(1.-smoothstep(.00004,.00113,abs(edge))));
    shade=mix(shade,throat,amount*smoothstep(-.00028,.00028,edge));
  }
  if(eye>.001){
    vec3 iris=eyeColor(xy,side,vPos,v);
    float crease=(1.-smoothstep(.00008,.0019,abs(lid.y-bottom-.00063)))*(.3+.44*smoothstep(.128,.61,w));
    iris+=vec3(.299,.212,.159)*crease;
    iris*=.541+.459*smoothstep(-.0002,.00184,socket);
    shade=mix(shade,iris,eye);
  }
  #ifdef STRAND
    shade*=1.+shift*.387;
    shade+=vec3(.064,.056,.042)*max(.0,shift+.12);
    gl_FragColor=vec4(film(shade),fade);
  #else
    gl_FragColor=vec4(film(shade),.824);
  #endif
}`;

export const fineHair = (cat) => groom(cat, fragment, vary);
export function furMaterial(g, coat) {
  return g.material({
    vertex,
    fragment,
    type: 'ACTOR',
    tex: texture(coatTexture),
    uniforms: {
      coat: { value: coat },
      shellCount: { value: 5 },
      liftHair: { value: 0 },
      headBasis: { value: new T.Matrix3() },
      call: { value: 0 },
      pupil: { value: 0.55 },
      closed: { value: 0 },
      peek: { value: 0 },
      wind: { value: 0 },
      arch: { value: 0 },
      posture: { value: 0 },
      glance: { value: new T.Vector2() },
    },
  });
}
export function furMesh(parent, geo, mat, part = 0) {
  if (!geo.getAttribute('part')) {
    geo.setAttribute(
      'part',
      new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(part), 1)
    );
  }
  const o = new T.InstancedMesh(geo, mat, 12);
  // Dynamic bounds cover the feet, ears and the tip of an extended tail.
  // Only the solid base mesh contributes to the depth map.
  o.boundingSphere = new T.Sphere(new T.Vector3(0, 0.296, 0.073), 0.626);
  o.onBeforeRender = (_r, _s, _camera, _geometry, material) => {
    o.count = material === mat ? mat.uniforms.shellCount.value : 1;
  };
  o.count = 5;
  parent.add(o);
  return o;
}
