/* Abhinav Sreekumar — portfolio interactions (no dependencies) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const wide = window.matchMedia('(min-width: 900px)');
  const body = document.body;
  const onLoaded = (fn) => {
    if (body.classList.contains('loaded')) return fn();
    const mo = new MutationObserver(() => { if (body.classList.contains('loaded')) { mo.disconnect(); fn(); } });
    mo.observe(body, { attributes: true, attributeFilter: ['class'] });
  };

  /* ---------- Loader ---------- */
  (function loader() {
    const num = $('.loader__num');
    const seen = sessionStorage.getItem('as-seen');
    if (reduce || !num) { body.classList.add('loaded'); return; }
    const dur = seen ? 350 : 1300;
    let pageLoaded = document.readyState === 'complete';
    window.addEventListener('load', () => { pageLoaded = true; }, { once: true });
    const start = performance.now();
    setTimeout(() => body.classList.add('loaded'), seen ? 900 : 3000); // never keep the page hidden
    const hardStop = start + (seen ? 450 : 2200);
    (function tick(now) {
      let p = clamp((now - start) / dur, 0, 1);
      if (!pageLoaded && now < hardStop) p = Math.min(p, .92);
      num.textContent = String(Math.round(p * 100)).padStart(2, '0');
      if (p < 1) requestAnimationFrame(tick);
      else { body.classList.add('loaded'); sessionStorage.setItem('as-seen', '1'); }
    })(start);
  })();

  /* ---------- Split text into words/chars for wave reveals ---------- */
  function split(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w';
            [...part].forEach((ch) => {
              const c = document.createElement('span'); c.className = 'c'; c.textContent = ch;
              c.style.setProperty('--wy', (0.55 + Math.sin(i * 0.42) * 0.35).toFixed(3) + 'em');
              c.style.setProperty('--wr', (Math.cos(i * 0.42) * 7).toFixed(2) + 'deg');
              c.style.setProperty('--wd', (i * 0.018).toFixed(3) + 's');
              i++;
              w.appendChild(c);
            });
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    walk(el);
    $$('.w', el).forEach((w) => w.setAttribute('aria-hidden', 'true'));
  }
  $$('[data-wave], [data-scrub-wave]').forEach(split);

  /* ---------- Reveal on view ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });
  $$('[data-wave], [data-reveal]').forEach((el) => io.observe(el));
  { const st = $('.statement'); if (st) new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { st.classList.add('is-in'); o.disconnect(); } }), { threshold: 0.25 }).observe(st); }

  /* ---------- Hero: lenticular card — at work / off work ---------- */
  const heroSticky = $('.hero__sticky');
  const lenti = $('[data-lenti]');
  const lcard = $('.lenti__card', lenti);
  (function lenticular() {
    let mix = 0, target = 0, raf = null, touched = false;
    const set = (m) => lcard.style.setProperty('--mix', m.toFixed(3));
    const render = () => {
      mix += (target - mix) * 0.16;
      if (Math.abs(target - mix) < 0.002) mix = target;
      set(mix);
      raf = mix === target ? null : requestAnimationFrame(render);
    };
    const go = (t) => { target = clamp(t, 0, 1); if (reduce) { mix = target; set(mix); return; } if (!raf) raf = requestAnimationFrame(render); };
    set(0);
    // Any real mouse drives the flip, whatever the device reports about itself.
    // Crossing the card from left to right turns it from "the work" to "the person".
    let hovering = false, flipped = false, pos = 0;
    const apply = () => go(flipped ? 1 - pos : pos);
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const hr = heroSticky.getBoundingClientRect();
      if (e.clientY < hr.top || e.clientY > hr.bottom) { if (hovering) leave(); return; }
      hovering = true; touched = true;
      const r = lcard.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.8);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 1.2);
      pos = clamp(0.5 + dx, 0, 1); apply();
      if (!reduce) {
        lcard.style.setProperty('--ry', clamp(dx * 16, -16, 16).toFixed(2) + 'deg');
        lcard.style.setProperty('--rx', clamp(-dy * 9, -9, 9).toFixed(2) + 'deg');
      }
    };
    const leave = () => { hovering = false; lcard.style.removeProperty('--ry'); lcard.style.removeProperty('--rx'); };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    const flip = () => { touched = true; flipped = !flipped; apply(); };
    lcard.addEventListener('click', flip);
    lcard.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    // On narrow screens, fit the card into the space between the quote and the name,
    // so it never sits on top of either, whatever the phone's height.
    const lenti = $('[data-lenti]');
    const title = $('.hero__title'), word = $('.hero__word');
    const fitPhone = () => {
      if (!lenti || !title || !word) return;
      if (innerWidth >= 900) { lenti.style.removeProperty('--w'); lenti.style.removeProperty('top'); return; }
      const box = heroSticky.getBoundingClientRect();
      const t = title.getBoundingClientRect().bottom - box.top + 28;
      const w = word.getBoundingClientRect().top - box.top + word.offsetHeight * 0.1 - 34;
      const room = Math.max(120, w - t);
      const cw = Math.min(innerWidth * 0.66, 330, room * 0.75 / 1.04);
      lenti.style.setProperty('--w', cw.toFixed(0) + 'px');
      lenti.style.top = (t + room / 2).toFixed(0) + 'px';
    };
    fitPhone();
    addEventListener('resize', fitPhone);
    if (document.fonts) document.fonts.ready.then(fitPhone);
    // a one-time nudge so visitors discover the second side
    if (!reduce) onLoaded(() => setTimeout(() => { if (!touched) { go(1); setTimeout(() => { if (!touched) go(0); }, 1500); } }, 1600));
  })();

  /* ---------- About: cards dealt from the hand ---------- */
  const spread = $('[data-spread]');
  if (spread) {
    if (reduce) spread.classList.add('is-dealt');
    else new IntersectionObserver(([e], o) => { if (e.isIntersecting) { spread.classList.add('is-dealt'); o.disconnect(); } }, { threshold: .25 }).observe(spread);
  }

  /* ---------- Journey: contour map, route and the deck of places ---------- */
  const journey = (function journeyInit() {
    const sec = $('.journey'); if (!sec) return null;
    const svg = $('.jmap', sec);
    const keys = ['jaipur', 'kerala', 'bhopal', 'delhi', 'ghaziabad'];
    const cities = {
      jaipur:    { x: 425, y: 300, label: 'Jaipur',    anchor: 'end' },
      kerala:    { x: 455, y: 870, label: 'Kerala',    anchor: 'end' },
      bhopal:    { x: 515, y: 470, label: 'Bhopal',    anchor: 'start' },
      delhi:     { x: 500, y: 215, label: 'Delhi',     anchor: 'end' },
      ghaziabad: { x: 540, y: 205, label: 'Ghaziabad', anchor: 'start' },
    };

    // height field → contour lines (marching squares)
    const spine = [[470, 190, 120], [400, 300, 120], [540, 330, 150], [530, 470, 160], [500, 610, 130], [480, 740, 95], [462, 860, 60], [610, 250, 90]];
    const n2 = (x, y) => Math.sin(x * 0.013 + Math.sin(y * 0.011) * 2) * Math.cos(y * 0.017 - x * 0.004) + 0.5 * Math.sin((x + y) * 0.031);
    const H = (x, y) => {
      let h = 0;
      for (const [sx, sy, s] of spine) { const d = (x - sx) ** 2 + (y - sy) ** 2; h += Math.exp(-d / (2 * s * s)); }
      for (const k in cities) { const c = cities[k]; const d = (x - c.x) ** 2 + (y - c.y) ** 2; h += 0.32 * Math.exp(-d / 1800); }
      return (h + n2(x, y) * 0.1) * clamp(Math.min((y - 70) / 120, (x - 140) / 80, (860 - x) / 80), 0, 1);
    };
    const X0 = 140, Y0 = 70, W = 720, HH = 880, step = 9;
    const cols = Math.ceil(W / step) + 1, rows = Math.ceil(HH / step) + 1;
    const field = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) field[j * cols + i] = H(X0 + i * step, Y0 + j * step);
    let maxH = 0; for (const v of field) if (v > maxH) maxH = v;
    const levels = []; for (let l = 0.16; l < maxH * 0.97; l += (maxH * 0.97 - 0.16) / 24) levels.push(l);
    const lerp = (a, b, va, vb, lv) => a + (b - a) * ((lv - va) / (vb - va));
    let html = '';
    levels.forEach((lv, li) => {
      let d = '';
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = field[j * cols + i], b = field[j * cols + i + 1], c = field[(j + 1) * cols + i + 1], e = field[(j + 1) * cols + i];
        const idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (e > lv ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const x = X0 + i * step, y = Y0 + j * step;
        const T = [lerp(x, x + step, a, b, lv), y], R = [x + step, lerp(y, y + step, b, c, lv)];
        const B = [lerp(x, x + step, e, c, lv), y + step], L = [x, lerp(y, y + step, a, e, lv)];
        const seg = (p, q) => { d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
        switch (idx) {
          case 1: case 14: seg(L, B); break;
          case 2: case 13: seg(B, R); break;
          case 3: case 12: seg(L, R); break;
          case 4: case 11: seg(T, R); break;
          case 5: seg(L, T); seg(B, R); break;
          case 6: case 9: seg(T, B); break;
          case 7: case 8: seg(L, T); break;
          case 10: seg(T, R); seg(L, B); break;
        }
      }
      html += `<path class="${li % 5 === 0 ? 'hi' : ''}" d="${d}"/>`;
    });
    $('.jmap__contours', svg).innerHTML = html;

    // pins
    const NS = 'http://www.w3.org/2000/svg';
    const pinsG = $('.jmap__pins', svg);
    const pins = keys.map((k) => {
      const c = cities[k];
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'pin');
      g.innerHTML = `<circle class="halo" cx="${c.x}" cy="${c.y}" r="9"/><circle class="dot" cx="${c.x}" cy="${c.y}" r="6"/><text x="${c.x + (c.anchor === 'end' ? -16 : 16)}" y="${c.y + 8}" text-anchor="${c.anchor}">${c.label}</text>`;
      pinsG.appendChild(g);
      return g;
    });

    // route through the places in the order I lived them
    const segs = [];
    let d = `M${cities.jaipur.x} ${cities.jaipur.y}`;
    for (let i = 1; i < keys.length; i++) {
      const a = cities[keys[i - 1]], b = cities[keys[i]];
      const bend = i % 2 ? 0.28 : -0.28;
      const mx = (a.x + b.x) / 2 + (b.y - a.y) * bend, my = (a.y + b.y) / 2 - (b.x - a.x) * bend;
      const part = `Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x} ${b.y}`;
      d += part;
      const tmp = document.createElementNS(NS, 'path');
      tmp.setAttribute('d', `M${a.x} ${a.y}${part}`);
      svg.appendChild(tmp); segs.push(tmp.getTotalLength()); tmp.remove();
    }
    const route = $('.jmap__route', svg), routeBg = $('.jmap__route-bg', svg), traveller = $('.jmap__traveller', svg);
    route.setAttribute('d', d); routeBg.setAttribute('d', d);
    const total = route.getTotalLength();
    route.style.strokeDasharray = `${total} ${total}`;
    const cum = [0]; segs.forEach((s, i) => cum.push(cum[i] + s));

    // Hawa Mahal line drawing for the Jaipur card
    const hawa = $('[data-draw="hawa"]', sec);
    if (hawa) {
      let p = '';
      const tiers = [[30, 96, 140, 30, 9], [40, 70, 120, 26, 7], [52, 48, 96, 22, 5], [68, 30, 64, 18, 3], [84, 16, 32, 14, 1]];
      tiers.forEach(([x, y, w, h, n]) => {
        p += `<path d="M${x} ${y + h}V${y}H${x + w}V${y + h}"/>`;
        const ww = w / n;
        for (let i = 0; i < n; i++) {
          const wx = x + i * ww + ww * .22, wW = ww * .56, top = y + h * .28, bot = y + h * .86;
          p += `<path d="M${wx.toFixed(1)} ${bot.toFixed(1)}V${(top + wW / 2).toFixed(1)}A${(wW / 2).toFixed(1)} ${(wW / 2).toFixed(1)} 0 0 1 ${(wx + wW).toFixed(1)} ${(top + wW / 2).toFixed(1)}V${bot.toFixed(1)}"/>`;
        }
        p += `<path d="M${x + 2} ${y}Q${x + 7} ${y - 9} ${x + 12} ${y}M${x + w - 12} ${y}Q${x + w - 7} ${y - 9} ${x + w - 2} ${y}"/>`;
      });
      p += '<path d="M100 16Q100 6 100 4M14 126H186"/>';
      hawa.innerHTML = p;
    }
    // prepare every line drawing to "draw itself"
    $$('.jc .draw', sec).forEach((s) => $$('path, rect', s).forEach((el, n) => {
      const len = Math.ceil(el.getTotalLength ? el.getTotalLength() : 300) + 2;
      el.style.setProperty('--len', len); el.style.setProperty('--n', n);
    }));

    const jcs = $$('.jc', sec);
    const stepsBtns = $$('.jsteps button', sec);
    const prog = $('.jprogress', sec);
    let lastCur = -1;
    function update() {
      const r = sec.getBoundingClientRect();
      const scrollable = sec.offsetHeight - window.innerHeight;
      const p = clamp(-r.top / scrollable, 0, 1);
      const t = p * 5;
      // traveller: moves to place i during t ∈ [i-0.65, i]
      let len = 0;
      for (let i = 1; i < keys.length; i++) {
        const s = clamp((t - (i - 0.65)) / 0.65, 0, 1);
        if (s > 0) len = cum[i - 1] + ease(s) * segs[i - 1];
      }
      route.style.strokeDashoffset = (total - len).toFixed(1);
      const pt = route.getPointAtLength(len);
      traveller.setAttribute('cx', pt.x.toFixed(1)); traveller.setAttribute('cy', pt.y.toFixed(1));
      prog.style.setProperty('--p', p.toFixed(4));
      const cur = clamp(Math.floor(t + 0.08), 0, keys.length - 1);
      if (cur === lastCur) return;
      lastCur = cur;
      jcs.forEach((c, i) => {
        if (i === cur) { c.dataset.state = 'current'; c.style.removeProperty('--k'); c.classList.remove('is-gone'); }
        else if (i < cur) { c.dataset.state = 'past'; c.style.setProperty('--k', cur - i); c.classList.toggle('is-gone', cur - i > 3); }
        else { c.dataset.state = 'future'; c.classList.remove('is-gone'); }
        c.setAttribute('aria-hidden', i === cur ? 'false' : 'true');
      });
      pins.forEach((g, i) => { g.classList.toggle('is-on', i === cur); g.classList.toggle('is-seen', i <= cur); });
      stepsBtns.forEach((b, i) => { b.classList.toggle('is-on', i === cur); b.setAttribute('aria-current', i === cur ? 'step' : 'false'); });
    }
    stepsBtns.forEach((b, i) => b.addEventListener('click', () => {
      const scrollable = sec.offsetHeight - window.innerHeight;
      const top = sec.getBoundingClientRect().top + window.scrollY + ((i + 0.2) / 5) * scrollable;
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    }));
    update();
    return { sec, update };
  })();

  /* ---------- Experience: cards dealt and turned over ---------- */
  const exp = $('.exp');
  const xcs = $$('.xc');
  function updateExp() {
    if (!wide.matches) return;
    const r = exp.getBoundingClientRect();
    const p = clamp(-r.top / (exp.offsetHeight - window.innerHeight), 0, 1);
    xcs.forEach((c, i) => {
      c.classList.toggle('is-dealt', reduce || p > 0.02 + i * 0.16 || r.top < -10 && i === 0 && p > 0);
      c.classList.toggle('is-flipped', reduce || p > 0.12 + i * 0.18);
    });
  }
  const xio = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (wide.matches || !e.isIntersecting) return;
    const c = e.target; c.classList.add('is-dealt');
    setTimeout(() => c.classList.add('is-flipped'), reduce ? 0 : 420);
    xio.unobserve(c);
  }), { threshold: .35 });
  xcs.forEach((c) => xio.observe(c));
  wide.addEventListener('change', () => { if (!wide.matches) xcs.forEach((c) => xio.observe(c)); });
  if (finePointer && !reduce) {
    xcs.forEach((c) => {
      const inner = $('.xc__inner', c), front = $('.xc__front', c);
      c.addEventListener('pointermove', (e) => {
        if (!c.classList.contains('is-flipped')) return;
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.classList.add('is-tilting');
        inner.style.setProperty('--ry', ((x - .5) * 18).toFixed(2) + 'deg');
        inner.style.setProperty('--rx', ((.5 - y) * 14).toFixed(2) + 'deg');
        front.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        front.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        front.style.setProperty('--go', '.85');
      });
      c.addEventListener('pointerleave', () => {
        c.classList.remove('is-tilting');
        ['--rx', '--ry'].forEach((v) => inner.style.removeProperty(v));
        ['--gx', '--gy', '--go'].forEach((v) => front.style.removeProperty(v));
      });
    });
  }

  /* ---------- Education: earlier cards sink back as the next one stacks on top ---------- */
  const edu = $('.edu');
  const ecs = $$('.ec');
  function updateEdu() {
    if (reduce) return;
    const r = edu.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    ecs.forEach((c, i) => {
      let covered = 0;
      for (let j = i + 1; j < ecs.length; j++) {
        const next = ecs[j].getBoundingClientRect();
        const stickTop = parseFloat(getComputedStyle(ecs[j]).top);
        covered += clamp(1 - (next.top - stickTop) / (window.innerHeight * .6), 0, 1);
      }
      c.style.setProperty('--s', (1 - covered * 0.05).toFixed(4));
    });
  }

  /* ---------- Nav: active section + sliding blob ---------- */
  const navLinks = $('.nav__links');
  const blob = $('.nav__blob');
  const navMap = { home: 'home', about: 'about', journey: 'about', experience: 'experience', education: 'experience', por: 'experience', projects: 'projects', beyond: 'beyond', contact: 'contact' };
  const sections = Object.keys(navMap).map((id) => document.getElementById(id)).filter(Boolean);
  const navBtns = $$('[data-nav]');
  let lastActive, hoverLink = null;
  function moveBlob(a) {
    if (!a || !navLinks.contains(a)) { blob.style.setProperty('--bo', 0); return; }
    blob.style.setProperty('--bx', a.offsetLeft + 'px');
    blob.style.setProperty('--bw', a.offsetWidth + 'px');
    blob.style.setProperty('--bo', 1);
  }
  $$('a', navLinks).forEach((a) => {
    a.addEventListener('pointerenter', () => { hoverLink = a; moveBlob(a); navBtns.forEach((b) => b.classList.toggle('is-active', b === a)); });
  });
  navLinks.addEventListener('pointerleave', () => { hoverLink = null; const k = lastActive; lastActive = null; setActive(k); });
  // where-am-I: sub-section label in the pill (laptop), numbered pill + jump list (phone), page progress on both
  const whereLabels = { home: 'Home', about: 'About', journey: 'Journey', experience: 'Experience', education: 'Education', por: 'Positions', projects: 'Projects', beyond: 'Beyond work', contact: 'Contact' };
  const whereIds = Object.keys(whereLabels);
  const whereBtn = $('.where__btn'), whereList = $('.where__list');
  let whereNow = null;
  function whereAt(id) {
    const prog = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
    document.documentElement.style.setProperty('--prog', prog.toFixed(4));
    if (id === whereNow) return;
    whereNow = id;
    $$('.nav__sub').forEach((sp) => {
      const parent = sp.parentElement.dataset.nav;
      const show = navMap[id] === parent && id !== parent;
      if (show) sp.textContent = whereLabels[id];
      sp.classList.toggle('is-on', show);
    });
    if (!hoverLink) { moveBlob($('.nav__links a.is-active')); setTimeout(() => { if (!hoverLink) moveBlob($('.nav__links a.is-active')); }, 520); }
    if (whereBtn) {
      const n = whereIds.indexOf(id) + 1;
      $('.where__n', whereBtn).textContent = String(n).padStart(2, '0');
      const name = $('.where__name', whereBtn);
      name.textContent = whereLabels[id];
      name.classList.toggle('is-swap', false); void name.offsetWidth; name.classList.add('is-swap');
      whereBtn.setAttribute('aria-label', 'Sections: you’re on ' + whereLabels[id]);
      $$('a', whereList).forEach((l) => { const on = l.dataset.where === id; l.classList.toggle('is-on', on); if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
    }
  }
  if (whereBtn) {
    const close = () => { whereList.hidden = true; whereBtn.setAttribute('aria-expanded', 'false'); };
    whereBtn.addEventListener('click', (e) => { e.stopPropagation(); const open = whereList.hidden; whereList.hidden = !open; whereBtn.setAttribute('aria-expanded', String(open)); });
    $$('a', whereList).forEach((l) => l.addEventListener('click', close));
    document.addEventListener('click', (e) => { if (!whereList.hidden && !e.target.closest('.where')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !whereList.hidden) { close(); whereBtn.focus(); } });
  }
  function setActive(key) {
    if (key === lastActive) return;
    lastActive = key;
    let activeA = null;
    navBtns.forEach((b) => {
      const on = b.dataset.nav === key;
      b.classList.toggle('is-active', on);
      on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
      if (on && navLinks.contains(b)) activeA = b;
    });
    if (!hoverLink) moveBlob(activeA);
  }

  /* ---------- Scroll loop ---------- */
  const hero = $('.hero');
  const heroDim = $('.hero__dim');
  const heroWord = $('.hero__word');
  const statement = $('.statement');
  const sChars = $$('.c', statement);
  const near = (el, vh) => { const r = el.getBoundingClientRect(); return r.bottom > -vh * .2 && r.top < vh * 1.2; };

  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY, vh = window.innerHeight;

      // hero: the hand closes up and the page dims as the statement slides over
      const hp = clamp(y / (hero.offsetHeight - vh * 0.3), 0, 1);
      if (!reduce) {
        heroDim.style.opacity = (hp * 0.5).toFixed(3);
        heroWord.style.transform = `translateX(-50%) translateY(${(-hp * 6).toFixed(2)}vh)`;
        lenti.style.setProperty('--dy', (-hp * 8).toFixed(2) + 'vh');
        lenti.style.setProperty('--ds', (1 - hp * 0.12).toFixed(3));
      }

      // statement: characters ride a wave that settles as it arrives
      if (!reduce && near(statement, vh)) {
        const r = statement.getBoundingClientRect();
        const p = clamp(1 - (r.top + r.height * 0.15) / vh, 0, 1);
        const k = Math.pow(1 - clamp(p * 1.35, 0, 1), 2);
        const size = parseFloat(getComputedStyle(statement.firstElementChild).fontSize);
        for (let i = 0; i < sChars.length; i++) {
          const ph = i * 0.34 + p * 5;
          sChars[i].style.transform = k < 0.002 ? '' :
            `translate3d(0, ${(Math.sin(ph) * 0.55 * size * k + 0.25 * size * k).toFixed(1)}px, 0) rotate(${(Math.cos(ph) * 14 * k).toFixed(2)}deg)`;
          sChars[i].style.opacity = (1 - k * 0.85).toFixed(3);
        }
      }

      if (journey && near(journey.sec, vh)) journey.update();
      if (near(exp, vh)) updateExp();
      updateEdu();

      let current = null;
      for (const s of sections) if (s.getBoundingClientRect().top <= vh * 0.4) current = s.id;
      setActive(current ? navMap[current] : 'home');
      whereAt(current || 'home');
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { lastActive = null; onScroll(); });
  onScroll();
  if (document.fonts) document.fonts.ready.then(() => { lastActive = null; onScroll(); });

  /* ---------- Smooth anchor scrolling ---------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    closeMenu();
    const top = id === 'home' ? 0 : target.getBoundingClientRect().top + window.scrollY - (id === 'about' ? 70 : 0);
    window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', '#' + id);
  });

  /* ---------- Mobile menu ---------- */
  const menuBtn = $('.nav__menu');
  const menu = $('#mobile-menu');
  function openMenu() {
    menu.hidden = false; menuBtn.setAttribute('aria-expanded', 'true');
    $('.nav__menu-label').textContent = 'Close';
    document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => menu.classList.add('is-open'));
    $('a', menu).focus({ preventScroll: true });
  }
  function closeMenu() {
    if (menu.hidden) return;
    menu.classList.remove('is-open'); menu.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    $('.nav__menu-label').textContent = 'Menu';
    document.documentElement.style.overflow = '';
  }
  menuBtn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); closeLightbox(); } });
  window.addEventListener('resize', () => { if (window.innerWidth >= 900) closeMenu(); });

  /* ---------- Projects shelf (tabs) ---------- */
  (function shelf() {
    const tabs = $$('.sc[role="tab"]');
    const show = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        panel.hidden = !on; panel.classList.toggle('is-active', on);
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', (e) => {
        const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!dir) return; e.preventDefault();
        show(tabs[(i + dir + tabs.length) % tabs.length], true);
      });
      if (finePointer && !reduce) {
        const face = $('.sc__face', t);
        t.addEventListener('pointermove', (e) => {
          const r = face.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
          face.style.setProperty('--ry', (x * 18).toFixed(2) + 'deg');
          face.style.setProperty('--rx', (-y * 14).toFixed(2) + 'deg');
          face.style.setProperty('--sx', (x * 2).toFixed(3));
        });
        t.addEventListener('pointerleave', () => ['--ry', '--rx', '--sx'].forEach((p) => face.style.removeProperty(p)));
      }
    });
  })();

  /* ---------- Beyond: filters ---------- */
  (function filters() {
    const btns = $$('.filter');
    const tiles = $$('.journal .tile');
    btns.forEach((b) => b.addEventListener('click', () => {
      btns.forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
      const f = b.dataset.filter;
      tiles.forEach((t) => {
        const dim = f !== 'all' && t.dataset.cat !== f;
        t.classList.toggle('is-dim', dim);
        t.toggleAttribute('inert', dim);
      });
    }));
  })();

  /* ---------- Beyond: a real (small) card trick ---------- */
  (function trick() {
    const wrap = $('.trick'); if (!wrap) return;
    const box = $('.trick__cards', wrap), msg = $('.trick__msg', wrap), btn = $('.trick__btn', wrap);
    const first = ['K♠', 'Q♥', 'J♣', 'K♦', 'Q♣', 'J♥'];
    const second = ['K♣', 'Q♦', 'J♠', 'K♥', 'Q♠']; // none of these were in the first six
    let stage = 0;
    const render = (set, down) => {
      box.innerHTML = set.map((c, n) => {
        const red = /[♥♦]/.test(c);
        return `<div class="mc${down ? ' is-down' : ''}" style="--n:${n}"><span class="mc__f${red ? ' red' : ''}">${c[0]}\n${c[1]}</span><span class="mc__b"></span></div>`;
      }).join('');
      box.setAttribute('aria-label', down ? 'Cards face down' : 'Cards: ' + set.join(', '));
    };
    const reset = () => { stage = 0; render(first); msg.textContent = 'Pick one card in your head. Remember it.'; btn.textContent = 'I’ve got one'; btn.disabled = false; };
    btn.addEventListener('click', () => {
      if (stage === 0) {
        stage = 1; btn.disabled = true;
        $$('.mc', box).forEach((c) => c.classList.add('is-down'));
        msg.textContent = 'Now… a little shuffle.';
        setTimeout(() => {
          render(second, true);
          setTimeout(() => {
            $$('.mc', box).forEach((c) => c.classList.remove('is-down'));
            msg.textContent = 'Your card has vanished from the deck. ✦';
            btn.textContent = 'Again'; btn.disabled = false; stage = 2;
          }, reduce ? 0 : 700);
        }, reduce ? 0 : 900);
      } else reset();
    });
    reset();
  })();

  /* ---------- Lightbox ---------- */
  const lb = $('.lightbox'), lbImg = $('img', lb);
  let lbReturn = null;
  function closeLightbox() {
    if (lb.hidden) return;
    lb.hidden = true; document.documentElement.style.overflow = '';
    if (lbReturn) lbReturn.focus();
  }
  $$('[data-lightbox]').forEach((b) => b.addEventListener('click', () => {
    lbReturn = b;
    lbImg.src = b.dataset.lightbox;
    lbImg.alt = $('img', b).alt;
    lb.hidden = false; document.documentElement.style.overflow = 'hidden';
    $('.lightbox__close', lb).focus();
  }));
  lb.addEventListener('click', (e) => { if (e.target !== lbImg) closeLightbox(); });

  /* ---------- Journey on phones: the map fits between the heading and the card ---------- */
  (function fitJourneyMap() {
    const map = $('.jmap'), head = $('.journey__head'), deck = $('.jdeck');
    if (!map || !head || !deck) return;
    const fit = () => {
      if (innerWidth >= 900) { map.style.removeProperty('top'); map.style.removeProperty('height'); return; }
      const top = head.offsetTop + head.offsetHeight + 14;
      const bottom = deck.offsetTop - 14;
      map.style.top = top + 'px';
      map.style.height = Math.max(120, bottom - top) + 'px';
    };
    fit(); addEventListener('resize', fit); addEventListener('load', fit);
    if (document.fonts) document.fonts.ready.then(fit);
  })();

  /* ---------- Copy email / phone ---------- */
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { return; }
    b.textContent = 'Copied'; b.classList.add('is-done');
    setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('is-done'); }, 1600);
  }));

  /* ---------- Contact form ---------- */
  (function form() {
    const f = $('.form'); if (!f) return;
    const status = $('.form__status', f);
    const rules = {
      name: (v) => (v.trim().length < 2 ? 'Please tell me your name.' : ''),
      email: (v) => (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? 'That email doesn’t look quite right.' : ''),
      message: (v) => (v.trim().length < 10 ? 'A few more words, please (10+ characters).' : ''),
    };
    const check = (input) => {
      const m = rules[input.name](input.value);
      const field = input.closest('.field');
      field.classList.toggle('has-error', !!m);
      $('.field__err', field).textContent = m;
      input.setAttribute('aria-invalid', !!m);
      if (m) input.setAttribute('aria-describedby', $('.field__err', field).id); else input.removeAttribute('aria-describedby');
      return !m;
    };
    $$('input, textarea', f).forEach((i) => {
      i.addEventListener('blur', () => { if (i.value) check(i); });
      i.addEventListener('input', () => { if (i.closest('.field').classList.contains('has-error')) check(i); });
    });
    const setStatus = (m, cls) => { status.textContent = m; status.className = 'form__status ' + (cls || ''); };
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputs = $$('input, textarea', f);
      const ok = inputs.map(check).every(Boolean);
      if (!ok) { setStatus('Please fix the highlighted fields.', 'err'); inputs.find((i) => i.getAttribute('aria-invalid') === 'true').focus(); return; }
      const data = Object.fromEntries(new FormData(f));
      const endpoint = f.dataset.endpoint;
      if (!endpoint) {
        const subject = encodeURIComponent(`Hello from ${data.name.trim()}`);
        const bodyTxt = encodeURIComponent(`${data.message.trim()}\n\n— ${data.name.trim()} (${data.email.trim()})`);
        window.location.href = `mailto:${f.dataset.mailto}?subject=${subject}&body=${bodyTxt}`;
        setStatus('Opening your email app… If nothing happens, write to abhi94824@gmail.com', 'ok');
        return;
      }
      f.classList.add('is-sending'); setStatus('Sending…');
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!res.ok) throw new Error(res.status);
        f.reset(); setStatus('Thanks — message received. I’ll get back to you soon.', 'ok');
      } catch (err) {
        setStatus('Something went wrong sending that. Please email abhi94824@gmail.com directly.', 'err');
      } finally { f.classList.remove('is-sending'); }
    });
  })();

  const yr = $('[data-year]'); if (yr) yr.textContent = new Date().getFullYear();
})();
