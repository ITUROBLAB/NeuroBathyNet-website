// Matched scientific comparisons from data/compare.json; lazy-loaded, transform-based sliders.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const fmt = (e) => `${e[0].toFixed(2)} m · ${e[1].toFixed(e[1] < 1 ? 2 : 1)}°`;
let data = null;
const loadData = async () => {
  if (!data) {
    const r = await fetch('data/compare.json');
    if (!r.ok) throw Error('compare.json');
    data = await r.json();
  }
  return data;
};

function preload(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(resolve);
    im.onerror = reject;
    im.src = src;
  });
}

class Slider {
  constructor(root, {hint = true, hintDelay = 0} = {}) {
    this.root = root;
    this.hintDelay = hintDelay;
    this.frame = root.querySelector('.cmp-frame');
    this.after = root.querySelector('.cmp-after');
    this.clip = root.querySelector('.cmp-before');
    this.before = root.querySelector('.cmp-before img');
    this.handle = root.querySelector('.cmp-handle');
    this.labels = {before: root.querySelector('.cmp-label.before'), after: root.querySelector('.cmp-label.after')};
    this.pos = 50;
    this.hinted = false;
    this.width = this.frame.getBoundingClientRect().width || 1;
    this.pending = null;
    new ResizeObserver(([e]) => { this.width = e.contentRect.width || 1; this.apply(); }).observe(this.frame);
    this.set(50);
    this.touched = false;
    const at = (ev) => {
      const r = this.frame.getBoundingClientRect();
      this.request((ev.clientX - r.left) / r.width * 100);
    };
    this.frame.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.target.closest('button')) return;
      this.dragging = this.touched = true; this.frame.setPointerCapture(ev.pointerId); this.frame.classList.add('dragging'); at(ev);
    });
    this.frame.addEventListener('pointermove', (ev) => { if (this.dragging) at(ev); });
    const stop = () => { this.dragging = false; this.frame.classList.remove('dragging'); };
    this.frame.addEventListener('pointerup', stop);
    this.frame.addEventListener('pointercancel', stop);
    this.handle.addEventListener('keydown', (ev) => {
      this.touched = true;
      const step = {ArrowLeft: -2, ArrowRight: 2, PageDown: -10, PageUp: 10}[ev.key];
      if (step) { ev.preventDefault(); this.set(this.pos + step); }
      if (ev.key === 'Home') { ev.preventDefault(); this.set(0); }
      if (ev.key === 'End') { ev.preventDefault(); this.set(100); }
    });
    if (hint) new IntersectionObserver(([e]) => { if (e.isIntersecting) this.hint(); }, {threshold: .55}).observe(this.frame);
  }

  request(p) {
    // Coalesce pointer events: one update per display frame.
    this.pending = p;
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = null; this.set(this.pending); });
  }

  set(p) {
    this.pos = Math.max(0, Math.min(100, p));
    this.apply();
    this.handle.setAttribute('aria-valuenow', Math.round(this.pos));
    this.handle.setAttribute('aria-valuetext', `${Math.round(this.pos)}% ${this.labels.before.textContent} shown`);
  }

  apply() {
    // Compositor-only: the clip window and its image move in opposite directions by the same amount.
    const x = this.pos / 100 * this.width;
    this.clip.style.transform = `translate3d(${x - this.width}px,0,0)`;
    this.before.style.transform = `translate3d(${this.width - x}px,0,0)`;
    this.handle.style.transform = `translate3d(${x - this.width / 2}px,0,0)`;
  }

  hint() {
    // One gentle sweep shows that the divider moves; skipped for reduced motion or after any interaction.
    if (this.hinted || reduce.matches || this.touched) return;
    this.hinted = true;
    const keys = [[0, 50], [650, 70], [1500, 30], [2200, 50]];
    let t0 = null;
    const ease = (u) => u * u * (3 - 2 * u);
    const tick = (now) => {
      if (this.touched) return;
      t0 ??= now;
      const t = now - t0;
      for (let i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          const [ta, a] = keys[i - 1], [tb, b] = keys[i];
          this.set(a + (b - a) * ease((t - ta) / (tb - ta)));
          return requestAnimationFrame(tick);
        }
      }
      this.set(50);
    };
    setTimeout(() => requestAnimationFrame(tick), this.hintDelay);
  }

  async show({before, after, beforeLabel, afterLabel, alt, aspect}) {
    const token = (this.token = (this.token || 0) + 1);
    await Promise.all([preload(before), preload(after)]);
    if (token !== this.token) return;                         // a newer selection won
    if (aspect) this.frame.style.aspectRatio = aspect;
    this.before.src = before; this.after.src = after;
    this.before.alt = ''; this.after.alt = alt;
    this.labels.before.textContent = beforeLabel; this.labels.after.textContent = afterLabel;
    this.handle.setAttribute('aria-label', `Divider between ${beforeLabel} (left) and ${afterLabel} (right)`);
  }
}

function tabs(container, items, render, labelOf) {
  const buttons = items.map((item, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(i === 0));
    labelOf(b, item);
    b.onclick = () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      render(item);
    };
    return b;
  });
  container.replaceChildren(...buttons);
}

