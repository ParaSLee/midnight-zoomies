// Half-resolution pass. Reconstruct view rays in metres so both light shafts
// and varnished floors follow the room as the low chase camera moves.
export const atmosphere = `
uniform mat4 rayMatrix,projectWorld,sunMatrix;
uniform vec3 eye,sunDir,sunRGB;
uniform sampler2D sunDepth;
uniform float quality,mood;
uniform int skyStyle;

vec3 lightShafts(float k,vec3 ray,float distance,float jitter) {
  if(k<.61||mood>.6)return vec3(0.);
  vec3 sunEye=(sunMatrix*vec4(eye,1.)).xyz*.5+.5;
  float limit=min(12.8,distance);
  vec3 march=(sunMatrix*vec4(ray*limit,0.)).xyz*.5;
  float sunlit=0.;
  int n=k>.91?17:8;
  for(int i=0;i<17;i++){
    if(i>=n)break;
    vec3 p=sunEye+march*(float(i)+jitter)/float(n);
    float depth=texture2D(sunDepth,p.xy).r;
    sunlit+=step(p.z-.000076,depth);
  }
  float alignment=max(0.,dot(sunDir,ray));
  float scatter=.218+.671*alignment*alignment+1.831*pow(alignment,9.);
  float density=(skyStyle==0?.049:.087)*(sunlit/float(n));
  return normalize(sunRGB)*min(.916,scatter*limit*density);
}

// Reflect only marked polished surfaces. A depth crossing is accepted when a
// sample went from above the visible wall to just behind it. Fade near edges.
vec3 reflection(vec3 origin,vec3 viewRay,float jitter) {
  if(quality<.91||mood>.6||viewRay.y>-.029)return vec3(0.);
  float varnish=texture2D(sceneMap,tc).a;
  if(varnish>.69||varnish<.056)return vec3(0.);
  vec3 ray=viewRay*vec3(1.,-1.,1.);
  vec4 a=projectWorld*vec4(origin+vec3(0.,.021,0.),1.);
  vec4 v=projectWorld*vec4(ray,0.);
  float confidence=0.;
  vec2 at=tc;
  for(int i=0;i<12;i++){
    float t=(.53+float(i)+jitter)*.084;
    float stride=.107+10.1*t*t;
    vec4 clip=a+v*stride;
    vec2 uv=clip.xy*(.5/clip.w)+.5;
    if(clip.w<=0.||min(uv.x,uv.y)<.004||max(uv.x,uv.y)>.996)break;
    float behind=clip.w-depthAt(uv);
    if(behind>0.){
      confidence=1.-smoothstep(.073,.281+1.79*t,behind);
      at=uv;
      break;
    }
  }
  if(confidence<=.001)return vec3(0.);
  vec2 edge=abs(at-.5)*2.;
  confidence*=1.-smoothstep(.68,.995,max(edge.x,edge.y));
  vec2 taps=vec2(2.,4.)*invSize;
  vec3 c=(texture2D(sceneMap,at).rgb+texture2D(sceneMap,at+taps).rgb+texture2D(sceneMap,at-taps).rgb)/3.;
  float angle=pow(1.+viewRay.y,2.);
  float gloss=(1.-varnish)*(.2+1.08*angle);
  return max(c-vec3(.204),vec3(0.))*confidence*gloss;
}
vec3 airLight(float z){
  if(quality<.61||mood>.6)return vec3(0.);
  vec3 ray=(rayMatrix*vec4(tc*2.-1.,1.,1.)).xyz;
  vec3 dir=normalize(ray);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  return lightShafts(quality,dir,z*length(ray),jitter)+reflection(eye+ray*z,dir,jitter);
}
`;
