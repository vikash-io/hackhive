(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (A, B, t) => { const o = {}; for (const k in A) o[k] = lerp(A[k], B[k] ?? A[k], t); return o; };
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  root.classList.toggle('calm', calm);
  const garage = window.garage, stage = $('.projection'), sky = $('.sky'), PI = Math.PI;
  const home = $('#home'), domains = $('#domains'), drive = $('#timeline'), join = $('#register');
  let vw, vh, tall;

  /* ---------- poster letters: every line is stretched to fill its slot ---------- */
  function poster(el, width, height, row) {
    const letters = $$('b', el), n = letters.length;
    letters.forEach(b => { b.style.fontSize = '100px'; b.style.transform = 'none'; });
    const widths = letters.map(b => b.offsetWidth), sum = widths.reduce((a, b) => a + b);
    let x = 0;
    letters.forEach((b, i) => {
      const size = 100 * width / (row ? sum : widths[i]);
      const slot = row ? height : height / n - (i < n - 1 ? height * .022 : 0);
      const sy = slot / (size * .7);
      b.style.fontSize = size + 'px';
      b.style.transform = `translate(${row ? x : 0}px,${row ? 0 : i * height / n}px) scaleY(${sy}) translateY(-.1em)`;
      if (row) x += widths[i] * size / 100;
    });
  }
  function layout() {
    vw = root.clientWidth; vh = innerHeight; tall = vw / vh < .8;
    const full = vw * (tall ? .93 : .95);
    poster($('.title'), full, vh * (tall ? .4 : .47), !tall);
    // the headline stops above the copy, whatever the window height
    poster($('.launch'), full, Math.min(vh * (tall ? .56 : .75), vh - $('.launch').offsetTop - $('.landed').offsetHeight - vh * .034 - 26));
    $$('.dname').forEach(d => poster(d, full, vh * (tall ? .46 : .85)));
    poster($('.roll'), tall ? full : vw * .515, vh * (tall ? .42 : .85));
    update();
  }

  /* ---------- camera shots ---------- */
  function standing(p) { // follows the body up as the car unfolds
    const rise = ramp(p, .177, .564), up = ramp(p, .546, .966);
    return {p, y: .7 + .8 * rise + .62 * up, h: 4.5 + .9 * rise + .7 * up, w: (tall ? 5.3 : 9) + (tall ? .9 : 0) * Math.sin(PI * ramp(p, .146, .642)) - (tall ? .5 : 1.6) * up};
  }
  const neutral = {p: 0, view: .6, elev: .08, x: 0, y: .7, z: 0, h: 4.5, w: 8.4, ox: 0, oy: 0, scan: 0, spin: 0, night: 0, beam: 0, drive: 0, grab: 1, shadow: .6, lamp: 0, nitro: 0};
  const shot = o => ({...neutral, ...o});
  const carShot = () => {
    const px = Math.min(tall ? vw * .8 : vw * .44, 660, vh * .75), h = vh * 4.6 / px, y = .7;
    return shot({view: -PI / 2 + .1, elev: .045, y, h, w: 0, oy: (tall ? .855 : .9) - .5 - y / h, grab: 0, shadow: .7, nitro: 1, ox: tall ? .07 : .03}); // room behind for the flames
  };
  const part = o => shot({p: 1, grab: .5, w: tall ? 3 : 0, ox: tall ? 0 : .215, oy: tall ? -.17 : .02, shadow: .5, ...o});
  const parts = () => [
    part({view: -.36, elev: .02, y: 4, h: tall ? 4.2 : 2.6, w: tall ? 2 : 0}),
    part({view: .74, elev: .08, x: tall ? -.2 : -.1, y: 2.6, z: 1, h: tall ? 4.4 : 2.7, w: tall ? 2.1 : 0}),
    part({view: -.06, elev: -.04, y: 3.1, z: .3, h: tall ? 4.4 : 2.9, w: tall ? 2.2 : 0, scan: .5}),
    part({view: .3, elev: .02, y: 2.3, h: tall ? 8.6 : 5.7, scan: 1, night: .5}),
    part({view: 2.5, elev: .12, y: 3.1, h: tall ? 6.4 : 4.3, night: .1})
  ];
  const worlds = ['#1d3fe6', '#d4330d', '#08744a', '#071b45', '#4f22c4'], YELLOW = '#ffc614', INK = '#121318';
  const wipe = (a, b, t) => { // hard diagonal edge, like a race livery
    const x = -14 + 128 * t;
    sky.style.background = t <= 0 ? a : t >= 1 ? b : `linear-gradient(105deg,${b} ${x}%,#fff ${x}% ${x + 1.1}%,${a} ${x + 1.1}%)`;
  };

  /* ---------- the sky over Coimbatore, keyed to the minute ---------- */
  const signs = $$('.sign'), times = signs.map(s => +s.dataset.m), track = $('.signs'), world = $('.world');
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hues = [[0, '#050a24', '#1a2459'], [290, '#0d1440', '#3b3574'], [350, '#33408f', '#f08a6a'], [410, '#3a7fc9', '#ffd08a'], [520, '#1b7fd1', '#c3e8ff'],
    [720, '#1478d4', '#aee0ff'], [960, '#2a7cc4', '#ffe0a0'], [1065, '#4b4fa8', '#ff9348'], [1115, '#2a2c78', '#e04f74'], [1190, '#0c1138', '#37306e'], [1440, '#050a24', '#1a2459']]
    .map(([m, a, b]) => [m, hex(a), hex(b)]);
  const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t)))})`;
  const nightAt = m => { m %= 1440; return m < 720 ? 1 - ramp(m, 310, 410) : ramp(m, 1050, 1180); };
  const star = $('.stars');
  star.style.boxShadow = Array.from({length: 110}, (_, i) => {
    const r = k => Math.abs(Math.sin(i * 91.7 + k * 47.3) * 9301.7) % 1;
    return `${(r(1) * 100).toFixed(1)}vw ${(r(2) * 58).toFixed(1)}vh 0 ${(r(3) * 1.3).toFixed(1)}px rgba(255,255,255,${(.35 + r(4) * .65).toFixed(2)})`;
  }).join();
  if (!calm) { // the car drives in front of the signs, so they join the scenery behind it
    world.removeAttribute('aria-hidden');
    [...world.children].forEach(e => e.setAttribute('aria-hidden', 'true'));
    world.append(track);
  }
  const clock = $('.clock'), sun = $('.sun'), moon = $('.moon'), land = $$('.land'), dashes = $('.road i');
  const jumps = $$('.jump button');
  function paintDrive(pos) {
    const i = Math.min(signs.length - 2, Math.floor(pos)), f = pos - i, s = f - Math.sin(2 * PI * f) / (2 * PI) * .82; // linger at each sign
    const step = signs[1].offsetLeft - signs[0].offsetLeft, travel = (i + s) * step;
    track.style.transform = `translate3d(${vw / 2 - signs[0].offsetWidth / 2 - travel}px,0,0)`;
    const now = lerp(times[i], times[i + 1], s), m = now % 1440, n = nightAt(now);
    const j = hues.findIndex(h => h[0] > m), a = hues[j - 1], b = hues[j], t = (m - a[0]) / (b[0] - a[0]);
    world.style.setProperty('--top', rgb(a[1], b[1], t));
    world.style.setProperty('--low', rgb(a[2], b[2], t));
    world.style.setProperty('--n', n.toFixed(3));
    const orbit = (el, from, to) => {
      const q = ((now - from + 2880) % 1440) / (to - from), up = Math.sin(PI * clamp(q));
      el.style.visibility = q < 1 ? 'visible' : 'hidden';
      el.style.transform = `translate(${lerp(-12, 104, q)}vw,${lerp(74, 13, up)}vh)`;
    };
    orbit(sun, 340, 1120); orbit(moon, 1090, 1800);
    const q = Math.round(m / 5) * 5 % 1440, hour = Math.floor(q / 60);
    const label = String(hour % 12 || 12).padStart(2, '0') + ':' + String(q % 60).padStart(2, '0');
    if (clock.firstChild.data !== label) clock.firstChild.data = label;
    clock.lastChild.textContent = hour < 12 ? 'AM' : 'PM';
    land.forEach((l, k) => l.style.transform = `translate3d(${-(travel * [.06, .2, .52][k] % 1600)}px,0,0)`);
    dashes.style.transform = `translate3d(${-(travel % 240)}px,0,0)`;
    const near = Math.round(pos);
    jumps.forEach((b, k) => b.setAttribute('aria-pressed', near >= +b.dataset.i && near < +(jumps[k + 1]?.dataset.i ?? 99)));
    return {n, travel};
  }

  /* ---------- scroll direction ---------- */
  const title = $('.title'), launch = $$('.launch b'), opening = $('.opening'), landed = $('.landed');
  const names = $$('.dname'), specs = $$('.spec'), picks = $$('.pick button');
  const links = $$('nav a'), areas = links.map(a => $(a.hash));
  const through = r => clamp(-r.top / (r.height - vh));
  let arrive = 0; // 1 = far down the road, 0 = parked
  const prizeArt = $('#prize img');
  function fade(el, o) { el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden'; }
  function domainAt(x) { // hold on a part, then fly to the next
    const i = Math.min(4, Math.floor(x)), f = x - i;
    return i === 4 ? 4 : i + ramp(f, .6, 1);
  }
  function update() {
    if (root.classList.contains('driving')) return; // the game has the stage
    const H = home.getBoundingClientRect(), D = domains.getBoundingClientRect(), T = drive.getBoundingClientRect(), J = join.getBoundingClientRect();
    let view = null, shift = 0;
    if (H.bottom > 0) {
      const u = through(H), p = clamp((u - .1) / .66);
      view = shot({...standing(p), view: .62 - .5 * ramp(p, .02, .5) + .1 * ramp(p, .55, 1), elev: .075 - .03 * ramp(p, .5, 1),
        oy: lerp(tall ? .035 : .115, tall ? -.02 : .05, ramp(p, .1, .7)), drive: -42 * arrive, spin: -105 * arrive, nitro: arrive > 0 ? 1 : 0, lamp: ramp(p, .05, .3)});
      wipe(YELLOW, INK, ramp(u, .16, .4));
      title.style.transform = `translate3d(0,${-ramp(u, .06, .34) * vh * 1.1}px,0)`;
      launch.forEach((b, i) => { b.parentNode.style.transform = `translate3d(${(i ? -1 : 1) * (1 - ramp(u, .34 + i * .08, .6 + i * .08)) * vw * 1.08}px,0,0)`; });
      fade(opening, 1 - ramp(u, .03, .12)); fade(landed, ramp(u, .8, .9));
      shift = Math.min(0, H.bottom - vh);
    } else if (D.top < vh && T.bottom > 0) {
      const list = parts();
      if (T.top > 0) {
        const x = through(D) * 5, pos = domainAt(x), i = Math.min(3, Math.floor(pos)), f = pos - i;
        view = mix(list[i], list[i + 1], f);
        wipe(worlds[i], worlds[i + 1], f);
        names.forEach((n, k) => { n.style.transform = `translate3d(${(k - pos) * 104}vw,0,0)`; n.style.visibility = Math.abs(k - pos) < 1 ? 'visible' : 'hidden'; });
        specs.forEach((s, k) => fade(s, 1 - clamp(Math.abs(k - pos) * 3)));
        picks.forEach((b, k) => { b.setAttribute('aria-pressed', k === Math.round(pos)); b.firstChild.style.setProperty('--f', clamp(x - k)); });
        shift = Math.max(0, D.top);
        if (T.top < vh && !calm) { view = mix(view, carShot(), ramp(1 - T.top / vh, .05, 1)); paintDrive(0); }
      } else if (!calm) {
        const {n, travel} = paintDrive(through(T) * (signs.length - 1));
        const c = carShot();
        view = {...c, night: n, beam: n * .95, spin: travel / (vh / c.h) / .402};
        shift = Math.min(0, T.bottom - vh);
      }
    } else if (J.top < vh) {
      const u = through(J), p = 1 - clamp((u - .18) / .5), go = clamp((u - .78) / .22);
      const base = standing(p), side = ramp(u, .3, .74);
      view = shot({...base, w: tall ? base.w : base.w * .8, h: base.h * (tall ? 1.75 : lerp(1.02, 1.6, side)), view: lerp(-.3, -PI / 2 + .14, side), elev: .05,
        ox: tall ? 0 : .22, oy: tall ? -.2 : lerp(.05, .24, side), drive: go * go * 16, spin: go * go * 40, nitro: go > 0 ? 1 : 0, lamp: 1 - side});
      wipe(YELLOW, YELLOW, 1);
      shift = J.top > 0 ? J.top : Math.min(0, J.bottom - vh);
    }
    stage.style.transform = `translate3d(0,${shift}px,0)`;
    stage.style.visibility = view ? 'visible' : 'hidden';
    if (garage) { garage.active(!!view); if (view) garage.set(view); }
    const Z = prizeArt.parentNode.parentNode.getBoundingClientRect();
    if (Z.top < vh && Z.bottom > 0 && !calm) prizeArt.style.transform = `scale(${1.16 - .16 * clamp((vh - Z.top) / (vh + Z.height))})`;
    let on = -1;
    areas.forEach((a, i) => { if (a.getBoundingClientRect().top < vh * .4) on = i; });
    links.forEach((l, i) => l.classList.toggle('on', i === on));
  }
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } }, {passive: true});
  addEventListener('resize', layout);
  document.fonts.load('100px "HackHive Display"').then(layout, layout);
  layout();

  /* ---------- arrival: he drives in from the horizon ---------- */
  const arrival = () => {
    if (calm || !garage || scrollY > 40) { arrive = 0; return update(); }
    let begin = 0;
    const canvas = $('canvas', stage);
    arrive = 1; update();
    requestAnimationFrame(function run(now) {
      if (!canvas.classList.contains('ready')) return requestAnimationFrame(run);
      begin ||= now + 100;
      const t = clamp((now - begin) / 1900);
      arrive = (1 - t) ** 3; update();
      if (t < 1) requestAnimationFrame(run);
    });
  };

  /* ---------- intro film: two close-ups of the machine, then the landing page, which waits for the visitor ---------- */
  const film = $('.intro'), shots = $$('.shot', film), reel = $$('.reel i', film), cuts = [2700, 2700], gate = $('.gate'), enter = $('.enter'), slash = $('.slash');
  let scene; // the 3D machine, built behind the loading mark
  const raise = () => scene === undefined ? scene = window.hive ? hive($('.stage')) : null : scene;
  const rest = [$('.top'), $('main'), $('footer')];
  let timer = 0, swap = 0, playing = false;
  // a yellow slab crosses the frame, and the picture changes while it is covered
  function sweep(then) {
    clearTimeout(swap);
    if (calm) return then();
    slash.animate([{transform: 'translateX(-130%) skewX(-10deg)', easing: 'cubic-bezier(.5,0,.8,.6)'}, {transform: 'translateX(0) skewX(-10deg)', offset: .42}, {transform: 'translateX(0) skewX(-10deg)', offset: .54, easing: 'cubic-bezier(.2,.4,.3,1)'}, {transform: 'translateX(130%) skewX(-10deg)'}], 640);
    swap = setTimeout(then, 300);
  }
  const show = e => shots.forEach(s => s.classList.toggle('on', s === e));
  function cut(i) {
    if (!playing || film.classList.contains('at-gate')) return;
    if (shots[i] === gate) return showGate();
    const go = () => { show(shots[i]); scene.tease(i); };
    if (i) sweep(go); else go();
    reel[i].style.transitionDuration = cuts[i] + 'ms'; reel[i].classList.add('on');
    timer = setTimeout(cut, cuts[i], i + 1);
  }
  function showGate() {
    if (!playing || film.classList.contains('at-gate')) return;
    clearTimeout(timer);
    film.classList.add('at-gate');
    raise(); film.classList.toggle('flat', !scene);
    if (garage) garage.active(false); // only one 3D scene runs at a time
    sweep(() => {
      show(gate);
      if (scene) scene.start(calm, () => film.classList.add('awake'));
      if (!scene || calm) film.classList.add('awake');
      enter.focus({preventScroll: true});
    });
  }
  function leave() { // convoy floors it, then the page opens
    if (!playing || film.classList.contains('go')) return;
    if (calm) return finish();
    film.classList.add('go'); clearTimeout(swap);
    if (scene) scene.leave();
    timer = setTimeout(finish, scene ? scene.time * 1000 : 0);
  }
  function finish() {
    if (!playing) return;
    playing = false; clearTimeout(timer); clearTimeout(swap);
    try { sessionStorage.film = 1; } catch (e) {}
    rest.forEach(e => e.inert = false);
    film.classList.add('open');
    arrival();
    setTimeout(() => {
      root.classList.remove('film'); film.classList.remove('open', 'at-gate', 'go', 'awake');
      $$('.on', film).forEach(e => e.classList.remove('on'));
      if (scene) scene.stop();
    }, 900);
  }
  function roll() {
    playing = true; arrive = 1;
    root.classList.add('film'); scrollTo({top: 0, behavior: 'instant'}); update();
    rest.forEach(e => e.inert = true);
    if (calm) return showGate();
    if (garage) garage.active(false);
    $('.skip-film').focus({preventScroll: true});
    setTimeout(() => { // let the loading mark paint before the heavy build
      if (raise()) cut(0); else showGate();
    }, 120);
  }
  $('.skip-film').onclick = showGate;
  enter.onclick = leave;
  addEventListener('keydown', e => e.key === 'Escape' && (film.classList.contains('at-gate') ? leave() : showGate()));
  $('.replay').onclick = roll;
  if (root.classList.contains('film')) roll(); else arrival();

  /* ---------- controls ---------- */
  const go = (section, u) => scrollTo({top: section.offsetTop + u * (section.offsetHeight - vh), behavior: calm ? 'auto' : 'smooth'});
  picks.forEach((b, i) => b.onclick = () => go(domains, (i + .3) / 5));
  jumps.forEach(b => b.onclick = () => go(drive, b.dataset.i / (signs.length - 1)));
  let ride = 0;
  $('.play').onclick = () => {
    const from = scrollY, to = .9 * (home.offsetHeight - vh), begin = performance.now(), id = ++ride;
    if (calm) return scrollTo(0, to);
    requestAnimationFrame(function run(now) {
      if (id !== ride) return;
      const t = clamp((now - begin) / 5200);
      scrollTo({top: lerp(from, to, t * t * (3 - 2 * t)), behavior: 'instant'});
      if (t < 1) requestAnimationFrame(run);
    });
  };
  ['wheel', 'touchstart', 'keydown'].forEach(e => addEventListener(e, () => ride++, {passive: true}));

  const bar = $('.top'), burger = $('.burger');
  const menu = open => { bar.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); };
  burger.onclick = () => menu(!bar.classList.contains('open'));
  $('nav').onclick = e => e.target.closest('a') && menu(false);
  addEventListener('keydown', e => e.key === 'Escape' && menu(false));

  /* ---------- countdown gauges ---------- */
  const start = Date.parse('2027-03-24T09:00:00+05:30'), gauges = $$('.gauge');
  let armed = calm;
  const level = g => clamp($('b', g).textContent / g.dataset.max) * 100 || 0;
  function tick() {
    const m = Math.max(0, Math.floor((start - Date.now()) / 60000));
    $('#cd').textContent = Math.floor(m / 1440);
    $('#ch').textContent = Math.floor(m / 60) % 24;
    $('#cm').textContent = m % 60;
    if (armed) gauges.forEach(g => g.style.setProperty('--v', level(g)));
  }
  tick(); setInterval(tick, 10000);
  if (!calm) new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const begin = performance.now(), ease = t => t * t * (3 - 2 * t);
    requestAnimationFrame(function sweep(now) {
      const t = clamp((now - begin) / 2000);
      gauges.forEach(g => g.style.setProperty('--v', t < .45 ? ease(t / .45) * 100 : 100 + (level(g) - 100) * ease((t - .45) / .55)));
      if (t < 1) requestAnimationFrame(sweep); else armed = true;
    });
  }, {threshold: .4}).observe($('.count'));

  /* ---------- faq search ---------- */
  const qa = $$('#faq details'), status = $('.results');
  $('#faq input').oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    let hits = 0;
    qa.forEach(d => { d.hidden = !d.textContent.toLowerCase().includes(q); hits += !d.hidden; });
    status.textContent = !q ? '' : hits ? `${hits} ${hits === 1 ? 'answer' : 'answers'}` : 'No matches. Try “team”, “fee” or “demo”.';
  };
})();