async function startRegistration(reg) {
  const d = await loadData();
  const slider = new Slider(reg);
  const note = reg.querySelector('.cmp-note');
  let item = d.registration[0], against = 'gicp';
  const render = () => {
    const e = item.errors;
    slider.show({
      before: item.images[against], after: item.images.neurobathynet,
      beforeLabel: `${against === 'gicp' ? 'GICP' : 'Initial guess'} · ${fmt(e[against])}`,
      afterLabel: `NeuroBathyNet · ${fmt(e.neurobathynet)}`,
      alt: `${item.survey}: NeuroBathyNet aligns the revisit submap with the earlier submap; dashed outline marks the RTK reference`,
      aspect: `${item.size[0]} / ${item.size[1]}`,
    });
    note.textContent = `${item.survey} · ${item.context} · overlap ${Math.round(item.overlap * 100)}%`;
  };
  tabs(reg.querySelector('.cmp-tabs'), d.registration, (it) => { item = it; render(); }, (b, it) => {
    const im = document.createElement('img');
    im.src = it.images.thumb; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.width = 320; im.height = 180;
    const s = document.createElement('span'), k = document.createElement('small');
    s.textContent = it.survey;
    k.textContent = it.kind === 'batch' ? (it.name === 'wiggles_bank_batch_00033_00337' ? 'loop in the film' : 'SLAM loop closure') : 'test pair';
    b.append(im, s, k); b.title = `${it.survey} · ${it.context}`;
  });
  for (const b of reg.querySelectorAll('[data-against]')) b.onclick = () => {
    against = b.dataset.against;
    reg.querySelectorAll('[data-against]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  };
  render();
}

// Full-screen inspection: one dialog reused for both surveys, with its own divider (starting where the panel's was).
// Native full screen where the browser allows it; otherwise the dialog covers the window. Esc or Close returns.
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
class Viewer {
  constructor(dlg) {
    this.dlg = dlg;
    this.slider = new Slider(dlg, {hint: false});
    this.title = dlg.querySelector('.viewer-head h3');
    this.foot = dlg.querySelector('.viewer-foot');
    dlg.querySelector('.viewer-close').addEventListener('click', () => this.close());
    dlg.addEventListener('close', () => {
      document.documentElement.classList.remove('viewer-open');
      if (fsElement() === dlg) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      this.opener?.focus({preventScroll: true});
    });
    const onFs = () => { if (fsElement() !== dlg && this.wasFull && dlg.open) dlg.close(); this.wasFull = fsElement() === dlg; };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
  }

  open(panel, pos, opener) {
    const q = (sel) => panel.querySelector(sel);
    this.opener = opener;
    this.title.textContent = q('h3').textContent;
    this.foot.replaceChildren(q('.slam-rmse').cloneNode(true));
    document.documentElement.classList.add('viewer-open');
    this.dlg.showModal();
    const req = this.dlg.requestFullscreen || this.dlg.webkitRequestFullscreen;
    if (req) { try { Promise.resolve(req.call(this.dlg)).catch(() => {}); } catch { /* window-sized view */ } }
    this.slider.set(pos);
    this.slider.show({before: q('.cmp-before img').getAttribute('src'), after: q('.cmp-after').getAttribute('src'),
      beforeLabel: q('.cmp-label.before').textContent, afterLabel: q('.cmp-label.after').textContent, alt: q('.cmp-after').alt});
    this.slider.handle.focus({preventScroll: true});
  }

  close() { if (this.dlg.open) this.dlg.close(); }
}

async function startSlam(pair) {
  const dlg = document.querySelector('dialog.viewer');
  const viewer = dlg && dlg.showModal ? new Viewer(dlg) : null;
  [...pair.querySelectorAll('.slam-panel')].forEach((panel, i) => {
    for (const im of panel.querySelectorAll('img[data-src]')) im.src = im.dataset.src;   // loaded only near the section
    const slider = new Slider(panel, {hintDelay: i * 450});
    const expand = panel.querySelector('.cmp-expand');
    if (viewer) expand.addEventListener('click', () => viewer.open(panel, slider.pos, expand));
    else expand.hidden = true;
  });
}

// Initialise each comparison only when its section comes near the viewport (keeps the page load light).
for (const [id, start] of [['cmp-registration', startRegistration], ['cmp-slam', startSlam]]) {
  const el = document.getElementById(id);
  if (!el) continue;
  new IntersectionObserver(([e], obs) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    start(el).catch(() => { el.querySelector('.cmp-note').textContent = 'The local comparison images could not be loaded.'; });
  }, {rootMargin: '600px 0px'}).observe(el);
}

// BibTeX copy button.
const copy = document.querySelector('.bibtex button');
if (copy) copy.addEventListener('click', async () => {
  const text = document.querySelector('.bibtex code').textContent;
  try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
  catch { const range = document.createRange(); range.selectNodeContents(document.querySelector('.bibtex code')); getSelection().removeAllRanges(); getSelection().addRange(range); copy.textContent = 'Selected'; }
  setTimeout(() => { copy.textContent = 'Copy'; }, 1600);
});
