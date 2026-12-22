import { mod, step, mix, sin, PI, clamp } from './math.js';

// The same stride advances the animation clock and determines stance travel in
// metres. During stance the paw's local velocity cancels the cat's forward speed.
export function strideLength(speed) {
  return (
    0.402 + 0.117 * step(0.55, 1.7, speed) + 0.49 * step(1.35, 3.22, speed) + 0.217 * step(3.18, 5.22, speed)
  );
}
// Predict the time for the forepaws to reach the current support plane.
// Near table edges that plane can change in a single step. Limit the change
// of pose while the ballistic trajectory itself stays exact.
export function flightPose(c, dt, gravity) {
  const h = Math.max(0, c.y - c.floor);
  c.untilLand = (c.vy + Math.sqrt(c.vy * c.vy + 2 * gravity * h)) / gravity;
  const reach = step(0.013, 0.167, c.untilLand);
  c.jump += clamp(reach - c.jump, -dt * 10.13, dt * 9.372);
}
export function stridePhase(c, distance, dt) {
  const stride = strideLength(c.travel);
  if (c.ground) return mod(c.phase + distance / stride, 1);
  const phase = c.phase + 0.789 * dt;
  if (c.vy >= 0 || !(c.untilLand < 0.289)) return mod(phase, 1);
  // Touch down on a forepaw, then transfer the weight to the hind feet.
  const advance = 0.014 - c.untilLand * clamp(c.travel / stride, 1.42, 2.876) - phase;
  return mod(phase + (advance - Math.round(advance)) * clamp(dt * (11.8 + 21 * c.jump)), 1);
}
function hermite(a, b, m, n, t) {
  const u = 1 - t;
  return (a * (1 + 2 * t) + m * t) * u * u + (b * (1 + 2 * u) - n * u) * t * t;
}

export function pawCycle(phase, speed, rear, side, gallop) {
  const trot = step(0.87, 1.53, speed);
  const shift = mix(
    (side > 0 ? 0.5 : 0) - (rear ? mix(0.245, 0.5, trot) : 0),
    side * 0.053 - (rear ? 0.496 : 0),
    gallop
  );
  const u = mod(phase + shift, 1);
  const length = strideLength(speed);
  const stance = mix(mix(0.55, 0.408, trot), 0.239, gallop);
  const reach = length * stance * 0.5;
  if (u <= stance) return { z: length * (u - stance * 0.5), y: 0, curl: 0, contact: true };
  const t = (u - stance) / (1 - stance);
  const v = (1 - stance) * length;
  const stretch = mix(0.012, rear ? 0.105 : 0.068, gallop);
  const forward = mix(0.009, rear ? 0.046 : 0.107, gallop);
  const peak = reach + stretch;
  const tip = -reach - forward;
  let z;
  if (t < 0.17) z = hermite(reach, peak, v * 0.17, 0, t / 0.17);
  else if (t > 0.83) z = hermite(tip, -reach, 0, v * 0.17, (t - 0.83) / 0.17);
  else z = hermite(peak, tip, 0, 0, (t - 0.17) / 0.66);
  // Recover with a folded carpus, then extend the toes before touchdown.
  const arc = sin(PI * t);
  const y =
    (rear ? 0.041 + 0.039 * gallop : 0.039 + 0.037 * gallop) *
      arc *
      (1 + 0.27 * sin(2 * PI * t)) *
      clamp(t * 14) +
    gallop *
      (rear ? 0.028 : 0.079) *
      Math.exp(-(((t - (rear ? 0.16 : 0.808)) / 0.143) ** 2)) *
      step(0, 0.13, t) *
      (1 - step(0.81, 1, t));
  const curl =
    arc * mix(-0.49, rear ? -1.34 : -1.32, gallop) * (1 - step(0.51, 0.82, t)) +
    sin(PI * clamp((t - 0.57) / 0.43)) * (rear ? 0.22 : 0.29);
  return { z, y, curl, contact: false };
}

