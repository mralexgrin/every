// Where new timelines are built. On this computer serve.mjs answers; on the live site, the Worker's address goes here.
const LIVE_API = '';
const API = ['localhost', '127.0.0.1'].includes(location.hostname) ? '/api' : LIVE_API;

const app = document.getElementById('app');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- small helpers ---------- */
// Text always goes in as text, never as HTML: titles come from strangers.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.filter(k => k != null));
  return n;
}
const store = {
  get() { try { return JSON.parse(localStorage.getItem('every.saved')) || []; } catch { return []; } },
  set(v) { try { localStorage.setItem('every.saved', JSON.stringify(v)); return true; } catch { return false; } },
};
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 1800);
}
const time = d => Date.parse(d);
const year = d => d.slice(0, 4);
function spoken(d) { const [y, m, day] = d.split('-'); return [m && MONTHS[m - 1], day && +day].filter(Boolean).join(' ') + (m ? ', ' : '') + y; }
function length(s) { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; }
function between(a, b) {
  if (a.length < 10 || b.length < 10) { const y = year(b) - year(a); return y ? `${y} year${y > 1 ? 's' : ''} later` : 'Later that year'; }
  const days = Math.round((time(b) - time(a)) / 864e5);
  const say = (n, w) => `${n} ${w}${n > 1 ? 's' : ''} later`;
  if (days < 1) return 'The same day';
  if (days < 14) return say(days, 'day');
  if (days < 60) return say(Math.round(days / 7), 'week');
  const months = Math.round(days / 30.44);
  if (months < 12) return say(months, 'month');
  const y = Math.floor(months / 12), m = months % 12;
  return m ? `${y} year${y > 1 ? 's' : ''}, ${say(m, 'month')}` : say(y, 'year');
}
// Keeps words like “50-point” on one line.
const every = title => `Every ${title}`.split(/(\S+-\S+)/).filter(Boolean).map(s => /\S-\S/.test(s) && s.length < 14 ? el('span', { class: 'keep' }, s) : s);
function hue(text) { let h = 0; for (const c of text) h = (h * 31 + c.codePointAt(0)) % 360; return `oklch(.5 .18 ${h})`; }
function places(dates) { const a = time(dates[0]), z = time(dates.at(-1)); return dates.map(d => z === a ? 50 : (time(d) - a) / (z - a) * 100); }
const ticks = dates => el('span', { class: 'ticks', 'aria-hidden': 'true' }, ...places(dates).map(p => el('i', { style: `left:${p}%` })));
// The sharpest still YouTube has for this clip. The last size always exists.
function still(id, eager) {
  const img = el('img', { alt: '', loading: eager ? null : 'lazy', decoding: 'async' });
  const sizes = ['hq720', 'sddefault', 'hqdefault'];
  const nextSize = () => { if (sizes.length) img.src = `https://i.ytimg.com/vi/${id}/${sizes.shift()}.jpg`; };
  img.onload = () => { if (img.naturalWidth <= 120) nextSize(); };
  img.onerror = nextSize;
  nextSize();
  return img;
}

/* ---------- home ---------- */
let library;
const getLibrary = async () => library ||= await fetch('data/library.json').then(r => r.json());

function card(t, href) {
  const n = t.dates.length, a = year(t.dates[0]), z = year(t.dates.at(-1));
  return el('li', {}, el('a', { class: 'card tint', href, style: `--accent:${t.accent}` },
    still(t.cover), ticks(t.dates), el('h3', {}, ...every(t.title)), el('p', {}, `${n} ${t.noun || 'moments'}, ${a === z ? a : `${a} to ${z}`}`)));
}
async function home() {
  document.title = 'Every';
  const lib = await getLibrary(), saved = store.get();
  const input = el('input', { type: 'search', name: 'q', 'aria-label': 'Every what?', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'go', maxlength: 100, placeholder: API ? 'Super Bowl halftime' : 'Starship launch' });
  const note = el('p', { class: 'note', role: 'status' });
  const words = s => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const submit = e => {
    e.preventDefault();
    const q = input.value.trim().replace(/^every\s+/i, '');
    if (q.length < 3) { input.focus(); return; }
    const has = lib.find(t => words(q).every(w => words(t.title).some(x => x.startsWith(w) || w.startsWith(x) && x.length > 3)));
    if (has) location.hash = '#/' + has.id;
    else if (API) location.hash = '#/q/' + encodeURIComponent(q);
    else note.textContent = 'New topics aren’t open yet. These are ready to watch.';
  };
  const shelf = (name, items) => items.length ? el('section', { class: 'shelf' }, name && el('h2', {}, name), el('ul', {}, ...items)) : null;
  const mine = saved.map(t => card({ ...t, dates: t.events.map(e => e.date), cover: t.cover || t.events.find(e => e.video)?.video }, t.href));
  app.replaceChildren(el('div', { class: 'home' },
    el('div', { class: 'ask' }, el('h1', {}, 'Every'), el('form', { onsubmit: submit, role: 'search' }, input, el('button', {}, 'Show')), note),
    ...[shelf('Saved', mine), shelf(mine.length ? 'More' : '', lib.filter(t => !saved.some(s => s.href === '#/' + t.id)).map(t => card(t, '#/' + t.id)))].filter(Boolean)));
}

