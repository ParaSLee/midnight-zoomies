import { Vector4, DoubleSide } from 'three';
import { upholstery } from './furnishings.js';
import { bed } from './level.js';
import { step, clamp } from './math.js';

// Only the bed samples this small pressure field. Local depressions follow
// the hips and shoulder, the head on the pillow, and each landing cat.
export function makeBedding(room) {
  const pressure = Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 1));
  const fabric = (pattern) =>
    room.g.material({
      type: 'CLOTH BEDDING ' + pattern,
      tex: upholstery(),
      vertexColors: true,
      side: DoubleSide,
      rep: [2.28, 2.11],
      gloss: 0.019,
      uniforms: { pressure: { value: pressure } },
    });
  room.quilt = fabric('QUILT');
  room.sheet = fabric('');
  room.compress = (game) => {
    const o = game.owner;
    for (let i = 0; i < 4; i++) {
      const c = game.cats[i],
        p = pressure[i];
      if (!c) {
        p.z = 0;
        continue;
      }
      const atop = !c.onOwner && Math.abs(c.y - bed.h) < 0.14 && c.ground;
      const impact = Math.sin(clamp(c.land / 0.214) * Math.PI);
      p.set(c.x, c.z, atop ? 0.013 + 0.018 * impact : 0, 14 + 9 * impact);
    }
    const joints = game.person.joints;
    const sitting = 1 - step(0.527, 0.759, o.stand);
    const sleeping = 1 - step(0.011, 0.203, o.sit);
    const set = (i, bone, height, k) => {
      const p = joints[bone];
      pressure[i].set(p.x, p.z, height, k);
    };
    set(4, 0, 0.031 * sitting, 9.1);
    set(5, 11, 0.012 * sleeping, 11);
    set(6, 24, 0.053 * sleeping, 19);
    set(7, 3, 0.014 * (1 - step(0.29, 0.435, o.stand)), 13);
  };
}

export const pressVertex = `
  vec2 slope=vec2(0.);
  float depth=0.;
  for(int j=0;j<8;j++){
    vec4 p=pressure[j];
    vec2 radius=world.xz-p.xy;
    float weight=p.z*exp(-p.w*dot(radius,radius));
    slope+=radius*2.*p.w*weight;
    depth+=weight;
  }
  world.y-=min(.055,depth);
  vNormalW.xz-=slope*vNormalW.y;
  vNormalW=normalize(vNormalW);
`;

export const quiltFragment = `
  float hem=abs(vUv.x-.147);
  float border=min(vUv.x,1.-vUv.x);
  float bias=max(fwidth(vUv.x),.00056);
  float stripes=1.-smoothstep(.002,.002+bias,min(abs(hem-.071),abs(hem-.078)));
  float band=1.-smoothstep(.055,.055+bias,hem);
  col=mix(col,col*.52+vec3(.471,.394,.291),.636*band+.936*stripes);
  col*=.842+.158*smoothstep(.003,.006,border);
  float cord=abs(border-.009);
  col+=.082*(1.-smoothstep(.0009,.0016+bias,cord));
`;
