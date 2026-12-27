  /* ---------- event, team and player pages ---------- */
  openHead(w) {
    const h = this.q('.hd')[0]; if (!h) return; const small = this.root.current.offsetWidth <= 720, q = (s) => this.q(s, h)[0], io = 'cubic-bezier(.7,0,.15,1)';
    this.go(q('.ld'), [{ opacity: 0, transform: 'scaleX(1)' }, { opacity: 1, transform: 'scaleX(1)', offset: .2 }, { opacity: 1, transform: 'scaleX(.35)', offset: .6 }, { opacity: 1, transform: 'scaleX(1)' }], w, 0, 'ease-in-out');
    this.go(q('.ld'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: small ? 'scaleX(3)' : 'scaleY(3)' }], 260, w);
    this.go(q('.halves'), [{ clipPath: small ? 'inset(calc(100% - 121px) 0 119px 0)' : 'inset(0 33.3% 0 66.6%)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], 680, w, io);
    this.go(q('h1'), [{ fontStretch: '75%', opacity: 0 }, { opacity: 1, offset: .3 }, { fontStretch: '125%' }], 620, w + 200);
    this.go(q('.em'), [{ transform: `translate${small ? 'Y' : 'X'}(${small ? 50 : 110}px) scale(.8)`, opacity: 0 }, { opacity: 1, offset: .5 }, { transform: 'none' }], 680, w + 140);
    this.q('.hr>*', h).forEach((e, i) => this.go(e, [{ transform: `translateX(${small ? -20 : -44}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 480, w + 220 + i * 60));
    this.q('[data-late]', h).forEach((e) => this.go(e, [{ opacity: 0 }, { opacity: 1 }], 340, w + 460));
  }
  /* A row about one team: its mark lands first, then the name slides out from it and the numbers in from the edge. */
  part1(row, w, paused) {
    const out = [], g = (s, f, d, x) => this.q(s, row).forEach((el) => out.push(this.go(el, f, d, w + x, undefined, paused))), from = (x) => [{ transform: `translateX(${x}px)`, opacity: 0 }, { opacity: 1, offset: .55 }, { transform: 'none' }];
    g('.k1', [{ transform: 'scaleX(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300, 0); g('.l3', from(-22), 420, 40); g('.s1', from(-40), 460, 80); g('.s2', from(32), 440, 100); g('.cv', [{ opacity: 0 }, { opacity: 1 }], 260, 240);
    return out;
  }
  openBody(w) {
    const t0 = performance.now(), held = new Map(), n = this.q('.stg .gp'), side = this.root.current.offsetWidth > 720;
    n.forEach((g, i) => this.go(g, [{ transform: 'translateY(-70px)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'none' }], 480, w + i * 60));
    this.q('main h2.h').forEach((h) => this.widen(h, w + 80));
    this.q('.sr:not(.hh),.rs').forEach((r) => held.set(r, () => this.part1(r, 0, true)));
    this.q('.mt').forEach((r) => held.set(r, () => this.part(r, 0, true).concat(this.q('.time2', r).map((e) => this.go(e, [{ transform: 'scaleX(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 0, undefined, true)))));
    this.q('.ros .pn').forEach((p) => held.set(p, () => [this.go(this.q('.face', p)[0], [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 0, undefined, true), this.go(this.q('.pt', p)[0], [{ transform: 'translateX(-28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 440, 50, undefined, true), this.go(this.q('.ps', p)[0], [{ opacity: 0 }, { opacity: 1 }], 300, 200, undefined, true)]));
    this.q('main .ev').forEach((e) => held.set(e, () => [this.go(e, [{ transform: 'translateX(-28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 460, 0, undefined, true)]));
    if (this.calm) return; held.forEach((f, e) => held.set(e, f()));
    this.io = new IntersectionObserver((es) => { const now = { m: 0, s: 0 }; es.filter((e) => e.isIntersecting).forEach((e) => { this.io && this.io.unobserve(e.target); const k = side && e.target.closest('.side') ? 's' : 'm', l = held.get(e.target); held.delete(e.target); if (l) setTimeout(() => l.forEach((a) => a && a.playState === 'paused' && a.play()), Math.max(0, (w + 120) * this.state.k - (performance.now() - t0)) + now[k]++ * 38 * this.state.k); }); }, { rootMargin: '0px 0px -5% 0px' });
    held.forEach((_, e) => this.io.observe(e)); this.openTree(w);
  }
  /* The bracket fills from the first round to the final. */
  openTree(w) {
    this.q('.bk').forEach((b) => { this.q('.bc', b).forEach((c) => { const d = w + 120 + +c.dataset.col * 150; this.go(this.q('.bb', c)[0], [{ clipPath: 'inset(0 100% 0 0 round 12px)' }, { clipPath: 'inset(0 0% 0 0 round 12px)' }], 460, d, 'cubic-bezier(.7,0,.15,1)'); this.go(this.q('.bh', c)[0], [{ opacity: 0 }, { opacity: 1 }], 300, d + 160); }); this.q('.cn,.cx', b).forEach((c) => this.go(c, [{ opacity: 0 }, { opacity: 1 }], 260, w + 520)); });
  }
  /* What was pressed becomes the header: its box opens out, and its logo and name fly to their new places. */
  rects(el) { const g = {}; this.q('[data-g]', el).forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && !g[e.dataset.g]) g[e.dataset.g] = { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height, f: parseFloat(getComputedStyle(e).fontSize) }; }); const b = el.getBoundingClientRect(); return { g, b: { l: b.left, r: b.right, t: b.top, h: b.height, y: b.top + b.height / 2 } }; }
  grow(head, s, back) {
    const z = this.zoom(), d = this.rects(head), dy = (s.b.y - d.b.y) / z, px = (n) => Math.max(0, n / z).toFixed(1), v = px((d.b.h - s.b.h) / 2), o = { duration: (back ? 400 : 540) * this.state.k, easing: back ? 'cubic-bezier(.5,0,.15,1)' : 'cubic-bezier(.3,.9,.2,1)', fill: 'both', direction: back ? 'reverse' : 'normal' }, all = [], run = (e, f) => e && all.push(e.animate(f, o));
    run(head, [{ transform: `translateY(${dy}px)`, clipPath: `inset(${v}px ${px(d.b.r - s.b.r)}px ${v}px ${px(s.b.l - d.b.l)}px round 12px)` }, { transform: 'none', clipPath: 'inset(-40px 0px 0px 0px round 20px)' }]);
    const seen = {}; this.q('[data-g]', head).forEach((e) => { const k = e.dataset.g, a = s.g[k], b = d.g[k]; if (seen[k] || !e.getBoundingClientRect().width) return; seen[k] = 1; if (!a || !b) return run(e, [{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }]); run(e, [{ transform: `translate(${(a.x - b.x) / z}px,${(a.y - b.y) / z - dy}px) scale(${k === 'name' ? a.f / b.f : a.h / b.h})` }, { transform: 'none' }]); });
    this.q('[data-late],.hr>*', head).forEach((e) => run(e, [{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }]));
    return all;
  }
  nav(at, e) {
    if (e) e.stopPropagation(); const el = e && (e.currentTarget.closest('.row,.bt') || e.currentTarget), s = el && this.rects(el), o = this.state; this.stop();
    this.after = () => { window.scrollTo(0, 0); if (this.calm) return; const h = this.q('.hd')[0]; if (!h || !s) return this.intro(); this.grow(h, s).forEach((a) => { a.onfinish = () => a.cancel(); }); this.openBody(260); };
    this.setState({ at, match: null, on: false, pop: null, rows: 10, old: 0, trail: [...o.trail, { at: o.at, match: o.match, y: window.scrollY, stage: o.stage, rows: o.rows, old: o.old, pop: o.pop }] });
  }
  goBack() {
    const o = this.state, p = o.trail[o.trail.length - 1] || { at: null, match: null, y: 0, stage: 0, rows: 10, old: 0, pop: null }, d = this.q('.hd')[0], key = `${o.at.t}:${o.at.id}`, was = d.getBoundingClientRect(), ghost = d.cloneNode(true), wide = d.offsetWidth, tall = d.offsetHeight; this.stop();
    this.after = () => {
      window.scrollTo(0, p.y); if (this.calm) return; const to = this.q(`[data-to="${key}"]`).find((e) => e.offsetWidth); if (!to) return this.intro();
      const R = this.root.current, r = R.getBoundingClientRect(), z = this.zoom(); ghost.classList.add('ghost'); Object.assign(ghost.style, { left: `${(was.left - r.left) / z}px`, top: `${(was.top - r.top) / z}px`, width: `${wide}px`, height: `${tall}px` }); R.append(ghost);
      const all = this.grow(ghost, this.rects(to), true); to.style.visibility = 'hidden'; const end = () => { to.style.visibility = ''; ghost.remove(); }; all[0].onfinish = end; setTimeout(end, 460 * this.state.k + 200);
    };
    this.setState({ ...p, y: undefined, on: false, trail: o.trail.slice(0, -1) });
  }
  /* The lineup opens out of the middle of its row, over the page, so nothing below moves. */
  popUp(id, e) {
    if (e) e.stopPropagation(); const on = this.state.pop === id ? null : id;
    this.after = () => { const p = this.q('.pop')[0]; if (!p || this.calm) return; this.go(p, [{ clipPath: 'inset(0 50% 60% 50% round 16px)' }, { clipPath: 'inset(0 0% 0% 0% round 16px)' }], 380, 0, 'cubic-bezier(.6,0,.15,1)'); this.q('.pf', p).forEach((f, i) => { const d = 90 + Math.abs(i - 2) * 50; this.go(f.children[0], [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, d); this.go(f.children[1], [{ transform: 'translateY(-10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, d + 90); }); };
    this.setState({ pop: on });
  }
  /* Results join as the end of the list comes into view: no button. */
  watch() {
    const s = this.q('.sent')[0]; if (this.gio) this.gio.disconnect(); this.gio = null; if (!s || this.more <= this.state.rows) return;
    this.gio = new IntersectionObserver((es) => { if (!es.some((x) => x.isIntersecting)) return; this.gio.disconnect(); this.gio = null; const n = this.q('.rs').length; this.after = () => this.q('.rs').slice(n).forEach((r, i) => this.part1(r, i * 38)); this.setState((o) => ({ rows: o.rows + 10 })); }, { rootMargin: '0px 0px 160px 0px' }); this.gio.observe(s);
  }
  /* Point at a team in the bracket and its whole way through lights up. */
  trace(e) { const t = e.target.closest('[data-bt]'), id = t && e.pointerType !== 'touch' ? t.dataset.bt : ''; if (id === this.lit) return; this.lit = id; this.q('[data-bt]').forEach((x) => x.classList.toggle('hot', !!id && x.dataset.bt === id)); }
  playRound() {
    const steps = [-1, 0, 4, 6, 8, 10, 11, 12, 13, 14], i = steps.indexOf(this.state.br), had = new Set(this.q('.bt[data-key]').map((x) => x.dataset.key)); this.lit = null;
    this.after = () => this.q('.bt[data-key]').filter((x) => x.dataset.key && !had.has(x.dataset.key)).forEach((x, j) => { const p = this.q('.f', x)[0], d = (j % 8) * 45; if (p) this.go(p, [{ transform: 'scaleX(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, d); else [...x.children].forEach((c) => this.go(c, [{ transform: 'translateX(-46px)', opacity: 0 }, { opacity: 1, offset: .5 }, { transform: 'none' }], 520, 240 + d)); });
    this.setState({ br: steps[(i + 1) % steps.length], stage: 1 });
  }