// Normalised time from wind-up to recovery. Both the rendered paw and the
// simulation use this trajectory, so the prop moves as the toes make contact.
export const swipeDuration = 0.38;
export function swipeReach(t) {
  return step(0.056, 0.321, t) * (1 - step(0.421, 0.91, t));
}
export function pawTarget(
  out,
  leg,
  phase,
  speed,
  run,
  gallop,
  jump,
  rise,
  sleep,
  swipe,
  aim = null,
  action = null
) {
  const rear = leg >= 2,
    side = leg % 2 === 0 ? -1 : 1;
  const gait = pawCycle(phase, speed, rear, side, gallop);
  const outside = run * gallop * (1 - jump) * step(0.104, -0.073, rear ? gait.z : -gait.z);
  const lateral = rear ? 0.055 + 0.034 * outside : 0.051 - 0.014 * outside;
  let z = (rear ? 0.172 : -0.144) + gait.z * run;
  let y = 0.022 + gait.y * run;
  let curl = gait.curl * run;
  let x = side * (lateral + 0.008 * run + 0.013 * sleep);
  if (jump > 0) {
    // Push off with the hind legs, fold the wrists, reach at the apex,
    // then draw the hocks forward as the front pads aim for the landing.
    const extend = step(0.763, 0.018, rise);
    const fall = step(0.154, -0.98, rise + side * 0.067);
    const lead = side * 0.012;
    const airZ = rear ? 0.439 - 0.024 * extend - 0.186 * fall : -0.246 - 0.223 * extend + 0.143 * fall;
    const airY = rear ? 0.108 + 0.021 * extend - 0.024 * fall : 0.144 - 0.045 * extend - 0.074 * fall;
    const pitch = rear ? -0.584 - 0.483 * extend - 0.33 * fall : -1.151 + 1.067 * extend - 0.163 * fall;
    // A startled rebound is a short jump backwards. Fold the front paws
    // inward and land with the hind legs underneath the hips.
    const tuck = (action?.flinch || 0) * (1 - step(1.1, 2.1, speed));
    const foldZ = rear ? 0.194 - 0.071 * fall : -0.221 + 0.04 * extend;
    const foldY = rear ? 0.071 + 0.03 * extend : 0.163 - 0.081 * fall;
    z = mix(z, mix(airZ, foldZ, tuck) + lead, jump);
    y = mix(y, mix(airY, foldY, tuck) - lead * 0.41, jump);
    curl = mix(curl, mix(pitch, rear ? -0.7 : -1.1, tuck), jump);
    x = mix(x, side * ((rear ? 0.067 : 0.055) + 0.019 * tuck) + lead * fall * 0.26, jump);
  }
  z = mix(z, rear ? 0.052 : -0.247, sleep);
  y = mix(y, 0.022, sleep);
  if (action && !rear && jump < 0.22) {
    const stamp = action.stamp || 0;
    const lick = leg === 0 && !swipe ? action.groom || 0 : 0;
    if (stamp) {
      y += 0.111 * stamp;
      z -= 0.066 * stamp;
      x += 0.045 * side * stamp;
      curl -= 0.47 * stamp;
    }
    if (leg === 0 && action.offer) {
      // One paw remains high while the other stamps. Start the return
      // stroke from this position instead of snapping to the floor.
      x = mix(x, -0.096, action.offer);
      z = mix(z, -0.282, action.offer);
      y = mix(y, 0.271 + 0.009 * sin(11 * action.age), action.offer);
      curl = mix(curl, -0.39, action.offer);
    }
    if (lick) {
      x = mix(x, -0.027, lick);
      z = mix(z, -0.29, lick);
      y = mix(y, 0.225 + 0.009 * sin(27 * action.age), lick);
      curl = mix(curl, -0.83, lick);
    }
  }
  const swing = leg === (aim?.leg ?? 0);
  if (swing && swipe > 0 && aim) {
    const f = swipeReach(swipe);
    const raise = step(0, 0.211, swipe) * (1 - step(0.46, 0.897, swipe));
    const wind = sin(PI * step(0, 0.369, swipe));
    const follow = step(0.36, 0.526, swipe);
    x = mix(x, aim.x + aim.side * (0.059 * wind - 0.063 * follow), f);
    z = mix(z, aim.z + 0.051 * wind, f);
    y = mix(y, aim.y + 0.066 * wind - 0.052 * follow, raise);
    curl = mix(curl, -0.69 * wind + 0.23 * follow, raise);
  } else if (swing && swipe > 0) {
    const f = swipeReach(swipe);
    const lift = step(0, 0.219, swipe) * (1 - step(0.216, 0.457, swipe));
    const press = step(0, 0.157, swipe) * (1 - step(0.541, 0.887, swipe));
    const cross = step(0.237, 0.428, swipe);
    x = mix(x, -0.155 + 0.183 * cross, press);
    y = mix(y, 0.036 + 0.143 * lift, press);
    z = mix(z, -0.391 + 0.117 * cross, f);
    curl = mix(curl, -0.51 * lift - 0.106, press);
  }
  if (action) {
    const { stand = 0, reach = 0, tuck = 0, roll = 0, held = 0 } = action;
    if (stand) {
      const punch = leg === 0 ? action.left : action.right;
      if (rear) {
        x = mix(x, side * 0.085, stand);
        z = mix(z, 0.1, stand);
        y = mix(y, 0.022, stand);
      } else {
        x = mix(x, side * (0.104 - 0.085 * punch), stand);
        y = mix(y, 0.32 + 0.051 * punch, stand);
        z = mix(z, -0.169 - 0.186 * punch, stand);
        curl = mix(curl, -1.14 + 0.89 * punch, stand);
      }
    }
    if (!rear && reach) {
      // Spread both paws on approach and curve inwards around the shoulders.
      x = mix(x, side * (0.15 - 0.091 * reach), reach);
      y = mix(y, 0.262 - 0.138 * jump, reach);
      z = mix(z, -0.417, reach);
      curl = mix(curl, -0.38, reach);
    }
    if (tuck) z = mix(z, rear ? 0.085 : -0.253, tuck);
    if (held && !rear) {
      z = mix(z, -0.239, held);
      y = mix(y, 0.137, held);
    }
    if (roll) {
      const f = Math.abs(roll);
      const kick = leg === 2 ? action.kickL : action.kickR;
      x = mix(x, side * (rear ? 0.056 : 0.079), f);
      y = mix(y, rear ? 0.153 - 0.149 * kick : 0.031, f);
      z = mix(z, rear ? 0.063 - 0.067 * kick : -0.11, f);
      curl = mix(curl, rear ? -0.75 + 0.59 * kick : -1.14, f);
    }
  }
  out.contact =
    !(Math.abs(action?.roll) > 0.03 || (!rear && (action?.stand > 0.03 || action?.reach > 0.03))) &&
    gait.contact &&
    jump < 0.01 &&
    (!swipe || !swing) &&
    !(action?.stamp && !rear) &&
    !((action?.groom || action?.offer) && !leg);
  out.x = x;
  out.y = y;
  out.z = z;
  out.curl = curl;
  out.outside = outside;
  out.lift = gait.y;
  return out;
}
// Keep the neck extension in the rig and in body / paw contacts in sync.
// Bracing for a high five shifts weight back onto the hind legs.
export function backLength(fast, phase, jump, sleep, arch, flinch) {
  return (
    0.134 + 0.029 * fast * Math.cos(phase + 0.82) + 0.045 * jump * (1 - flinch) - 0.026 * sleep - 0.021 * arch
  );
}
export function headDepth(half, run, jump, sleep, flinch, arch, brace) {
  return (
    half + 0.088 + 0.054 * run + 0.024 * jump + 0.043 * sleep - 0.052 * flinch - 0.012 * arch - 0.042 * brace
  );
}
export function swayAt(walk, phase, lean, aim, slash, groom) {
  return 0.0065 * walk * sin(phase) - 0.027 * lean + (aim ? 0.026 * aim.side : 0.019) * slash - 0.019 * groom;
}
export function pawAt(c, leg, out = {}) {
  const speed = c.travel ?? c.speed;
  const run = Math.max(c.jump * 0.79, clamp(speed * 1.41) * (1 - c.nap));
  const { x, y, z } = pawTarget(
    out,
    leg,
    c.phase,
    speed,
    run,
    step(1.46, 2.38, speed),
    c.jump,
    clamp(c.vy * 0.25, -1, 1),
    c.nap,
    c.swipe ? 1 - c.swipe / swipeDuration : 0,
    c.aim,
    c.act
  );
  const sn = sin(c.angle),
    cs = Math.cos(c.angle);
  out.x = c.x + x * cs + z * sn;
  out.z = c.z + z * cs - x * sn;
  out.y = c.y + y;
  return out;
}
