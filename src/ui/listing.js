/* /listing: the main Etsy photo only. Settings on the right, live photo on the left, download. */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'style') node.style.cssText = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c.nodeType ? c : document.createTextNode(c));
    return node;
  };
  const icon = (svg) => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = svg; return s; };

  const FIN_LABEL = { gold: 'Gold', rosegold: 'Rose gold', silver: 'Silver' };
  const PLASTIC_VERSION_KEY = 'hygp.plasticFinishVersions';
  const METAL_VERSION_KEY = 'hygp.metalFinishVersions';
  function loadVersionMap(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch {
      return {};
    }
  }
  const ICONS = {
    search: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m13.2 13.2 3.6 3.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    refresh: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 8A6 6 0 0 0 4.6 6.3M4.5 12a6 6 0 0 0 10.9 1.7M15.8 3.6v4.6h-4.6M4.2 16.4v-4.6h4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copy: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="7.25" y="7.25" width="9.5" height="9.5" rx="1.75"/><path d="M5.75 13.25h-.5a1.75 1.75 0 0 1-1.75-1.75V4.75a1.75 1.75 0 0 1 1.75-1.75h6.75a1.75 1.75 0 0 1 1.75 1.75v.5"/></svg>',
    copyDone: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5.5 10.25 3 3 6.25-6.5"/></svg>',
  };

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { return document.execCommand('copy'); } catch { return false; } finally { ta.remove(); }
    }
  }

  const state = {
    decision: null, frame: null, template: null, sideOrder: null,
    fonts: [], phoneFont: 'Roboto', presets: [], backgroundFiles: [], lifestyle: [], localPatterns: [],
    collections: [], collection: null, patternsBy: new Map(), search: '', loadingPatterns: false, patternError: '',
    applyTo: 'all', // 'all' | collar index: what pattern clicks and the size slider change
    plasticFinishVersions: loadVersionMap(PLASTIC_VERSION_KEY),
    metalFinishVersions: loadVersionMap(METAL_VERSION_KEY),
    openFonts: new Set(), // collar indexes whose lettering grid is open
  };
  const patternLabels = new Map();

  // The same studio on other mockups: route -> template, each with its own saved design (?page=).
  // Everything below adapts to the template's slot count, not to the route.
  const PAGES = {
    'dog-harness': { id: 'dog-harness', template: 'dog-harness', label: 'Dog harness', defaultBackground: 'photo', noEngraving: ['collar'], fixedHardware: 'Black plastic · Silver links' },
    'martingale-collar': { id: 'martingale-collar', template: 'martingale-collar', label: 'Martingale collar', defaultBackground: 'photo', noEngraving: ['collar'], hardwareOnly: true },
    'single-collar': { id: 'single', template: 'single-collar' }, // one collar, front view
    'single-collar-side': { id: 'side', template: 'single-collar-side' }, // one collar, side view
    'single-collar-three-quarter': { id: 'three-quarter', template: 'single-collar-three-quarter' }, // side three-quarter view
    'single-collar-back': { id: 'back', template: 'single-collar-back' }, // Back (buckle behind) (psdFiles)
    'single-collar-angled': { id: 'angled', template: 'single-collar-angled' }, // Angled (keeper in front) (psdFiles)
    'single-collar-low-side': { id: 'low-side', template: 'single-collar-low-side', noEngraving: ['collar'] }, // Low side (buckle left) (psdFiles)
    'single-collar-stack': { id: 'stack', template: 'single-collar-stack' }, // Three collars, stacked (PSD (10), separate copy from /listing's)
    'single-collar-buckle-front': { id: 'buckle-front', template: 'single-collar-buckle-front' }, // Front (buckle forward) (PSD (4))
    'single-collar-pair-stacked': { id: 'pair-stacked', template: 'single-collar-pair-stacked', noEngraving: ['top'] }, // Two collars, stacked (PSD (11))
    'single-collar-pair-angled': { id: 'pair-angled', template: 'single-collar-pair-angled' }, // Two collars, angled (PSD (6))
    'single-collar-flat': { id: 'flat', template: 'single-collar-flat' },
    'single-collar-flat-pair': { id: 'flat-pair', template: 'single-collar-flat-pair' },
    'plastic-blender-preview': { id: 'plastic', template: 'plastic-blender-preview', label: 'Plastic collar', defaultBackground: 'photo', noEngraving: ['collar'] },
    'single-collar-diagonal': { id: 'diagonal', template: 'single-collar-diagonal' },
    'single-collar-how-to-measure': { id: 'how-to-measure', template: 'single-collar-how-to-measure', label: 'How to measure', background: 'photo' },
  };
  // /single-collar holds every single-collar view; ?view= picks one (the old side / three-quarter routes redirect here)
  const VIEWS = { default: 'single-collar', side: 'single-collar-side', 'three-quarter': 'single-collar-three-quarter', 'back': 'single-collar-back', 'angled': 'single-collar-angled', 'low-side': 'single-collar-low-side', 'stack': 'single-collar-stack', 'buckle-front': 'single-collar-buckle-front', 'pair-stacked': 'single-collar-pair-stacked', 'pair-angled': 'single-collar-pair-angled', flat: 'single-collar-flat', 'flat-pair': 'single-collar-flat-pair', diagonal: 'single-collar-diagonal', plastic: 'plastic-blender-preview', 'how-to-measure': 'single-collar-how-to-measure' };
  const DOG_BUCKLES = { plastic: 'Plastic', metal: 'Metal' };
  const CAT_BUCKLES = { plastic: 'Plastic', breakaway: 'Breakaway', metal: 'Metal' };
  const COLLAR_ANGLE_VIEWS = { 'three-quarter': 'Three-quarter', front: 'Front', side: 'Side', back: 'Back' };
  const HARNESS_VIEWS = { 'three-quarter': 'Three-quarter', front: 'Front', side: 'Buckle side', inside: 'Inside' };
  const LEASH_VIEWS = { 'three-quarter': 'Three-quarter', top: 'Top', clasp: 'Clasp', side: 'Side' };
  const routeName = location.pathname.replace(/^\/|\/$/g, '');
  const review = routeName === 'review';
  const cat = routeName === 'cat-collar';
  const dog = routeName === 'single-collar';
  const martingale = routeName === 'martingale-collar';
  const harness = routeName === 'dog-harness';
  const leash = routeName === 'dog-leash';
  const params = new URLSearchParams(location.search);
  const reviewProduct = params.get('product') === 'cat' ? 'cat' : 'dog';
  const reviewBucklesFor = (prod) => (prod === 'cat' ? CAT_BUCKLES : DOG_BUCKLES);
  const metalViews = { a: 'Front A', c: 'Front C' };
  const reviewState = {
    product: reviewProduct,
    metalView: Object.hasOwn(metalViews, params.get('view')) ? params.get('view') : 'a',
    buckle: Object.hasOwn(reviewBucklesFor(reviewProduct), params.get('buckle')) ? params.get('buckle') : 'plastic',
  };
  const isMetalReview = () => review && reviewState.buckle === 'metal';
  const reviewTemplate = () => {
    if (reviewState.product === 'cat') {
      const suffix = isMetalReview() && reviewState.metalView === 'a' ? '-a' : '';
      return `cat-collar-${reviewState.buckle}-front${suffix}`;
    }
    return isMetalReview() ? `dog-collar-metal-front-${reviewState.metalView}` : 'dog-collar-plastic-front';
  };
  const reviewViewLabel = () => isMetalReview() ? metalViews[reviewState.metalView] : 'Front';
  const reviewLabel = () => (reviewState.product === 'dog'
    ? `Dog collar · ${DOG_BUCKLES[reviewState.buckle]} · ${reviewViewLabel()}`
    : `Cat collar · ${CAT_BUCKLES[reviewState.buckle]} · ${reviewViewLabel()}`);
  const isBreakaway = () => (cat && buckleKey === 'breakaway') || (review && reviewState.product === 'cat' && reviewState.buckle === 'breakaway');
  function metalViewPicker() {
    if (!review) return null;
    if (!isMetalReview()) {
      const id = reviewTemplate();
      return el('a', { class: 'help', download: id + '.psd', href: `/files/poc/templates/${id}/${id}.psd` }, 'Download front PSD');
    }
    const selected = reviewState.metalView;
    const views = el('div', { class: 'seg full', role: 'radiogroup', 'aria-label': 'Metal collar view' },
      Object.entries(metalViews).map(([key, label]) => el('button', {
        type: 'button', role: 'radio', class: key === selected ? 'on' : '',
        'aria-checked': String(key === selected),
        onclick: () => { if (key !== reviewState.metalView) applyReviewSelection({ metalView: key }); },
      }, label)));
    const id = reviewTemplate();
    const psd = id + '.psd';
    const folder = reviewState.product === 'dog' ? 'dog-collar-metal-front' : id;
    return el('div', { class: 'field' }, el('span', { class: 'label' }, 'Metal collar view'), views,
      el('a', { class: 'help', download: psd, href: `/files/poc/templates/${folder}/${psd}` },
        `Download ${metalViews[selected]} source PSD`));
  }
  const reviewBuckleSection = () => {
    if (!review) return null;
    const buckles = reviewBucklesFor(reviewState.product);
    const buckleEntries = Object.entries(buckles);
    const buckleBtns = buckleEntries.length === 2
      ? el('div', { class: 'seg full', role: 'radiogroup', 'aria-label': 'Buckle type' },
          buckleEntries.map(([key, text]) => el('button', {
            type: 'button',
            class: reviewState.buckle === key ? 'on' : '',
            role: 'radio',
            'aria-checked': String(reviewState.buckle === key),
            onclick: () => { if (reviewState.buckle !== key) applyReviewSelection({ buckle: key }); },
          }, text)))
      : el('div', { class: 'finish-opts', role: 'radiogroup', 'aria-label': 'Buckle type' },
          buckleEntries.map(([key, text]) => el('button', {
            type: 'button',
            class: `finish ${reviewState.buckle === key ? 'on' : ''}`,
            role: 'radio',
            'aria-checked': String(reviewState.buckle === key),
            onclick: () => { if (reviewState.buckle !== key) applyReviewSelection({ buckle: key }); },
          }, el('strong', {}, text), el('small', {}, reviewState.buckle === key ? '✓ Selected' : 'Choose'))));
    return el('div', { class: 'field' }, el('span', { class: 'label' }, 'Buckle'), buckleBtns);
  };
  const buckleKey = cat && Object.hasOwn(CAT_BUCKLES, params.get('buckle')) ? params.get('buckle') : 'plastic';
  const views = (cat || martingale) ? COLLAR_ANGLE_VIEWS : harness ? HARNESS_VIEWS : leash ? LEASH_VIEWS : VIEWS;
  const defaultView = (cat || martingale || harness || leash) ? 'three-quarter' : 'default';
  const requestedView = params.get('view');
  const viewKey = Object.hasOwn(views, requestedView) ? requestedView : defaultView;
  const catTemplate = viewKey === 'three-quarter' ? `cat-collar-${buckleKey}` : `cat-collar-${buckleKey}-${viewKey}`;
  const martingaleTemplate = viewKey === 'three-quarter' ? 'martingale-collar' : `martingale-collar-${viewKey}`;
  const harnessTemplate = viewKey === 'three-quarter' ? 'dog-harness' : `dog-harness-${viewKey}`;
  const leashTemplate = viewKey === 'three-quarter' ? 'dog-leash' : `dog-leash-${viewKey}`;
  const pageDef = review
    ? { id: 'review', template: reviewTemplate(), label: reviewLabel(), defaultBackground: 'photo', noEngraving: isMetalReview() ? [] : ['collar'] }
    : cat
      ? { id: catTemplate, template: catTemplate, label: `Cat collar · ${CAT_BUCKLES[buckleKey]} · ${COLLAR_ANGLE_VIEWS[viewKey]}`, defaultBackground: 'photo', noEngraving: ['collar'] }
    : martingale
      ? { id: martingaleTemplate, template: martingaleTemplate, label: `Martingale collar · ${COLLAR_ANGLE_VIEWS[viewKey]}`, defaultBackground: 'photo', noEngraving: ['collar'], hardwareOnly: true }
      : harness
        ? { id: harnessTemplate, template: harnessTemplate, label: `Dog harness · ${HARNESS_VIEWS[viewKey]}`, defaultBackground: 'photo', noEngraving: ['collar'], fixedHardware: 'Black plastic · Silver links' }
        : leash
          ? { id: leashTemplate, template: leashTemplate, label: `Dog leash · ${LEASH_VIEWS[viewKey]}`, defaultBackground: 'photo', noEngraving: ['collar'], hardwareOnly: true }
          : PAGES[dog ? VIEWS[viewKey] : routeName];
  if (cat || dog || martingale || harness || leash) {
    const pickerWrap = document.createElement('div');
    pickerWrap.style.cssText = 'margin-left:auto;display:flex;align-items:center;gap:14px;';
    const buildUrl = (nextBuckle, nextView) => {
      const q = new URLSearchParams();
      if (cat && nextBuckle !== 'plastic') q.set('buckle', nextBuckle);
      if (nextView !== defaultView) q.set('view', nextView);
      const qs = q.toString();
      return qs ? `/${routeName}?${qs}` : `/${routeName}`;
    };
    if (cat) {
      const buckleLabel = document.createElement('label');
      buckleLabel.className = 'view-picker';
      buckleLabel.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:13px;';
      const buckleSelect = document.createElement('select');
      buckleSelect.setAttribute('aria-label', 'Cat collar buckle');
      for (const [key, text] of Object.entries(CAT_BUCKLES)) {
        buckleSelect.append(new Option(text, key, false, key === buckleKey));
      }
      buckleSelect.onchange = () => { location.assign(buildUrl(buckleSelect.value, viewKey)); };
      buckleLabel.append('Buckle', buckleSelect);
      pickerWrap.append(buckleLabel);
    }
    const label = document.createElement('label');
    label.className = 'view-picker';
    label.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:13px;';
    const select = document.createElement('select');
    select.setAttribute('aria-label', harness ? 'Harness view' : leash ? 'Leash view' : 'Collar view');
    const options = (cat || martingale)
      ? Object.entries(COLLAR_ANGLE_VIEWS)
      : harness
        ? Object.entries(HARNESS_VIEWS)
        : leash
          ? Object.entries(LEASH_VIEWS)
          : [['side', 'Side'], ['three-quarter', 'Three-quarter'], ['back', 'Back (buckle behind)'], ['angled', 'Angled (keeper in front)'], ['low-side', 'Low side (buckle left)'], ['stack', 'Three collars, stacked'], ['buckle-front', 'Front (buckle forward)'], ['pair-stacked', 'Two collars, stacked'], ['pair-angled', 'Two collars, angled'], ['flat', 'Flat (buckle closed)'], ['flat-pair', 'Two collars, flat and open'], ['diagonal', 'Diagonal repeat'], ['plastic', 'Plastic collar'], ['how-to-measure', 'How to measure']];
    for (const [key, text] of options) {
      select.append(new Option(text, key, false, key === viewKey));
    }
    if (viewKey === 'default') select.selectedIndex = -1;
    select.onchange = () => { location.assign(buildUrl(buckleKey, select.value)); };
    label.append('View', select);
    pickerWrap.append(label);
    document.querySelector('header.bar')?.append(pickerWrap);
  }
  const PAGE = pageDef
    ? { id: pageDef.id, frame: { id: pageDef.id, label: pageDef.label || 'Main photo', template: pageDef.template, background: pageDef.background || 'decision' } }
    : null;
  const pageQuery = PAGE ? `?page=${PAGE.id}` : '';

  /* ---------------- api / status ---------------- */
  async function api(path, body) {
    const res = await fetch(path, body === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  let statusTimer = null;
  function setStatus(text, kind = '') {
    const s = $('#status');
    s.textContent = text;
    s.className = `status ${kind} ${text ? 'show' : ''}`;
    clearTimeout(statusTimer);
    if (kind !== 'err') statusTimer = setTimeout(() => { s.className = 'status'; }, 2600);
  }

  /* ---------------- collars, top to bottom as they appear in the photo ---------------- */
  function collars() {
    const roles = MockupPlan.assignFinishes(state.decision.listing.centerColor, state.sideOrder);
    const list = Object.values(state.template.slots)
      .filter((s) => s.collar != null)
      .map((s) => ({ index: s.collar, label: s.label, short: s.label.replace(/ collar$/i, ''), role: s.role, finish: roles[s.role] }));
    if (list.length === 2) {
      if (state.template.id === 'single-collar-pair-angled') {
        // In pair-angled, slot index 1 is visually upper/right (Top) and index 0 is lower/left (Bottom).
        const [lower, upper] = list;
        upper.label = 'Top collar';
        upper.short = 'Top';
        lower.label = 'Bottom collar';
        lower.short = 'Bottom';
        return [upper, lower];
      }
      // Two-collar views only have Top and Bottom positions even if the template slot is named "middle".
      list[1].label = 'Bottom collar';
      list[1].short = 'Bottom';
    }
    return list;
  }
  const single = () => collars().length === 1;
  // Collars whose buckle this view shows without engraving (seen end-on; see
  // templates/engraving-surfaces.json): they get no name controls. Every other page: all collars.
  const engraved = () => {
    const off = (pageDef && pageDef.noEngraving) || [];
    const slots = state.template.slots;
    return collars().filter((c) => !off.includes(Object.keys(slots).find((k) => slots[k].collar === c.index)));
  };

  /* ---------------- render ---------------- */
  let inFlight = 0;
  let idleWaiters = [];
  let busyTimer = null;
  let firstDone = false;

  function setBusy(on, text) {
    clearTimeout(busyTimer);
    const b = $('#busy');
    if (!on) { b.classList.remove('on'); return; }
    $('#busyText').textContent = text;
    // quick updates (names, lettering) finish before the loader would even appear
    busyTimer = setTimeout(() => b.classList.add('on'), firstDone ? 280 : 0);
  }

  async function render() {
    inFlight++;
    setBusy(true, firstDone ? 'Updating photo…' : 'Loading photo… the first time takes a moment');
    try {
      const plan = MockupPlan.planFrame(state.frame, state.template, state.decision, state.sideOrder);
      const plasticFinishVersion = currentFinishVersion(plasticVersions(), state.plasticFinishVersions, state.decision.listing.centerColor);
      const metalFinishVersion = currentFinishVersion(metalVersions(), state.metalFinishVersions, state.decision.listing.centerColor);
      const r = await RenderClient.renderPlan(plan, state.template, state.decision.patternFile, {
        mode: 'final',
        plasticFinishVersion: plasticFinishVersion?.id,
        metalFinishVersion: metalFinishVersion?.id,
      });
      if (r) {
        const c = $('#photo');
        if (review && r.image.width > r.image.height) {
          const tmp = document.createElement('canvas');
          tmp.width = r.image.width;
          tmp.height = r.image.height;
          tmp.getContext('2d').putImageData(r.image, 0, 0);
          const sq = squareCanvas(tmp);
          if (c.width !== sq.width) c.width = sq.width;
          if (c.height !== sq.height) c.height = sq.height;
          c.getContext('2d').drawImage(sq, 0, 0);
        } else {
          if (c.width !== r.image.width) c.width = r.image.width;
          if (c.height !== r.image.height) c.height = r.image.height;
          c.getContext('2d').putImageData(r.image, 0, 0);
        }
        if (!firstDone) $('#stage').classList.add('ready');
        firstDone = true;
        $('#dlPng').disabled = false;
      }
      $('#fail').hidden = true;
    } catch (err) {
      console.error(err);
      // a failed first load leaves an empty stage: say what happened and offer a retry
      if (!firstDone) $('#fail').hidden = false;
      else setStatus('Could not update the photo. Check your connection and try again.', 'err');
    } finally {
      inFlight--;
      if (!inFlight) {
        setBusy(false);
        idleWaiters.splice(0).forEach((fn) => fn());
      }
    }
  }
  const idle = () => (inFlight ? new Promise((resolve) => idleWaiters.push(resolve)) : Promise.resolve());

  let saveTimer = null;
  function changed({ rerender = true } = {}) {
    if (rerender) render();
    updateSummaries();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await api(`/api/decision${pageQuery}`, state.decision); } catch (err) { setStatus(err.message, 'err'); }
    }, 700);
  }

  /* ---------------- compare with the original photo (drag the divider) ---------------- */
  let split = 0.5;
  async function loadOrigImage() {
    const src = `/files/${encodeURI(state.template.base)}`;
    if (!review || state.template.width <= state.template.height) {
      $('#orig').src = src;
      return;
    }
    const img = await RenderClient.loadImage(src);
    const tmp = document.createElement('canvas');
    tmp.width = state.template.width;
    tmp.height = state.template.height;
    tmp.getContext('2d').drawImage(img, 0, 0, tmp.width, tmp.height);
    $('#orig').src = squareCanvas(tmp).toDataURL('image/jpeg', 0.92);
  }
  function setView(view) {
    const compare = view === 'compare';
    $$('.preview-top .seg button').forEach((b) => { const on = b.dataset.view === view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $('#compare').hidden = !compare;
    if (compare && !$('#orig').getAttribute('src')) loadOrigImage();
    if (compare) setSplit(split);
  }
  function setSplit(f) {
    split = Math.max(0, Math.min(1, f));
    $('#origWrap').style.clipPath = `inset(0 ${(1 - split) * 100}% 0 0)`;
    $('#handle').style.left = `${split * 100}%`;
    $('#handle').setAttribute('aria-valuenow', String(Math.round(split * 100)));
    $('#compare').classList.toggle('edge-left', split < 0.14);
    $('#compare').classList.toggle('edge-right', split > 0.86);
  }
  function wireCompare() {
    const cmp = $('#compare');
    let dragging = false;
    const move = (e) => { const r = cmp.getBoundingClientRect(); setSplit((e.clientX - r.left) / r.width); };
    cmp.addEventListener('pointerdown', (e) => { dragging = true; cmp.setPointerCapture(e.pointerId); cmp.classList.add('dragging'); move(e); });
    cmp.addEventListener('pointermove', (e) => { if (dragging) move(e); });
    const stop = () => { dragging = false; cmp.classList.remove('dragging'); };
    cmp.addEventListener('pointerup', stop);
    cmp.addEventListener('pointercancel', stop);
    $('#handle').addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.1 : 0.02;
      if (e.key === 'ArrowLeft') { setSplit(split - step); e.preventDefault(); }
      if (e.key === 'ArrowRight') { setSplit(split + step); e.preventDefault(); }
    });
    $$('.preview-top .seg button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  }

  /* ---------------- download ---------------- */
  function slug(text) {
    return String(text || 'listing').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'listing';
  }

  function squareCanvas(src) {
    if (src.width <= src.height) return src;
    const { size, left, top, padTop, padBottom } = MockupCore.squareFrame(src.width, src.height, state.template);
    let tall = src;
    if (padTop || padBottom) {
      const pixels = src.getContext('2d').getImageData(0, 0, src.width, src.height);
      const extended = MockupCore.extendPhotoRows(pixels, padTop, padBottom);
      tall = document.createElement('canvas');
      tall.width = extended.width;
      tall.height = extended.height;
      tall.getContext('2d').putImageData(new ImageData(extended.data, extended.width, extended.height), 0, 0);
    }
    const out = document.createElement('canvas');
    out.width = out.height = src.width;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tall, left, top, size, size, 0, 0, out.width, out.height);
    return out;
  }

  const DL_PREFS = 'listing-download';
  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(DL_PREFS)) || {}; } catch { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(DL_PREFS, JSON.stringify(p)); } catch { /* private mode: fine */ }
  }

  async function openDownload() {
    const dlg = $('#dlDialog');
    const prefs = loadPrefs();
    const form = dlg.querySelector('form');
    if (prefs.shape) form.elements.shape.value = prefs.shape;
    if (prefs.type) form.elements.type.value = prefs.type;
    await idle(); // thumbnails and file come from the finished photo
    const photo = $('#photo');
    const small = document.createElement('canvas');
    small.width = 240; small.height = Math.round((240 * photo.height) / photo.width);
    small.getContext('2d').drawImage(photo, 0, 0, small.width, small.height);
    const original = $('#thumbOriginal');
    original.width = small.width;
    original.height = small.height;
    original.getContext('2d').drawImage(small, 0, 0);
    $('#thumbSquare').getContext('2d').drawImage(squareCanvas(small), 0, 0, 240, 240);
    dlg.returnValue = '';
    dlg.showModal();
  }

  function finishOptionInfo(versions, savedMap, finish, name) {
    const selected = currentFinishVersion(versions, savedMap, finish);
    const idx = selected ? versions.findIndex((v) => v.id === selected.id) : -1;
    return {
      label: idx >= 0 ? `option-${idx + 1} (${selected.label.toLowerCase()})` : null,
      tag: idx >= 0 ? `${name}-option-${idx + 1}` : name,
    };
  }

  function reviewCaptionMeta() {
    const product = reviewState.product === 'dog' ? 'dog collar' : 'cat collar';
    const finish = state.decision.listing.centerColor;
    const layered = state.template?.layered;
    const pVersions = plasticVersions();
    const mVersions = metalVersions();
    const hasPlastic = pVersions.length > 0 && !!layered?.plasticFinishRamps?.[finish];
    const hasMetal = mVersions.length > 0 && !!layered?.finishRamps?.[finish];
    const view = isMetalReview() ? ' - ' + reviewViewLabel() : '';
    const variantLine = `variant - ${product} - ${reviewState.buckle}${view}`;

    if (hasPlastic && hasMetal) {
      const plasticName = finish === 'silver' ? 'white' : finish;
      const p = finishOptionInfo(pVersions, state.plasticFinishVersions, finish, plasticName);
      const m = finishOptionInfo(mVersions, state.metalFinishVersions, finish, finish);
      return {
        lines: [
          variantLine,
          `plastic (${plasticName}): ${p.label || plasticName}`,
          `metal (${finish}): ${m.label || finish}`,
        ],
        fileTag: `${reviewTemplate()}-plastic-${p.tag}-metal-${m.tag}`,
      };
    }

    const usePlastic = hasPlastic;
    const finishName = usePlastic && finish === 'silver' ? 'white' : finish;
    const opt = hasPlastic || hasMetal
      ? finishOptionInfo(
          usePlastic ? pVersions : mVersions,
          usePlastic ? state.plasticFinishVersions : state.metalFinishVersions,
          finish,
          finishName,
        )
      : { label: null, tag: finishName };
    return {
      lines: [variantLine, opt.label ? `${finishName}: ${opt.label}` : finishName],
      fileTag: `${reviewTemplate()}-${opt.tag}`,
    };
  }

  function withReviewCaption(src) {
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(src, 0, 0);
    const { lines } = reviewCaptionMeta();
    const scale = out.width / 3000;
    const fontSize = Math.round(52 * scale);
    const lineH = Math.round(70 * scale);
    const padX = Math.round(40 * scale);
    const padY = Math.round(28 * scale);
    const margin = Math.round(72 * scale);
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const boxW = maxW + padX * 2;
    const boxH = lines.length * lineH + padY * 2 - Math.round(14 * scale);
    const bx = margin;
    const by = out.height - margin - boxH;
    const r = Math.round(24 * scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.14)';
    ctx.lineWidth = Math.max(1, Math.round(2 * scale));
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      ctx.fillText(line, bx + padX, by + padY + i * lineH);
    });
    return out;
  }

  async function download(shape, type) {
    const btn = $('#dlPng');
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = inFlight ? 'Finishing…' : 'Preparing…';
    try {
      await idle(); // never download a frame that is still being updated
      const photo = $('#photo');
      const framed = shape === 'square' ? squareCanvas(photo) : photo;
      const canvas = review ? withReviewCaption(framed) : framed;
      let blob;
      let out = canvas;
      if (type === 'image/webp') {
        const enc = await window.DownloadWebp.encodeUnder(canvas);
        blob = enc.blob;
        out = enc.canvas;
      } else {
        blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the photo'))), type, 0.95));
      }
      const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
      const photoName = review ? reviewCaptionMeta().fileTag : cat ? catTemplate : 'main-photo';
      const a = el('a', { href: URL.createObjectURL(blob), download: `${slug(state.decision.patternLabel)}-${photoName}${shape === 'square' ? '-square' : ''}.${ext}` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      const size = type === 'image/webp' ? window.DownloadWebp.formatBytes(blob.size) : `${(blob.size / 1048576).toFixed(1)} MB`;
      setStatus(`Downloaded ${out.width} × ${out.height} ${ext.toUpperCase()} · ${size}`, 'ok');
    } catch (err) {
      setStatus(err.message, 'err');
    } finally {
      btn.innerHTML = label;
      btn.disabled = false;
    }
  }

  function wireDownload() {
    const dlg = $('#dlDialog');
    $('#dlPng').addEventListener('click', openDownload);
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'download') return;
      const form = dlg.querySelector('form');
      const prefs = { shape: form.elements.shape.value, type: form.elements.type.value };
      savePrefs(prefs);
      download(prefs.shape, prefs.type);
    });
    // click on the dimmed backdrop closes
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
  }

  /* ---------------- 1. pattern ---------------- */
  function patternLabel(file) {
    const d = state.decision;
    const legacy = /^cache\/legacy\/(.+)\.png$/.exec(file || '');
    if (legacy) return `Legacy ${legacy[1]}`;
    return patternLabels.get(file) || (file === d.patternFile && d.patternLabel) || file.split('/').pop().replace(/\.[^.]+$/, '');
  }

  /* legacy patterns: only numbers and a 20 mm print TIFF; the server cuts the strap and a thumbnail */
  const LEGACY_PAGE = 60;
  const legacyPattern = (n) => ({ file: `cache/legacy/${n}.png`, label: `Legacy ${n}`, thumb: `/files/cache/legacy/${encodeURIComponent(n)}.thumb.jpg` });

  async function selectSource(source) {
    state.source = source;
    state.search = '';
    state.legacyLimit = LEGACY_PAGE;
    if (source === 'legacy' && !state.legacyNames) {
      state.loadingPatterns = true;
      renderPattern();
      try { state.legacyNames = (await api('/api/legacy-patterns')).names; } catch (err) { state.patternError = `Legacy patterns unavailable (${err.message}).`; state.legacyNames = []; }
      state.loadingPatterns = false;
    }
    renderPattern();
  }
  const currentPatternFor = (index) => MockupPlan.patternForCollar(state.decision, index);
  const scaleFor = (index) => MockupPlan.patternScaleForCollar(state.decision, index, state.template);
  const sizeWord = (v) => (Math.abs(v - 1) < 0.025 ? 'Standard' : `${Math.round(v * 100)}%`);

  async function loadCollections() {
    try {
      state.collections = (await api('/api/collections')).collections;
      const def = state.collections.find((c) => c.isDefault) || state.collections[0];
      await selectCollection(def ? def.id : 'local');
    } catch (err) {
      state.patternError = `Store collections unavailable (${err.message}). Showing local files.`;
      await selectCollection('local');
    }
  }

  async function selectCollection(id) {
    state.collection = id;
    state.search = '';
    if (id !== 'local' && !state.patternsBy.has(id)) {
      state.loadingPatterns = true;
      renderPattern();
      try {
        const list = (await api(`/api/collections/${id}/patterns${pageQuery}`)).patterns;
        state.patternsBy.set(id, list);
        list.forEach((p) => patternLabels.set(p.file, p.label));
      } catch (err) { state.patternError = err.message; }
      state.loadingPatterns = false;
    }
    renderPattern();
  }

  // { list: tiles to show, total: how many match }
  function visiblePatterns() {
    const q = state.search.trim().toLowerCase();
    if (state.source === 'legacy') {
      const names = state.legacyNames || [];
      const hits = q ? names.filter((n) => n.toLowerCase().includes(q.replace(/^legacy\s*/, ''))) : names;
      return { list: hits.slice(0, state.legacyLimit || LEGACY_PAGE).map(legacyPattern), total: hits.length };
    }
    const list = state.collection === 'local' ? state.localPatterns : state.patternsBy.get(state.collection) || [];
    const hits = q ? list.filter((p) => p.label.toLowerCase().includes(q)) : list;
    return { list: hits, total: hits.length };
  }

  // drop per-collar overrides that no longer differ from the shared value
  function tidyPerCollar() {
    const d = state.decision;
    if (d.collarPatterns && d.collarPatterns.every((f) => !f || f === d.patternFile)) delete d.collarPatterns;
    if (d.collarPatternScales && d.collarPatternScales.every((s) => !s || Math.abs(s - (d.patternScale || 1)) < 0.001)) delete d.collarPatternScales;
  }

  function pickPattern(p) {
    const d = state.decision;
    patternLabels.set(p.file, p.label);
    if (state.applyTo === 'all') {
      d.patternFile = p.file;
      d.patternLabel = p.label;
      delete d.collarPatterns;
    } else {
      const i = state.applyTo;
      d.collarPatterns = d.collarPatterns || [null, null, null];
      // the middle collar names the listing (the leash in the other photos follows it),
      // so the other collars keep what they show now
      if (i === 1) {
        d.collarPatterns = d.collarPatterns.map((f, k) => (k === 1 ? null : f || d.patternFile));
        d.patternFile = p.file; d.patternLabel = p.label;
      } else {
        d.collarPatterns[i] = p.file;
      }
    }
    tidyPerCollar();
    renderPatternGrid();
    renderApplyRow();
    changed();
  }

  function setSize(v) {
    const d = state.decision;
    if (state.applyTo === 'all') {
      d.patternScale = v;
      delete d.collarPatternScales;
    } else {
      d.collarPatternScales = d.collarPatternScales || [null, null, null];
      d.collarPatternScales[state.applyTo] = v;
    }
    tidyPerCollar();
    renderApplyRow();
    renderSizeReset();
    changed();
  }

  function isActivePattern(file) {
    if (state.applyTo === 'all') return !state.decision.collarPatterns && state.decision.patternFile === file;
    return currentPatternFor(state.applyTo) === file;
  }

  function patternTile(p) {
    const sku = p.label;
    const copyBtn = el('button', {
      class: 'pat-copy', type: 'button', title: 'Copy SKU', 'aria-label': `Copy SKU: ${sku}`,
      onclick: async (e) => {
        e.stopPropagation();
        const ok = await copyText(sku);
        const ico = copyBtn.querySelector('.ico');
        if (!ok || !ico) return;
        copyBtn.classList.add('copied');
        ico.innerHTML = ICONS.copyDone;
        window.setTimeout(() => {
          copyBtn.classList.remove('copied');
          ico.innerHTML = ICONS.copy;
        }, 1200);
      },
    }, icon(ICONS.copy));
    return el('div', { class: `pat ${isActivePattern(p.file) ? 'on' : ''}`, title: sku },
      el('span', { class: 'pat-img' },
        el('button', {
          class: 'pat-pick', type: 'button', 'aria-label': sku,
          onclick: () => pickPattern(p),
        }, el('img', { src: p.thumb || `/files/${encodeURI(p.file)}`, alt: '', loading: 'lazy', decoding: 'async' })),
        copyBtn),
      el('span', { class: 'pat-name' }, sku));
  }

  function renderPatternGrid() {
    const grid = $('#patGrid');
    if (!grid) return;
    const { list, total } = visiblePatterns();
    const note = $('#patCount');
    if (state.loadingPatterns) {
      grid.replaceChildren(...Array.from({ length: 8 }, () => el('span', { class: 'pat skeleton' }, el('span', { class: 'pat-img' }), el('span', { class: 'pat-name' }))));
      if (note) note.textContent = 'Loading…';
      return;
    }
    const more = total > list.length ? el('button', {
      class: 'btn small more-pats', type: 'button',
      onclick: () => { state.legacyLimit = (state.legacyLimit || LEGACY_PAGE) + LEGACY_PAGE; renderPatternGrid(); },
    }, `Show more (${total - list.length} left)`) : null;
    grid.replaceChildren(...(list.length ? list.map(patternTile) : [el('p', { class: 'empty' }, state.search ? 'No pattern matches that search.' : 'No patterns here.')]), ...(more ? [more] : []));
    const legacy = state.source === 'legacy';
    if (note) note.textContent = `${total} ${legacy ? 'legacy ' : ''}pattern${total === 1 ? '' : 's'}${legacy && !state.search ? ' · search by number' : ''}`;
  }

  // the target picker: All collars / Top / Middle / Bottom, each showing what it has now
  function renderApplyRow() {
    const row = $('#applyRow');
    if (!row) return;
    const d = state.decision;
    const mixed = !!(d.collarPatterns || d.collarPatternScales);
    const opts = [{ id: 'all', label: 'All collars', sub: mixed ? 'Mixed' : patternLabel(d.patternFile) }]
      .concat(collars().map((c) => ({
        id: c.index, label: c.short, finish: c.finish,
        sub: patternLabel(currentPatternFor(c.index)) + (Math.abs(scaleFor(c.index) - (d.patternScale || 1)) > 0.001 ? ` · ${sizeWord(scaleFor(c.index))}` : ''),
      })));
    row.replaceChildren(...opts.map((o) => el('button', {
      class: `apply ${state.applyTo === o.id ? 'on' : ''}`, type: 'button', 'aria-pressed': String(state.applyTo === o.id),
      onclick: () => { state.applyTo = o.id; renderApplyRow(); renderPatternGrid(); renderSize(); },
    }, el('strong', {}, el('i', { class: `metal ${o.finish || 'all'}` }), o.label), el('small', {}, o.sub))));
  }

  function renderSizeReset() {
    const slot = $('#sizeReset');
    if (!slot) return;
    const d = state.decision;
    const i = state.applyTo;
    const overridden = i !== 'all' && d.collarPatternScales && d.collarPatternScales[i];
    slot.replaceChildren(...(overridden ? [el('button', {
      class: 'link', type: 'button',
      onclick: () => { d.collarPatternScales[i] = null; tidyPerCollar(); renderSize(); renderApplyRow(); changed(); },
    }, 'Match the other collars')] : []));
  }

  function renderSize() {
    const box = $('#sizeBox');
    if (!box) return;
    const d = state.decision;
    const target = state.applyTo === 'all' ? null : collars().find((c) => c.index === state.applyTo);
    const value = target ? scaleFor(target.index) : d.patternScale || 1;
    const out = el('output', {}, sizeWord(value));
    const range = el('input', {
      type: 'range', min: '0.5', max: '2', step: '0.05', value: String(value), 'aria-label': `Pattern size, ${target ? target.label : 'all collars'}`,
      oninput: (e) => { const v = Number(e.target.value); out.textContent = sizeWord(v); setSize(v); },
    });
    box.replaceChildren(
      el('div', { class: 'label-row' },
        el('span', {}, 'Pattern size ', el('em', {}, target ? `· ${target.label}` : '· all collars')),
        el('span', { id: 'sizeReset' })),
      el('div', { class: 'slider-row' }, el('small', {}, 'Smaller'), range, el('small', {}, 'Bigger'), out));
    renderSizeReset();
  }

  function renderPattern() {
    const legacy = state.source === 'legacy';
    const sourceSwitch = el('div', { class: 'seg source-seg', role: 'group', 'aria-label': 'Pattern library' },
      [['current', 'Current'], ['legacy', 'Legacy']].map(([id, label]) => el('button', {
        type: 'button', class: (state.source || 'current') === id ? 'on' : '', 'aria-pressed': String((state.source || 'current') === id),
        onclick: () => { if ((state.source || 'current') !== id) selectSource(id); },
      }, label)));
    const select = el('select', { 'aria-label': 'Collection', onchange: (e) => selectCollection(e.target.value) },
      state.collections.map((c) => el('option', { value: c.id, selected: c.id === state.collection }, c.title)),
      state.localPatterns.length ? el('option', { value: 'local', selected: state.collection === 'local' }, 'Local files') : null);
    const search = el('div', { class: 'search' }, icon(ICONS.search), el('input', {
      type: 'search', placeholder: legacy ? 'Pattern number, e.g. 0871' : 'Search patterns', value: state.search, 'aria-label': 'Search patterns',
      inputmode: legacy ? 'numeric' : null,
      oninput: (e) => { state.search = e.target.value; state.legacyLimit = LEGACY_PAGE; renderPatternGrid(); },
    }));
    $('#patternBody').replaceChildren(...[
      sourceSwitch,
      single() ? null : el('div', { class: 'field' }, el('span', {}, 'Change'), el('div', { class: 'apply-row', id: 'applyRow' })),
      legacy
        ? el('label', { class: 'field' }, el('span', {}, 'Search'), search)
        : el('div', { class: 'field-row' },
          el('label', { class: 'field grow' }, el('span', {}, 'Collection'), select),
          el('label', { class: 'field grow' }, el('span', {}, 'Search'), search)),
      el('div', { class: 'pat-head' }, el('span', { id: 'patCount', class: 'muted' }), state.patternError ? el('span', { class: 'err' }, state.patternError) : null),
      el('div', { class: 'pat-grid', id: 'patGrid' }),
      el('div', { class: 'field size', id: 'sizeBox' }),
    ].filter(Boolean));
    renderApplyRow();
    renderPatternGrid();
    renderSize();
  }

  /* ---------------- 2. buckle colors ---------------- */
  function buckleColorLabel(finish) {
    const layered = state.template?.layered;
    return (layered?.plasticTints || layered?.plasticFinishRamps) && finish === 'silver' ? 'White' : FIN_LABEL[finish];
  }

  function renderFinish() {
    if (pageDef?.fixedHardware) {
      $('#finishBody').replaceChildren(el('p', { class: 'help' }, pageDef.fixedHardware));
      return;
    }
    const center = state.decision.listing.centerColor;
    const pick = (f) => { state.decision.listing.centerColor = f; renderFinish(); renderNames(); renderApplyRow(); changed(); };
    const options = el('div', { class: 'finish-opts', role: 'radiogroup', 'aria-label': 'Featured color' },
      MockupPlan.FINISHES.map((f) => el('button', {
        class: `finish ${f === center ? 'on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(f === center), onclick: () => pick(f),
      }, el('span', { class: `swatch ${f}` }), el('strong', {}, buckleColorLabel(f)), el('small', {}, f === center ? '★ Featured' : 'Feature this'))));
    const map = el('ol', { class: 'collar-map' }, collars().map((c) => el('li', { class: c.role === 'center' ? 'feat' : '' },
      el('span', { class: 'pos' }, c.label), el('span', { class: 'line' }), el('i', { class: `metal ${c.finish}` }), el('strong', {}, FIN_LABEL[c.finish]),
      c.role === 'center' ? el('em', {}, 'Featured') : null)));
    if (single()) {
      const breakaway = isBreakaway();
      options.setAttribute('aria-label', breakaway || pageDef?.hardwareOnly ? 'Hardware finish' : 'Buckle color');
      options.querySelectorAll('small').forEach((s, i) => { s.textContent = MockupPlan.FINISHES[i] === center ? '✓ Selected' : 'Use this'; });
      const layered = state.template?.layered;
      const help = breakaway ? 'Choose the metal finish for the adjuster and D-ring. The breakaway buckle is black.'
        : pageDef?.hardwareOnly ? 'Choose the metal finish for the sliders and D-ring.'
        : layered?.plasticTints || layered?.plasticFinishRamps
        ? 'Pick a color for the plastic buckle, adjuster, and metal D-ring. White pairs with a silver D-ring.'
        : 'Pick the buckle and hardware color.';
      $('#finishBody').replaceChildren(...[reviewBuckleSection(), metalViewPicker(), el('p', { class: 'help' }, help), options, review ? null : shadePicker(), plasticVersionPicker(), metalVersionPicker()].filter(Boolean));
      return;
    }
    $('#finishBody').replaceChildren(
      el('p', { class: 'help' }, 'The photo always shows all three buckle colors. Pick the one to feature: it goes on the middle collar, where shoppers look first.'),
      options,
      shadePicker(),
      el('p', { class: 'label' }, 'Where each color goes'),
      map);
  }

  // Rose gold shade (Original / Richer 1-4): swaps the baked rose gold plate, for picking a look
  const SHADE_KEY = 'hygp.rosegoldShade';
  function plateOptions() {
    const l = state.template && state.template.layered;
    return (l && l.metalPlateOptions && l.metalPlateOptions.rosegold) || [];
  }
  function applyShade(label) {
    const o = plateOptions().find((x) => x.label === label);
    if (o) state.template.layered.metalPlates.rosegold = o.file;
    return !!o;
  }
  function savedShade() {
    try { return localStorage.getItem(SHADE_KEY); } catch { return null; }
  }
  function shadePicker() {
    const opts = plateOptions();
    if (!opts.length) return null;
    const cur = state.template.layered.metalPlates.rosegold;
    const select = el('select', {
      class: 'shade-select', 'aria-label': 'Rose gold shade',
      onchange: () => {
        if (!applyShade(select.value)) return;
        try { localStorage.setItem(SHADE_KEY, select.value); } catch { /* private window */ }
        changed();
      },
    }, opts.map((o) => el('option', { value: o.label, selected: o.file === cur }, o.label)));
    return el('label', { class: 'shade-row' }, el('i', { class: 'metal rosegold' }), el('span', {}, 'Rose gold shade'), select);
  }

  function plasticVersions() {
    return state.template?.layered?.plasticFinishVersions || [];
  }
  function metalVersions() {
    return state.template?.layered?.metalFinishVersions || [];
  }
  function currentFinishVersion(versions, savedMap, finish) {
    return versions.find((version) => version.id === savedMap[finish])
      || versions.find((version) => version.adjustment === 0)
      || null;
  }
  function versionColor(ramp, stopIdx, version) {
    if (!ramp) return '#fff';
    const color = ramp[Math.min(ramp.length - 1, stopIdx)];
    return `rgb(${color.map((channel) => Math.round(version.adjustment >= 0
      ? channel + (255 - channel) * version.adjustment
      : channel * (1 + version.adjustment))).join(' ')})`;
  }
  function renderVersionPicker({ versions, savedMap, storageKey, ramp, stopIdx, finish, title, ariaLabel, groupLabel }) {
    if (!versions.length || !ramp) return null;
    const selected = currentFinishVersion(versions, savedMap, finish);
    const options = el('div', { class: 'plastic-version-grid', role: 'radiogroup', 'aria-label': groupLabel },
      versions.map((version, index) => el('button', {
        class: `plastic-version ${version.id === selected?.id ? 'on' : ''}`,
        type: 'button',
        role: 'radio',
        'aria-checked': String(version.id === selected?.id),
        'aria-label': `Option ${index + 1}, ${version.label}`,
        onclick: () => {
          savedMap[finish] = version.id;
          try { localStorage.setItem(storageKey, JSON.stringify(savedMap)); } catch { /* private window */ }
          renderFinish();
          render();
        },
      },
      el('span', { class: 'plastic-version-swatch', style: `background-color:${versionColor(ramp, stopIdx, version)}` }),
      el('strong', {}, `Option ${index + 1}`),
      el('small', {}, version.label))));
    return el('section', { class: 'plastic-version-picker', 'aria-label': ariaLabel },
      el('p', { class: 'label' }, title),
      el('p', { class: 'help' }, 'Preview-only variations for approval. They do not change the saved production colors.'),
      options);
  }
  function plasticVersionPicker() {
    const finish = state.decision.listing.centerColor;
    return renderVersionPicker({
      versions: plasticVersions(),
      savedMap: state.plasticFinishVersions,
      storageKey: PLASTIC_VERSION_KEY,
      ramp: state.template?.layered?.plasticFinishRamps?.[finish],
      stopIdx: 185,
      finish,
      title: 'Plastic shade options · light to dark',
      ariaLabel: 'Plastic finish approval options',
      groupLabel: `${FIN_LABEL[finish]} plastic shade, lightest to darkest`,
    });
  }
  function metalVersionPicker() {
    const finish = state.decision.listing.centerColor;
    const ramp = state.template?.layered?.finishRamps?.[finish];
    return renderVersionPicker({
      versions: metalVersions(),
      savedMap: state.metalFinishVersions,
      storageKey: METAL_VERSION_KEY,
      ramp,
      stopIdx: ramp ? Math.round(0.82 * (ramp.length - 1)) : 0,
      finish,
      title: 'Metal hardware shades · light to dark',
      ariaLabel: 'Metal hardware finish options',
      groupLabel: `${FIN_LABEL[finish]} metal hardware shade, lightest to darkest`,
    });
  }

  /* ---------------- 3. names ---------------- */
  function fontPreviewUrl(collar, font, w = 360) {
    const linked = collar.phoneFont === collar.font;
    const q = new URLSearchParams({
      name: collar.name || 'Name', phone: collar.phone || '', font, phoneFont: linked ? font : collar.phoneFont, w: String(w),
    });
    if (collar.line3 && collar.line3.trim()) q.set('line3', collar.line3.trim());
    return `/api/engraving.png?${q}`;
  }

  function setFont(collar, font) {
    const linked = collar.phoneFont === collar.font;
    collar.font = font;
    if (linked) collar.phoneFont = font;
  }

  function nameCard(c) {
    const collar = state.decision.listing.collars[c.index];
    const id = `c${c.index}`;
    let card = null;
    const refreshPreviews = debounce(() => {
      card.querySelectorAll('img[data-font]').forEach((img) => { img.src = fontPreviewUrl(collar, img.dataset.font, img.dataset.w); });
    }, 450);
    const nameInput = el('input', {
      id: `${id}-name`, type: 'text', value: collar.name || '', maxlength: '14', autocomplete: 'off', placeholder: 'e.g. Biscuit',
      oninput: (e) => { collar.name = e.target.value; changed(); refreshPreviews(); },
      onfocus: () => {
        state.nameTarget = c.index;
        const hint = $('#ideaHint b');
        if (hint) hint.textContent = `${c.short} collar`;
      },
    });
    const phoneInput = el('input', {
      id: `${id}-phone`, type: 'text', value: collar.phone || '', inputmode: 'tel', autocomplete: 'off', placeholder: '419-555-0148',
      oninput: (e) => { collar.phone = e.target.value; changed(); refreshPreviews(); },
    });
    // optional third line under the phone (production engraves up to 3 lines); empty = left out
    const line3Input = el('input', {
      id: `${id}-l3`, type: 'text', value: collar.line3 || '', maxlength: '20', autocomplete: 'off', placeholder: 'e.g. Call My Mom!',
      oninput: (e) => {
        collar.line3 = e.target.value;
        line3ForAll.textContent = collar.line3 ? 'Use on all collars' : 'Clear on all collars';
        changed(); refreshPreviews();
      },
    });
    const line3ForAll = el('button', {
      class: 'link', type: 'button',
      onclick: () => {
        for (const other of state.decision.listing.collars) other.line3 = collar.line3 || '';
        renderNames(); changed(); setStatus(collar.line3 ? 'Line 3 copied to all collars' : 'Line 3 cleared on all collars', 'ok');
      },
    }, collar.line3 ? 'Use on all collars' : 'Clear on all collars');
    const newNumber = el('button', {
      class: 'btn small icon', type: 'button', title: 'Make up a new 419-555 number', 'aria-label': 'New phone number',
      onclick: async () => {
        try { collar.phone = (await api('/api/phone')).phone; phoneInput.value = collar.phone; changed(); refreshPreviews(); } catch (err) { setStatus(err.message, 'err'); }
      },
    }, icon(ICONS.refresh));

    const open = state.openFonts.has(c.index);
    const current = el('button', {
      class: `font-current ${open ? 'open' : ''}`, type: 'button', 'aria-expanded': String(open),
      onclick: () => { if (open) state.openFonts.delete(c.index); else state.openFonts.add(c.index); renderNames(); },
    }, el('img', { src: fontPreviewUrl(collar, collar.font), 'data-font': collar.font, 'data-w': '360', alt: '' }),
    el('span', { class: 'fc-text' }, el('strong', {}, collar.font), el('small', {}, open ? 'Close' : 'Change lettering')),
    el('span', { class: 'chev', 'aria-hidden': 'true' }));

    const grid = open ? el('div', { class: 'font-grid' }, state.fonts.map((f) => el('button', {
      class: `font-tile ${f.name === collar.font ? 'on' : ''}`, type: 'button', title: f.name,
      onclick: () => { setFont(collar, f.name); state.openFonts.delete(c.index); renderNames(); changed(); },
    }, el('img', { src: fontPreviewUrl(collar, f.name, 300), 'data-font': f.name, 'data-w': '300', alt: '', loading: 'lazy' }), el('span', {}, f.name)))) : null;

    const linked = collar.phoneFont === collar.font;
    const phoneStyle = el('select', {
      id: `${id}-pf`,
      onchange: (e) => { collar.phoneFont = e.target.value === '__same' ? collar.font : e.target.value; renderNames(); changed(); },
    }, el('option', { value: '__same', selected: linked }, 'Same as the name'),
    state.fonts.filter((f) => f.name !== collar.font).map((f) => el('option', { value: f.name, selected: !linked && f.name === collar.phoneFont }, f.name)));

    const sameForAll = el('button', {
      class: 'link', type: 'button',
      onclick: () => {
        for (const other of state.decision.listing.collars) { other.font = collar.font; other.phoneFont = collar.phoneFont; }
        renderNames(); changed(); setStatus('Lettering copied to all collars', 'ok');
      },
    }, 'Use on all collars');

    card = el('div', { class: `collar ${c.role === 'center' ? 'feat' : ''}` },
      el('div', { class: 'collar-head' }, el('i', { class: `metal ${c.finish}` }), el('strong', {}, c.label), el('span', { class: 'chip' }, `${FIN_LABEL[c.finish]} buckle`)),
      el('div', { class: 'field-row' },
        el('label', { class: 'field grow', for: `${id}-name` }, el('span', {}, 'Pet name'), nameInput),
        el('div', { class: 'field grow phone' }, el('label', { for: `${id}-phone` }, 'Phone number'), el('div', { class: 'inline' }, phoneInput, newNumber))),
      el('div', { class: 'field' },
        el('div', { class: 'label-row' }, el('label', { for: `${id}-l3` }, 'Line 3 ', el('small', { class: 'opt' }, 'optional')), engraved().length === 1 ? null : line3ForAll),
        line3Input),
      el('div', { class: 'field' }, el('div', { class: 'label-row' }, el('span', {}, 'Lettering'), engraved().length === 1 ? null : sameForAll), current, grid),
      el('label', { class: 'field', for: `${id}-pf` }, el('span', {}, 'Phone number (and line 3) lettering'), phoneStyle));
    return card;
  }

  function renderNames() {
    const list = engraved();
    // no buckle in this view is engraved: no names step at all
    $('#namesBody').closest('details').hidden = !list.length;
    if (!list.length) { $('#namesBody').replaceChildren(); return; }
    $('#namesBody').replaceChildren(
      el('p', { class: 'help' }, `Made-up names and 419-555 numbers, laser engraved on ${list.length === 1 ? 'the' : 'each'} buckle. The lettering previews use your pet name.`),
      nameIdeas(),
      ...list.map(nameCard));
  }

  /* name ideas: names that match the pattern, tap one to put it on a collar */
  const patternFilesInUse = () => [...new Set(collars().map((c) => currentPatternFor(c.index)).filter(Boolean))];

  function ideaTarget() {
    const list = engraved();
    return list.find((c) => c.index === state.nameTarget) || list[0];
  }

  async function fetchIdeas(more) {
    const files = patternFilesInUse();
    const shown = state.ideas && state.ideas.key === files.join('|') ? state.ideas.names : [];
    const used = state.decision.listing.collars.map((c) => c.name).filter(Boolean);
    const q = new URLSearchParams({ files: files.join('|') });
    if (more) { q.set('more', '1'); q.set('avoid', [...new Set([...shown, ...used])].join(',')); }
    state.ideasLoading = true;
    renderNames();
    try {
      const r = await api(`/api/name-ideas?${q}`);
      state.ideas = { ...r, key: files.join('|') };
    } catch (err) {
      setStatus(`Name ideas: ${err.message}`, 'err');
    }
    state.ideasLoading = false;
    renderNames();
  }

  function useName(name, index) {
    state.decision.listing.collars[index].name = name;
    const list = engraved();
    const at = list.findIndex((c) => c.index === index);
    state.nameTarget = list[(at + 1) % list.length].index; // next tap fills the next collar
    renderNames();
    changed();
  }

  function nameIdeas() {
    const files = patternFilesInUse();
    const ideas = state.ideas && state.ideas.key === files.join('|') ? state.ideas : null;
    const target = ideaTarget();
    const sparkle = el('span', { class: 'spark', 'aria-hidden': 'true' }, '✦');
    if (state.ideasLoading) {
      return el('div', { class: 'ideas' },
        el('div', { class: 'ideas-head' },
          el('div', {}, el('strong', {}, sparkle, ' Name ideas'), el('small', {}, 'Finding names that match the pattern…')),
          el('span', { class: 'ring small', 'aria-hidden': 'true' })));
    }
    if (!ideas) {
      return el('div', { class: 'ideas' },
        el('div', { class: 'ideas-head' },
          el('div', {}, el('strong', {}, sparkle, ' Name ideas'), el('small', {}, `Names that match ${files.length > 1 ? 'these patterns' : patternLabel(files[0] || '')}`)),
          el('button', { class: 'btn small primary', type: 'button', disabled: state.ideasLoading, onclick: () => fetchIdeas(false) },
            state.ideasLoading ? 'Thinking…' : 'Suggest names')));
    }
    const fill = el('button', {
      class: 'link', type: 'button',
      onclick: () => {
        const list = engraved();
        list.forEach((c, i) => { if (ideas.names[i]) state.decision.listing.collars[c.index].name = ideas.names[i]; });
        renderNames(); changed(); setStatus('Names added to all collars', 'ok');
      },
    }, `Use the first ${Math.min(engraved().length, ideas.names.length)} on all collars`);
    return el('div', { class: 'ideas' },
      el('div', { class: 'ideas-head' },
        el('div', {}, el('strong', {}, sparkle, ' Name ideas'), el('small', {}, ideas.theme ? `${ideas.theme}${ideas.source === 'list' ? '' : ' · AI'}` : '')),
        el('button', { class: 'btn small', type: 'button', disabled: state.ideasLoading, onclick: () => fetchIdeas(true) },
          state.ideasLoading ? 'Thinking…' : 'More ideas')),
      el('div', { class: 'idea-chips' }, ideas.names.map((n) => el('button', {
        class: 'idea', type: 'button', title: `Put "${n}" on the ${target.short} collar`,
        onclick: () => useName(n, ideaTarget().index),
      }, n))),
      engraved().length === 1
        ? el('p', { class: 'idea-hint' }, `Tap a name to put it on the ${single() ? '' : `${target.short} `}collar`)
        : el('p', { class: 'idea-hint', id: 'ideaHint' }, `Tap a name to put it on the `, el('b', {}, `${target.short} collar`), ' · ', fill));
  }

  /* ---------------- 1b. product selection (/review) ---------------- */
  async function applyReviewSelection(patch) {
    Object.assign(reviewState, patch);
    const allowedBuckles = reviewBucklesFor(reviewState.product);
    if (!Object.hasOwn(allowedBuckles, reviewState.buckle)) reviewState.buckle = 'plastic';
    const q = new URLSearchParams();
    if (reviewState.product !== 'dog') q.set('product', reviewState.product);
    if (reviewState.buckle !== 'plastic') q.set('buckle', reviewState.buckle);
    if (isMetalReview()) q.set('view', reviewState.metalView);
    const qs = q.toString();
    history.replaceState(null, '', qs ? `/review?${qs}` : '/review');
    const tplId = reviewTemplate();
    const label = reviewLabel();
    renderProduct();
    setBusy(true, 'Loading product…');
    try {
      const template = await api(`/api/templates/${tplId}`);
      if (tplId !== reviewTemplate()) return;
      state.template = template;
      $('#orig').removeAttribute('src');
      if (!$('#compare').hidden) loadOrigImage();
      state.frame = { id: 'review', label, template: tplId, background: 'decision' };
      pageDef.noEngraving = isMetalReview() ? [] : ['collar'];
      const square = review || state.template.width === state.template.height;
      $('#stage').classList.toggle('square', square);
      $('.preview h1').textContent = label;
      $('.preview').setAttribute('aria-label', `${label} preview`);
      $('#photo').setAttribute('aria-label', label);
      document.title = `${label} · Listing Studio`;
      $('#origSize').textContent = `${state.template.width} × ${state.template.height} px`;
      $('#stepFinish summary .t').textContent = isBreakaway() ? 'Hardware finish' : 'Buckle / Hardware';
      updateReviewSteps();
      renderFinish();
      renderNames();
      updateSummaries();
      await render();
    } catch (err) {
      setStatus(err.message, 'err');
      setBusy(false);
    }
  }

  function updateReviewSteps() {
    if (!review) return;
    const showNames = isMetalReview();
    $('#stepProduct summary .n').textContent = '1';
    $('#stepPattern summary .n').textContent = '2';
    $('#stepFinish summary .n').textContent = '3';
    $('#stepNames').hidden = !showNames;
    $('#stepNames summary .n').textContent = '4';
    $('#stepBg summary .n').textContent = showNames ? '5' : '4';
  }

  function renderProduct() {
    if (!review) return;
    const prodBtns = el('div', { class: 'seg full', role: 'radiogroup', 'aria-label': 'Product type' },
      [['dog', 'Dog collar'], ['cat', 'Cat collar']].map(([id, text]) => el('button', {
        type: 'button',
        class: reviewState.product === id ? 'on' : '',
        role: 'radio',
        'aria-checked': String(reviewState.product === id),
        onclick: () => { if (reviewState.product !== id) applyReviewSelection({ product: id }); },
      }, text)));

    $('#productBody').replaceChildren(
      el('div', { class: 'field' }, el('span', { class: 'label' }, 'Product'), prodBtns),
    );
  }

  /* ---------------- 4. background ---------------- */
  function currentBgId() {
    const l = state.decision.listing;
    if (l.backgroundFile) return `file:${l.backgroundFile}`;
    return `preset:${l.backgroundPreset || 'winter-linen'}`;
  }

  function bgLabel() {
    const id = currentBgId();
    if (id === 'preset:photo') return 'Studio photo';
    const p = state.presets.find((x) => `preset:${x.id}` === id);
    if (p) return p.label;
    const f = [...state.lifestyle, ...state.backgroundFiles].find((x) => `file:${x.file}` === id);
    return f ? f.label : '';
  }

  function renderBg() {
    const active = currentBgId();
    const l = state.decision.listing;
    const chip = (id, label, style, set) => el('button', {
      class: `bg ${id === active ? 'on' : ''}`, type: 'button', title: label, 'aria-pressed': String(id === active),
      onclick: () => { set(); renderBg(); changed(); },
    }, el('span', { class: 'sw', style }), el('span', { class: 'bg-name' }, label));
    const presetChip = (p) => chip(`preset:${p.id}`, p.label, `background:linear-gradient(170deg, ${p.top}, ${p.swatch} 55%, ${p.bottom})`,
      () => { delete l.backgroundFile; l.backgroundPreset = p.id; });
    const groups = [...new Set(state.presets.map((p) => p.group || 'More'))];
    const upload = el('label', { class: 'upload' },
      el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', onchange: uploadBg }),
      el('span', {}, '+ Upload your own background'));
    $('#bgBody').replaceChildren(...[
      el('p', { class: 'help' }, single() ? 'An empty surface behind the collar. Its real shadow is kept.' : 'An empty surface behind the collars. Their real shadows are kept.'),
      el('div', { class: 'bg-group' }, el('p', { class: 'label' }, 'Original'),
        el('div', { class: 'bg-grid' }, chip('preset:photo', 'Studio photo', 'background:linear-gradient(170deg,#ffffff,#f1f0ee 60%,#e4e2df)', () => { delete l.backgroundFile; l.backgroundPreset = 'photo'; }))),
      ...groups.map((g) => el('div', { class: 'bg-group' }, el('p', { class: 'label' }, g),
        el('div', { class: 'bg-grid' }, state.presets.filter((p) => (p.group || 'More') === g).map(presetChip)))),
      state.lifestyle.length ? el('div', { class: 'bg-group' }, el('p', { class: 'label' }, 'Lifestyle'),
        el('div', { class: 'bg-grid' }, state.lifestyle.map((b) => chip(`file:${b.file}`, b.label, `background-image:url("/files/${encodeURI(b.thumb)}")`, () => { l.backgroundFile = b.file; })))) : null,
      state.backgroundFiles.length ? el('div', { class: 'bg-group' }, el('p', { class: 'label' }, 'Your uploads'),
        el('div', { class: 'bg-grid' }, state.backgroundFiles.map((b) => chip(`file:${b.file}`, b.label, `background-image:url("/files/${encodeURI(b.file)}")`, () => { l.backgroundFile = b.file; })))) : null,
      upload,
    ].filter(Boolean));
  }

  async function uploadBg(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
      const r = await api('/api/backgrounds', { name: file.name.replace(/\.[^.]+$/, ''), dataUrl });
      state.backgroundFiles = (await api('/api/state')).backgroundFiles;
      state.decision.listing.backgroundFile = r.file;
      renderBg();
      changed();
    } catch (err) { setStatus(err.message, 'err'); }
  }

  /* ---------------- summaries (collapsed steps) + facts under the photo ---------------- */
  function updateSummaries() {
    const d = state.decision;
    if (review) $('#sumProduct').textContent = reviewLabel();
    const pat = d.collarPatterns ? 'Mixed patterns' : patternLabel(d.patternFile);
    $('#sumPattern').textContent = pat;
    const finishLabel = pageDef?.hardwareOnly || isBreakaway() ? 'hardware' : single() ? 'buckle' : 'featured';
    const finishText = pageDef?.fixedHardware ?? `${buckleColorLabel(d.listing.centerColor)} ${finishLabel}`;
    $('#sumFinish').textContent = finishText;
    $('#sumNames').textContent = engraved().map((c) => d.listing.collars[c.index].name).filter(Boolean).join(' · ');
    const background = state.frame.background === 'photo' ? '' : bgLabel();
    $('#sumBg').textContent = background;
    $('#facts').replaceChildren(
      el('span', { class: 'fact' }, el('i', { class: `metal ${d.listing.centerColor}` }), finishText),
      el('span', { class: 'fact' }, pat),
      background ? el('span', { class: 'fact' }, background) : '',
      el('span', { class: 'fact dim' }, 'Downloads square or original'));
  }

  function debounce(fn, ms) {
    let t = null;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  /* ---------------- start ---------------- */
  async function init() {
    try {
      wireCompare();
      const s = await api(`/api/state${pageQuery}`);
      state.decision = s.decision;
      state.fonts = s.fonts;
      state.phoneFont = s.phoneFont;
      state.presets = s.presets;
      state.backgroundFiles = s.backgroundFiles;
      state.lifestyle = PAGE ? s.lifestyle || [] : []; // lifestyle scenes: the /single-collar* pages only
      state.localPatterns = s.patterns;
      state.localPatterns.forEach((p) => patternLabels.set(p.file, p.label));
      state.sideOrder = s.frames.sideOrder;
      state.frame = PAGE ? PAGE.frame : s.frames.frames[0];
      state.template = await api(`/api/templates/${state.frame.template}`);
      const square = review || state.template.width === state.template.height;
      $('#stage').classList.toggle('square', square);
      if (pageDef?.label) {
        $('.preview h1').textContent = pageDef.label;
        $('.preview').setAttribute('aria-label', `${pageDef.label} preview`);
        $('#photo').setAttribute('aria-label', pageDef.label);
      }
      if (review) {
        $('#stepProduct').hidden = false;
        $('#stepProduct').open = true;
        if (isMetalReview()) $('#stepFinish').open = true;
        $('#stepPattern').open = false;
        $('#stepFinish summary .t').textContent = isBreakaway() ? 'Hardware finish' : 'Buckle / Hardware';
        updateReviewSteps();
        renderProduct();
      } else if (pageDef?.hardwareOnly || pageDef?.fixedHardware || isBreakaway()) {
        $('#stepFinish summary .t').textContent = 'Hardware finish';
      }
      if (single()) {
        // one collar: no per-collar overrides, the shared pattern and size are the collar's
        delete state.decision.collarPatterns;
        delete state.decision.collarPatternScales;
        document.title = 'Single collar photo · Listing Studio';
        $('.dl-form .help').textContent = 'Choose the shape. Nothing is stretched. The square version is framed close on the collar, so the name stays readable in small thumbnails.';
      }
      if (square) $('.dl-form .help').textContent = 'Both shapes download the full square image.';
      if (pageDef?.label) document.title = `${pageDef.label} · Listing Studio`;
      $('#origSize').textContent = `${state.template.width} × ${state.template.height} px`;
      if (savedShade()) applyShade(savedShade());
      const names = state.fonts.map((f) => f.name);
      for (const c of state.decision.listing.collars) {
        if (names.length && !names.includes(c.font)) c.font = names[0];
        if (!c.phoneFont) c.phoneFont = c.font; // default: phone (and line 3) in the same lettering as the name
        if (names.length && !names.includes(c.phoneFont)) c.phoneFont = c.font;
      }
      const l = state.decision.listing;
      if (l.backgroundFile && ![...state.lifestyle, ...state.backgroundFiles].some((b) => b.file === l.backgroundFile)) delete l.backgroundFile;
      if (l.backgroundPreset && l.backgroundPreset !== 'photo' && !state.presets.some((p) => p.id === l.backgroundPreset)) l.backgroundPreset = 'winter-linen';
      if (pageDef?.defaultBackground && !l.backgroundFile && !l.backgroundPreset) l.backgroundPreset = pageDef.defaultBackground;
      state.collection = 'local';
      renderPattern();
      renderFinish();
      renderNames();
      const fixedBackground = state.frame.background === 'photo';
      $('#stepBg').hidden = fixedBackground;
      if (!fixedBackground) renderBg();
      updateSummaries();
      wireDownload();
      $('#retry').addEventListener('click', () => { $('#fail').hidden = true; render(); });
      render();
      loadCollections();
      // a design that uses a legacy pattern opens on the Legacy library
      if (/^cache\/legacy\//.test(state.decision.patternFile || '')) selectSource('legacy');
    } catch (err) {
      console.error(err);
      $('#fail').hidden = false;
    }
  }

  init();
})();
