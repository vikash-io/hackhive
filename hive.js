/* The hive wakes. Thousands of hexagonal plates swarm in, lock into a hauler, then rebuild as a giant guardian.
   Each body part is one shell tiled with hexagons. Every plate knows its place in both forms, and the GPU flies it between them. */
window.hive = (() => {
  const T = window.THREE;
  if (!T) return null;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = v => v * v * (3 - 2 * v);
  const ramp = (t, a, b) => smooth(clamp((t - a) / (b - a))), lerp = (a, b, t) => a + (b - a) * t;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- hexagon tiling of a sphere (12 cells are pentagons, as on a football) ---------- */
  const tilings = new Map();
  function tiling(f) {
    if (tilings.has(f)) return tilings.get(f);
    const p = new T.IcosahedronGeometry(1, f - 1).attributes.position, map = new Map(), v = new T.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map(k => new T.Vector3().fromBufferAttribute(p, i + k).normalize());
      const mid = tri[0].clone().add(tri[1]).add(tri[2]).normalize();
      for (const q of tri) { const k = [q.x, q.y, q.z].map(n => Math.round(n * 2e3)).join(); if (!map.has(k)) map.set(k, {c: q, ring: []}); map.get(k).ring.push(mid); }
    }
    const cells = [...map.values()];
    for (const c of cells) {
      const u = v.set(0, 1, 0).cross(c.c).lengthSq() < .01 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0).cross(c.c).normalize(), w = c.c.clone().cross(u);
      c.ring.sort((a, b) => Math.atan2(a.dot(w), a.dot(u)) - Math.atan2(b.dot(w), b.dot(u)));
    }
    tilings.set(f, cells); return cells;
  }
  // a shell is a rounded solid bounded by planes [nx, ny, nz, distance]
  function shell({at, planes, turn = [0, 0, 0], round = 30, carve}, side) {
    const ps = planes.map(([x, y, z, d]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, d]; });
    const q = new T.Quaternion().setFromEuler(new T.Euler(turn[0], turn[1], turn[2]));
    return dir => {
      let s = 0; for (const [x, y, z, d] of ps) { const k = (x * dir.x + y * dir.y + z * dir.z) / d; if (k > 0) s += k ** round; }
      let r = s ** (-1 / round); if (carve) r *= carve(dir);
      const p = dir.clone().multiplyScalar(r).applyQuaternion(q); p.x += at[0]; p.y += at[1]; p.z += at[2]; p.x *= side; return p;
    };
  }
  const box = (x, y, z, c = .84) => [[1, 0, 0, x], [-1, 0, 0, x], [0, 1, 0, y], [0, -1, 0, y], [0, 0, 1, z], [0, 0, -1, z], // chamfered block
    [1 / x, 1 / y, 0, 2 * c / Math.hypot(1 / x, 1 / y)], [-1 / x, 1 / y, 0, 2 * c / Math.hypot(1 / x, 1 / y)], [0, 1 / y, 1 / z, 2 * c / Math.hypot(1 / y, 1 / z)], [1 / x, 0, 1 / z, 2 * c / Math.hypot(1 / x, 1 / z)], [-1 / x, 0, 1 / z, 2 * c / Math.hypot(1 / x, 1 / z)]];
  const drum = (w, r, n = 20) => [[1, 0, 0, w], [-1, 0, 0, w], ...Array.from({length: n}, (_, i) => [0, Math.cos(i / n * 6.2832), Math.sin(i / n * 6.2832), r])];

  /* ---------- the two bodies. v = hauler, g = guardian ---------- */
  const IRON = [.05, .056, .066], COAL = [.018, .02, .025], BONE = [.78, .77, .73], GOLD = [1, .5, .02], STEEL = [.34, .36, .39], DUSK = [.085, .09, .105], EYE = [.42, .15, .006];
  const PARTS = [
    // head
    {f: 8, head: 1, color: d => Math.abs(d.x) < .13 && d.y > .1 ? GOLD : IRON, keep: d => !(d.z > .42 && d.y < .3 && Math.abs(d.x) < .74),
      g: {at: [0, .42, -.2], round: 48, planes: [[0, .25, 1, 1.12], [0, 1, .1, 1.2], [0, .75, .75, 1.2], [1, .12, 0, 1.0], [-1, .12, 0, 1.0], [.72, .7, .1, 1.08], [-.72, .7, .1, 1.08], [.7, .15, .75, 1.08], [-.7, .15, .75, 1.08], [0, .2, -1, 1.25], [0, -1, -.2, 1.05], [.8, -.6, .2, 1.05], [-.8, -.6, .2, 1.05]], carve: d => 1 + .09 * Math.exp(-((d.x / .12) ** 2)) * clamp(d.y * 2 + .4)},
      v: {at: [0, -1.95, -2.4], planes: [[1, 0, 0, 2], [-1, 0, 0, 2], [0, 1, 0, 1.15], [0, -1, 0, .8], [0, .75, .66, 1.45], [0, 0, 1, 2.3], [0, 0, -1, 2.4], [.8, .6, 0, 1.75], [-.8, .6, 0, 1.75]]}},
    {f: 7, head: 1, color: d => d.y < -.45 ? STEEL : DUSK, rough: .3, keep: d => d.z > -.25 && !(d.y > .12 && d.y < .62 && Math.abs(d.x) > .2 && d.z > .2), // mask
      g: {at: [0, -.32, .18], round: 44, planes: [[.48, .05, .87, .86], [-.48, .05, .87, .86], [0, 1, .3, .95], [1, 0, .2, .72], [-1, 0, .2, .72], [.55, -.62, .55, .8], [-.55, -.62, .55, .8], [0, -1, .25, .95], [0, 0, -1, .5]], carve: d => 1 - .07 * Math.exp(-(((d.y + .42) / .07) ** 2)) * (Math.abs(d.x) < .4 ? 1 : 0)},
      v: {at: [0, -3.15, 1.75], planes: box(1.35, .55, .75, .8)}},
    {f: 6, head: 1, pair: 1, tint: EYE, glow: 1, light: 1, keep: d => d.z > -.1, // compound eyes, which were the headlights
      g: {at: [.45, .06, .8], turn: [-.05, .42, .36], round: 17, planes: box(.43, .18, .22, .8)},
      v: {at: [1.72, -2.78, 1.95], turn: [0, .25, .06], round: 26, planes: box(.62, .16, .2, .86)}},
    {f: 5, head: 1, pair: 1, color: d => d.z > .75 ? STEEL : IRON, // cheek guards
      g: {at: [.86, -.5, .22], turn: [.12, .3, .16], round: 39, planes: [[1, .1, .1, .26], [-1, 0, 0, .24], [0, 1, 0, .62], [0, -1, .2, .72], [0, .2, 1, .56], [0, -.6, .8, .62], [0, 0, -1, .6], [.6, -.7, .2, .5]]},
      v: {at: [2.35, -1.6, -.6], planes: box(.42, .24, .18)}},
    {f: 4, head: 1, pair: 1, tint: BONE, rough: .34, metal: .08, // mandibles
      g: {at: [.4, -1.16, .62], turn: [.5, -.2, -.36], round: 30, planes: [[1, 0, 0, .13], [-1, 0, 0, .13], [0, 1, 0, .38], [0, -1, 0, .5], [0, 0, 1, .2], [0, 0, -1, .24], [0, -.7, -.7, .34]]},
      v: {at: [1.5, -3.75, 1.9], planes: box(.95, .13, .4)}},
    ...[0, 1, 2, 3].map(i => ({f: 3, head: 1, pair: 1, tint: i % 2 ? GOLD : COAL, glow: i === 3 ? .5 : 0, // antennae, which were the roof lamps
      g: {at: [.5 + i * .3 + i * i * .035, 1.62 + i * .33 - i * i * .035, -.1 - i * .2], turn: [-.45, 0, -.72 - i * .12], round: 30, planes: box(.085 - i * .012, .27, .13 - i * .022)},
      v: {at: [.32 + i * .42, -.72, -1.6], planes: box(.18, .1, .12)}})),
    // neck and body
    {f: 6, tint: COAL, rough: .5, g: {at: [0, -1.55, -.35], planes: drum(1, 1, 12).map(([x, y, z], i) => i < 2 ? [0, x, 0, .95] : [y, 0, z, .62])}, v: {at: [0, -2.05, .35], planes: box(.75, .35, .8)}},
    {f: 6, pair: 1, tint: IRON, g: {at: [1.3, -1.72, -.35], turn: [0, 0, -.42], round: 44, planes: box(1.0, .42, .85)}, v: {at: [1.0, -2.3, .5], turn: [.1, 0, 0], planes: box(.75, .3, 1.5)}},
    {f: 10, color: d => d.z > .2 && Math.abs(Math.abs(d.x) - .52) < .045 + Math.max(0, d.y) * .05 ? GOLD : d.y > .5 ? STEEL : IRON, keep: d => !(d.z > .8 && Math.hypot(d.x, d.y - .1) < .23), // chest
      g: {at: [0, -3.5, -.1], round: 52, planes: [[0, .08, 1, 1.5], [.62, .05, .78, 1.62], [-.62, .05, .78, 1.62], [1, 0, 0, 2.15], [-1, 0, 0, 2.15], [0, 1, 0, 1.45], [0, .72, .7, 1.45], [.6, .8, 0, 1.75], [-.6, .8, 0, 1.75], [0, -1, 0, 1.7], [0, -.6, .8, 1.6], [0, 0, -1, 1.3]]},
      v: {at: [0, -3, -1.7], round: 44, planes: [[1, 0, 0, 2.35], [-1, 0, 0, 2.35], [0, 1, 0, .78], [0, -1, 0, .85], [0, 0, 1, 3.5], [0, 0, -1, 3.6], [0, .85, .5, 1.75], [.5, 0, .86, 3.5], [-.5, 0, .86, 3.5]]}},
    {f: 8, pair: 1, color: d => d.y > .62 ? GOLD : IRON, // pauldrons
      g: {at: [3.05, -2.15, -.15], turn: [0, 0, -.2], round: 39, planes: [[1, .1, 0, 1.2], [-1, 0, 0, 1.05], [0, 1, 0, .98], [0, -1, 0, 1.15], [0, 0, 1, 1.25], [0, 0, -1, 1.2], [.7, .7, 0, 1.18], [0, .7, .7, 1.2], [.7, 0, .7, 1.3], [.5, .6, .6, 1.2], [0, -.6, .8, 1.3]]},
      v: {at: [2.35, -3.0, .75], round: 35, planes: box(.62, .78, 1.35, .8)}},
    {f: 7, pair: 1, tint: BONE, rough: .34, metal: .08, keep: d => d.y > .12, // ceramic shoulder caps
      g: {at: [3.2, -2.0, -.12], turn: [0, 0, -.32], round: 39, planes: box(1.35, 1.12, 1.3, .8)}, v: {at: [2.42, -2.8, .75], round: 26, planes: box(.72, .78, 1.5, .78)}},
    {f: 6, pair: 1, color: d => Math.abs(d.y) < .12 ? GOLD : COAL, g: {at: [3.45, -4.1, -.1], turn: [0, 0, .08], planes: box(.72, 1.15, .78)}, v: {at: [2.35, -2.95, -4], planes: box(.66, .8, 1.4, .8)}},
    {f: 8, pair: 1, wheel: 1, color: d => Math.abs(d.x) > .55 ? STEEL : COAL, rough: .62, // wheels become the back turbines
      g: {at: [1.95, -.95, -1.75], turn: [.2, -1.15, 0], planes: drum(.3, .95)}, v: {at: [2.5, -3.72, .75], planes: drum(.34, .92)}},
    {f: 7, pair: 1, wheel: 1, color: d => Math.abs(d.x) > .55 ? STEEL : COAL, rough: .62,
      g: {at: [2.95, -.6, -2.3], turn: [.2, -1.05, 0], planes: drum(.24, .62)}, v: {at: [2.5, -3.72, -4], planes: drum(.34, .92)}}
  ];

  function assemble(density) {
    const B = {p: [], a: [], cg: [], cv: [], n: [], r: [], c: [], m: []}, idx = []; let count = 0, cells = 0;
    const I = {p: [], a: []}, iidx = []; let ic = 0;
    for (const part of PARTS) for (const side of part.pair ? [1, -1] : [1]) {
      const f = Math.max(3, Math.round(part.f * density)), G = shell(part.g, side), V = shell(part.v, side);
      const gap = part.glow ? .008 : .013, bevel = part.glow ? .012 : .024, deep = part.glow ? .03 : .08;
      for (const cell of tiling(f)) {
        if (part.keep && !part.keep(cell.c)) continue;
        const vent = !part.glow && rnd() < .018; if (vent) continue;
        const R = [rnd(), rnd(), rnd(), rnd()], lift = (rnd() ** 4) * .03;
        const tone = (part.color ? part.color(cell.c) : part.tint), shade = .86 + rnd() * .28;
        const forms = [G, V].map(S => {
          const c = S(cell.c), ring = cell.ring.map(d => S(d)), n = new T.Vector3();
          for (let i = 0; i < ring.length; i++) n.add(ring[i].clone().sub(c).cross(ring[(i + 1) % ring.length].clone().sub(c)));
          n.normalize().multiplyScalar(side); return {c, ring, n};
        });
        const at = (F, i, inset, up) => { const d = F.ring[i].clone().sub(F.c), l = d.length(); return d.multiplyScalar(Math.max(.15, 1 - inset / l)).add(F.c).addScaledVector(F.n, up); };
        const N = cell.ring.length, base = count;
        for (const [inset, up, low] of [[gap + bevel, lift, 0], [gap, lift - bevel * .8, 0], [gap, lift - deep, 1]]) for (let i = 0; i < N; i++) {
          const g = at(forms[0], i, inset, up), v = at(forms[1], i, inset, up);
          B.p.push(g.x, g.y, g.z); B.a.push(v.x, v.y, v.z); B.cg.push(...forms[0].c.toArray(), part.head ? 1 : 0); B.cv.push(...forms[1].c.toArray(), part.wheel ? 1 : 0);
          B.n.push(...forms[0].n.toArray(), low); B.r.push(...R); B.c.push(tone[0] * shade, tone[1] * shade, tone[2] * shade); B.m.push(part.rough ?? .3, part.metal ?? .86, part.glow || 0, part.light ? 1 : 0);
          count++;
        }
        for (let i = 1; i < N - 1; i++) idx.push(base, base + i, base + i + 1);
        for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const a = base + k * N + i, b = base + k * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
        cells++;
      }
      // dark lining behind the plates, so the seams read as depth
      const ico = new T.IcosahedronGeometry(1, 11), ip = ico.attributes.position, d = new T.Vector3();
      for (let i = 0; i < ip.count; i += 3) {
        d.set(0, 0, 0); for (let k = 0; k < 3; k++) d.add(new T.Vector3().fromBufferAttribute(ip, i + k));
        if (part.keep && !part.keep(d.normalize())) continue;
        for (let k = 0; k < 3; k++) { d.fromBufferAttribute(ip, i + k).normalize(); const g = G(d).sub(new T.Vector3(part.g.at[0] * side, part.g.at[1], part.g.at[2])).multiplyScalar(.93), w = V(d).sub(new T.Vector3(part.v.at[0] * side, part.v.at[1], part.v.at[2])).multiplyScalar(.93);
          I.p.push(g.x + part.g.at[0] * side, g.y + part.g.at[1], g.z + part.g.at[2], part.head ? 1 : 0); I.a.push(w.x + part.v.at[0] * side, w.y + part.v.at[1], w.z + part.v.at[2]); iidx.push(ic++); }
      }
    }
    const geo = new T.BufferGeometry(), set = (g, n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s));
    set(geo, 'position', B.p, 3); set(geo, 'aV', B.a, 3); set(geo, 'aCG', B.cg, 4); set(geo, 'aCV', B.cv, 4); set(geo, 'aN', B.n, 4); set(geo, 'aR', B.r, 4); set(geo, 'aC', B.c, 3); set(geo, 'aM', B.m, 4); geo.setIndex(idx);
    const inner = new T.BufferGeometry(); set(inner, 'position', I.p.filter((_, i) => i % 4 < 3), 3); set(inner, 'aH', I.p.filter((_, i) => i % 4 === 3), 1); set(inner, 'aV', I.a, 3);
    return {geo, inner, cells};
  }

  /* ---------- shaders ---------- */
  const HEAD = `uniform vec2 uLook; vec3 nod(vec3 p,float h){ vec3 o=vec3(0.,-1.35,-.35); p-=o; float y=uLook.x*h,x=uLook.y*h; p.xz=mat2(cos(y),-sin(y),sin(y),cos(y))*p.xz; p.yz=mat2(cos(x),sin(x),-sin(x),cos(x))*p.yz; return p+o; }`;
  const FLY = `
    attribute vec3 aV; attribute vec4 aCG,aCV,aN,aR,aM; attribute vec3 aC;
    uniform float uT,uForm,uMorph,uOut,uDrive,uSpin; uniform vec3 uHit; uniform float uAwake;
    varying vec3 vTone; varying vec4 vMat; varying float vLow,vHeat,vHot;
    ${HEAD}
    mat3 tumble(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.-c; return mat3(a.x*a.x*k+c,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.y*a.z*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c); }
    vec3 fly(){
      vec3 axis=normalize(aR.xyz-.5+.001);
      // hauler: spinning wheels and a rolling approach
      vec3 pv=aV,cv=aCV.xyz;
      if(aCV.w>.5){ vec3 hub=vec3(cv.x,-3.72,cv.z>-1.5?.75:-4.); float c=cos(uSpin),s=sin(uSpin); mat2 r=mat2(c,s,-s,c); pv.yz=r*(pv.yz-hub.yz)+hub.yz; cv.yz=r*(cv.yz-hub.yz)+hub.yz; }
      pv.z+=uDrive; cv.z+=uDrive;
      // morph: a wave climbs from the wheels to the head
      float order=clamp((aCG.y+5.2)/7.6,0.,1.)*.62+aR.w*.2+.18*(1.-clamp(length(aCG.xz)/4.,0.,1.));
      float m=clamp((uMorph*1.75-order*.95)/.8,0.,1.); m=m*m*m*(m*(m*6.-15.)+10.); float a=sin(m*3.14159);
      vec3 cg=nod(aCG.xyz,aCG.w), pg=nod(position,aCG.w), n=normalize(nod(aCG.xyz+aN.xyz,aCG.w)-cg);
      vec3 c=mix(cv,cg,m), l=mix(pv-cv,pg-cg,m);
      vec3 away=normalize(vec3(c.x*.8+(aR.x-.5)*2.,(aR.y-.2)*1.6,(aR.z-.1)*2.4));
      float sw=a*(1.2+aR.w*2.2);
      c+=away*sw; c.xz=mat2(cos(a*.9),sin(a*.9),-sin(a*.9),cos(a*.9))*c.xz;
      l=tumble(axis,a*(3.+aR.x*7.))*l*(1.-.35*a);
      // swarm: plates pour down a spinning tunnel
      float fo=clamp((uForm*1.7-aR.w*.6-.1*aR.x)/.9,0.,1.); float f=fo*fo*(3.-2.*fo); float g=1.-f;
      float ang=aR.x*6.2832+uT*(.25+aR.y*.35)+g*2.2, rad=2.6+aR.y*9.5;
      vec3 s=vec3(cos(ang)*rad,sin(ang)*rad*.62-1.6,-26.+mod(aR.z*38.+uT*3.2,38.));
      c=mix(s,c,f)+vec3(sin(g*3.14159+aR.x*6.)*1.6,0.,0.)*f*g*2.;
      l=tumble(axis,g*(uT*(1.+aR.y*2.)+aR.x*6.))*l*(1.+g*.7);
      // pointer: nearby plates lift off the body
      float near=exp(-dot(cg.xy-uHit.xy,cg.xy-uHit.xy)*2.6)*uHit.z*step(.0,n.z+.35);
      c+=n*near*(.16+.14*aR.w); l=tumble(axis,near*.55*(aR.x-.5))*l;
      c+=n*.012*sin(uT*1.6+aCG.y*2.)*uAwake;
      // exit: the body peels open around the camera
      float o=uOut*uOut; vec2 dir=normalize(c.xy-vec2(0.,-3.3)+vec2(.001)); c.xy+=dir*o*(5.+aR.w*9.); c.z+=o*(aR.z*8.-1.); l=tumble(axis,o*6.*aR.x)*l;
      vHeat=max(a*(.35+.65*aR.w),max(near*.9,g*.22*step(.8,aR.w)))+o*.5; vTone=aC; vMat=aM; vLow=aN.w; vHot=exp(-pow((abs(aCG.x)-.4)/.17,2.)-pow((aCG.y-.04-(abs(aCG.x)-.4)*.4)/.12,2.));
      return c+l;
    }`;

  return function hive(stage) {
    let renderer;
    try { renderer = new T.WebGLRenderer({antialias: false, powerPreference: 'high-performance'}); } catch (e) { return null; }
    if (!renderer.capabilities.isWebGL2) return null;
    const small = Math.min(innerWidth, innerHeight) < 600;
    renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.autoClear = true;
    stage.append(renderer.domElement);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, .1, 120);
    scene.background = new T.Color(0x040507); scene.fog = new T.Fog(0x040507, 16, 44);
    const U = {uT: {value: 0}, uForm: {value: 0}, uMorph: {value: 0}, uOut: {value: 0}, uDrive: {value: 0}, uSpin: {value: 0}, uAwake: {value: 0}, uHit: {value: new T.Vector3(0, 0, 0)}, uLook: {value: new T.Vector2()}, uLamp: {value: 0}, uSeam: {value: 0}, uFlux: {value: 0}, uWipe: {value: 0}, uPulse: {value: 9}};

    // reflections: a low amber sun behind, cold strip lights in front
    { const s = new T.Scene(), p = new T.PMREMGenerator(renderer), g = new T.BoxGeometry(1, 1, 1);
      const panel = (c, k, x, y, z, w, h, d) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(k)})); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
      s.background = new T.Color(0x05070a);
      panel(0xff9a2e, 9, 8, 2, -6, .3, 7, 6); panel(0xff9a2e, 6, -8, 1, -7, .3, 6, 5); panel(0xdfeaff, 8, -5, 6, 6, 1.1, 5, 1); panel(0xdfeaff, 5, 4.5, 7, 6, .7, 4, .7); panel(0xffffff, 7, 0, 9.5, 1, 9, .2, 1.6); panel(0x7fa4dc, 1.5, -9, 0, 3, .2, 8, 8); panel(0x3a2a18, 1, 0, -7, 2, 20, .2, 20);
      scene.environment = p.fromScene(s, .02).texture; p.dispose(); }
    const key = new T.DirectionalLight(0xe9f1ff, 2.4); key.position.set(-6, 9, 11); key.target.position.set(0, -2, 0); key.castShadow = true;
    key.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(key.shadow.camera, {left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 34}); key.shadow.bias = -.0006; key.shadow.normalBias = .02;
    const rimA = new T.DirectionalLight(0xff8a1f, 6.5), rimB = new T.DirectionalLight(0x86b4ff, 3.2), heart = new T.PointLight(0xff9d20, 0, 12, 1.6), gaze = new T.PointLight(0xffa83a, 0, 6, 1.8);
    rimA.position.set(8, 4, -8); rimB.position.set(-9, 5, -7); heart.position.set(0, -3.1, 2.6); gaze.position.set(0, -.1, 1.9);
    scene.add(key, key.target, rimA, rimB, heart, gaze);

    const {geo, inner, cells} = assemble(small ? .9 : 1);
    const inject = (m, frag) => { m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FLY).replace('#include <begin_vertex>', 'vec3 transformed=fly();');
      if (frag) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;varying vec4 vMat;varying float vLow,vHeat,vHot;uniform float uSeam,uLamp,uT,uAwake;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb=vTone*mix(1.,.25,vLow);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
        .replace('#include <emissivemap_fragment>', `vec3 amber=vec3(1.,.42,.05);
          totalEmissiveRadiance+=amber*smoothstep(.15,1.,vLow)*(uSeam*.9+vHeat*9.)+amber*vHeat*vHeat*.55;
          totalEmissiveRadiance+=vec3(1.,.56,.12)*vMat.z*(vMat.w>.5?uLamp*(2.6+.3*sin(uT*2.)):uAwake*(.1+1.5*pow(vHot,2.)));`);
    }; return m; };
    const armour = inject(new T.MeshPhysicalMaterial({flatShading: true, side: T.DoubleSide, clearcoat: .35, clearcoatRoughness: .25, envMapIntensity: 1.15}), true);
    const body = new T.Mesh(geo, armour); body.frustumCulled = false; body.castShadow = body.receiveShadow = true;
    body.customDepthMaterial = inject(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, side: T.DoubleSide}));
    const lining = new T.Mesh(inner, new T.ShaderMaterial({uniforms: U, side: T.DoubleSide,
      vertexShader: `attribute vec3 aV;attribute float aH;uniform float uMorph,uForm,uFlux,uDrive,uOut;varying vec3 vP;${HEAD}void main(){vec3 v=aV;v.z+=uDrive;vec3 g=nod(position,aH);float m=step(.55,uMorph);vec3 p=mix(v,g,m);vec3 c=m>.5?vec3(g.x*.1,g.y*.8-.4,-.4):vec3(0.,-3.,v.z);p=mix(c,p,(1.-uFlux)*step(.93,uForm))*(1.-step(.02,uOut));vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float uSeam,uT;varying vec3 vP;void main(){float w=.5+.5*sin(vP.y*3.-uT*2.2);gl_FragColor=vec4(vec3(1.,.34,.03)*(.012+uSeam*(.10+.34*w*w*w)),1.);}`}));
    lining.frustumCulled = false; scene.add(body, lining);

    /* hard parts: neck pistons, brow, and the core you fly into */
    const iron = new T.MeshStandardMaterial({color: 0x111419, roughness: .35, metalness: .95}), steel = new T.MeshStandardMaterial({color: 0x9aa4b0, roughness: .22, metalness: 1});
    const rig = new T.Group(), core = new T.Group(), rings = []; scene.add(rig); rig.add(core);
    const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0, to = rig) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    for (const s of [-1, 1]) for (const [x, z, r] of [[.5, .35, .1], [.78, .0, .13], [.3, .5, .06]]) {
      add(new T.CylinderGeometry(r, r, 1.5, 20), steel, s * x, -1.55, z, .12, 0, s * -.2); add(new T.CylinderGeometry(r * 1.6, r * 1.6, .7, 20), iron, s * x * 1.1, -2.0, z - .04, .12, 0, s * -.2);
      for (let i = 0; i < 5; i++) add(new T.TorusGeometry(r * 1.6, .018, 8, 24), steel, s * x * (1.04 + i * .025), -1.75 - i * .12, z, Math.PI / 2 + .12, s * -.2, 0);
    }
    /* solid armour: crisp forms that lock on over the plates at the end of the change */
    const coat = (c, rough, metal) => new T.MeshPhysicalMaterial({color: new T.Color(...c), roughness: rough, metalness: metal, clearcoat: .7, clearcoatRoughness: .18, envMapIntensity: 1.2});
    const bone = coat(BONE, .3, .05), dusk = coat([.04, .044, .052], .3, .85), brass = coat([1, .46, .02], .3, .55), slit = new T.MeshBasicMaterial({color: new T.Color(1, .45, .05)});
    const skull = new T.Group(); skull.position.set(0, -1.35, -.35); const face = new T.Group(); face.position.set(0, 1.35, .35); skull.add(face); rig.add(skull);
    const cut = (pts, depth, b = .03) => { const g = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), {depth, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3}); g.translate(0, 0, -depth / 2); return g; };
    const flip = pts => pts.map(([x, y]) => [-x, y]).reverse();
    const plateAt = (pts, depth, m, x, y, z, rx, ry, rz, to) => { for (const k of [1, -1]) add(cut(k > 0 ? pts : flip(pts), depth), m, k * x, y, z, rx, k * ry, k * rz, to); };
    const blade = (pts, depth, m, x, y, z, rz, to) => { for (const k of x ? [1, -1] : [1]) { const o = add(cut(pts, depth), m, k * x, y, z, 0, 0, 0, to); o.rotation.set(0, -Math.PI / 2, 0); o.geometry = o.geometry.clone().rotateY(-Math.PI / 2); o.rotation.set(0, 0, k * rz); } };
    // brow, two layers, sweeping up into the temples
    plateAt([[0, .0], [.5, .1], [1.0, .42], [1.12, .78], [.62, .42], [0, .26]], .3, dusk, 0, .13, 1.03, -.12, .26, .06, face);
    plateAt([[0, .02], [.46, .1], [.9, .36], [.5, .21], [0, .1]], .12, brass, 0, .07, 1.2, -.12, .26, .06, face);
    // crest
    blade([[.98, .5], [1.2, .86], [.86, 1.5], [.1, 2.02], [-.95, 1.85], [-.2, 1.6], [.55, 1.2]], .13, brass, 0, 0, 0, 0, face);
    blade([[.86, .72], [.98, .98], [.6, 1.42], [-.1, 1.78], [-.8, 1.62], [-.1, 1.4], [.45, 1.1]], .09, dusk, .17, 0, .02, -.05, face);
    // nose ridge, mouth grille and jaw
    add(cut([[-.1, .3], [.1, .3], [.17, -.42], [0, -.6], [-.17, -.42]], .2), dusk, 0, -.2, 1.08, -.1, 0, 0, face);
    for (let i = 0; i < 4; i++) { add(new T.BoxGeometry(.62 - i * .07, .035, .16), steel, 0, -.83 - i * .085, 1.0 - i * .045, .2, 0, 0, face); add(new T.BoxGeometry(.5 - i * .07, .02, .05), slit, 0, -.872 - i * .085, 1.0 - i * .045, .2, 0, 0, face); }
    plateAt([[.0, .0], [.42, .16], [.6, .62], [.42, .5], [.28, .2], [0, .12]], .22, bone, 0, -1.4, .84, .1, .3, 0, face);
    plateAt([[-.1, .62], [.2, .5], [.28, -.1], [.06, -.74], [-.16, -.5], [-.2, .1]], .1, dusk, 1.0, -.42, .56, 0, 1.0, .08, face);
    // collar, breastplates and shoulder blades
    plateAt([[.1, 0], [1.75, .62], [2.0, .3], [.62, -.62], [.1, -.5]], .22, dusk, .12, -2.42, 1.3, -.28, .2, 0, rig);
    plateAt([[.0, .5], [.62, .74], [.98, .1], [.84, -.9], [.42, -1.2], [.1, -.62], [.16, -.1]], .16, bone, .56, -3.5, 1.5, 0, .34, 0, rig);
    plateAt([[.0, .3], [.2, .42], [.5, -.1], [.36, -.9], [.18, -1.1], [.06, -.5]], .12, brass, 1.5, -3.45, 1.2, 0, .82, 0, rig);
    blade([[1.25, -.6], [1.5, .1], [.9, .8], [-.6, 1.0], [-1.2, .5], [-.4, .62], [.7, .4], [1.1, 0]], .16, dusk, 4.05, -2.1, -.1, -.3, rig);
    blade([[1.1, -.2], [1.2, .2], [.6, .66], [-.8, .74], [.5, .42]], .1, brass, 3.45, -1.32, -.1, -.3, rig);
    for (const k of [1, -1]) for (const [x, y, z, rr] of [[2.55, -2.55, 1.12, .2], [3.1, -2.95, 1.15, .13]]) { add(new T.CylinderGeometry(rr, rr, .2, 6), steel, k * x, y, z, Math.PI / 2, 0, 0); add(new T.CylinderGeometry(rr * .55, rr * .55, .24, 6), slit, k * x, y, z, Math.PI / 2, 0, 0); }
    const hexRing = (r, w, d) => { const s = new T.Shape(), h = new T.Path(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); h[i ? 'lineTo' : 'moveTo'](Math.sin(a) * (r - w), Math.cos(a) * (r - w)); } s.holes.push(h); return new T.ExtrudeGeometry(s, {depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2}); };
    const ember = new T.MeshBasicMaterial({color: new T.Color(1, .5, .06)}), sunlit = new T.MeshBasicMaterial({color: new T.Color(1, .62, .14)});
    core.position.set(0, -3.32, 1.08);
    for (const [r, w, d, m, z] of [[.5, .09, .16, steel, .2], [.4, .035, .05, ember, .26], [.345, .07, .14, iron, .12], [.26, .03, .05, ember, .2], [.215, .06, .12, steel, .04]]) rings.push(add(hexRing(r, w, d), m, 0, 0, z, 0, 0, 0, core));
    const sun = add(new T.CircleGeometry(.36, 6), sunlit, 0, 0, .02, 0, 0, 0, core); sun.rotation.z = Math.PI / 6; sun.castShadow = false;

    /* world: living honeycomb wall, floor, sparks and the giant title */
    const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.;a*=.5;}return s;}`;
    const wall = new T.Mesh(new T.PlaneGeometry(90, 50), new T.ShaderMaterial({uniforms: U, depthWrite: false, vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vP;uniform float uT,uAwake,uPulse,uFlux,uForm;${NOISE}
      vec4 hex(vec2 p){const vec2 s=vec2(1.,1.7320508);vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s);return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+.5);}
      void main(){vec4 h=hex(vP*.62);vec2 q=abs(h.xy);float e=.5-max(dot(q,vec2(.5,.8660254)),q.x);float id=h1(h.zw),r=length(vP-vec2(0.,1.));
        float edge=smoothstep(.045,.015,e),lit=pow(.5+.5*sin(uT*(.3+id)+id*40.),14.);float ring=exp(-pow((r-uPulse*16.)*.35,2.))*exp(-uPulse*.6);
        float fall=exp(-r*.085);vec3 a=vec3(1.,.36,.04);vec3 c=a*edge*(.035+.05*uAwake)*fall*1.6+a*lit*smoothstep(0.,.3,e)*.16*fall*(.3+uAwake)+a*ring*(edge*1.6+.22*id);
        float f=fbm(vP*.11+vec2(uT*.03,-uT*.05));c+=vec3(1.,.34,.06)*exp(-r*r*.016)*f*(.08+.26*uAwake+.5*uFlux)+vec3(.12,.2,.36)*f*f*.22*exp(-r*.05);c*=smoothstep(-6.5,3.,vP.y);gl_FragColor=vec4(c,1.);}`}));
    wall.position.set(0, 0, -17); wall.renderOrder = -2;
    const floor = new T.Mesh(new T.PlaneGeometry(120, 80), new T.MeshStandardMaterial({color: 0x0a0c10, roughness: .42, metalness: .7, envMapIntensity: .5})); floor.rotation.x = -Math.PI / 2; floor.position.y = -4.64; floor.receiveShadow = true;
    const n = small ? 260 : 600, sg = new T.BufferGeometry(), sr = new Float32Array(n * 4).map(() => rnd()); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); sg.setAttribute('aR', new T.BufferAttribute(sr, 4));
    const sparks = new T.Points(sg, new T.ShaderMaterial({uniforms: {...U, uPx: {value: 1}}, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute vec4 aR;uniform float uT,uFlux,uPx,uOut;varying float vA;void main(){float l=fract(uT*(.05+aR.w*.09)+aR.x);vec3 p=vec3((aR.y-.5)*17.+sin(uT*.6+aR.x*30.)*.6,-5.+l*9.,(aR.z-.5)*15.);p.xy+=normalize(p.xy+vec2(0.,2.))*uFlux*1.5;p.z+=uOut*8.;vA=sin(l*3.14159)*(.25+.75*step(.75,aR.w)+uFlux);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=uPx*(1.+aR.w*2.6)*(9./-v.z);}`,
      fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.5,.12)*vA*smoothstep(.5,.05,d)*2.2,1.);}'})); sparks.frustumCulled = false;
    const words = ['HACK', 'HIVE'].map(w => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const tx = new T.CanvasTexture(c); tx.anisotropy = 8; tx.colorSpace = T.SRGBColorSpace;
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({uniforms: {uMap: {value: tx}, uWipe: U.uWipe, uSide: {value: w === 'HACK' ? 1 : 0}, uOut: U.uOut}, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 vU;uniform sampler2D uMap;uniform float uWipe,uSide,uOut;void main(){float a=texture2D(uMap,vU).a;float x=mix(vU.x,1.-vU.x,uSide)+(vU.y-.5)*.22;float e=uWipe*1.5-.2-x;a*=smoothstep(0.,.02,e);vec3 c=mix(vec3(.96,.4,.004),vec3(5.,3.6,1.6),smoothstep(.22,0.,e)*step(uWipe,.999));gl_FragColor=vec4(c,a*clamp(1.-uOut*3.,0.,1.));}'}));
      m.renderOrder = -1; m.paint = () => { const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '300px ' + getComputedStyle(document.documentElement).getPropertyValue('--display'); const b = g.measureText(w), bw = b.actualBoundingBoxRight + b.actualBoundingBoxLeft, bh = b.actualBoundingBoxAscent + b.actualBoundingBoxDescent;
        g.setTransform(1016 / bw, 0, 0, 504 / bh, 4 + b.actualBoundingBoxLeft * 1016 / bw, 4 + b.actualBoundingBoxAscent * 504 / bh); g.fillText(w, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); tx.needsUpdate = true; }; m.paint(); scene.add(m); return m; });
    if (document.fonts) document.fonts.load('40px ' + getComputedStyle(document.documentElement).getPropertyValue('--display'), 'HACKHIVE').then(() => { words.forEach(m => m.paint()); if (still) draw(0); }, () => {});
    scene.add(wall, floor, sparks);

    /* ---------- bloom, grade and grain ---------- */
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new T.Scene(); qs.add(quad);
    const target = (w, h, s = 0) => new T.WebGLRenderTarget(w, h, {type: T.HalfFloatType, samples: s, depthBuffer: !!s});
    const pass = (f, u) => new T.ShaderMaterial({uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f});
    const down = pass('uniform sampler2D t;uniform vec2 p;uniform float k;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v-vec2(p.x,-p.y)).rgb;c/=8.;c=min(c,vec3(14.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*mix(1.,smoothstep(.85,2.2,l),k),1.);}', {t: {value: null}, p: {value: new T.Vector2()}, k: {value: 0}});
    const up = pass('uniform sampler2D t,b;uniform vec2 p;void main(){vec3 c=vec3(0.);c+=texture2D(t,v+vec2(p.x*2.,0.)).rgb+texture2D(t,v-vec2(p.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,p.y*2.)).rgb+texture2D(t,v-vec2(0.,p.y*2.)).rgb;c+=2.*(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v-vec2(p.x,-p.y)).rgb);gl_FragColor=vec4(c/12.*.85+texture2D(b,v).rgb,1.);}', {t: {value: null}, b: {value: null}, p: {value: new T.Vector2()}});
    const grade = pass(`uniform sampler2D t,b;uniform float g,flood,split,expo;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 d=(v-.5);vec2 o=d*dot(d,d)*split;vec3 c=vec3(texture2D(t,v+o).r,texture2D(t,v).g,texture2D(t,v-o).b);c+=texture2D(b,v).rgb*.1;c*=expo*(1.-dot(d,d)*.75);c=aces(c);c=pow(c,vec3(1./2.2));
      c+=(fract(sin(dot(gl_FragCoord.xy+g,vec2(12.9898,78.233)))*43758.5)-.5)*.035;gl_FragColor=vec4(mix(c,vec3(1.,.776,.078),flood),1.);}`, {t: {value: null}, b: {value: null}, g: {value: 0}, flood: {value: 0}, split: {value: .02}, expo: {value: 1}});
    let main, mips = [];
    const blit = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, flat); };

    /* ---------- staging ---------- */
    let w = 0, h = 0, tall = false, view = 12.6, raf = 0, clock = 0, last = 0, out = -1, still = false, woke = false, budget = small ? 9e5 : 1.9e6, slow = 0, onwake, shot = -1;
    const aim = {x: 0, y: 0, on: 0}, look = {x: 0, y: 0, on: 0}, cam = new T.Vector3(), eye = new T.Vector3(), ray = new T.Vector3();
    function size() {
      w = stage.clientWidth; h = stage.clientHeight; if (!w || !h) return;
      const a = w / h; tall = a < .8; camera.aspect = a;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(budget / (w * h)))); renderer.setSize(w, h, false);
      const W = renderer.domElement.width, H = renderer.domElement.height;
      if (main) { main.dispose(); mips.forEach(m => m.dispose()); }
      main = target(W, H, 4); mips = []; for (let i = 1; i < 7; i++) mips.push(target(Math.max(2, W >> i), Math.max(2, H >> i)));
      sparks.material.uniforms.uPx.value = H / 420;
      view = tall ? 18 : Math.max(13.7, 13.7 * 1.45 / a);
      // the title sits behind the shoulders: either side of the head, or stacked above it on a phone
      const z = -4.2, vh = 2 * Math.tan(16 * Math.PI / 180) * (view - z), vw = vh * a, cy = tall ? -.62 : -1.22;
      words.forEach((m, i) => { if (tall) { m.scale.set(vw * .9, vh * .15, 1); m.position.set(0, cy + vh * (i ? .252 : .414), z); } else { m.scale.set(vw * .372, vh * .46, 1); m.position.set((i ? 1 : -1) * vw * .285, cy + vh * .195, z); } });
    }
    const END = 6.4;
    function draw(dt) {
      // shot 0 is a close-up of the hauler, shot 1 the guardian's eyes; -1 is the full landing sequence
      const s = clock, t = shot < 0 ? clock : shot ? 8 + s : 2.4 + s * .26, k = 1 - Math.exp(-dt * 4.5);
      look.x += (aim.x - look.x) * k; look.y += (aim.y - look.y) * k; look.on += (aim.on - look.on) * k;
      const form = clamp((t - .25) / 2.15), morph = clamp((t - 3.05) / 2.15), flux = Math.sin(clamp((t - 3.05) / 2.0) * Math.PI), awake = shot > 0 ? ramp(s, .75, 1.15) : ramp(t, 5.0, 5.5), o = out < 0 ? 0 : clamp(out / 1.35), live = ramp(t, 5.4, 6.6) * (1 - o);
      U.uT.value = t; U.uForm.value = form; U.uMorph.value = morph; U.uFlux.value = clamp(flux * 1.8); U.uAwake.value = awake; U.uOut.value = ramp(o, .35, 1);
      const roll = t < 2.3 ? 0 : (t - 2.3); U.uDrive.value = -2.4 + 2.4 * ramp(t, 2.25, 3.1); U.uSpin.value = -U.uDrive.value / .92 * 1 + (1 - ramp(t, 2.2, 3.1)) * -t * 5;
      const flick = (shot > 0 ? s > .6 && s < 1.25 : t > 5 && t < 5.5) ? (Math.sin(t * 90) > -.2 ? 1 : .15) : 1;
      U.uLamp.value = Math.max(ramp(t, 2.1, 2.3) * (1 - ramp(t, 3.05, 3.5)), awake * flick) * (1 + .8 * Math.exp(-Math.max(0, t - 5.2) * 3) * awake);
      U.uSeam.value = .06 * form + .34 * awake; U.uWipe.value = ramp(t, 5.15, 6.1); U.uPulse.value = t < 5.1 ? 9 : (t - 5.1) * .9;
      U.uLook.value.set(look.x * .34 * live, look.y * .16 * live + .22 * (1 - ramp(t, 4.8, 5.6)));
      if (shot > 0) U.uLook.value.set(lerp(-.5, .1, ramp(s, .2, 2.4)), lerp(.16, 0, ramp(s, .5, 1.4)));
      words.forEach(m => m.visible = shot < 0);
      ray.set(look.x, -look.y, .5).unproject(camera).sub(camera.position); const reach = (1 - camera.position.z) / ray.z; U.uHit.value.set(camera.position.x + ray.x * reach, camera.position.y + ray.y * reach, live * look.on);
      skull.rotation.set(U.uLook.value.y, U.uLook.value.x, 0, 'YXZ'); slit.color.setRGB(1, .42, .04).multiplyScalar(.1 + 1.9 * awake); rig.visible = morph > .7; for (const c of rig.children) if (c !== core) { c.userData.p = c.userData.p || c.position.clone(); const b = ramp(o, .28, .85) * 4; c.position.copy(c.userData.p).sub(core.position).multiplyScalar(1 + b).add(core.position); c.position.z = c.userData.p.z + b * .9; c.visible = o < .8; } const grow = ramp(t, 4.55, 5.05); rig.scale.setScalar(lerp(.7, 1, grow)); rig.position.y = (1 - grow) * -.9;
      rings.forEach((r, i) => { r.rotation.z = (i % 2 ? -1 : 1) * (t * .16 * (1 + i * .3) + o * 5); r.position.z = [.2, .26, .12, .2, .04][i] + (i < 4 ? .03 * Math.sin(t * 1.4 + i) * awake : 0); r.scale.setScalar(1 + o * o * (3 - i * .3)); });
      sun.scale.setScalar(1 + ramp(o, .2, .95) * 11); sunlit.color.setRGB(1, .55, .08).multiplyScalar((1.2 + 1.6 * awake) * (1 - .62 * ramp(o, .2, .7)) * (1 + .12 * Math.sin(t * 2.6))); ember.color.setRGB(1, .45, .05).multiplyScalar(.5 + 1.8 * awake);
      heart.intensity = 12 * awake * (1 + .15 * Math.sin(t * 2.6)) + 60 * flux * (1 - awake) + o * 25; gaze.intensity = 2.2 * awake * flick; rimA.intensity = 6.5 * ramp(t, .3, 2.2); rimB.intensity = 3.2 * ramp(t, .3, 2.2); key.intensity = 2.4 * ramp(t, .2, 2) * (1 - .35 * awake);

      // camera: swept down the tunnel, low against the hauler, then craned up to meet the guardian's eyes
      const rise = ramp(t, 3.15, 5.3), settle = ramp(t, 5.1, 7.5), hit = Math.exp(-Math.abs(t - 2.28) * 9) * .09 + Math.exp(-Math.max(0, t - 5.05) * 5) * (t > 5.05 ? .1 : 0) + flux * .035, far = tall ? 1.35 : 1;
      cam.set(lerp(lerp(3.4, 2.1, ramp(t, 0, 3)), 0, rise), lerp(lerp(-1.2, -3.75, ramp(t, .3, 2.6)), tall ? -1.6 : -2.1, rise), lerp(lerp(17, 9.4, ramp(t, 0, 2.7)) * far, view + (1 - settle) * -1.3, rise));
      eye.set(lerp(.4, 0, rise), lerp(-2.6, tall ? -.62 : -1.22, rise), 0);
      cam.x += look.x * .75 * live + Math.sin(t * .5) * .06 * live; cam.y += -look.y * .3 * live; cam.x += Math.sin(t * 61) * hit; cam.y += Math.sin(t * 53 + 1) * hit;
      if (o) { const q = o * o * (2.2 * o - 1.2 * o * .2); cam.lerp(new T.Vector3(0, -3.32, 1.75), clamp(q * .5 + ramp(o, .1, 1) * .5)); eye.lerp(new T.Vector3(0, -3.32, 0), ramp(o, 0, .5)); }
      if (shot >= 0) {
        const q = s / 2.7;
        if (shot) { cam.set(lerp(2.1, 1.1, q), lerp(-.5, .05, q), lerp(5.6, 4.7, q) * (tall ? 1.5 : 1)); eye.set(tall ? 0 : -.75, tall ? -.5 : -.05, .4); rimA.intensity *= 1.2; key.intensity *= .35 + .4 * awake; }
        else { cam.set(lerp(5.4, 3.5, q), lerp(-4.1, -3.5, q), lerp(6.6, 5.9, q) * (tall ? 1.35 : 1)); eye.set(tall ? 1.6 : .9, tall ? -3 : -2.7, .6); key.intensity *= .6; }
      }
      camera.position.copy(cam); camera.fov = 32 + o * 26 + flux * 5; camera.lookAt(eye); camera.rotateZ(Math.sin(t * .7) * .004 + (1 - ramp(t, 0, 2.4)) * -.16 + (shot < 0 ? 0 : shot ? -.05 : .07)); camera.updateProjectionMatrix();

      renderer.setRenderTarget(main); renderer.render(scene, camera);
      let src = main.texture, pw = w, ph = h;
      mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.p.value.set(.5 / m.width, .5 / m.height); down.uniforms.k.value = i ? 0 : 1; blit(down, m); src = m.texture; });
      // upsample needs its own buffers, so reuse a spare chain
      ups = ups && ups[0].width === mips[0].width ? ups : (ups && ups.forEach(m => m.dispose()), mips.slice(0, -1).map(m => target(m.width, m.height)));
      for (let i = ups.length - 1; i >= 0; i--) { up.uniforms.t.value = src; up.uniforms.b.value = mips[i].texture; up.uniforms.p.value.set(.5 / mips[i + 1].width, .5 / mips[i + 1].height); blit(up, ups[i]); src = ups[i].texture; }
      const gu = grade.uniforms; gu.t.value = main.texture; gu.b.value = src; gu.g.value = (t * 60 % 97) | 0; gu.flood.value = ramp(o, .66, .97); gu.split.value = .004 + flux * .05 + o * .035; gu.expo.value = (shot < 0 ? 1.06 : 1.06 * ramp(s, -.05, .3)) + .5 * Math.exp(-Math.abs(t - 5.12) * 7);
      blit(grade, null);
      if (!woke && shot < 0 && t > 5.5) { woke = true; onwake && onwake(); }
    }
    let ups;
    function frame(now) {
      const raw = (now - last) / 1000 || .016, dt = Math.min(.04, raw); last = now; clock += dt; if (out >= 0) out += dt;
      if (raw > .03 && raw < .25) { if (++slow > 24 && budget > 5e5) { budget *= .72; slow = 0; size(); } } else slow = Math.max(0, slow - 1);
      draw(dt); raf = requestAnimationFrame(frame);
    }
    new ResizeObserver(() => { size(); if (w && !raf) draw(0); }).observe(stage);
    addEventListener('pointermove', e => { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; aim.on = 1; }, {passive: true});
    document.documentElement.addEventListener('pointerleave', () => { aim.x = aim.y = aim.on = 0; });
    size(); if (w) renderer.compile(scene, camera);
    return {
      cells, time: 1.35,
      // plays one close-up; given a time, it holds that single frame
      tease(i, at) { shot = i; out = -1; clock = at || 0; size(); if (at) { cancelAnimationFrame(raf); raf = 0; draw(0); } else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
      start(calm, wake) { shot = -1; cancelAnimationFrame(raf); raf = 0; onwake = wake; woke = false; still = !!calm; out = -1; clock = calm ? 9 : 0; size(); if (calm) draw(1); else { last = performance.now(); raf = requestAnimationFrame(frame); } },
      leave() { shot = -1; if (clock < END) clock = END; out = 0; },
      stop() { cancelAnimationFrame(raf); raf = 0; },
      seek(at, leaving = -1, x = 0, y = 0, on = 0) { shot = -1; cancelAnimationFrame(raf); raf = 0; clock = at; out = leaving; Object.assign(aim, {x, y, on}); Object.assign(look, {x, y, on}); size(); draw(0); }
    };
  };
})();