/* ---------- waiting and errors ---------- */
function waiting(topic) {
  document.title = `Every ${topic}`;
  app.replaceChildren(el('div', { class: 'wait' }, el('h1', {}, 'Every ' + topic),
    el('p', { role: 'status' }, 'Finding the dates and the best clip for each. This takes up to a minute.'),
    el('span', { class: 'ticks', 'aria-hidden': 'true' }, ...Array.from({ length: 24 }, (_, i) => el('i', { style: `left:${i / 23 * 100}%;animation-delay:${i * 70}ms` })))));
}
function failed(topic, message, retry) {
  app.replaceChildren(el('div', { class: 'wait' }, el('h1', {}, 'Every ' + topic), el('p', { role: 'alert' }, message),
    el('p', {}, retry && el('button', { onclick: retry, style: 'font-weight:600;text-decoration:underline;margin-right:24px;min-height:44px' }, 'Try again'), el('a', { class: 'go', href: '#/' }, 'Pick another topic'))));
}

/* ---------- timeline ---------- */
let leave = () => {};
function timeline(t, href) {
  const accent = t.accent || hue(t.title), dates = t.events.map(e => e.date);
  document.title = `Every ${t.title}`;
  let now = -1, playing = null, dragging = false;

  // A clip that leaves the screen is removed, so nothing plays where it can't be seen.
  const sight = new IntersectionObserver(seen => { if (playing && seen.at(-1).target === playing.frame && !seen.at(-1).isIntersecting) stop(); });
  const stop = () => { if (!playing) return; sight.disconnect(); playing.frame.querySelector('iframe')?.remove(); playing.button.hidden = false; playing = null; };
  const play = (e, frame, button) => {
    stop();
    // Starts muted; the person turns sound on in the player.
    frame.append(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${e.video}?autoplay=1&mute=1&playsinline=1&rel=0`, title: `${e.title}, ${spoken(e.date)}`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
    button.hidden = true; playing = { frame, button }; sight.observe(frame);
    frame.querySelector('iframe').focus({ preventScroll: true });
  };

  const events = t.events.map((e, i) => {
    const [y, m, d] = e.date.split('-');
    const frame = el('div', { class: 'frame' });
    if (e.video) {
      const b = el('button', { 'aria-label': `Play ${e.title}, ${spoken(e.date)}`, onclick: () => play(e, frame, b) }, still(e.video, i < 2), el('span', { class: 'play' }, length(e.seconds)));
      frame.append(b);
    } else frame.append(el('a', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${t.title} ${e.title} ${y}`), target: '_blank', rel: 'noopener' }, 'Find it on YouTube'));
    return el('article', { class: 'event' },
      el('header', {}, el('h2', {}, el('b', {}, m ? MONTHS[m - 1] + (d ? ' ' + +d : '') : y), m ? el('span', {}, y) : null)),
      frame, el('div', {}, el('h3', {}, e.title), el('p', {}, e.detail), e.channel ? el('p', { class: 'by' }, e.channel) : null));
  });
  const flow = events.flatMap((n, i) => i ? [el('div', { class: 'gap', style: `height:${Math.round(44 + 26 * Math.log2(1 + Math.max(0, time(dates[i]) - time(dates[i - 1])) / 864e5))}px` }, between(dates[i - 1], dates[i])), n] : [n]);

  /* bar */
  const isSaved = () => store.get().some(s => s.href === href);
  const save = el('button', { onclick: () => {
    const was = isSaved(), rest = store.get().filter(s => s.href !== href);
    if (!store.set(was ? rest : [{ ...t, accent, href }, ...rest])) return toast('This browser won’t let Every save.');
    label(); toast(was ? 'Removed from saved' : 'Saved');
  } });
  const label = () => { const on = isSaved(); save.textContent = on ? 'Saved' : 'Save'; save.setAttribute('aria-pressed', on); };
  label();
  const share = el('button', { onclick: async () => {
    const data = { title: `Every ${t.title}`, url: location.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); toast('Link copied'); } }
    catch (e) { if (e.name !== 'AbortError') toast('Couldn’t share. Copy the address instead.'); }
  } }, 'Share');

  /* dock */
  const at = places(dates), marks = ticks(dates), prev = el('button', { class: 'step', 'aria-label': 'Earlier', onclick: () => go(now - 1) }), next = el('button', { class: 'step next', 'aria-label': 'Later', onclick: () => go(now + 1) });
  const years = el('div', { class: 'years', 'aria-hidden': 'true' });
  const scrub = el('div', { class: 'scrub', role: 'slider', tabindex: 0, 'aria-label': 'Move through time', 'aria-valuemin': 1, 'aria-valuemax': dates.length }, marks, years);
  const drawYears = () => {
    const a = time(dates[0]), z = time(dates.at(-1)), w = scrub.clientWidth, out = [el('span', { style: 'left:0' }, year(dates[0]))];
    let last = 34;
    for (let y = +year(dates[0]) + 1; y < +year(dates.at(-1)); y++) { const x = (Date.UTC(y, 0) - a) / (z - a) * w; if (x - last > (w > 600 ? 80 : 44) && w - x > 62) { out.push(el('span', { style: `left:${x}px` }, y)); last = x; } }
    if (year(dates[0]) !== year(dates.at(-1))) out.push(el('span', { class: 'end', style: 'left:100%' }, year(dates.at(-1))));
    years.replaceChildren(...out);
  };
  const mark = i => {
    if (i === now) return;
    marks.children[now]?.classList.remove('now'); events[now]?.classList.remove('now');
    now = i;
    marks.children[i].classList.add('now'); events[i].classList.add('now');
    prev.disabled = i === 0; next.disabled = i === dates.length - 1;
    scrub.setAttribute('aria-valuenow', i + 1); scrub.setAttribute('aria-valuetext', `${spoken(dates[i])}: ${t.events[i].title}`);
  };
  let held = null, heldTimer;
  const go = (i, smooth = !calm) => {
    i = Math.max(0, Math.min(dates.length - 1, i));
    // While a jump is travelling, the marker stays on where it is going.
    held = i; clearTimeout(heldTimer); heldTimer = setTimeout(() => { held = null; }, smooth ? 900 : 120);
    if (playing && !events[i].contains(playing.frame)) stop();
    mark(i); events[i].scrollIntoView({ behavior: smooth && Math.abs(events[i].getBoundingClientRect().top) < innerHeight * 3 ? 'smooth' : 'instant' });
  };
  const toPointer = e => { const r = marks.getBoundingClientRect(), p = (e.clientX - r.left) / r.width * 100; let b = 0; at.forEach((x, i) => { if (Math.abs(x - p) < Math.abs(at[b] - p)) b = i; }); if (b !== now || !dragging) go(b, false); };
  scrub.addEventListener('pointerdown', e => { if (e.button) return; scrub.setPointerCapture(e.pointerId); toPointer(e); dragging = true; });
  scrub.addEventListener('pointermove', e => { if (dragging) toPointer(e); });
  for (const k of ['pointerup', 'pointercancel']) scrub.addEventListener(k, () => { dragging = false; });
  scrub.addEventListener('keydown', e => {
    const to = { ArrowLeft: now - 1, ArrowDown: now - 1, ArrowRight: now + 1, ArrowUp: now + 1, Home: 0, End: dates.length - 1 }[e.key];
    if (to != null) { e.preventDefault(); go(to); }
  });

  app.replaceChildren(
    el('nav', { class: 'bar tint', style: `--accent:${accent}` }, el('a', { href: '#/' }, 'Every'), save, share),
    el('div', { class: 'line tint', style: `--accent:${accent}` }, el('h1', {}, ...every(t.title)), ...flow),
    el('div', { class: 'dock tint', style: `--accent:${accent}` }, prev, scrub, next));
  drawYears(); mark(0);

  const onScroll = () => {
    if (held == null) { let i = 0; events.forEach((n, k) => { if (n.getBoundingClientRect().top < innerHeight * .45) i = k; }); mark(i); }
  };
  const onHide = () => { if (document.hidden) stop(); };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', drawYears); document.addEventListener('visibilitychange', onHide);
  leave = () => { stop(); clearTimeout(heldTimer); removeEventListener('scroll', onScroll); removeEventListener('resize', drawYears); document.removeEventListener('visibilitychange', onHide); };
}

