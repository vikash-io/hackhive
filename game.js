/* The 24-hour run: a small driving game that borrows the garage's renderer and car.
   The car stays near z = 0 and the world scrolls towards it. World +X is screen left, because the camera looks along +Z. */
(() => {
  const T = window.THREE, garage = window.garage, root = document.documentElement;
  const $ = (s, e = document) => e.querySelector(s);
  const open = $('#game .btn'), ui = $('.arcade');
  if (!T || !garage || !open || !ui) return;
  const {scene, camera, rig, base} = garage.stage;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
  const LANES = [-4.5, -1.5, 1.5, 4.5], COURSE = 4200, STAGE = COURSE / 8;
  const STOPS = ['Lunch done', 'Mentoring done', 'Dinner time', 'Night shift', 'Midnight snacks', 'Final push', 'Breakfast'];
  const stage = $('.projection'), hud = {clock: $('.run-clock'), score: $('.run-score b'), bar: $('.run-bar i'), lives: $('.run-lives'), fuel: $('.run-fuel'), toast: $('.run-toast'), count: $('.run-count'), hint: $('.run-hint'), end: $('.run-end'), nitro: $('.run-nitro'), mute: $('.run-mute')};

  /* ---------- world ---------- */
  const U = {uD: {value: 0}, uT: {value: 0}, uBend: {value: new T.Vector2()}, uLow: {value: new T.Color()}, uTop: {value: new T.Color()}, uNight: {value: 0}, uHot: {value: 0}, uCar: {value: 0}, uClock: {value: 660}, uPx: {value: 1}};
  const COMMON = `uniform float uD,uT,uNight,uHot,uCar,uClock,uPx;uniform vec2 uBend;uniform vec3 uLow,uTop;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    vec4 curve(vec4 m){float d=max(0.,-m.z-9.);m.xy+=uBend*d*d;return m;}
    float haze(float d){return 1.-exp(-pow(d/150.,2.2));}`;
  const shader = (vertex, fragment, extra) => new T.ShaderMaterial({uniforms: U, vertexShader: COMMON + vertex, fragmentShader: COMMON + fragment, ...extra});
  const white = new T.Color(1, 1, 1);
  let arena, kinds, fx, lamps, gates, streaks;

  // props are boxes and lathes fused into one flat-shaded mesh; aC holds colour and glow
  function fuse(parts) {
    const pos = [], nor = [], col = [];
    for (const [geo, color, glow = 0, at = [0, 0, 0], turn = [0, 0, 0]] of parts) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(...at));
      g.deleteAttribute('normal'); g.computeVertexNormals();
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(...color, glow);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); out.setAttribute('aC', new T.Float32BufferAttribute(col, 4));
    return out;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), tube = (a, b, h, s = 6) => new T.CylinderGeometry(a, b, h, s);

  function build() {
    arena = new T.Group(); scene.add(arena);
    const add = (geo, mat, order = 0) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; arena.add(m); return m; };
    // sky: keyed to the clock, with sun, moon, stars and the hills behind Coimbatore
    arena.sky = add(new T.SphereGeometry(330, 32, 20), shader('varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `varying vec3 vP;
      vec3 orb(float from,float to){float q=mod(uClock-from+2880.,1440.)/(to-from);return q<1.?normalize(vec3(mix(.75,-.75,q),.06+.5*sin(q*3.14159),1.)):vec3(0.,-1.,0.);}
      void main(){vec3 d=normalize(vP);float e=d.y;vec3 c=mix(uLow,uTop,pow(clamp(e*1.9,0.,1.),.62));
        vec3 s=orb(340.,1120.),m=orb(1090.,1800.);float a=dot(d,s),b=dot(d,m);
        c+=vec3(1.,.72,.35)*(pow(max(a,0.),60.)*.45+pow(max(a,0.),8.)*.16);c=mix(c,vec3(1.,.95,.75),smoothstep(.9965,.9972,a));
        c+=vec3(.5,.6,1.)*pow(max(b,0.),90.)*.4;c=mix(c,vec3(.93,.95,1.),smoothstep(.9986,.9989,b));
        vec2 g=vec2(atan(d.x,d.z)*70.,e*80.);float k=h(floor(g));c+=step(.972,k)*smoothstep(.45,.0,length(fract(g)-.5))*uNight*smoothstep(.05,.3,e)*(.6+.4*sin(uT*2.+k*400.));
        float az=atan(d.x,d.z);float far=.035+.075*n(vec2(az*5.+3.,1.))+.02*n(vec2(az*21.,4.));c=mix(c,mix(uLow,uTop,.45)*.82,smoothstep(far,far-.004,e));
        float near=.012+.05*n(vec2(az*9.+9.,7.));c=mix(c,mix(uLow,mix(vec3(.12,.3,.26),vec3(.03,.04,.12),uNight),.55),smoothstep(near,near-.003,e));gl_FragColor=vec4(c,1.);}`, {side: T.BackSide, depthWrite: false, depthTest: false}), -20);
    // road
    const land = new T.PlaneGeometry(150, 270, 30, 90); land.rotateX(-Math.PI / 2); land.translate(0, 0, 112);
    add(land, shader('varying vec3 vW;varying float vD;void main(){vW=position;vec4 m=modelViewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*curve(m);}', `varying vec3 vW;varying float vD;
      float hexes(vec2 p){const vec2 s=vec2(1.,1.7320508);vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 q=vec4(p-c.xy*s,p-(c.zw+.5)*s);vec2 a=abs(dot(q.xy,q.xy)<dot(q.zw,q.zw)?q.xy:q.zw);return .5-max(dot(a,vec2(.5,.8660254)),a.x);}
      void main(){float x=vW.x,z=vW.z+uD,ax=abs(x),px=fwidth(x)+.004;vec3 day=vec3(.30,.32,.36),dark=vec3(.055,.06,.085);
        vec3 c=mix(day,dark,uNight)*(.86+.2*n(vec2(x*3.,z*1.2))+.1*n(vec2(x*.7,z*.06)));
        float dash=step(fract(z/9.),.45),line=0.;for(int i=-1;i<2;i++)line=max(line,smoothstep(.085+px,.085,abs(x-float(i)*3.)));c=mix(c,vec3(.95),line*dash*.9);
        float edge=smoothstep(.12+px,.12,abs(ax-6.35));vec3 amber=vec3(1.,.74,.1);c=mix(c,amber,edge);c+=amber*exp(-abs(ax-6.35)*1.6)*(.05+.38*uNight);
        float kerb=step(6.6,ax)*step(ax,7.5);c=mix(c,mix(vec3(.07),amber*.95,step(.5,fract(z/4.+x*.28*sign(x))))*mix(1.,.6,uNight),kerb);
        if(ax>7.5){vec3 g=mix(vec3(.30,.50,.36),vec3(.035,.05,.10),uNight);float f=hexes(vec2(x,z)*.22);g*=.85+.3*n(vec2(x,z)*.35);g=mix(g,mix(g*1.16,vec3(.9,.55,.08),uNight*.5),smoothstep(.06,.03,f)*exp(-vD*.012));c=g;}
        float lx=x-uCar,lz=vW.z-2.4;float beam=smoothstep(-.6,3.,lz)*exp(-pow(lx/(1.3+lz*.17),2.))*exp(-lz*.035);c+=vec3(1.,.93,.74)*beam*uNight*.42*(.6+.8*step(ax,7.5));
        c+=vec3(.2,.55,1.)*uHot*exp(-pow(lx/1.8,2.)-pow((vW.z+3.4)/2.4,2.))*.8;
        gl_FragColor=vec4(mix(c,uLow,haze(vD)),1.);}`), -10);
    // city blocks, recycled on the GPU
    const city = new T.InstancedBufferGeometry(), cube = box(1, 1, 1); cube.translate(0, .5, 0); city.index = cube.index; city.setAttribute('position', cube.attributes.position); city.setAttribute('normal', cube.attributes.normal);
    const at = [], size = [], N = innerWidth < 700 ? 90 : 150;
    for (let i = 0; i < N; i++) { const s = i % 2 ? 1 : -1, far = i % 3 === 0; at.push(s * (far ? rand(40, 66) : rand(17, 30)), rand(280), rand()); size.push(rand(6, 13), far ? rand(14, 42) : rand(5, 20), rand(6, 13)); }
    city.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(at), 3)); city.setAttribute('aSize', new T.InstancedBufferAttribute(new Float32Array(size), 3)); city.instanceCount = N;
    add(city, shader(`attribute vec3 aAt,aSize;varying vec3 vL,vN,vS;varying float vD,vK;void main(){vec3 p=position*aSize;vL=p;vN=normal;vS=aSize;vK=aAt.z;p.x+=aAt.x;p.z+=mod(aAt.y-uD,280.)-30.;vec4 m=modelViewMatrix*vec4(p,1.);vD=-m.z;gl_Position=projectionMatrix*curve(m);}`,
      `varying vec3 vL,vN,vS;varying float vD,vK;void main(){vec3 day=mix(vec3(.42,.58,.55),vec3(.82,.74,.60),vK),dark=mix(vec3(.05,.06,.15),vec3(.09,.06,.16),vK);vec3 c=mix(day,dark,uNight)*(.62+.38*max(0.,dot(vN,normalize(vec3(.4,.7,-.6)))));
        if(vN.y<.5){vec2 w=vec2(abs(vN.x)>.5?vL.z:vL.x,vL.y)/vec2(1.5,1.9),f=abs(fract(w)-.5);float pane=step(f.x,.3)*step(f.y,.27)*step(.6,w.y)*step(vL.y,vS.y-1.);float on=step(.45,h(floor(w)+vK*91.));vec3 g=mix(mix(c*.6,uTop,.35),mix(vec3(.03,.04,.1),mix(vec3(1.,.78,.35),vec3(.55,.8,1.),step(.8,vK)),on),uNight);c=mix(c,g,pane);}
        c+=vec3(1.,.6,.1)*uNight*smoothstep(.5,0.,abs(vL.y-vS.y+.25))*step(.6,vK)*.9;gl_FragColor=vec4(mix(c,uLow,haze(vD)),1.);}`));

    const prop = shader('attribute vec4 aC;varying vec4 vC;varying vec3 vN;varying float vD;void main(){vC=aC;vN=normalize(mat3(instanceMatrix)*normal);vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*curve(m);}',
      `varying vec4 vC;varying vec3 vN;varying float vD;void main(){vec3 l=normalize(vec3(.35,.75,-.55));float d=max(0.,dot(vN,l)),r=pow(max(0.,dot(reflect(-l,vN),vec3(0.,.25,-.97))),12.);vec3 c=vC.rgb*(mix(vec3(.55),vec3(.30,.32,.46),uNight)+d*mix(.7,.45,uNight))+r*.35;c=mix(c,vC.rgb*1.15,vC.a);gl_FragColor=vec4(mix(c,uLow,haze(vD)*(1.-.45*vC.a*uNight)),1.);}`);
    const INK = [.05, .055, .07], GOLD = [1, .74, .1], RED = [1, .16, .1], STEEL = [.5, .54, .6];
    const many = (geo, count) => { const m = new T.InstancedMesh(geo, prop, count); m.frustumCulled = false; m.count = 0; arena.add(m); return m; };
    // a bug: plated shell, six legs, hot eyes
    const shell = new T.IcosahedronGeometry(1, 1), leg = [];
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) leg.push([box(.95, .1, .12), INK, 0, [s * 1.0, .62, -.55 + i * .55], [0, s * (i - 1) * -.4, s * .5]], [box(.1, .75, .1), STEEL, 0, [s * 1.42, .36, -.75 + i * .75], [0, 0, s * -.25]]);
    const bug = fuse([[shell.clone().scale(.92, .62, 1.12), [.36, .05, .1], 0, [0, .82, .15]], [shell.clone().scale(.55, .42, .45), INK, 0, [0, .72, -1.02]], [box(.1, .1, 1.9), RED, 1, [0, 1.42, .15]],
      ...[-1, 1].flatMap(s => [[box(.07, .07, 1.5), RED, 1, [s * .5, 1.2, .2], [0, s * -.12, 0]], [new T.IcosahedronGeometry(.19, 1), [1, .5, .1], 1, [s * .3, .85, -1.33]], [box(.05, .6, .05), STEEL, 0, [s * .22, 1.3, -1.2], [-.5, 0, s * -.4]], [box(.12, .12, .12), RED, 1, [s * .34, 1.57, -1.34]]]), ...leg]);
    // a firewall: a braced barrier with hot chevrons
    const wall = fuse([[box(2.7, 1.1, .34), INK, 0, [0, 1.0, 0]], [box(2.8, .1, .42), RED, 1, [0, 1.6, 0]], [box(2.8, .1, .42), RED, 1, [0, .44, 0]], ...[-1.05, -.35, .35, 1.05].flatMap(x => [[box(.2, .8, .06), [1, .42, .08], 1, [x, 1.22, -.18], [0, 0, .7]], [box(.2, .8, .06), [1, .42, .08], 1, [x, .82, -.18], [0, 0, -.7]]].map(([g, ...r]) => [g.scale(1, .62, 1), ...r])),
      ...[-1.15, 1.15].flatMap(x => [[box(.22, 1.5, .5), STEEL, 0, [x, .75, .05]], [box(.3, .12, 1.3), STEEL, 0, [x, .06, 0]], [tube(.13, .15, .24, 8), RED, 1, [x, 1.78, 0]]])]);
    const hexRing = (r, w, d) => { const s = new T.Shape(), o = new T.Path(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); o[i ? 'lineTo' : 'moveTo'](Math.sin(a) * (r - w), Math.cos(a) * (r - w)); } s.holes.push(o); return new T.ExtrudeGeometry(s, {depth: d, bevelEnabled: false}).translate(0, 0, -d / 2); };
    const cell = fuse([[hexRing(.72, .2, .26), GOLD, 1], [tube(.34, .34, .16).rotateX(Math.PI / 2), [1, .93, .55], 1]]);
    const cup = fuse([[tube(.5, .36, 1.05, 14), [.93, .96, 1], .25, [0, .0, 0]], [tube(.48, .42, .42, 14), [.16, .55, 1], 1, [0, -.02, 0]], [tube(.56, .56, .13, 14), [.16, .55, 1], 1, [0, .58, 0]], [tube(.42, .5, .12, 14), INK, 0, [0, .7, 0]]]);
    kinds = {bug: many(bug, 40), wall: many(wall, 40), cell: many(cell, 90), cup: many(cup, 6)};
    lamps = many(fuse([[box(.18, 8, .18), STEEL, 0, [0, 4, 0]], [box(2.6, .14, .2), STEEL, 0, [-1.2, 8, 0]], [box(1.3, .12, .34), [1, .86, .5], 1, [-2, 7.88, 0]], [hexRing(.55, .12, .12), GOLD, 1, [0, 3.2, 0]]]), 20);
    gates = many(fuse([[hexRing(11, .9, 1.1), INK, 0, [0, 5.2, 0], [0, 0, Math.PI / 6]], [hexRing(10.2, .16, 1.3), GOLD, 1, [0, 5.2, 0], [0, 0, Math.PI / 6]], [hexRing(11.1, .12, 1.2), GOLD, 1, [0, 5.2, 0], [0, 0, Math.PI / 6]]]), 2);
    streaks = many(fuse([[box(.035, .035, 9), [.65, .88, 1], 1]]), 46); streaks.at = Array.from({length: 46}, () => [rand(3.5, 9) * (rand() < .5 ? -1 : 1), rand(.5, 7), rand(170)]);
    // halos and sparks share one cloud
    const F = 520, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(F * 3), 3)); g.setAttribute('aC', new T.BufferAttribute(new Float32Array(F * 4), 4));
    fx = new T.Points(g, shader('attribute vec4 aC;varying vec3 vC;void main(){vC=aC.rgb;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(uPx*aC.w/max(1.,-m.z),700.);vec4 q=curve(m);gl_Position=projectionMatrix*q;q.z+=min(aC.w*.8,-m.z*.75);vec4 k=projectionMatrix*q;gl_Position.z=k.z/k.w*gl_Position.w;}', 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.2);gl_FragColor=vec4(vC*a,1.);}', {transparent: true, depthWrite: false, blending: T.AdditiveBlending}));
    fx.frustumCulled = false; fx.renderOrder = 20; fx.max = F; arena.add(fx);
  }

  /* ---------- sound: small synth voices, made only after the player presses start ---------- */
  let audio, master, engine, muted = false;
  function sound() {
    if (audio) { audio.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    audio = new A(); master = audio.createGain(); master.gain.value = muted ? 0 : .5; master.connect(audio.destination);
    const osc = audio.createOscillator(), sub = audio.createOscillator(), low = audio.createBiquadFilter(), gain = audio.createGain();
    osc.type = 'sawtooth'; sub.type = 'square'; low.type = 'lowpass'; low.frequency.value = 320; gain.gain.value = 0; osc.connect(low); sub.connect(low); low.connect(gain); gain.connect(master); osc.start(); sub.start(); engine = {osc, sub, low, gain};
  }
  function blip(from, to, time = .12, type = 'triangle', level = .22, wait = 0) {
    if (!audio) return; const t = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + time); o.connect(g); g.connect(master); o.start(t); o.stop(t + time + .02);
  }

  /* ---------- rules ---------- */
  let mode = 'off', R, items = [], sparks = [], raf = 0, toastTimer = 0, best = 0, returnTo;
  try { best = +localStorage.hackhiveBest || 0; } catch (e) {}
  const held = {left: 0, right: 0, nitro: 0}; let drag = null;
  const showBest = () => { $('#game .best').textContent = best ? `Your best score: ${best.toLocaleString('en-IN')}` : 'No score yet. Set the first one.'; };
  const stamp = m => { m = Math.floor(m / 5) * 5 % 1440; const hr = Math.floor(m / 60); return `${String(hr % 12 || 12).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`; };
  function toast(text) { hud.toast.textContent = text; hud.toast.classList.remove('show'); void hud.toast.offsetWidth; hud.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => hud.toast.classList.remove('show'), 1500); }
  function reset() {
    R = {d: 0, t: 0, v: 0, x: 0, vx: 0, score: 0, bonus: 0, cells: 0, smashed: 0, lives: 3, fuel: .35, hot: 0, safe: 0, shake: 0, wait: 3.2, row: 0, next: 120, lane: 1, stop: 0, spin: 0, bendX: 0, last: {}};
    items = []; sparks = []; held.left = held.right = held.nitro = 0; drag = null; hud.end.hidden = true; hud.count.textContent = ''; mode = 'count';
    hud.hint.classList.add('show');
  }
  function row() { // every row leaves one lane open, next to the last open one
    const p = R.d / COURSE, z = R.next, from = R.lane, gap = lerp(34, 37, p);
    R.lane = clamp(R.lane + Math.floor(rand(3)) - 1, 0, 3); R.row++;
    const closed = [0, 1, 2, 3].filter(i => i !== R.lane).sort(() => rand() - .5).slice(0, 1 + (rand() < .35 + p * .5) + (rand() < p * .65));
    if (z < COURSE - 60 && Math.abs(z % STAGE) > 25) closed.forEach(i => { const bug = rand() < .6; items.push({kind: bug ? 'bug' : 'wall', x: LANES[i], z, hw: bug ? .95 : 1.35, crawl: bug && closed.length === 1 && rand() < .5 ? rand(6) : 0}); });
    if (R.row % 8 === 5) items.push({kind: 'cup', x: LANES[R.lane], z: z + gap * .5, hw: 1});
    else if (rand() < .72) for (let k = 1; k < 5; k++) items.push({kind: 'cell', x: lerp(LANES[from], LANES[R.lane], ramp(k / 5, .1, .9)), z: z - gap + gap * k / 5, hw: .9});
    R.next += gap;
  }
  function burst(x, y, z, color, count, force) { for (let i = 0; i < count && sparks.length < 260; i++) sparks.push({x, y, z, vx: rand(-force, force), vy: rand(1, force), vz: rand(-force, force * 1.4), life: 1, fade: rand(1.2, 2.4), color, size: rand(.35, 1)}); }
  function finish(won) {
    mode = 'over'; held.nitro = 0; R.end = Math.min(R.d, COURSE);
    if (won) R.bonus += 500 + R.lives * 250;
    const total = tally(), record = total > best;
    if (record) { best = total; try { localStorage.hackhiveBest = best; } catch (e) {} showBest(); }
    $('h3', hud.end).textContent = won ? 'You shipped it!' : `Build failed at ${stamp(660 + 1440 * R.d / COURSE)}`;
    $('.run-total', hud.end).textContent = total.toLocaleString('en-IN');
    $('.run-notes', hud.end).textContent = `${record ? 'New best score. ' : `Best: ${best.toLocaleString('en-IN')}. `}${R.cells} honey ${R.cells === 1 ? 'cell' : 'cells'}, ${R.smashed} ${R.smashed === 1 ? 'obstacle' : 'obstacles'} smashed.`;
    if (won) [0, .12, .24, .42].forEach((w, i) => blip([523, 659, 784, 1046][i], [523, 659, 784, 1046][i], .3, 'triangle', .25, w)); else blip(300, 50, .9, 'sawtooth', .25);
    setTimeout(() => { if (mode === 'over') { hud.end.hidden = false; $('button', hud.end).focus({preventScroll: true}); } }, won ? 700 : 900);
  }
  const tally = () => Math.floor((R.end || R.d) / 10) + R.cells * 10 + R.smashed * 25 + R.bonus;

  function step(dt) {
    dt = Math.min(dt, .05); R.t += dt;
    const p = clamp(R.d / COURSE), running = mode === 'run';
    if (mode === 'count') {
      const was = Math.ceil(R.wait); R.wait -= dt; const now = Math.ceil(R.wait);
      if (now !== was || !hud.count.textContent) { hud.count.textContent = now > 3 ? '' : now > 0 ? now : 'Go!'; hud.count.classList.remove('pop'); void hud.count.offsetWidth; hud.count.classList.add('pop'); if (now < 4) blip(now > 0 ? 440 : 880, now > 0 ? 440 : 880, now > 0 ? .1 : .35); }
      if (R.wait <= 0) { mode = 'run'; setTimeout(() => hud.hint.classList.remove('show'), 2600); }
    }
    const burning = running && held.nitro && R.fuel > 0;
    if (burning) { if (!R.hot && R.fuel > .02) blip(90, 420, .5, 'sawtooth', .16); R.fuel = Math.max(0, R.fuel - dt / 3.2); }
    R.hot += ((burning ? 1 : 0) - R.hot) * (1 - Math.exp(-dt * (burning ? 9 : 4))); if (R.hot < .01) R.hot = 0;
    const goal = mode === 'count' ? 12 : running ? lerp(34, 55, p) * (1 + .62 * R.hot) : mode === 'over' && R.lives ? 30 : 0;
    R.v += (goal - R.v) * (1 - Math.exp(-dt * (goal > R.v ? 1.7 : 2.6)));
    const move = R.v * dt; if (mode !== 'count') R.d += move; R.roll = (R.roll || 0) + move;
    // steering in screen space
    const wish = running ? (drag ? clamp((drag.to - R.x) * 9, -19, 19) : (held.right - held.left) * 14.5) : 0;
    R.vx += (wish - R.vx) * (1 - Math.exp(-dt * 11)); R.x += R.vx * dt;
    if (Math.abs(R.x) > 5.2) { R.x = clamp(R.x, -5.2, 5.2); R.vx = 0; }
    R.safe = Math.max(0, R.safe - dt); R.shake *= Math.exp(-dt * 5);

    while (R.next < R.d + 190 && R.next < COURSE) row();
    const car = -R.x;
    for (const it of items) {
      if (it.crawl) it.x += Math.cos(R.t * 1.6 + it.crawl) * dt * 1.7;
      const z = it.z - R.d;
      if (!running || it.gone || z > 3.2 || z < -3) continue;
      if (Math.abs(it.x - car) > it.hw + (it.kind === 'cell' || it.kind === 'cup' ? .95 : .72)) continue;
      if (it.kind === 'cell') { it.gone = true; R.cells++; R.fuel = Math.min(1, R.fuel + .055); R.chain = R.t - (R.tick || 0) < .5 ? Math.min(7, (R.chain || 0) + 1) : 0; R.tick = R.t; const f = 620 * Math.pow(1.122, R.chain); blip(f, f * 1.5, .1); burst(it.x, 1, z, [1, .7, .12], 7, 5); }
      else if (it.kind === 'cup') { it.gone = true; R.fuel = 1; toast('Coffee! Nitro full'); blip(330, 990, .35, 'square', .1); burst(it.x, 1, z, [.25, .6, 1], 22, 7); }
      else if (R.hot > .35) { it.gone = true; R.smashed++; R.shake = .35; toast(it.kind === 'bug' ? 'Bug squashed +25' : 'Firewall down +25'); blip(170, 50, .25, 'square', .16); burst(it.x, 1, z, [1, .35, .08], 30, 13); }
      else if (!R.safe) { it.gone = true; R.lives--; R.safe = 1.7; R.v *= .45; R.shake = 1; blip(130, 36, .45, 'sawtooth', .3); burst(it.x, 1, z, [1, .25, .08], 34, 11); if (R.lives) toast(it.kind === 'bug' ? 'You hit a bug' : 'You hit a firewall'); else finish(false); }
    }
    items = items.filter(it => !it.gone && it.z - R.d > -14);
    const passed = Math.floor(R.d / STAGE);
    if (running && passed > R.stop) { R.stop = passed; if (passed >= 8) finish(true); else { const heal = R.lives < 3; R.lives += heal; R.bonus += 50; toast(STOPS[passed - 1] + (heal ? ' + 1 shield' : ' +50')); blip(523, 784, .25, 'triangle', .2); } }
    if (engine) { const k = mode === 'over' && !R.lives ? 0 : 1; engine.osc.frequency.value = 42 + R.v * 1.5; engine.sub.frequency.value = 21 + R.v * .75; engine.low.frequency.value = 240 + R.v * 7 + R.hot * 900; engine.gain.gain.value = k * (.045 + R.hot * .05); }
  }

  /* ---------- picture ---------- */
  const hues = [[0, '#050a24', '#1a2459'], [290, '#0d1440', '#3b3574'], [350, '#33408f', '#f08a6a'], [410, '#3a7fc9', '#ffd08a'], [520, '#1b7fd1', '#c3e8ff'], [720, '#1478d4', '#aee0ff'], [960, '#2a7cc4', '#ffe0a0'], [1065, '#4b4fa8', '#ff9348'], [1115, '#2a2c78', '#e04f74'], [1190, '#0c1138', '#37306e'], [1440, '#050a24', '#1a2459']]
    .map(([m, ...c]) => [m, ...c.map(v => [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255))]);
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), K = new T.Vector3(1, 1, 1);
  const put = (m, x, y, z, ry = 0, rz = 0, k = 1) => { if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, rz)), K.setScalar(k))); };
  function paint(dt) {
    const minute = 660 + 1440 * clamp(R.d / COURSE), m = minute % 1440, j = Math.max(1, hues.findIndex(q => q[0] > m)), a = hues[j - 1], b = hues[j], f = (m - a[0]) / (b[0] - a[0]);
    const night = m < 720 ? 1 - ramp(m, 310, 410) : ramp(m, 1050, 1180);
    U.uTop.value.setRGB(...a[1].map((v, i) => lerp(v, b[1][i], f)), T.LinearSRGBColorSpace); U.uLow.value.setRGB(...a[2].map((v, i) => lerp(v, b[2][i], f)), T.LinearSRGBColorSpace);
    U.uD.value = R.roll % 25200; U.uT.value = R.t; U.uNight.value = night; U.uHot.value = R.hot; U.uClock.value = minute; U.uCar.value = -R.x;
    const bend = calm ? 0 : Math.sin(R.d * .0021) * .00055 + Math.sin(R.d * .0047 + 2) * .0003; U.uBend.value.set(bend, calm ? -.0002 : -.00042 + .00022 * Math.sin(R.d * .0033));

    // the car
    const dead = mode === 'over' && !R.lives;
    rig.position.x = base.position.x = -R.x; rig.rotation.y = -R.vx * .021 + (dead ? Math.min(1, (R.skid = (R.skid || 0) + dt * 1.4)) * 1.9 : 0); rig.rotation.z = -R.vx * .0042;
    rig.visible = !(R.safe && Math.sin(R.t * 34) > .3 && !dead);
    R.spin += R.v * dt / .402; garage.set({p: 0, view: Math.PI, elev: .1, x: 0, y: .7, z: 0, ox: 0, oy: 0, scan: 0, grab: 0, beam: 0, drive: 0, lamp: 0, shadow: .6, spin: R.spin, night, nitro: R.hot});

    // the camera, pulled back and widened by speed
    const w = innerWidth, h = innerHeight, tall = w / h < .8, hard = calm ? 0 : R.shake * .22 + R.hot * .02;
    camera.clearViewOffset(); camera.aspect = w / h; camera.near = .3; camera.far = 420; camera.fov = (tall ? 66 : 52) + (calm ? 0 : 13 * R.hot + R.v * .06);
    camera.position.set(-R.x * .62 + rand(-hard, hard), (tall ? 4.6 : 3.25) + rand(-hard, hard), (tall ? -10.6 : -8.2) + R.hot * .5);
    camera.lookAt(-R.x * .74, tall ? 1.1 : 1.25, 9); camera.rotateZ(calm ? 0 : R.vx * .0022); camera.updateProjectionMatrix();
    arena.sky.position.copy(camera.position);

    for (const k in kinds) kinds[k].count = 0;
    let c = 0; const pos = fx.geometry.attributes.position, col = fx.geometry.attributes.aC;
    const glow = (x, y, z, [r, g, bl], s, l = 1) => { if (c < fx.max) { pos.setXYZ(c, x, y, z); col.setXYZW(c++, r * l, g * l, bl * l, s); } };
    for (const it of items) {
      const z = it.z - R.d; if (z > 185 || z < -4.6) continue;
      const pulse = 1 + .06 * Math.sin(R.t * 6 + it.z);
      if (it.kind === 'cell') { put(kinds.cell, it.x, 1.05 + .12 * Math.sin(R.t * 3 + it.z * .4), z, R.t * 2.4 + it.z * .2); glow(it.x, 1.05, z, [1, .6, .08], 3.4, .3 + .35 * night); }
      else if (it.kind === 'cup') { put(kinds.cup, it.x, 1.25 + .15 * Math.sin(R.t * 3), z, R.t * 1.6, .16, 1.25); glow(it.x, 1.3, z, [.15, .5, 1], 6, .4 + .3 * night); }
      else if (it.kind === 'bug') { put(kinds.bug, it.x, .05 * Math.abs(Math.sin(R.t * 14 + it.z)), z, .09 * Math.sin(R.t * 11 + it.z), 0, pulse); glow(it.x, 1, z - 1.3, [1, .18, .05], 4.4, .25 + .4 * night); }
      else { put(kinds.wall, it.x, 0, z); glow(it.x, 1.1, z - .3, [1, .25, .05], 5.5, .2 + .35 * night); }
    }
    lamps.count = gates.count = streaks.count = 0;
    for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, z = ((i * 15.5 - R.roll) % 279 + 279) % 279 - 26; put(lamps, s * 8.6, 0, z, s > 0 ? 0 : Math.PI); if (night > .05) { glow(s * 6.6, 7.8, z, [1, .68, .28], 8, .5 * night); } }
    for (let g = 1; g < 9; g++) { const z = g * STAGE - R.d; if (z > -20 && z < 240) put(gates, 0, 0, z); }
    if (R.hot > .05 && !calm) for (const s of streaks.at) { s[2] -= R.v * dt * 1.5; if (s[2] < -12) s[2] += 180; put(streaks, s[0], s[1], s[2]); }
    if (R.hot > .05) for (const s of [-.5, .5]) { glow(-R.x + s, .34, -2.7, [.5, .8, 1], 2.6 * R.hot, 1); glow(-R.x + s, .34, -3.2, [.12, .35, 1], 5.5 * R.hot, .9); if (rand() < .9) sparks.push({x: -R.x + s, y: .35, z: -3, vx: rand(-.8, .8), vy: rand(-.2, 1.4), vz: -rand(8, 18), life: 1, fade: 4.5, color: [.2, .5, 1], size: 1.1}); }
    sparks = sparks.filter(s => { s.life -= s.fade * dt; s.x += s.vx * dt; s.y = Math.max(.05, s.y + s.vy * dt); s.z += (s.vz - R.v * .35) * dt; s.vy -= 14 * dt * (s.fade < 4 ? 1 : 0); if (s.life > 0) glow(s.x, s.y, s.z, s.color, s.size, s.life); return s.life > 0; });
    fx.geometry.setDrawRange(0, c); pos.needsUpdate = col.needsUpdate = true;
    [...Object.values(kinds), lamps, gates, streaks].forEach(q => { q.instanceMatrix.needsUpdate = true; q.visible = q.count > 0; });
    U.uPx.value = garage.stage.renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360) / 2;

    // readouts, touched only when they change
    const say = (key, value, apply) => { if (R.last[key] !== value) { R.last[key] = value; apply(value); } };
    say('clock', stamp(minute), v => hud.clock.textContent = v); say('score', tally(), v => hud.score.textContent = v.toLocaleString('en-IN'));
    say('bar', Math.round(clamp(R.d / COURSE) * 500), v => hud.bar.style.transform = `scaleX(${v / 500})`); say('fuel', Math.round(R.fuel * 100), v => { hud.fuel.style.setProperty('--f', v / 100); hud.nitro.classList.toggle('full', v > 20); });
    say('lives', R.lives, v => { [...hud.lives.children].forEach((e, i) => e.classList.toggle('lost', i >= v)); hud.lives.setAttribute('aria-label', `${v} shields left`); });
  }
  function loop(dt) { step(dt); paint(Math.min(dt, .05)); }

  /* ---------- opening and leaving ---------- */
  const rest = [$('.top'), $('main'), $('footer')];
  function play() {
    if (mode !== 'off') return;
    if (!arena) build();
    returnTo = scrollY; sound(); root.classList.add('driving'); ui.hidden = false; rest.forEach(e => e.inert = true);
    stage.style.transform = 'none'; stage.style.visibility = 'visible'; arena.visible = true; reset();
    garage.active(true); garage.loop = loop; garage.set({}); ui.focus({preventScroll: true});
  }
  function quit() {
    if (mode === 'off') return;
    mode = 'off'; garage.loop = null; arena.visible = false; rig.visible = true; rig.position.x = base.position.x = 0; rig.rotation.set(0, 0, 0);
    camera.fov = 31; camera.near = .1; camera.far = 80; camera.updateProjectionMatrix(); garage.active(false);
    if (engine) engine.gain.gain.value = 0; if (audio) audio.suspend();
    root.classList.remove('driving'); ui.hidden = true; rest.forEach(e => e.inert = false); scrollTo({top: returnTo, behavior: 'instant'}); dispatchEvent(new Event('scroll')); open.focus({preventScroll: true});
  }
  open.onclick = play; $('.run-again').onclick = reset; document.querySelectorAll('.run-quit').forEach(b => b.onclick = quit);
  hud.mute.onclick = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : .5; hud.mute.setAttribute('aria-pressed', muted); hud.mute.textContent = muted ? 'Sound off' : 'Sound on'; };
  const keys = {ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'nitro', ArrowUp: 'nitro', w: 'nitro', W: 'nitro', Shift: 'nitro'};
  addEventListener('keydown', e => { if (mode === 'off') return; if (e.key === 'Escape') return quit(); const k = keys[e.key]; if (k && mode !== 'over' && !(e.key === ' ' && e.target.closest?.('button'))) { held[k] = 1; e.preventDefault(); } });
  addEventListener('keyup', e => { const k = keys[e.key]; if (k) held[k] = 0; });
  addEventListener('blur', () => { held.left = held.right = held.nitro = 0; drag = null; });
  ui.addEventListener('pointerdown', e => { if (mode === 'off' || mode === 'over' || e.target.closest('button,a')) return; drag = {id: e.pointerId, from: e.clientX, at: R.x, to: R.x}; });
  addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) drag.to = clamp(drag.at + (e.clientX - drag.from) / Math.min(innerWidth, 620) * 14, -5.2, 5.2); });
  ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, e => { if (drag && e.pointerId === drag.id) drag = null; }));
  hud.nitro.addEventListener('pointerdown', e => { held.nitro = 1; hud.nitro.setPointerCapture(e.pointerId); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => hud.nitro.addEventListener(n, () => held.nitro = 0));
  hud.nitro.oncontextmenu = e => e.preventDefault();
  showBest();
})();
