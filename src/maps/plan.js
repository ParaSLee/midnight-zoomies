// Shared centimetre-scale floor plan for collision, navigation, rendering,
// contact shadows and map labels. Furniture is specified just once.
export function plan(options) {
  const {
    bounds: [xmin, xmax, zmin, zmax],
    bed,
    desk,
    table,
  } = options;
  const data = {
    ...options,
    bounds: { xmin, xmax, zmin, zmax },
    start: { x: 0, z: 5.15 },
    lineZ: 4.76,
    solids: [],
    walls: [],
    fixtures: [],
    hazards: [],
    breakables: [],
    pots: [],
    standLamps: [],
    vacuumRoutes: options.vacuums || [],
    remote: { x: table.x - 0.25, z: table.z + 0.245 },
  };
  const block = (name, x, z, w, d, h, extra = {}) => {
    const ob = { name, x, z, w, d, h, ...extra };
    data.solids.push(ob);
    return ob;
  };
  function wall(x1, z1, x2, z2, name = '墙', h = 3.04, base = 0) {
    const horiz = z1 === z2;
    const spec = {
      name,
      x: (x1 + x2) * 0.5,
      z: (z1 + z2) * 0.5,
      w: horiz ? Math.abs(x2 - x1) : 0.18,
      d: horiz ? 0.18 : Math.abs(z2 - z1),
      wall: true,
      base,
      h,
      horiz,
    };
    data.walls.push(spec);
    if (base < 1.5) data.solids.push(spec);
  }
  // Sorted spans can be openings, sill jumps, full glass or solid walls.
  function partition(axis, k, from, to, spans = []) {
    let cursor = from;
    const fill = (a, b, name, h, y) => {
      if (b - a < 0.01) return;
      if (axis === 'x') wall(k, a, k, b, name, h, y);
      else wall(a, k, b, k, name, h, y);
    };
    for (const [a, b, kind = 'door'] of spans) {
      fill(cursor, a);
      if (kind === 'door' || kind === 'sill') {
        if (kind === 'sill') fill(a, b, '内窗台', 0.487);
        fill(a, b, '过梁', 3.04, 2.52);
      } else fill(a, b, kind);
      cursor = b;
    }
    fill(cursor, to);
  }
  const { north = [], south = [], west = [], east = [] } = options;
  partition('z', zmin, xmin, xmax, north);
  partition('z', zmax, xmin, xmax, south);
  partition('x', xmin, zmin, zmax, west);
  partition('x', xmax, zmin, zmax, east);
  for (const row of options.partitions) partition(...row);
  for (const [name, p, key] of [
    [options.tableName || '茶几', table, 'table'],
    ['床', bed, 'bed'],
    ['书桌', desk, 'desk'],
  ]) {
    block(name, p.x, p.z, p.w, p.d, p.h, { key });
  }
  block('床头板', bed.x + bed.w * 0.5 + 0.055, bed.z, 0.141, bed.d + 0.042, 1.12);
  block('显示器', desk.x + 1.58, desk.z + 0.017, 0.108, 0.961, desk.h + 0.841);
  for (const [kind, name, x, z, width, depth, h, facing = 0, tint] of options.furniture) {
    const rot = facing * Math.PI * 0.5;
    const side = facing % 2 !== 0;
    const ob = block(name, x, z, side ? depth : width, side ? width : depth, h, { model: kind });
    data.fixtures.push({ ...ob, width, depth, rot, tint });
    const part = (name, xx, zz, w, d, height) => {
      block(
        name,
        x + Math.cos(rot) * xx + Math.sin(rot) * zz,
        z + Math.cos(rot) * zz - Math.sin(rot) * xx,
        side ? d : w,
        side ? w : d,
        height,
        { part: true }
      );
    };
    if (kind === 'chair' || kind === 'schoolChair' || kind === 'zaisu')
      part('椅背', 0, -depth * 0.437, width, 0.113, h + (kind === 'zaisu' ? 0.374 : 0.463));
    if (kind === 'tv') part('电视', 0, 0, 2.847, 0.134, h + 1.54);
    if (kind === 'fireplace') part('挂墙电视', 0, 0.539, 2.16, 0.112, 2.457);
    if (kind === 'lab')
      for (const s of [-1, 1]) part('显示器', width * s * 0.25, -0.193, 0.945, 0.091, h + 0.711);
    if (kind === 'sideboard') part('镜子', 0, -depth * 0.381, 1.311, 0.086, 2.373);
    if (kind === 'sofa' || kind === 'armchair') {
      const w = side ? 0.238 : width,
        d = side ? width : 0.238;
      const back = depth * 0.5 - 0.09;
      block(
        '靠背',
        x - Math.sin(rot) * back,
        z - Math.cos(rot) * back,
        w,
        d,
        h + (kind === 'armchair' ? 0.625 : 0.492)
      );
      for (const s of [-1, 1]) part('扶手', s * (width * 0.5 - 0.098), 0.061, 0.196, depth - 0.15, h + 0.276);
    }
  }
  for (const [kind, name, x, z, w, d, h] of options.obstacles)
    data.hazards.push(block(name, x, z, w, d, h, { kind }));
  data.pots = options.plants || [];
  data.standLamps = options.lamps || [];
  for (const [x, z, r] of data.pots) block('大型绿植', x, z, r * 1.45, r * 1.45, 1.31);
  for (const [x, z] of data.standLamps) block('落地灯', x, z, 0.337, 0.337, 1.63);
  data.breakables = options.props.map(([kind, x, z, y = 0], id) => ({ kind, x, z, y, id }));
  return data;
}