/* ---------- which page ---------- */
let visit = 0;
async function route() {
  const mine = ++visit, href = location.hash || '#/';
  leave(); leave = () => {};
  scrollTo(0, 0);
  if (href === '#/') { await home(); return; }
  const saved = store.get().find(s => s.href === href);
  if (saved && href.startsWith('#/q/')) return timeline(saved, href);
  if (href.startsWith('#/q/')) {
    let topic; try { topic = decodeURIComponent(href.slice(4)); } catch { location.hash = '#/'; return; }
    if (!API) return failed(topic, 'New topics aren’t open yet.');
    waiting(topic);
    try {
      const r = await fetch(`${API}/timeline?q=${encodeURIComponent(topic)}`), body = await r.json();
      if (mine !== visit) return;
      if (!r.ok) return failed(topic, body.error, r.status >= 500 && route);
      timeline(body, href);
    } catch { if (mine === visit) failed(topic, 'Couldn’t reach Every. Check your connection.', route); }
    return;
  }
  const known = (await getLibrary()).find(t => '#/' + t.id === href);
  if (!known) { location.hash = '#/'; return; }
  const t = await fetch(`data/${known.id}.json`).then(r => r.json());
  if (mine === visit) timeline({ ...t, cover: known.cover }, href);
}
addEventListener('hashchange', route);
route().catch(() => failed('timeline', 'This page didn’t load. Check your connection.', () => location.reload()));
