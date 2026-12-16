import { Matrix3, Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { clamp, step, sin, cos, mod, PI } from './math.js';

const eyePoint = new Vector3(),
  inverse = new Matrix4();

export const faceUniforms = () => ({
  features: { value: new Vector4() },
  gaze: { value: new Vector2() },
  skull: { value: new Matrix3() },
});

// The eyelids, brows and jaw are small deformations in the head's bind
// space. The eye target is evaluated in that space too, so the eyes lead
// a turn without staring through the side of the socket.
export function expression(u, actor, head, cat, t) {
  const { x, z, yaw, recoil, sit, checking, mode, time } = actor;
  u.skull.value.setFromMatrix4(head);
  const alert = sin(PI * clamp(actor.surprise));
  const stirring = mode === 'rise';
  const beat = mod(t + 0.741, 4.26);
  const blink = Math.max(
    step(0.101, 0.011, Math.abs(beat - 1.47)),
    step(0.123, 0.009, Math.abs(beat - 3.98)),
    stirring ? step(0.092, 0.015, Math.abs(time - 0.869)) : 0
  );
  const waking = stirring ? step(0.131, 0.376, time) : step(0.073, 0.627, sit);
  const open = waking * (1 - blink) * (1 - 0.849 * recoil);
  const doubt = checking + recoil * 0.59;
  const scold =
    mode === 'home' && !actor.fooled ? step(0.184, 0.537, time) * (1 - step(0.526, 1.306, time)) : 0;
  const jaw = clamp(0.74 * alert + 0.47 * scold + 0.345 * checking) * (0.61 + 0.39 * sin(19.7 * t));
  u.features.value.set(open, alert - 0.41 * doubt, jaw, doubt);
  const target = u.gaze.value.set(0, 0);
  if (!cat || open < 0.03) return;
  const vx = cat.x - x,
    vz = cat.z - z;
  const eyeY = cat.y + 0.286 - 0.182 * cat.nap;
  inverse.copy(head).invert();
  eyePoint.set(cos(yaw) * vx - sin(yaw) * vz, eyeY, sin(yaw) * vx + cos(yaw) * vz).applyMatrix4(inverse);
  const a = eyePoint.x,
    b = eyePoint.y - 1.64,
    d = eyePoint.z - 0.086;
  const range = Math.max(0.211, Math.hypot(a, b, d));
  const attention = step(5.84, 3.9, range) * step(-0.15, 0.36, d / range);
  target.x = clamp(a / range, -0.39, 0.39) * 0.0114 * attention;
  target.y = clamp(b / range, -0.41, 0.34) * 0.0114 * attention;
}

export const muscle = `
  if(rest.y>1.492&&rest.z>.021){
    float ax=abs(rest.x);
    float side=sign(rest.x);
    float brow=(1.-smoothstep(.008,.025,abs(rest.y-1.661)))*(1.-smoothstep(.018,.046,abs(ax-.033)));
    float jaw=(1.-smoothstep(1.543,1.569,rest.y))*smoothstep(.022,.089,rest.z);
    float cheek=smoothstep(1.554,1.593,rest.y)*(1.-smoothstep(1.597,1.63,rest.y));
    vec3 delta=vec3(0.);
    delta.y=brow*(.0063*features.y+.0018*features.w*side)-jaw*.0096*features.z+.0014*features.w*cheek;
    delta.z=-jaw*.0038*features.z;
    world.xyz+=mat3(mdl)*skull*delta;
  }
`;

export const complexion = `
    float glint=0.;
    if(p.y>1.484&&p.z>.024){
      float pores=n2(vec2(p.x+.23*p.z,p.y)*836.)-.5;
      float skin=smoothstep(.042,.175,col.r-col.b)*smoothstep(.236,.463,col.r);
      col*=.994+.076*pores;
      col+=vec3(.033,.003,.001)*skin;
      n=normalize(n+vec3(pores,.0,-pores)*.063*skin);
      g=.043+.118*skin;
      float side=sign(p.x);
      vec2 eye=p.xy-vec2(side*.0344-.00085,1.6401);
      float x=eye.x*side/.0173;
      eye.y+=.00073*x*x-.00092*x;
      float socket=length(eye/vec2(.0227,.0113));
      if(socket<1.24&&p.z>.053){
        float arch=pow(max(1.-x*x,.0),.718);
        float open=features.x*(1.-.194*features.w);
        float top=arch*mix(-.0032,.00461+.00104*features.y,open);
        float bottom=arch*mix(-.00371,-.00411,open);
        float shape=min(.0173-abs(eye.x),min(top-eye.y,eye.y-bottom));
        vec3 lid=vec3(.633,.394,.302)*(.77+.27*smoothstep(-.006,.011,eye.y)+.126*pores);
        lid*=1.-.24*(1.-smoothstep(.0,.0022,abs(eye.y-top-.0038)))*open;
        float lash=(1.-smoothstep(.00006,.00172,abs(eye.y-top)))*smoothstep(.0,.59,arch);
        lid=mix(lid,vec3(.144,.066,.047),.782*lash);
        col=mix(col,lid,1.-smoothstep(.716,1.078,socket));
        float wet=smoothstep(-.00064,.00046,shape)*smoothstep(.05,.36,open);
        vec2 c=(eye-gaze)/.00587;
        float rr=length(c);
        vec3 sclera=vec3(.726,.667,.633)*(.692+.211*arch);
        vec3 iris=mix(vec3(.269,.159,.079),vec3(.114,.065,.037),smoothstep(.651,.967,rr));
        iris*=1.+(n2(vec2(atan(c.y,c.x)*39.,rr*4.))-.5)*.38;
        iris=mix(vec3(.029,.019,.014),iris,smoothstep(.417,.607,rr));
        vec3 eyeball=mix(iris,sclera,smoothstep(.881,1.073,rr));
        eyeball*=.683+.292*smoothstep(.0001,.00541,top-eye.y);
        col=mix(col,eyeball,wet);
        glint=wet*(.658*(1.-smoothstep(.036,.194,length(c-vec2(-.37,.24))))+
                   .247*(1.-smoothstep(.03,.14,length(c-vec2(.164,.219)))));
      }
      float lip=1.-square((p.x+.0007)/.026);
      float edgeY=1.5577-.000823*lip+.000548*sin(218.*p.x)+.00049*side*lip;
      float slit=abs(p.y-edgeY);
      if(lip>.0&&slit<.008&&p.z>.075){
        float open=(.00013+.00552*features.z)*lip;
        float shade=(1.-smoothstep(.0,.00156,slit-open))*smoothstep(.0,.257,lip);
        col=mix(col,vec3(.147,.043,.032),shade*(.361+.639*smoothstep(.0,.17,features.z)));
      }
    }
`;
