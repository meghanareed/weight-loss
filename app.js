/* Project 150 — UI.
 * Vanilla JS, no dependencies. All rules live in core.js (window.Core); this
 * file renders views, handles events and persists state to localStorage.
 * Pattern (same as the field guide): one `state`, one `render()`, delegated
 * events via data-act / data-change / data-input / data-submit attributes.
 */
'use strict';
const C = window.Core;
const V = window.APP_VERSION || { version: 'dev', date: '', changes: [] };
const SEEN_KEY = 'p150:seenVersion';

/* ═════════════════════ storage ═════════════════════ */
const KEY = 'p150:data', DEMO_KEY = 'p150:demo', MODE_KEY = 'p150:mode';
let demo = safeGet(MODE_KEY) === 'demo';
let storageOK = true;
function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { storageOK = false; return null; } }
function load() {
  const raw = safeGet(demo ? DEMO_KEY : KEY);
  if (!raw) return demo ? C.demoState(today()) : C.emptyState();
  try { return C.migrate(JSON.parse(raw)); }
  catch (e) {
    // Never overwrite data we couldn't read: park it under a separate key first.
    try { localStorage.setItem(KEY + ':unreadable-' + Date.now(), raw); } catch (_) { /* ignore */ }
    console.warn('Could not read saved data', e);
    return C.emptyState();
  }
}
function save() {
  try { localStorage.setItem(demo ? DEMO_KEY : KEY, JSON.stringify(state)); storageOK = true; }
  catch (e) { storageOK = false; }
  renderBanners();
}

/* ═════════════════════ helpers ═════════════════════ */
const $ = (s, el) => (el || document).querySelector(s);
const esc = s => (s == null ? '' : String(s)).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => C.localDate();
const fmtD = (iso, o) => C.parseDate(iso).toLocaleDateString(undefined, o || { weekday: 'short', month: 'short', day: 'numeric' });
const units = () => state.profile.units;
const hidden = () => state.profile.hideWeight && !ui.reveal;
const W = lb => hidden() ? '•••' : C.fmtWeight(lb, units());
const Wdelta = lb => hidden() ? '•••' : C.round1(C.fromLb(Math.abs(lb), units())).toFixed(1) + ' ' + units();
const Wnum = lb => C.round1(C.fromLb(lb, units()));
const money = n => n == null || n === '' ? '' : '$' + Number(n).toFixed(Number(n) % 1 ? 2 : 0);
const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const sw = (on, act, label, small, extra) => `<button class="switch" role="switch" aria-checked="${!!on}" data-act="${act}" ${extra || ''}><span class="lbl">${label}${small ? `<small>${small}</small>` : ''}</span><span class="track" aria-hidden="true"></span></button>`;
function announce(msg) { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); }
function getPath(obj, path) { return path.split('.').reduce((o, k) => o && o[k], obj); }
function setPath(obj, path, v) { const ks = path.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], obj)[last] = v; }

let state = load();
const ui = {
  tab: (location.hash || '').slice(1) || 'today',
  sub: { journey: 'board', rewards: 'milestones', insights: 'week' },
  week: C.weekStart(today()), chartRange: 90, reveal: false, chartOnce: false, showTable: false,
  onb: 0, onbData: null, banner: null, lastDate: today(), openAcc: {},
};
const TABS = [
  ['today', 'Today', '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'],
  ['journey', 'Journey', '<path d="M4 19c3-1 3-5 6-6s5 2 8-1"/><circle cx="18.5" cy="6.5" r="2.2"/><path d="M4 19h.01"/>'],
  ['rewards', 'Rewards', '<rect x="3.5" y="8.5" width="17" height="12" rx="2"/><path d="M12 8.5v12M3.5 13h17"/><path d="M12 8.5c-1.5-3-5-4-5-1.5S12 8.5 12 8.5zM12 8.5c1.5-3 5-4 5-1.5S12 8.5 12 8.5z"/>'],
  ['insights', 'Insights', '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'],
  ['settings', 'Settings', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'],
];
if (!TABS.some(t => t[0] === ui.tab)) ui.tab = 'today';

/* Reading buddies, borrowed from the book selector. Each says something kind. */
const MASCOTS = {
  capybara: ['Calm, steady, and so proud of you.', 'Chill vibes and big wins.'],
  otter: ['Holding hands with your progress!', 'You make this look easy (it isn’t — that’s why it counts).'],
  koala: ['Hug-worthy effort right here.', 'Slow and steady is still moving.'],
  sloth: ['No rush. Look where you got anyway!', 'Gentle wins are still wins.'],
  redpanda: ['Tiny steps, giant smile.', 'You did a brave, kind thing.'],
  panda: ['Bamboo-tiful work!', 'Treat yourself — you earned it.'],
  owl: ['Wise choices, one at a time.', 'Hoo’s doing amazing? You.'],
  penguin: ['Waddle on, superstar!', 'Cool, consistent, and celebrated.'],
  llama: ['No drama, just progress.', 'Llama say it: you’re doing great.'],
};
Object.keys(MASCOTS).forEach(k => { const i = new Image(); i.src = 'assets/mascots/' + k + '.png'; });

/* ═════════════════════ commit / render ═════════════════════ */
let lastSnapshot = null;
function commit(next, opts) {
  opts = opts || {};
  if (opts.undoable) lastSnapshot = C.clone(state);
  const ev = C.evaluateRewards(next, today());
  state = ev.state;
  save();
  render();
  if (ev.newly.length && opts.celebrate !== false) celebrateRewards(ev.newly);
}
function undo() { if (!lastSnapshot) return; state = lastSnapshot; lastSnapshot = null; save(); render(); announce('Undone'); }

function applyTheme() {
  const t = state.profile.theme;
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

function renderBanners() {
  const b = [];
  if (demo) b.push(`<div class="demo-banner" role="status">DEMO DATA — sample profile, not yours <button data-act="exitDemo">Exit demo</button></div>`);
  if (!storageOK) b.push(`<div class="warn-banner" role="alert">This browser isn't letting the app save right now (private mode or storage full). Changes may be lost — export a backup in Settings.</div>`);
  $('#banners').innerHTML = b.join('');
}

function render() {
  applyTheme();
  renderBanners();
  const onboarded = state.profile.onboarded;
  $('#topbar').hidden = !onboarded; $('#tabbar').hidden = !onboarded; $('#quick').hidden = !onboarded;
  if (!onboarded) { $('#app').innerHTML = renderOnboarding(); return; }
  $('#today-label').textContent = fmtD(today(), { weekday: 'long', month: 'short', day: 'numeric' });
  $('#q-weight').hidden = state.profile.pauseWeight;
  $('#tabbar').innerHTML = TABS.map(([id, label, icon]) =>
    `<button data-act="tab" data-tab="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</button>`).join('');
  const st = C.currentStatus(state.weights, today());
  const pr = C.progress(state.profile.startLb, state.profile.goalLb, st.value);
  $('#top-pill').innerHTML = state.profile.pauseWeight ? `<span class="pill">🌿 Habits mode</span>`
    : pr != null ? `<span class="pill rose" aria-label="Progress ${Math.round(pr * 100)} percent">✿ ${Math.round(pr * 100)}%</span>` : `<span class="pill plain">✿ Just starting</span>`;
  const views = { today: renderToday, journey: renderJourney, rewards: renderRewards, insights: renderInsights, settings: renderSettings };
  $('#app').innerHTML = views[ui.tab]();
  if (ui.tab === 'journey' && ui.sub.journey === 'board') mountTiles();
}

/* ═════════════════════ onboarding ═════════════════════ */
function onbDefaults() {
  return { units: 'lb', start: 236, goal: 150, pauseWeight: false, water: 64, waterUnit: 'oz', habits: C.DEFAULT_HABITS.map(h => h.id) };
}
function renderOnboarding() {
  const d = ui.onbData = ui.onbData || onbDefaults();
  const steps = 6, s = ui.onb;
  const dots = `<div class="dots" aria-hidden="true">${Array.from({ length: steps }, (_, i) => `<i class="${i === s ? 'on' : ''}"></i>`).join('')}</div>`;
  const back = s > 0 ? `<button class="btn ghost" data-act="onbBack">Back</button>` : '';
  const next = (label, extra) => `<button class="btn primary" data-act="onbNext" ${extra || ''}>${label || 'Continue'}</button>`;
  let body = '';
  if (s === 0) body = `
    <div class="hero" aria-hidden="true">🌸</div>
    <h1>Welcome to Project 150</h1>
    <p class="sub" style="margin-bottom:14px">A private, gentle companion for habits, rewards and progress — at your own pace.</p>
    <div class="card flat stack">
      <p>💗 <b>Kind by design.</b> No shame, no streak resets, no calorie targets.</p>
      <p>📝 <b>MyFitnessPal stays your food tracker.</b> This app gives you a shortcut and a check-off, nothing more.</p>
      <p>🔒 <b>Your data stays on this device.</b> No accounts, analytics or ads. You can export a backup any time.</p>
    </div>
    <div class="foot" style="flex-direction:column">${next('Let’s begin')}<button class="btn ghost" data-act="enterDemo">Explore with demo data first</button></div>`;
  else if (s === 1) body = `
    <p class="eyebrow">Step 1 of 5</p><h1>Which units do you like?</h1>
    <p class="sub" style="margin-bottom:16px">You can change this later. Everything converts for you.</p>
    <div class="seg" role="group" aria-label="Weight units">${['lb', 'kg'].map(u => `<button data-act="onbUnits" data-v="${u}" aria-pressed="${d.units === u}">${u === 'lb' ? 'Pounds (lb)' : 'Kilograms (kg)'}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Water units">${[['oz', 'Ounces'], ['cup', 'Cups'], ['ml', 'Millilitres']].map(([u, l]) => `<button data-act="onbWaterUnit" data-v="${u}" aria-pressed="${d.waterUnit === u}">${l}</button>`).join('')}</div>
    <div class="foot">${back}${next()}</div>`;
  else if (s === 2) body = `
    <p class="eyebrow">Step 2 of 5</p><h1>Where are you starting?</h1>
    <p class="sub" style="margin-bottom:16px">This anchors your pound board and reward milestones. A rough number is fine — you can edit it later.</p>
    <label class="field"><span>Starting weight (${d.units})</span><input class="big-num" id="onb-start" type="number" inputmode="decimal" step="0.1" min="20" value="${esc(d.start)}" ${d.pauseWeight ? 'disabled' : ''}></label>
    ${sw(d.pauseWeight, 'onbPause', 'I’d rather not track weight right now', 'Use habits, wins and consistency rewards only. You can turn weight on any time.')}
    <div class="foot">${back}${next()}</div>`;
  else if (s === 3) body = `
    <p class="eyebrow">Step 3 of 5</p><h1>Your personal goal</h1>
    <p class="sub" style="margin-bottom:16px">There's no deadline and no required pace. It's a good idea to review your goal with a healthcare professional.</p>
    <label class="field"><span>Goal weight (${d.units})</span><input class="big-num" id="onb-goal" type="number" inputmode="decimal" step="0.1" min="20" value="${esc(d.goal)}"></label>
    <p class="small">Editable at any time in Settings.</p>
    <div class="foot">${back}${next()}</div>`;
  else if (s === 4) body = `
    <p class="eyebrow">Step 4 of 5</p><h1>Water &amp; daily habits</h1>
    <p class="sub" style="margin-bottom:14px">Pick what feels supportive. Everything is optional, skippable, and rest days are welcome.</p>
    <label class="field"><span>Daily water goal (${d.waterUnit === 'cup' ? 'cups' : d.waterUnit})</span><input id="onb-water" type="number" inputmode="decimal" min="0" step="1" value="${esc(d.water)}"></label>
    <div role="group" aria-label="Habits">${C.DEFAULT_HABITS.map(h => `<button class="habit" role="checkbox" aria-checked="${d.habits.includes(h.id)}" data-act="onbHabit" data-id="${h.id}"><span class="box" aria-hidden="true">${d.habits.includes(h.id) ? '✓' : ''}</span><span class="t">${h.icon} ${esc(h.title)}</span></button>`).join('')}</div>
    <div class="foot">${back}${next()}</div>`;
  else {
    const startLb = C.toLb(+d.start, d.units), goalLb = C.toLb(+d.goal, d.units);
    const n = d.pauseWeight ? 0 : C.buildWeightRewards(startLb, goalLb).length;
    body = `
    <div class="hero" aria-hidden="true">🎀</div>
    <h1>You're all set</h1>
    <div class="card flat stack">
      ${d.pauseWeight ? '<p>🌿 Weight tracking is paused — habits, wins and consistency rewards are ready.</p>'
        : `<p>🗺️ A pound board from <b>${esc(d.start)} ${d.units}</b> to <b>${esc(d.goal)} ${d.units}</b>.</p><p>🎁 <b>${n} weight milestones</b> with rewards (all editable), ending with a Nintendo Switch 2.</p>`}
      <p>✨ <b>${C.CONSISTENCY_DEFAULTS.length} consistency rewards</b> for showing up. Missed days never reset them.</p>
      <p>💡 Tip: on your phone, use <b>Add to Home Screen</b> so it opens like an app and works offline.</p>
    </div>
    <div class="foot">${back}${next('Start my journey')}</div>`;
  }
  return `<div class="onb">${dots}${body}</div>`;
}
function onbCapture() {
  const d = ui.onbData;
  const st = $('#onb-start'), g = $('#onb-goal'), w = $('#onb-water');
  if (st) d.start = st.value; if (g) d.goal = g.value; if (w) d.water = w.value;
}
function onbValid() {
  const d = ui.onbData, lb = v => C.toLb(+v, d.units), ok = v => v !== '' && isFinite(+v) && lb(v) > 50 && lb(v) < 1400;
  if (ui.onb === 2 && !d.pauseWeight && !ok(d.start)) return 'Please enter a starting weight (or choose not to track weight).';
  if (ui.onb === 3 && !ok(d.goal)) return 'Please enter a goal weight.';
  if (ui.onb === 4 && !(+d.water >= 0)) return 'Water goal should be a number (0 is fine).';
  return null;
}
function finishOnboarding() {
  const d = ui.onbData;
  const startLb = C.toLb(+d.start, d.units), goalLb = C.toLb(+d.goal, d.units);
  state = C.createProfileState({
    startLb: C.round1(startLb), goalLb: C.round1(goalLb), units: d.units, pauseWeight: d.pauseWeight,
    waterGoalMl: Math.round(C.toMl(+d.water, d.waterUnit)), waterUnit: d.waterUnit, habitIds: d.habits,
  });
  state.prefs.waterStepMl = Math.round(C.toMl(d.waterUnit === 'ml' ? 250 : d.waterUnit === 'cup' ? 1 : 8, d.waterUnit));
  ui.tab = 'today'; ui.onb = 0; ui.onbData = null;
  save(); render();
  toast('Welcome! Start wherever you are. 🌸');
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/* ═════════════════════ TODAY ═════════════════════ */
function currentMessage() {
  const t = today();
  const ctx = C.messageContext(state, t, new Date().getHours());
  const m = C.pickMessage(ctx, state.prefs.messageHistory, t);
  if (m.history.length !== state.prefs.messageHistory.length) { state.prefs.messageHistory = m.history; save(); }
  return m;
}
function renderToday() {
  const t = today(), p = state.profile, day = state.days[t] || {};
  const st = C.currentStatus(state.weights, t);
  const pr = C.progress(p.startLb, p.goalLb, st.value);
  const msg = currentMessage();
  const ready = state.rewards.filter(r => r.status === 'available' && !r.postponed);
  let h = `<div class="view-head"><p class="eyebrow">${esc(fmtD(t, { weekday: 'long' }))}</p><h1 class="h-view">${greeting()}</h1></div>`;

  if (ui.banner) h += `<div class="banner" role="status"><span aria-hidden="true">🔔</span><span style="flex:1">${esc(ui.banner.text)}</span><button class="iconbtn" data-act="dismissBanner" aria-label="Dismiss reminder">✕</button></div>`;

  h += `<section class="card rose" aria-label="Daily encouragement"><p class="message">“${esc(msg.text)}”</p>
    <hr class="soft">${sw(day.rest, 'restDay', 'Rest day', 'Everything today is optional. Rest is part of progress.')}</section>`;

  if (ready.length) h += `<button class="banner" style="width:100%;text-align:left" data-act="tab" data-tab="rewards"><span aria-hidden="true" style="font-size:1.4rem">🎁</span><span style="flex:1"><b>${ready.length} reward${ready.length > 1 ? 's' : ''} ready to claim</b><br><span class="small">${esc(ready.map(r => r.title).slice(0, 3).join(' · '))}</span></span><span aria-hidden="true">›</span></button>`;

  // weight + progress + next reward
  if (!p.pauseWeight) {
    const latest = st.latest;
    const trendTxt = st.kind === 'trend' ? `7-day average <b>${W(st.value)}</b>`
      : st.kind === 'pastTrend' ? `Last 7-day average ${W(st.value)} <span class="tiny">(${esc(fmtD(st.date))})</span>`
      : latest ? 'Not enough data for a trend yet — three weigh-ins within a week makes one.' : 'No weigh-ins yet. Weighing is optional, whenever suits you.';
    h += `<section class="card" aria-label="Weight and progress"><div class="row">
      <div class="ring" style="--p:${pr == null ? 0 : Math.round(pr * 100)}" role="img" aria-label="${pr == null ? 'No progress data yet' : 'Progress ' + Math.round(pr * 100) + ' percent'}"><span>${pr == null ? '—' : Math.round(pr * 100) + '%'}</span></div>
      <div style="flex:1;min-width:0"><p class="eyebrow">Latest weigh-in</p>
        <p style="font-family:var(--serif);font-size:1.5rem;line-height:1.2">${latest ? W(latest.weightLb) : '—'} ${latest ? `<span class="tiny">${esc(fmtD(latest.localDate))}</span>` : ''}</p>
        <p class="small">${trendTxt}</p></div>
      ${p.hideWeight ? `<button class="iconbtn" data-act="reveal" aria-pressed="${ui.reveal}" aria-label="${ui.reveal ? 'Hide weight' : 'Show weight for now'}">${ui.reveal ? '🙈' : '👁️'}</button>` : ''}
      </div></section>`;
  }
  const nr = C.nextReward(state);
  if (nr && !p.pauseWeight) {
    const idx = state.rewards.filter(r => r.type === 'weight').sort((a, b) => b.threshold - a.threshold).indexOf(nr) + 1;
    const togo = st.value != null ? st.value - nr.threshold : null;
    h += `<section class="card peach" aria-label="Next reward"><div class="reward"><div class="ic" aria-hidden="true">${rewardIcon(nr)}</div><div class="body">
      <p class="eyebrow">Next reward</p><p class="title">${esc(nr.title)}</p>
      <p class="small">${hidden() ? `Milestone ${idx}` : `At ${W(nr.threshold)}`}${togo != null && togo > 0 && !hidden() ? ` · about ${Wdelta(togo)} to go` : ''}</p></div></div></section>`;
  } else if (p.pauseWeight) {
    const counts = C.consistencyCounts(state);
    const nc = state.rewards.filter(r => r.type === 'consistency' && r.status === 'locked').sort((a, b) => (counts[b.metric] / b.threshold) - (counts[a.metric] / a.threshold))[0];
    if (nc) h += `<section class="card sage"><div class="reward"><div class="ic" aria-hidden="true">${rewardIcon(nc)}</div><div class="body"><p class="eyebrow">Closest reward</p><p class="title">${esc(nc.title)}</p><p class="small">${counts[nc.metric]} of ${nc.threshold} ${C.METRICS[nc.metric].label}</p></div></div></section>`;
  }

  // MyFitnessPal
  const foodH = C.habitByKind(state, 'food');
  const foodDone = foodH && C.habitDone(state, foodH, t);
  const mfp = C.mfpLink(state.prefs, navigator.userAgent);
  h += `<section class="card" aria-labelledby="mfp-h"><h2 class="h-card" id="mfp-h">Food log</h2>
    <div class="mfp"><a class="btn ghost" style="flex:1" href="${esc(mfp.href)}" ${mfp.app ? '' : 'target="_blank" rel="noopener noreferrer"'}>Open MyFitnessPal <span aria-hidden="true">↗</span></a>
    ${foodH ? `<button class="btn ${foodDone ? 'sage' : 'soft-sage'}" style="flex:1" role="switch" aria-checked="${!!foodDone}" data-act="habit" data-id="${foodH.id}">${foodDone ? '✓ Logged today' : 'I logged my food'}</button>` : ''}</div>
    <p class="tiny" style="margin-top:8px">Not connected to MyFitnessPal — this is a shortcut plus a manual check-off. No calorie targets here.</p></section>`;

  // water
  const goal = state.prefs.waterGoalMl, total = C.waterTotal(state, t), u = state.prefs.waterUnit, step = state.prefs.waterStepMl || 237;
  const cups = goal > 0 ? Math.min(16, Math.max(1, Math.round(goal / step))) : 0, full = goal > 0 ? Math.min(cups, Math.floor(total / step)) : 0;
  h += `<section class="card" aria-labelledby="water-h"><div class="row between"><h2 class="h-card" id="water-h">Water</h2><span class="small">glass = ${esc(C.fmtWater(step, u))}</span></div>
    <p><span class="water-big">${esc(C.fmtWater(total, u))}</span> ${goal > 0 ? `<span class="sub">of ${esc(C.fmtWater(goal, u))}</span>` : ''}</p>
    ${cups ? `<div class="water-cups" role="img" aria-label="${full} of ${cups} glasses">${Array.from({ length: cups }, (_, i) => `<i class="${i < full ? 'full' : ''}"></i>`).join('')}</div>` : ''}
    ${goal > 0 && total >= goal ? `<p class="small" style="margin-bottom:8px">✓ Goal reached. Anything more is entirely up to you.</p>` : ''}
    <div class="row wrap"><button class="btn sage" data-act="water" data-ml="${step}">+ 1 glass</button>
    <button class="btn soft-sage" data-act="waterCustom">+ Other amount</button>
    <button class="btn ghost" data-act="waterUndo" ${total ? '' : 'disabled'} aria-label="Undo last water entry">↶ Undo</button></div></section>`;

  // habits
  const habits = state.habits.filter(x => x.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const done = habits.filter(x => C.habitDone(state, x, t)).length;
  h += `<section class="card" aria-labelledby="hab-h"><div class="row between"><h2 class="h-card" id="hab-h">Today's habits</h2><span class="pill">${done} of ${habits.length}</span></div>
    <p class="small" style="margin-bottom:10px">${day.rest ? 'Rest day — all of this is optional.' : `Any ${state.prefs.habitDayMin > 1 ? state.prefs.habitDayMin + ' habits count' : 'one habit counts'} as a habit day. Skipping is always okay.`}</p>
    ${habits.length ? habits.map(x => habitRow(x, t)).join('') : `<p class="empty">No habits switched on. <button class="linkbtn" data-act="tab" data-tab="settings">Choose some</button></p>`}</section>`;

  // notes
  h += `<section class="card" aria-labelledby="note-h"><h2 class="h-card" id="note-h">How are you today?</h2><p class="small" style="margin-bottom:10px">Optional — just for you.</p>
    ${scale('mood', 'Mood', day.mood, ['😔', '😕', '😐', '🙂', '😊'], ['low', 'a bit low', 'okay', 'good', 'great'])}
    ${scale('energy', 'Energy', day.energy, ['🪫', '🌱', '🌿', '🌸', '✨'], ['very low', 'low', 'medium', 'good', 'high'])}
    <label class="field"><span>Note</span><textarea data-input="dayNote" placeholder="Anything on your mind…">${esc(day.note || '')}</textarea></label>
    ${state.prefs.cycleNotes ? `<label class="field"><span>Cycle note (stored only on this device)</span><input type="text" data-input="cycleNote" value="${esc(day.cycle || '')}" placeholder="Anything you want to remember"></label>` : ''}
    </section>`;
  return h;
}
function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Hello, night owl' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
}
function habitRow(x, t) {
  const log = state.habitLogs[C.logKey(x.id, t)] || {};
  const on = C.habitDone(state, x, t);
  const auto = on && !log.completed && x.kind === 'water';
  const skipped = !on && log.skipped;
  return `<div class="habit-wrap"><button class="habit" role="checkbox" aria-checked="${on}" data-act="habit" data-id="${x.id}" ${auto ? 'aria-disabled="true"' : ''}>
    <span class="box" aria-hidden="true">${on ? '✓' : ''}</span><span class="t">${esc(x.icon || '')} ${esc(x.title)}<small>${on ? (auto ? 'Done — water goal reached' : 'Done') : skipped ? 'Skipped today — that’s okay' : 'Optional'}</small></span></button>
    ${on ? '' : `<button class="skipbtn" data-act="skip" data-id="${x.id}" aria-pressed="${!!skipped}" aria-label="Skip ${esc(x.title)} today">${skipped ? 'Skipped' : 'Skip'}</button>`}</div>`;
}
function scale(field, label, val, icons, words) {
  return `<p class="eyebrow" style="margin:6px 0">${label}</p><div class="scale" role="group" aria-label="${label}" style="margin-bottom:12px">${icons.map((ic, i) =>
    `<button data-act="scale" data-field="${field}" data-v="${i + 1}" aria-pressed="${val === i + 1}" aria-label="${label}: ${words[i]}">${ic}</button>`).join('')}</div>`;
}
function rewardIcon(r) { return r.image ? `<img src="${esc(r.image)}" alt="">` : esc(r.icon || '🎁'); }

/* ═════════════════════ JOURNEY ═════════════════════ */
function seg(tab, opts) {
  return `<div class="seg" role="group" aria-label="View">${opts.map(([v, l]) => `<button data-act="sub" data-tab="${tab}" data-v="${v}" aria-pressed="${ui.sub[tab] === v}">${l}</button>`).join('')}</div>`;
}
function renderJourney() {
  const v = ui.sub.journey;
  let h = `<div class="view-head"><p class="eyebrow">Your journey</p><h1 class="h-view">Every pound, every win</h1></div>`;
  h += seg('journey', [['board', 'Board'], ['chart', 'Chart'], ['log', 'Weigh-ins'], ['wins', 'Wins']]);
  if (v === 'wins') return h + renderWins();
  if (state.profile.pauseWeight) return h + `<div class="card sage empty"><span class="e" aria-hidden="true">🌿</span><p><b>Weight tracking is paused.</b></p><p class="small" style="margin:6px 0 12px">Your habits and non-scale wins still count fully.</p><button class="btn ghost" data-act="toggle" data-path="profile.pauseWeight">Resume weight tracking</button></div>`;
  if (v === 'chart') return h + renderChart();
  if (v === 'log') return h + renderLog();
  return h + renderBoard();
}
function renderBoard() {
  const p = state.profile, t = today(), dir = C.direction(p.startLb, p.goalLb);
  if (!dir) return `<div class="card empty"><span class="e">🎉</span><p>Your starting and goal weights are the same — you're already there. Adjust them in Settings if you like.</p></div>`;
  const st = C.currentStatus(state.weights, t);
  const cur = st.kind === 'trend' || st.kind === 'pastTrend' ? st.value : null;
  const best = C.bestTrend(state.weights, dir);
  const pr = C.progress(p.startLb, p.goalLb, st.value);
  const released = cur != null ? Math.max(0, dir * (p.startLb - cur)) : null;
  let h = `<section class="card rose"><div class="row"><div class="ring" style="--p:${pr == null ? 0 : Math.round(pr * 100)}" aria-hidden="true"><span>${pr == null ? '—' : Math.round(pr * 100) + '%'}</span></div>
    <div><p class="eyebrow">${W(p.startLb)} → ${W(p.goalLb)}</p>
    <p style="font-family:var(--serif);font-size:1.25rem">${released != null ? (hidden() ? 'Progress ' + Math.round(pr * 100) + '%' : Wdelta(released) + ' released') : 'Your board is ready'}</p>
    <p class="small">${cur == null ? (st.latest ? 'Tiles light up from your 7-day average once you have three weigh-ins in a week.' : 'Log a weigh-in whenever you like — no daily weighing needed.') : st.kind === 'pastTrend' ? 'From your last 7-day average.' : 'From your current 7-day average.'}</p></div></div>
    ${p.goalLb > p.startLb ? '<p class="tiny" style="margin-top:8px">Your goal is above your starting weight — the board counts up.</p>' : ''}</section>`;
  h += `<div class="legend" aria-hidden="true"><span><i class="tile-sw now">✓</i>Current trend</span><span><i class="tile-sw past">↺</i>Reached before</span><span><i class="tile-sw ahead"></i>Ahead</span><span>🎁 Reward</span></div>`;
  const tiles = C.poundTiles(p.startLb, p.goalLb);
  const marks = {};
  state.rewards.filter(r => r.type === 'weight').forEach(r => { marks[dir > 0 ? Math.ceil(r.threshold) : Math.floor(r.threshold)] = r; });
  ui.tileData = { tiles, cur, best, dir, marks };
  const nowCount = tiles.filter(x => C.tileState(x, cur, best, dir) === 'now').length;
  const pastCount = tiles.filter(x => C.tileState(x, cur, best, dir) === 'past').length;
  h += `<div class="tiles" id="tiles" tabindex="0" role="list" aria-label="Pound board: ${tiles.length} tiles. ${nowCount} at your current trend${pastCount ? ', ' + pastCount + ' reached before' : ''}."><div class="tiles-inner" id="tiles-inner"></div></div>
    <div class="row between" style="margin-top:10px"><span class="small">${tiles.length} tiles · one per pound</span>${nowCount ? `<button class="btn sm ghost" data-act="jumpTiles">Jump to where I am</button>` : ''}</div>
    <p class="tiny" style="margin-top:10px">No projected goal date — your pace is yours.</p>`;
  return h;
}
function mountTiles() {
  const box = $('#tiles'), inner = $('#tiles-inner'), d = ui.tileData;
  if (!box || !d) return;
  const gap = 6, padd = 6, width = box.clientWidth - padd * 2;
  const cols = Math.max(4, Math.min(8, Math.floor((width + gap) / 60)));
  const size = (width - gap * (cols - 1)) / cols, rowH = size + gap;
  const rows = Math.ceil(d.tiles.length / cols);
  inner.style.height = (rows * rowH + padd * 2) + 'px';
  const label = { now: 'at your current trend', past: 'reached before', ahead: 'ahead' };
  function draw() {
    const first = Math.max(0, Math.floor(box.scrollTop / rowH) - 2);
    const last = Math.min(rows, first + Math.ceil(box.clientHeight / rowH) + 4);
    let html = '';
    for (let i = first * cols; i < Math.min(d.tiles.length, last * cols); i++) {
      const w = d.tiles[i], s = C.tileState(w, d.cur, d.best, d.dir), r = d.marks[w], row = Math.floor(i / cols), col = i % cols;
      const n = hidden() ? '#' + (i + 1) : units() === 'kg' ? C.round1(w / C.LB_PER_KG) : w;
      html += `<div class="tile ${s}${i === d.tiles.length - 1 ? ' goal' : ''}" role="listitem" style="left:${padd + col * rowH}px;top:${padd + row * rowH}px;width:${size}px;height:${size}px"
        aria-label="${hidden() ? 'Pound ' + (i + 1) : esc(C.fmtWeight(w, units()))}: ${label[s]}${r ? ', reward: ' + esc(r.title) : ''}">
        ${r ? `<span class="m" aria-hidden="true">${r.status === 'claimed' ? '✓' : '🎁'}</span>` : ''}<span class="n">${n}</span><span class="s" aria-hidden="true">${s === 'now' ? '✓' : s === 'past' ? '↺' : (i + 1) + ' lb'}</span></div>`;
    }
    inner.innerHTML = html;
  }
  let raf = 0;
  box.onscroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  ui.tileJump = () => {
    const idx = d.tiles.map(w => C.tileState(w, d.cur, d.best, d.dir)).lastIndexOf('now');
    box.scrollTop = Math.max(0, Math.floor(idx / cols) * rowH - box.clientHeight / 2);
    draw();
  };
  draw();
}
function renderChart() {
  const p = state.profile, t = today();
  if ((p.hideCharts || p.hideWeight) && !ui.chartOnce && !ui.reveal)
    return `<div class="card empty"><span class="e" aria-hidden="true">🙈</span><p>Charts are hidden.</p><p class="small" style="margin:6px 0 12px">You chose to hide ${p.hideWeight ? 'weight numbers' : 'charts'}. You can peek just this once.</p><button class="btn ghost" data-act="chartOnce">Show the chart this time</button></div>`;
  const all = C.trendSeries(state.weights, t);
  const series = ui.chartRange ? all.slice(-ui.chartRange) : all;
  let h = `<div class="seg" role="group" aria-label="Chart range">${[[30, '30 days'], [90, '90 days'], [0, 'All']].map(([v, l]) => `<button data-act="chartRange" data-v="${v}" aria-pressed="${ui.chartRange === v}">${l}</button>`).join('')}</div>`;
  const raw = series.filter(x => x.raw != null);
  if (raw.length < 2) return h + `<div class="card empty"><span class="e" aria-hidden="true">📈</span><p>Your chart appears after a couple of weigh-ins.</p></div>`;
  const Wd = 340, Hd = 210, L = 36, R = 10, T = 12, B = 24;
  const vals = series.flatMap(x => [x.raw, x.value]).filter(v => v != null).map(v => C.fromLb(v, units()));
  const goalV = C.fromLb(p.goalLb, units());
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const showGoal = goalV >= lo - (hi - lo) * 0.6 && goalV <= hi + (hi - lo) * 0.6;
  if (showGoal) { lo = Math.min(lo, goalV); hi = Math.max(hi, goalV); }
  const padV = Math.max(0.5, (hi - lo) * 0.08); lo -= padV; hi += padV;
  const n = series.length, x = i => L + (n === 1 ? 0 : i * (Wd - L - R) / (n - 1)), y = v => T + (hi - v) * (Hd - T - B) / (hi - lo);
  const seg = (key) => { let d = '', pen = false; series.forEach((pt, i) => { const v = pt[key]; if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(C.fromLb(v, units())).toFixed(1); pen = true; }); return d; };
  const ticks = [lo + padV, (lo + hi) / 2, hi - padV];
  const xl = [0, Math.floor((n - 1) / 2), n - 1];
  const last = raw[raw.length - 1], lastT = series.filter(x => x.value != null).pop();
  h += `<section class="card"><svg class="chart" viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="Weight chart, ${esc(fmtD(series[0].date))} to ${esc(fmtD(series[n - 1].date))}. Latest weigh-in ${esc(C.fmtWeight(last.raw, units()))}${lastT ? ', latest 7-day average ' + esc(C.fmtWeight(lastT.value, units())) : ''}. Missing days are left as gaps.">
    ${ticks.map(v => `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="2 3"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${C.round1(v)}</text>`).join('')}
    ${showGoal ? `<line x1="${L}" x2="${Wd - R}" y1="${y(goalV)}" y2="${y(goalV)}" stroke="var(--gold)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${Wd - R}" y="${y(goalV) - 4}" text-anchor="end" style="fill:var(--gold)">goal</text>` : ''}
    <path d="${seg('raw')}" fill="none" stroke="var(--rose)" stroke-width="1.2" opacity=".55"/>
    <path d="${seg('value')}" fill="none" stroke="var(--sage-deep)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    ${series.map((pt, i) => pt.raw == null ? '' : `<circle cx="${x(i)}" cy="${y(C.fromLb(pt.raw, units()))}" r="2.8" fill="var(--rose-deep)"/>`).join('')}
    ${xl.map((i, k) => `<text x="${x(i)}" y="${Hd - 6}" text-anchor="${k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}">${esc(fmtD(series[i].date, { month: 'short', day: 'numeric' }))}</text>`).join('')}
    </svg>
    <div class="legend"><span><svg width="18" height="8" aria-hidden="true"><circle cx="9" cy="4" r="3" fill="var(--rose-deep)"/></svg>Weigh-ins</span><span><svg width="22" height="8" aria-hidden="true"><path d="M1 4h20" stroke="var(--sage-deep)" stroke-width="3"/></svg>7-day average (3+ weigh-ins)</span>${showGoal ? '<span><svg width="22" height="8" aria-hidden="true"><path d="M1 4h20" stroke="var(--gold)" stroke-width="2" stroke-dasharray="5 3"/></svg>Goal</span>' : ''}</div>
    <p class="tiny">Gaps are days without a weigh-in. No goal-date projection.</p>
    <button class="linkbtn" data-act="toggleTable" aria-expanded="${ui.showTable}">${ui.showTable ? 'Hide' : 'Show'} as a table</button>
    ${ui.showTable ? `<table style="width:100%;font-size:.85rem;margin-top:8px;border-collapse:collapse"><caption class="sr">Weigh-ins and 7-day averages</caption><thead><tr><th style="text-align:left">Date</th><th style="text-align:right">Weigh-in</th><th style="text-align:right">7-day avg</th></tr></thead><tbody>
      ${series.filter(x => x.raw != null).reverse().slice(0, 30).map(x => `<tr><td>${esc(fmtD(x.date))}</td><td style="text-align:right">${esc(C.fmtWeight(x.raw, units()))}</td><td style="text-align:right">${x.value == null ? '—' : esc(C.fmtWeight(x.value, units()))}</td></tr>`).join('')}</tbody></table>` : ''}
    </section>`;
  return h;
}
function renderLog() {
  const list = state.weights.slice().sort((a, b) => (b.localDate + b.timestamp).localeCompare(a.localDate + a.timestamp));
  const f = state.prefs.weighFrequency || 'whenever';
  let h = `<section class="card"><p class="small" style="margin-bottom:8px">How often would you like to weigh in? It's never required.</p>
    <div class="chips" role="group" aria-label="Weigh-in frequency">${[['daily', 'Daily'], ['few', 'A few times a week'], ['weekly', 'Weekly'], ['whenever', 'Whenever']].map(([v, l]) => `<button class="chip" data-act="freq" data-v="${v}" aria-pressed="${f === v}">${l}</button>`).join('')}</div>
    ${f === 'weekly' || f === 'whenever' ? '<p class="tiny" style="margin-top:8px">Weighing less often? You can confirm a milestone you’ve held from the Rewards tab.</p>' : ''}</section>`;
  h += `<button class="btn primary block" data-act="logWeight" style="margin-bottom:12px">+ Add a weigh-in</button>`;
  if (!list.length) return h + `<div class="card empty"><span class="e" aria-hidden="true">⚖️</span><p>No weigh-ins yet.</p></div>`;
  h += `<section class="card" aria-label="Weigh-ins">${list.map(w => `<div class="entry"><div class="d"><b>${esc(fmtD(w.localDate, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b>${w.note ? `<div class="small">${esc(w.note)}</div>` : ''}</div>
    <span class="w">${W(w.weightLb)}</span>
    <button class="iconbtn" data-act="editWeight" data-id="${w.id}" aria-label="Edit weigh-in from ${esc(fmtD(w.localDate))}">✎</button>
    <button class="iconbtn" data-act="delWeight" data-id="${w.id}" aria-label="Delete weigh-in from ${esc(fmtD(w.localDate))}">🗑</button></div>`).join('')}</section>`;
  return h;
}
function renderWins() {
  const list = state.nsv.slice().sort((a, b) => b.date.localeCompare(a.date));
  let h = `<section class="card sage"><h2 class="h-card">Non-scale wins</h2><p class="small" style="margin-bottom:10px">These count just as much as the scale. Tap one to note it.</p>
    <div class="chips">${C.NSV_CATEGORIES.map(([id, ic, l]) => `<button class="chip" data-act="addWin" data-cat="${id}"><span aria-hidden="true">${ic}</span> ${l}</button>`).join('')}</div></section>`;
  if (!list.length) return h + `<div class="card empty"><span class="e" aria-hidden="true">🌼</span><p>Your wins will gather here.</p></div>`;
  const cat = id => C.NSV_CATEGORIES.find(c => c[0] === id) || C.NSV_CATEGORIES[6];
  h += `<section class="card" aria-label="Your wins">${list.map(n => `<div class="entry"><span style="font-size:1.4rem" aria-hidden="true">${cat(n.category)[1]}</span><div class="d"><b>${esc(cat(n.category)[2])}</b><div class="small">${esc(n.note || '')}</div><div class="tiny">${esc(fmtD(n.date))}</div></div>
    <button class="iconbtn" data-act="delWin" data-id="${n.id}" aria-label="Delete win">🗑</button></div>`).join('')}</section>`;
  return h;
}

/* ═════════════════════ REWARDS ═════════════════════ */
function renderRewards() {
  let h = `<div class="view-head"><p class="eyebrow">Rewards</p><h1 class="h-view">Little joys, well earned</h1></div>`;
  h += seg('rewards', [['milestones', 'Milestones'], ['consistency', 'Consistency'], ['savings', 'Savings fund']]);
  const v = ui.sub.rewards;
  if (v === 'consistency') return h + renderConsistency();
  if (v === 'savings') return h + renderSavings();
  const dir = C.direction(state.profile.startLb, state.profile.goalLb) || 1;
  const weight = state.rewards.filter(r => r.type === 'weight').sort((a, b) => dir * (b.threshold - a.threshold));
  const ready = state.rewards.filter(r => r.status === 'available');
  const custom = state.rewards.filter(r => r.type === 'custom');
  h += `<p class="small" style="margin:0 2px 12px">Rewards are suggestions — swap, postpone or skip any of them. Nothing is ever purchased automatically, and free ideas count just as much.</p>`;
  if (ready.length) h += `<h2 class="h-card" style="margin:4px 2px 8px">Ready to claim</h2>` + ready.map(r => rewardCard(r, weight)).join('');
  if (state.profile.pauseWeight) h += `<div class="card flat"><p class="small">🌿 Weight tracking is paused, so weight milestones won't unlock on their own. Consistency rewards keep counting.</p></div>`;
  h += `<h2 class="h-card" style="margin:14px 2px 8px">Weight milestones</h2>`;
  h += weight.filter(r => r.status !== 'available').map(r => rewardCard(r, weight)).join('') || `<div class="card empty"><p>No weight milestones — your start and goal are the same.</p></div>`;
  h += `<h2 class="h-card" style="margin:14px 2px 8px">Just for me</h2>`;
  h += custom.filter(r => r.status !== 'available').map(r => rewardCard(r, weight)).join('') || `<p class="small" style="margin:0 2px 10px">Add your own reward for anything you like — a new routine, a hard week, a birthday.</p>`;
  h += `<button class="btn primary block" data-act="editReward">+ Add a reward</button>`;
  return h;
}
function rewardCard(r, weightList) {
  const counts = C.consistencyCounts(state);
  const status = r.status === 'available' && r.postponed ? 'postponed' : r.status;
  const label = { locked: '🔒 Locked', available: '✨ Ready to claim', claimed: '✓ Claimed', skipped: '↷ Skipped', postponed: '⏸ Saved for later' }[status];
  let meta = '';
  if (r.type === 'weight') {
    const idx = weightList.indexOf(r) + 1;
    meta = hidden() ? `Milestone ${idx} of ${weightList.length}` : `At ${W(r.threshold)}${r.lossLb && r.auto ? ` · ${Wdelta(r.lossLb)} from start` : ''}`;
  } else if (r.type === 'consistency') {
    const c = Math.min(counts[r.metric] || 0, r.threshold);
    meta = `${c} of ${r.threshold} ${C.METRICS[r.metric] ? C.METRICS[r.metric].label : 'days'}`;
  } else meta = 'Your own reward — claim it whenever it feels right';
  const acts = [];
  if (r.status === 'available') {
    acts.push(`<button class="btn sm primary" data-act="claim" data-id="${r.id}">🎉 Claim</button>`);
    acts.push(`<button class="btn sm ghost" data-act="postpone" data-id="${r.id}">${r.postponed ? 'Bring back' : 'Save for later'}</button>`);
  }
  if (r.status === 'locked' && r.type === 'weight' && !state.profile.pauseWeight) acts.push(`<button class="btn sm soft-sage" data-act="confirmMilestone" data-id="${r.id}">I've held this — confirm</button>`);
  if (r.status === 'locked' && r.type === 'custom') acts.push(`<button class="btn sm soft-sage" data-act="unlockCustom" data-id="${r.id}">Unlock now</button>`);
  if (r.status === 'skipped') acts.push(`<button class="btn sm ghost" data-act="restore" data-id="${r.id}">Restore</button>`);
  else if (r.status !== 'claimed') acts.push(`<button class="btn sm ghost" data-act="skipReward" data-id="${r.id}">Skip</button>`);
  acts.push(`<button class="btn sm ghost" data-act="editReward" data-id="${r.id}" aria-label="Edit ${esc(r.title)}">✎ Edit</button>`);
  return `<article class="card reward ${r.status}" aria-label="${esc(r.title)}, ${label.replace(/^\S+ /, '')}">
    <div class="ic" aria-hidden="true">${rewardIcon(r)}</div><div class="body">
    <p class="title">${esc(r.title)}</p>
    <p class="small">${meta}${r.budget ? ' · budget ' + esc(money(r.budget)) : ''}</p>
    ${r.type === 'consistency' && r.status === 'locked' ? `<div class="bar" style="margin:6px 0" role="img" aria-label="${meta}"><i style="width:${Math.min(100, (counts[r.metric] || 0) / r.threshold * 100)}%"></i></div>` : ''}
    ${r.description ? `<p class="small">${esc(r.description)}</p>` : ''}
    ${r.freeAlt ? `<p class="small">💡 Free idea: ${esc(r.freeAlt)}</p>` : ''}
    ${r.url ? `<p class="small"><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">View link ↗</a></p>` : ''}
    <span class="status ${status}">${label}${r.status === 'claimed' && r.claimedAt ? ' ' + esc(fmtD(r.claimedAt, { month: 'short', day: 'numeric', year: 'numeric' })) : ''}${r.status === 'available' && r.earnedAt ? ' · earned ' + esc(fmtD(r.earnedAt, { month: 'short', day: 'numeric' })) : ''}</span>
    <div class="actions">${acts.join('')}</div></div></article>`;
}
function renderConsistency() {
  const list = state.rewards.filter(r => r.type === 'consistency').sort((a, b) => a.threshold - b.threshold);
  return `<div class="card flat"><p class="small">Counted as <b>distinct days, in total</b> — not streaks. Missed days never reset anything, and logging twice on one day still counts once.</p>
    <label class="field" style="margin:10px 0 0"><span>A “habit day” means completing at least…</span>
    <select data-change="habitDayMin">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${state.prefs.habitDayMin === n ? 'selected' : ''}>${n} habit${n > 1 ? 's' : ''}</option>`).join('')}</select></label></div>`
    + list.map(r => rewardCard(r, [])).join('')
    + `<button class="btn primary block" data-act="editReward" data-type="consistency">+ Add a consistency reward</button>`;
}
function renderSavings() {
  const s = state.savings, total = s.deposits.reduce((a, d) => a + d.amount, 0), pct = s.target > 0 ? Math.min(1, total / s.target) : 0;
  const ws = C.weekStart(today()), hd = C.weekSummary(state, ws).habitDays;
  return `<section class="card rose"><label class="field"><span>Saving for</span><input type="text" data-change="savingsTitle" value="${esc(s.title)}"></label>
    <div class="row between"><p style="font-family:var(--serif);font-size:1.6rem">${money(total) || '$0'}</p><p class="sub">of <label class="sr" for="sv-target">Target</label><input id="sv-target" type="number" inputmode="decimal" min="0" step="1" data-change="savingsTarget" value="${esc(s.target)}" style="width:110px;display:inline-block;min-height:40px"></p></div>
    <div class="bar rose" role="img" aria-label="${Math.round(pct * 100)} percent saved"><i style="width:${pct * 100}%"></i></div>
    <p class="small" style="margin-top:6px">${Math.round(pct * 100)}% saved. Prices change — update the target any time.</p></section>
    <form class="card" data-submit="deposit"><h2 class="h-card">Add a deposit</h2>
    <div class="grid2"><label class="field"><span>Amount ($)</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" required></label>
    <label class="field"><span>Date</span><input name="date" type="date" value="${today()}" max="${today()}" required></label></div>
    <label class="field"><span>Note (optional)</span><input name="note" type="text" placeholder="e.g. $1 per habit day"></label>
    <div class="row wrap"><button class="btn primary">Add deposit</button>${hd ? `<button type="button" class="btn soft" data-act="habitDeposit" data-v="${hd}">Fill in $1 × ${hd} habit days this week</button>` : ''}</div>
    <p class="tiny" style="margin-top:8px">Optional, and just a tracker — no money moves. Contributions can celebrate consistency, not just the scale. Spending is never the measure of success.</p></form>
    ${s.deposits.length ? `<section class="card" aria-label="Deposits">${s.deposits.slice().sort((a, b) => b.date.localeCompare(a.date)).map(d => `<div class="entry"><div class="d"><b>${esc(money(d.amount))}</b> <span class="tiny">${esc(fmtD(d.date))}</span>${d.note ? `<div class="small">${esc(d.note)}</div>` : ''}</div><button class="iconbtn" data-act="delDeposit" data-id="${d.id}" aria-label="Delete deposit of ${esc(money(d.amount))}">🗑</button></div>`).join('')}</section>` : ''}`;
}

/* ═════════════════════ INSIGHTS ═════════════════════ */
function renderInsights() {
  let h = `<div class="view-head"><p class="eyebrow">Insights</p><h1 class="h-view">Your week, gently</h1></div>`;
  h += seg('insights', [['week', 'Weekly summary'], ['journal', 'Journal']]);
  if (ui.sub.insights === 'journal') return h + renderJournal();
  const w = C.weekSummary(state, ui.week), pw = C.weekSummary(state, C.addDays(ui.week, -7));
  const isThis = ui.week === C.weekStart(today());
  h += `<div class="row between" style="margin-bottom:12px"><button class="iconbtn" data-act="week" data-v="-7" aria-label="Previous week">‹</button>
    <p style="font-weight:700">${isThis ? 'This week · ' : ''}${esc(fmtD(w.start, { month: 'short', day: 'numeric' }))} – ${esc(fmtD(w.end, { month: 'short', day: 'numeric' }))}</p>
    <button class="iconbtn" data-act="week" data-v="7" aria-label="Next week" ${isThis ? 'disabled' : ''}>›</button></div>`;
  const tile = (v, label, prev) => `<div class="ins"><div class="v">${v}</div><div style="font-weight:700;font-size:.82rem">${label}</div><div class="c">${C.compareNeutral(v, prev)}</div></div>`;
  h += `<div class="grid2" style="margin-bottom:12px">${tile(w.daysLogged, 'Days checked in', pw.daysLogged)}${tile(w.habitDays, 'Habit days', pw.habitDays)}${tile(w.foodDays, 'Food logged', pw.foodDays)}${tile(w.waterDays, 'Water-goal days', pw.waterDays)}${tile(w.movementDays, 'Movement days', pw.movementDays)}${tile(w.restDays, 'Rest days', pw.restDays)}</div>`;
  h += `<section class="card"><h2 class="h-card">Habits this week</h2>${w.habits.length ? w.habits.map(x => `<div class="hbar"><span>${esc(x.icon || '')} ${esc(x.title)}</span><span class="small">${x.count} of 7</span><div class="bar"><i style="width:${x.count / 7 * 100}%"></i></div></div>`).join('') : '<p class="small">No habits switched on.</p>'}</section>`;
  if (!state.profile.pauseWeight && !state.profile.hideCharts) {
    let wt = 'Not enough weigh-ins for a 7-day average this week — and that’s completely fine.';
    if (w.trendEnd != null && w.trendStart != null) { const d = w.trendEnd - w.trendStart; wt = hidden() ? 'Your 7-day average is hidden.' : `7-day average ${W(w.trendStart)} → ${W(w.trendEnd)} (${d === 0 ? 'no change' : (d < 0 ? '−' : '+') + Wdelta(d)}).`; }
    else if (w.trendEnd != null) wt = `7-day average at week's end: ${W(w.trendEnd)}.`;
    h += `<section class="card"><h2 class="h-card">Weight trend <span class="tiny">(optional)</span></h2><p class="small">${wt} ${w.weighIns} weigh-in${w.weighIns === 1 ? '' : 's'}.</p><p class="tiny" style="margin-top:6px">The scale is only one measure. Your habits still count.</p></section>`;
  }
  h += `<section class="card sage"><h2 class="h-card">Non-scale wins</h2>${w.nsv.length ? w.nsv.map(n => `<p>🌼 ${esc((C.NSV_CATEGORIES.find(c => c[0] === n.category) || [0, 0, 'Win'])[2])}${n.note ? ' — ' + esc(n.note) : ''}</p>`).join('') : '<p class="small">None noted this week. <button class="linkbtn" data-act="goWins">Add one</button></p>'}</section>`;
  if (w.cravings) h += `<section class="card"><p class="small">🫶 You checked in with craving support ${w.cravings} time${w.cravings > 1 ? 's' : ''}. Noticing is the whole point.</p></section>`;
  if (state.prefs.cycleNotes) {
    const notes = Array.from({ length: 7 }, (_, i) => C.addDays(ui.week, i)).filter(d => state.days[d] && state.days[d].cycle);
    h += `<section class="card"><h2 class="h-card">Cycle notes</h2>${notes.length ? notes.map(d => `<p class="small"><b>${esc(fmtD(d))}:</b> ${esc(state.days[d].cycle)}</p>`).join('') : '<p class="small">No notes this week.</p>'}<p class="tiny" style="margin-top:6px">Stored only on this device. The app never infers or predicts anything from these.</p></section>`;
  }
  h += `<div class="row wrap"><button class="btn ghost sm" data-act="export" data-kind="daily">Export daily CSV</button><button class="btn ghost sm" data-act="export" data-kind="json">Full backup (JSON)</button></div>`;
  return h;
}
function renderJournal() {
  const list = state.journal.slice().sort((a, b) => (b.date + (b.ts || '')).localeCompare(a.date + (a.ts || '')));
  let h = `<button class="btn primary block" data-act="craving" style="margin-bottom:12px">🫶 Open craving support</button>`;
  if (!list.length) return h + `<div class="card empty"><span class="e" aria-hidden="true">📓</span><p>Journal entries from craving support appear here. No scores, no judgement.</p></div>`;
  return h + list.map(j => `<article class="card"><div class="row between"><p><b>${esc((C.CRAVINGS[j.cravingType] || {}).icon || '💭')} ${esc((C.CRAVINGS[j.cravingType] || {}).label || 'Note')}</b> <span class="tiny">${esc(fmtD(j.date))}</span></p>
    <button class="iconbtn" data-act="delJournal" data-id="${j.id}" aria-label="Delete journal entry">🗑</button></div>
    ${j.trigger ? `<p class="small"><b>What was going on:</b> ${esc(j.trigger)}</p>` : ''}${j.response ? `<p class="small"><b>What I chose:</b> ${esc(j.response)}</p>` : ''}
    ${j.satisfaction ? `<p class="small"><b>Satisfaction:</b> ${'♥'.repeat(j.satisfaction)}<span aria-hidden="true">${'♡'.repeat(5 - j.satisfaction)}</span> <span class="sr">${j.satisfaction} of 5</span></p>` : ''}${j.note ? `<p class="small">${esc(j.note)}</p>` : ''}</article>`).join('');
}

/* ═════════════════════ SETTINGS ═════════════════════ */
function renderSettings() {
  const p = state.profile, pr = state.prefs, n = pr.notifications;
  const notifSupport = 'Notification' in window;
  const perm = notifSupport ? Notification.permission : 'unsupported';
  const acc = (id, icon, title, body) => `<details class="acc" ${ui.openAcc[id] ? 'open' : ''} data-acc="${id}"><summary><span class="ic" aria-hidden="true">${icon}</span>${title}</summary><div class="in">${body}</div></details>`;
  let h = `<div class="view-head"><p class="eyebrow">Settings</p><h1 class="h-view">Make it yours</h1></div>`;

  h += acc('goal', '🎯', 'Starting point & goal', `
    <form data-submit="profile">
    <div class="grid2"><label class="field"><span>Starting weight (${p.units})</span><input name="start" type="number" inputmode="decimal" step="0.1" value="${Wnum(p.startLb)}" required></label>
    <label class="field"><span>Goal weight (${p.units})</span><input name="goal" type="number" inputmode="decimal" step="0.1" value="${Wnum(p.goalLb)}" required></label></div>
    <button class="btn primary block">Preview changes</button></form>
    <p class="tiny" style="margin-top:8px">No deadline, no required pace. Consider reviewing your goal with a healthcare professional. Earned and claimed rewards are never changed.</p>
    <label class="field" style="margin-top:12px"><span>Units</span><select data-change="units"><option value="lb" ${p.units === 'lb' ? 'selected' : ''}>Pounds (lb)</option><option value="kg" ${p.units === 'kg' ? 'selected' : ''}>Kilograms (kg)</option></select></label>`);

  h += acc('privacy', '🙈', 'Display & privacy', `
    <label class="field"><span>Theme</span><select data-change="theme">${[['auto', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}" ${p.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${sw(p.hideWeight, 'toggle', 'Hide weight numbers', 'Weights show as ••• everywhere. Progress still shows as a percentage.', 'data-path="profile.hideWeight"')}
    ${sw(p.hideCharts, 'toggle', 'Hide charts', 'You can still peek when you choose to.', 'data-path="profile.hideCharts"')}
    ${sw(p.pauseWeight, 'toggle', 'Pause weight tracking', 'Hides weigh-ins and weight cards. Habits, wins and consistency rewards carry on.', 'data-path="profile.pauseWeight"')}
    ${sw(pr.cycleNotes, 'toggle', 'Menstrual-cycle notes', 'An optional note field on Today, stored only here. Nothing is inferred or predicted.', 'data-path="prefs.cycleNotes"')}`);

  h += acc('water', '💧', 'Water', `
    <div class="grid2"><label class="field"><span>Daily goal (${pr.waterUnit === 'cup' ? 'cups' : pr.waterUnit})</span><input type="number" inputmode="decimal" min="0" step="any" data-change="waterGoal" value="${C.round1(C.fromMl(pr.waterGoalMl, pr.waterUnit))}"></label>
    <label class="field"><span>Glass size (${pr.waterUnit === 'cup' ? 'cups' : pr.waterUnit})</span><input type="number" inputmode="decimal" min="0.1" step="any" data-change="waterStep" value="${C.round1(C.fromMl(pr.waterStepMl, pr.waterUnit))}"></label></div>
    <label class="field"><span>Units</span><select data-change="waterUnit">${[['oz', 'Ounces (oz)'], ['cup', 'Cups'], ['ml', 'Millilitres (ml)'], ['l', 'Litres (L)']].map(([v, l]) => `<option value="${v}" ${pr.waterUnit === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="tiny">Set a goal that suits you — there's no pressure to go past it. Set 0 for no goal.</p>`);

  const habits = state.habits.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  h += acc('habits', '✅', 'Habits', `
    <p class="small" style="margin-bottom:6px">Rename, reorder, or switch habits on and off. History is kept.</p>
    ${habits.map((x, i) => `<div class="habit-edit">
      <label class="sr" for="hi-${x.id}">Icon for ${esc(x.title)}</label><input id="hi-${x.id}" type="text" value="${esc(x.icon || '')}" data-change="habitIcon" data-id="${x.id}" style="width:52px;text-align:center;min-height:42px;padding:6px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper)">
      <label class="sr" for="ht-${x.id}">Habit name</label><input id="ht-${x.id}" type="text" value="${esc(x.title)}" data-change="habitTitle" data-id="${x.id}">
      <button class="iconbtn" data-act="habitMove" data-id="${x.id}" data-v="-1" aria-label="Move ${esc(x.title)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="iconbtn" data-act="habitMove" data-id="${x.id}" data-v="1" aria-label="Move ${esc(x.title)} down" ${i === habits.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="switch" style="width:auto;min-height:44px" role="switch" aria-checked="${x.active}" data-act="habitActive" data-id="${x.id}" aria-label="${esc(x.title)} active"><span class="track" aria-hidden="true"></span></button>
      ${x.id.startsWith('h-') ? `<button class="iconbtn" data-act="habitDelete" data-id="${x.id}" aria-label="Delete ${esc(x.title)}">🗑</button>` : ''}
    </div>`).join('')}
    <form data-submit="addHabit" class="row" style="margin-top:12px"><label class="sr" for="new-habit">New habit</label><input id="new-habit" name="title" type="text" placeholder="Add a habit, e.g. Stretch before bed" required><button class="btn sage">Add</button></form>
    <label class="field" style="margin-top:12px"><span>A habit day means completing at least…</span><select data-change="habitDayMin">${[1, 2, 3, 4, 5].map(k => `<option value="${k}" ${pr.habitDayMin === k ? 'selected' : ''}>${k} habit${k > 1 ? 's' : ''}</option>`).join('')}</select></label>`);

  h += acc('craving', '🫶', 'Craving support', `
    <p class="small" style="margin-bottom:8px">One per line. Shown as gentle options in craving support.</p>
    <label class="field"><span>Snacks I enjoy</span><textarea data-change="list" data-key="snacks" placeholder="Greek yogurt with berries&#10;Popcorn&#10;Dark chocolate square">${esc(pr.snacks.join('\n'))}</textarea></label>
    <label class="field"><span>My common triggers</span><textarea data-change="list" data-key="triggers" placeholder="After work&#10;Scrolling at night">${esc(pr.triggers.join('\n'))}</textarea></label>
    <label class="field"><span>Foods I avoid (allergies, preferences)</span><textarea data-change="list" data-key="exclusions" placeholder="Peanuts">${esc(pr.exclusions.join('\n'))}</textarea></label>
    <p class="tiny">Snacks containing a food you avoid are left out of suggestions.</p>`);

  h += acc('mfp', '📝', 'MyFitnessPal link', `
    <label class="field"><span>The "Open MyFitnessPal" button opens…</span><select data-change="mfpOpen">
      <option value="app" ${pr.mfpOpen !== 'web' ? 'selected' : ''}>The app if it's installed (Android), otherwise the website</option>
      <option value="web" ${pr.mfpOpen === 'web' ? 'selected' : ''}>Always the website</option></select></label>
    <label class="field"><span>Website page</span><input type="url" data-change="mfpUrl" value="${esc(pr.mfpUrl)}"></label>
    <p class="tiny">On Android this launches the MyFitnessPal app directly, and opens the website if the app isn't installed. iPhones don't allow web apps to launch another app directly, so iPhone opens the website (iOS may pass it to the app). Either way this is only a shortcut — nothing is connected or shared.</p>`);

  h += acc('notify', '🔔', 'Reminders', `
    ${sw(n.enabled, 'notifyEnable', 'Gentle reminders', notifSupport ? (perm === 'granted' ? 'Notifications allowed in this browser.' : perm === 'denied' ? 'Notifications are blocked in browser settings — reminders will appear inside the app instead.' : 'You’ll be asked for permission. Reminders also appear inside the app.') : 'This browser doesn’t support notifications — reminders appear inside the app while it’s open.')}
    ${n.enabled ? `${[['morning', 'Morning encouragement'], ['water', 'Water reminder'], ['evening', 'Evening check-in'], ['weekly', 'Weekly reflection']].map(([k, l]) => `
      <div class="row" style="border-top:1px solid var(--line);padding-top:6px">${sw(n[k].on, 'notifyToggle', l, '', `data-key="${k}"`)}</div>
      ${n[k].on ? `<div class="grid2">${k === 'weekly' ? `<label class="field"><span>Day</span><select data-change="notifyDay">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${+n.weekly.day === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>` : ''}<label class="field"><span>Time</span><input type="time" value="${esc(n[k].time)}" data-change="notifyTime" data-key="${k}"></label></div>` : ''}`).join('')}
      <div class="grid2" style="border-top:1px solid var(--line);padding-top:10px"><label class="field"><span>Quiet hours from</span><input type="time" value="${esc(n.quietStart)}" data-change="quiet" data-key="quietStart"></label><label class="field"><span>until</span><input type="time" value="${esc(n.quietEnd)}" data-change="quiet" data-key="quietEnd"></label></div>
      <button class="btn ghost sm" data-act="testNotify">Send a test reminder</button>` : ''}
    <p class="tiny" style="margin-top:8px">Off by default. Reminder text is generic, so nothing personal shows on a lock screen. Web browsers can only remind you reliably while the app is open or recently used — the in-app reminder is the fallback.</p>`);

  h += acc('data', '💾', 'Your data', `
    <p class="small" style="margin-bottom:10px">Everything is stored only in this browser on this device. Clearing browser data, or uninstalling the home-screen app, can erase it — export a backup now and then.</p>
    <div class="stack"><button class="btn sage block" data-act="export" data-kind="json">⬇ Export full backup (JSON)</button>
    <div class="grid3"><button class="btn ghost sm" data-act="export" data-kind="weights">Weights CSV</button><button class="btn ghost sm" data-act="export" data-kind="daily">Daily CSV</button><button class="btn ghost sm" data-act="export" data-kind="journal">Journal CSV</button></div>
    <label class="btn ghost block" style="position:relative">⬆ Import a backup<input type="file" accept="application/json,.json" data-change="import" style="position:absolute;inset:0;opacity:0;cursor:pointer" aria-label="Import a backup file"></label>
    <p class="tiny" id="persist-status"></p>
    <button class="btn danger block" data-act="deleteAll">Delete all data…</button></div>`);

  h += acc('demo', '🧪', 'Demo mode', demo
    ? `<p class="small" style="margin-bottom:10px">You're viewing <b>sample data</b>. Your real profile is untouched.</p><div class="row wrap"><button class="btn primary" data-act="exitDemo">Exit demo</button><button class="btn ghost" data-act="resetDemo">Reset demo data</button></div>`
    : `<p class="small" style="margin-bottom:10px">Explore the app with clearly labelled sample data, kept completely separate from your real profile.</p><button class="btn ghost" data-act="enterDemo">Explore demo data</button>`);

  h += acc('about', '🌸', `About & privacy <span class="pill plain" style="margin-left:6px">v${esc(V.version)}</span>`, `
    <div class="version-card"><div><p class="eyebrow">Version</p><p class="vnum">${esc(V.version)}</p></div><p class="small" style="text-align:right">Updated<br>${V.date ? esc(fmtD(V.date, { month: 'short', day: 'numeric', year: 'numeric' })) : '—'}</p></div>
    <div class="row wrap" style="margin-bottom:12px"><button class="btn sm ghost" data-act="checkUpdate">Check for updates</button><button class="btn sm ghost" data-act="whatsNew">What's new</button></div>
    <p class="tiny" id="update-status" style="margin-bottom:12px" role="status"></p>
    <div class="stack small"><p><b>Project 150</b> is a motivational companion to MyFitnessPal. It doesn't set calorie targets, and MyFitnessPal stays your food tracker. There's no connection to MyFitnessPal — the button just opens it.</p>
    <p>No accounts, analytics, advertising or sharing. Data never leaves this device unless you export it. This is a personal app, not a medical device, and it doesn't claim medical-grade security.</p>
    <p>If food, weight or eating ever feels distressing, please reach out to a healthcare professional. You deserve support.</p>
    <p class="tiny">Data format v${C.SCHEMA}.</p></div>`);
  h += `<p class="vfoot">Project 150 · v${esc(V.version)}</p>`;
  setTimeout(updatePersistStatus, 0);
  return h;
}
function updatePersistStatus() {
  const el = $('#persist-status'); if (!el) return;
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { el.textContent = p ? '✓ This browser has agreed to keep your data unless you clear it.' : 'Storage may be cleared by the browser if space runs low — backups are your safety net.'; }).catch(() => {});
}

/* ═════════════════════ modal, toast, celebration ═════════════════════ */
const modals = [];
function openModal(html, label, onClose) {
  const prev = document.activeElement;
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label || 'Dialog')}"><div class="grab" aria-hidden="true"></div><div class="sheet-body">${html}</div></div>`;
  ov.addEventListener('click', e => { if (e.target === ov) closeModal(); });
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  modals.push({ ov, prev, onClose });
  focusFirst(ov);
  return ov;
}
function focusFirst(ov) { const f = ov.querySelector('[autofocus]') || ov.querySelector('input:not([type=hidden]),select,textarea,button:not([data-act=closeModal])') || ov.querySelector('button'); if (f) f.focus(); }
function setSheet(html) { const m = modals[modals.length - 1]; if (!m) return; m.ov.querySelector('.sheet-body').innerHTML = html; focusFirst(m.ov); }
function closeModal() {
  const m = modals.pop(); if (!m) return;
  m.ov.remove();
  if (!modals.length) document.body.style.overflow = '';
  if (m.onClose) m.onClose();
  if (m.prev && document.contains(m.prev)) m.prev.focus();
}
const head = (title) => `<div class="sheet-head"><h2>${title}</h2><button class="iconbtn" data-act="closeModal" aria-label="Close">✕</button></div>`;
let toastTimer = 0;
function toast(msg, withUndo) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button data-act="undo">Undo</button>' : ''}`;
  document.body.appendChild(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), withUndo ? 6000 : 3200);
}
function confetti() {
  if (reduced()) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const colors = ['#B38D97', '#D5ACA9', '#EBCFB2', '#C5BAAF', '#603140', '#F4E2DF'];
  box.innerHTML = Array.from({ length: 60 }, () => `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};animation-delay:${Math.random() * .6}s;animation-duration:${1.6 + Math.random() * 1.4}s"></i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 3400);
}
function celebrate({ title, sub, icon, rewardId, onClose }) {
  const keys = Object.keys(MASCOTS), k = keys[Math.floor(Math.random() * keys.length)], quote = MASCOTS[k][Math.floor(Math.random() * MASCOTS[k].length)];
  const r = rewardId && state.rewards.find(x => x.id === rewardId);
  confetti();
  openModal(`<div class="celebrate">${head('<span class="sr">Celebration</span>')}
    <img class="mascot" src="assets/mascots/${k}.png" alt="A cheerful ${k === 'redpanda' ? 'red panda' : k}">
    <div class="bubble">${esc(quote)}</div>
    <p class="eyebrow">${icon ? esc(icon) + ' ' : ''}${esc(sub || '')}</p>
    <h2 style="font-size:1.5rem;margin:4px 0 6px">${esc(title)}</h2>
    <p class="message" style="font-size:1.02rem;margin-bottom:14px">${esc(C.pickMessage('milestone', [], today(), Math.floor(Math.random() * 4)).text)}</p>
    ${r && r.status === 'available' ? `<div class="stack"><button class="btn primary block" data-act="claim" data-id="${r.id}">🎉 Claim it</button><button class="btn ghost block" data-act="closeModal">Maybe later</button>${r.freeAlt ? `<p class="small">💡 Or try the free idea: ${esc(r.freeAlt)}</p>` : ''}</div>` : `<button class="btn primary block" data-act="closeModal">Thank you!</button>`}
    </div>`, 'Celebration', onClose);
}
function celebrateRewards(ids) {
  const rs = ids.map(id => state.rewards.find(r => r.id === id)).filter(Boolean);
  if (!rs.length) return;
  if (rs.length === 1) celebrate({ title: rs[0].title, sub: rs[0].type === 'weight' ? 'Milestone reached' : 'Consistency reward earned', icon: rs[0].icon, rewardId: rs[0].id });
  else celebrate({ title: rs.length + ' rewards unlocked', sub: rs.map(r => r.title).join(' · ') });
}

/* ═════════════════════ dialogs ═════════════════════ */
function weightForm(entry) {
  const v = entry ? Wnum(entry.weightLb) : '';
  return `${head(entry ? 'Edit weigh-in' : 'Log weight')}
    <form data-submit="weight" data-id="${entry ? entry.id : ''}">
    <label class="field"><span>Weight (${units()})</span><input class="big-num" name="weight" type="number" inputmode="decimal" step="0.1" min="20" value="${v}" required autofocus ${hidden() ? 'style="-webkit-text-security:disc"' : ''}></label>
    <div class="grid2"><label class="field"><span>Date</span><input name="date" type="date" value="${entry ? entry.localDate : today()}" max="${today()}" required></label>
    <label class="field"><span>Note (optional)</span><input name="note" type="text" value="${esc(entry ? entry.note : '')}" placeholder="e.g. after travel"></label></div>
    <button class="btn primary block">Save</button>
    <p class="tiny" style="margin-top:8px">Weighing is optional and you choose how often. Day-to-day changes are normal — the 7-day average smooths them out.</p></form>`;
}
function cravingStart() {
  return `${head('Craving support')}<p class="message" style="margin-bottom:12px">What's going on right now?</p>
    <div class="grid2">${Object.keys(C.CRAVINGS).map(k => `<button class="btn ghost" style="min-height:64px;flex-direction:column;border-radius:16px" data-act="craveType" data-v="${k}"><span style="font-size:1.4rem" aria-hidden="true">${C.CRAVINGS[k].icon}</span>${esc(C.CRAVINGS[k].label)}</button>`).join('')}</div>
    <p class="tiny" style="margin-top:12px">There are no wrong answers. Eating is always okay.</p>`;
}
function cravingResponse(type) {
  const c = C.CRAVINGS[type], pr = state.prefs;
  const m = C.pickMessage('craving', pr.messageHistory, today()); pr.messageHistory = m.history; save();
  const excl = pr.exclusions.map(x => x.toLowerCase()).filter(Boolean);
  const snacks = pr.snacks.filter(s => !excl.some(x => s.toLowerCase().includes(x)));
  const showSnacks = ['hungry', 'sweet', 'habit', 'other'].includes(type) && snacks.length;
  return `${head(`${c.icon} ${esc(c.label)}`)}
    <p style="margin-bottom:10px">${esc(c.say)}</p>
    <div class="chips" style="margin-bottom:12px">${c.ideas.map(i => `<span class="chip" style="cursor:default">${esc(i)}</span>`).join('')}</div>
    ${showSnacks ? `<p class="eyebrow" style="margin-bottom:6px">Snacks you enjoy</p><div class="chips" style="margin-bottom:12px">${snacks.map(s => `<span class="chip" style="cursor:default">🍓 ${esc(s)}</span>`).join('')}</div>` : ''}
    <div class="card rose"><p class="message" style="font-size:1.05rem">“${esc(m.text)}”</p></div>
    <details class="acc" style="box-shadow:none"><summary><span class="ic" aria-hidden="true">📓</span>Add a journal note (optional)</summary><div class="in">
    <form data-submit="journal" data-type="${type}">
      <label class="field"><span>What was going on?</span><input name="trigger" type="text" list="trigger-list" placeholder="e.g. long day at work"><datalist id="trigger-list">${pr.triggers.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
      <label class="field"><span>What did you choose?</span><input name="response" type="text" placeholder="e.g. had a planned dessert"></label>
      <p class="eyebrow" style="margin-bottom:6px">How satisfying was it? (optional)</p>
      <div class="scale" role="radiogroup" aria-label="Satisfaction" style="margin-bottom:12px">${[1, 2, 3, 4, 5].map(i => `<label style="flex:1"><input class="sr" type="radio" name="satisfaction" value="${i}"><span class="btn ghost" style="width:100%;border-radius:12px">${'♥'.repeat(i)}</span></label>`).join('')}</div>
      <label class="field"><span>Note</span><textarea name="note"></textarea></label>
      <button class="btn primary block">Save note</button></form></div></details>
    <div class="row" style="margin-top:12px"><button class="btn ghost" style="flex:1" data-act="craving">Back</button><button class="btn sage" style="flex:1" data-act="closeModal">I'm okay</button></div>
    <p class="tiny" style="margin-top:10px">No scoring and no calorie “making up”. You never need to skip a meal or exercise to earn food.</p>`;
}
function rewardForm(r, type) {
  r = r || C.reward({ type: type || 'custom', status: 'locked', auto: false, title: '' });
  const t = r.type;
  return `${head(r.title ? 'Edit reward' : 'New reward')}
    <form data-submit="reward" data-id="${state.rewards.some(x => x.id === r.id) ? r.id : ''}">
    <div class="row" style="align-items:flex-end"><label class="field" style="width:76px"><span>Icon</span><input name="icon" type="text" value="${esc(r.icon)}" style="text-align:center;font-size:1.3rem"></label>
    <label class="field" style="flex:1"><span>Title</span><input name="title" type="text" value="${esc(r.title)}" required></label></div>
    <label class="field"><span>Description</span><textarea name="description" style="min-height:60px">${esc(r.description)}</textarea></label>
    <label class="field"><span>Kind of milestone</span><select name="type" data-change="rewardType">
      <option value="weight" ${t === 'weight' ? 'selected' : ''}>Weight milestone</option><option value="consistency" ${t === 'consistency' ? 'selected' : ''}>Consistency (number of days)</option><option value="custom" ${t === 'custom' ? 'selected' : ''}>Just for me (unlock any time)</option></select></label>
    <div data-show="weight" ${t === 'weight' ? '' : 'hidden'}><label class="field"><span>Unlocks at (${units()})</span><input name="weight" type="number" inputmode="decimal" step="0.1" value="${r.type === 'weight' && r.threshold != null ? Wnum(r.threshold) : ''}"></label></div>
    <div data-show="consistency" class="grid2" ${t === 'consistency' ? '' : 'hidden'}><label class="field"><span>Counting</span><select name="metric">${Object.keys(C.METRICS).map(k => `<option value="${k}" ${r.metric === k ? 'selected' : ''}>${C.METRICS[k].short}</option>`).join('')}</select></label>
      <label class="field"><span>How many</span><input name="days" type="number" inputmode="numeric" min="1" step="1" value="${r.type === 'consistency' ? esc(r.threshold) : 7}"></label></div>
    <div class="grid2"><label class="field"><span>Budget ($, optional)</span><input name="budget" type="number" inputmode="decimal" min="0" step="0.01" value="${r.budget == null ? '' : esc(r.budget)}"></label>
    <label class="field"><span>Link (optional)</span><input name="url" type="url" value="${esc(r.url)}" placeholder="https://"></label></div>
    <label class="field"><span>Free alternative</span><input name="freeAlt" type="text" value="${esc(r.freeAlt)}"></label>
    <label class="field"><span>Image link (optional)</span><input name="image" type="url" value="${esc(r.image && !r.image.startsWith('data:') ? r.image : '')}" placeholder="https://"></label>
    <label class="field"><span>…or upload a picture</span><input name="upload" type="file" accept="image/*" style="min-height:auto;padding:8px"></label>
    ${r.image && r.image.startsWith('data:') ? `<label class="row small" style="margin-bottom:10px"><input type="checkbox" name="keepImage" checked style="width:20px;height:20px"> Keep current picture</label>` : ''}
    <button class="btn primary block">Save reward</button>
    ${r.status !== 'claimed' && state.rewards.some(x => x.id === r.id) ? `<button type="button" class="btn danger block" style="margin-top:8px" data-act="deleteReward" data-id="${r.id}">Delete reward</button>` : ''}
    ${r.status === 'claimed' ? '<p class="tiny" style="margin-top:8px">Claimed rewards stay in your history.</p>' : ''}
    </form>`;
}
function downscale(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 320 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = rej; img.src = url;
  });
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ═════════════════════ actions (data-act) ═════════════════════ */
const A = {
  tab(el) { ui.tab = el.dataset.tab; history.replaceState(null, '', '#' + ui.tab); closeAll(); render(); window.scrollTo(0, 0); $('#app').focus({ preventScroll: true }); },
  sub(el) { ui.sub[el.dataset.tab] = el.dataset.v; render(); },
  closeModal() { closeModal(); },
  undo() { document.querySelectorAll('.toast').forEach(t => t.remove()); undo(); },
  // onboarding
  onbNext() { onbCapture(); const err = onbValid(); if (err) { toast(err); return; } if (ui.onb >= 5) return finishOnboarding(); ui.onb++; render(); focusMain(); },
  onbBack() { onbCapture(); ui.onb = Math.max(0, ui.onb - 1); render(); focusMain(); },
  onbUnits(el) {
    onbCapture(); const d = ui.onbData, to = el.dataset.v; if (d.units === to) return;
    const conv = v => v === '' ? '' : C.round1(C.fromLb(C.toLb(+v, d.units), to));
    d.start = conv(d.start); d.goal = conv(d.goal); d.units = to; render();
  },
  onbWaterUnit(el) { const d = ui.onbData, to = el.dataset.v; d.water = C.round1(C.fromMl(C.toMl(+d.water, d.waterUnit), to)); if (to === 'ml') d.water = Math.round(d.water / 10) * 10; d.waterUnit = to; render(); },
  onbPause() { onbCapture(); ui.onbData.pauseWeight = !ui.onbData.pauseWeight; render(); },
  onbHabit(el) { const d = ui.onbData, id = el.dataset.id; d.habits = d.habits.includes(id) ? d.habits.filter(x => x !== id) : d.habits.concat(id); onbCapture(); render(); const b = document.querySelector(`[data-act=onbHabit][data-id="${id}"]`); if (b) b.focus(); },
  // today
  habit(el) {
    const t = today(), h = state.habits.find(x => x.id === el.dataset.id);
    if (!h) return;
    const on = C.habitDone(state, h, t);
    if (on && h.kind === 'water' && !(state.habitLogs[C.logKey(h.id, t)] || {}).completed) { toast('Done automatically — you reached your water goal.'); return; }
    const before = C.consistencyCounts(state).habit;
    commit(C.setHabit(state, h.id, t, !on));
    if (!on) { const st = state; announce(h.title + ' done'); if (C.consistencyCounts(st).habit > before && !document.querySelector('.overlay')) toast(C.pickMessage('habit', [], t, Math.floor(Math.random() * 5)).text); }
    refocus(`[data-act=habit][data-id="${h.id}"]`);
  },
  skip(el) {
    const t = today(), log = state.habitLogs[C.logKey(el.dataset.id, t)] || {};
    commit(C.setHabit(state, el.dataset.id, t, false, { skipped: !log.skipped }));
    refocus(`[data-act=skip][data-id="${el.dataset.id}"]`);
  },
  restDay() { const s = C.clone(state), t = today(); s.days[t] = Object.assign({}, s.days[t], { rest: !(s.days[t] || {}).rest }); commit(s); refocus('[data-act=restDay]'); },
  scale(el) {
    const s = C.clone(state), t = today(), f = el.dataset.field, v = +el.dataset.v;
    s.days[t] = Object.assign({}, s.days[t]); s.days[t][f] = s.days[t][f] === v ? null : v; commit(s);
    refocus(`[data-act=scale][data-field="${f}"][data-v="${v}"]`);
  },
  water(el) { commit(C.addWater(state, today(), +el.dataset.ml)); announce('Added ' + C.fmtWater(+el.dataset.ml, state.prefs.waterUnit)); refocus('[data-act=water]'); },
  waterUndo() { commit(C.undoWater(state, today())); announce('Removed the last water entry'); refocus('[data-act=waterUndo]:not([disabled])') || refocus('[data-act=water]'); },
  waterCustom() {
    const u = state.prefs.waterUnit;
    openModal(`${head('Add water')}<form data-submit="water"><label class="field"><span>Amount (${u === 'cup' ? 'cups' : u})</span><input class="big-num" name="amount" type="number" inputmode="decimal" min="0.1" step="any" required autofocus></label>
      <div class="chips" style="margin-bottom:12px">${(u === 'ml' ? [250, 330, 500, 750] : u === 'cup' ? [0.5, 1, 2] : u === 'l' ? [0.25, 0.5, 1] : [8, 12, 16, 20, 32]).map(v => `<button type="button" class="chip" data-act="fillWater" data-v="${v}">${v} ${u === 'cup' ? 'cups' : u}</button>`).join('')}</div>
      <button class="btn sage block">Add</button></form>`, 'Add water');
  },
  fillWater(el) { const i = document.querySelector('.overlay input[name=amount]'); i.value = el.dataset.v; i.focus(); },
  dismissBanner() { ui.banner = null; render(); },
  reveal() { ui.reveal = !ui.reveal; render(); refocus('[data-act=reveal]'); },
  // weight
  logWeight() { if (state.profile.pauseWeight) return; openModal(weightForm(null), 'Log weight'); },
  editWeight(el) { const w = state.weights.find(x => x.id === el.dataset.id); if (w) openModal(weightForm(w), 'Edit weigh-in'); },
  delWeight(el) { const s = C.clone(state); s.weights = s.weights.filter(w => w.id !== el.dataset.id); commit(s, { undoable: true }); toast('Weigh-in deleted', true); },
  dupChoice(el) {
    const p = ui.pendingWeight; if (!p) return;
    closeModal();
    if (el.dataset.v === 'cancel') return;
    saveWeight(Object.assign({}, p, { replaceId: el.dataset.v === 'replace' ? p.dupId : p.replaceId }));
  },
  freq(el) { const s = C.clone(state); s.prefs.weighFrequency = el.dataset.v; commit(s); },
  chartRange(el) { ui.chartRange = +el.dataset.v; render(); },
  chartOnce() { ui.chartOnce = true; render(); },
  toggleTable() { ui.showTable = !ui.showTable; render(); refocus('[data-act=toggleTable]'); },
  jumpTiles() { if (ui.tileJump) ui.tileJump(); },
  goWins() { ui.tab = 'journey'; ui.sub.journey = 'wins'; render(); },
  addWin(el) {
    const cat = C.NSV_CATEGORIES.find(c => c[0] === el.dataset.cat);
    openModal(`${head(cat[1] + ' ' + esc(cat[2]))}<form data-submit="win" data-cat="${cat[0]}"><label class="field"><span>What happened? (optional)</span><textarea name="note" autofocus placeholder="e.g. walked up the hill without stopping"></textarea></label>
      <label class="field"><span>Date</span><input name="date" type="date" value="${today()}" max="${today()}"></label><button class="btn sage block">Celebrate it</button></form>`, 'Add a win');
  },
  delWin(el) { const s = C.clone(state); s.nsv = s.nsv.filter(n => n.id !== el.dataset.id); commit(s, { undoable: true }); toast('Win removed', true); },
  // rewards
  claim(el) {
    const id = el.dataset.id, r = state.rewards.find(x => x.id === id);
    closeAll();
    commit(C.setRewardStatus(state, id, 'claimed', today()), { undoable: true });
    confetti(); toast('Claimed “' + (r ? r.title : 'reward') + '” — enjoy it!', true);
  },
  postpone(el) { commit(C.setRewardStatus(state, el.dataset.id, 'postpone', today())); },
  skipReward(el) { commit(C.setRewardStatus(state, el.dataset.id, 'skipped', today()), { undoable: true }); toast('Skipped — you can restore it any time', true); },
  restore(el) { commit(C.setRewardStatus(state, el.dataset.id, 'restore', today())); },
  unlockCustom(el) { const s = C.clone(state), r = s.rewards.find(x => x.id === el.dataset.id); r.status = 'available'; r.earnedAt = today(); r.earnedVia = 'user'; commit(s); celebrate({ title: r.title, sub: 'Just for you', icon: r.icon, rewardId: r.id }); },
  confirmMilestone(el) {
    const r = state.rewards.find(x => x.id === el.dataset.id);
    openModal(`${head('Confirm a milestone')}<p style="margin-bottom:10px">Have you been at or past <b>${hidden() ? 'this milestone' : W(r.threshold)}</b> for a while?</p>
      <p class="small" style="margin-bottom:14px">Perfect if you don't weigh in often. Once confirmed it's yours to keep — normal ups and downs never take it away.</p>
      <div class="stack"><button class="btn primary block" data-act="doConfirm" data-id="${r.id}">Yes, I've held it</button><button class="btn ghost block" data-act="closeModal">Not yet</button></div>`, 'Confirm milestone');
  },
  doConfirm(el) { closeModal(); const id = el.dataset.id; state = C.confirmMilestone(state, id, today()); commit(state, { celebrate: false }); celebrateRewards([id]); },
  editReward(el) { const r = el.dataset.id && state.rewards.find(x => x.id === el.dataset.id); openModal(rewardForm(r ? C.clone(r) : null, el.dataset.type), r ? 'Edit reward' : 'New reward'); },
  deleteReward(el) { closeModal(); const s = C.clone(state); s.rewards = s.rewards.filter(r => r.id !== el.dataset.id); commit(s, { undoable: true }); toast('Reward deleted', true); },
  delDeposit(el) { const s = C.clone(state); s.savings.deposits = s.savings.deposits.filter(d => d.id !== el.dataset.id); commit(s, { undoable: true }); toast('Deposit removed', true); },
  habitDeposit(el) { const f = el.closest('form'); f.amount.value = el.dataset.v; f.note.value = '$1 × ' + el.dataset.v + ' habit days'; f.amount.focus(); },
  // craving
  craving() { if (modals.length) setSheet(cravingStart()); else openModal(cravingStart(), 'Craving support'); },
  craveType(el) { setSheet(cravingResponse(el.dataset.v)); },
  delJournal(el) { const s = C.clone(state); s.journal = s.journal.filter(j => j.id !== el.dataset.id); commit(s, { undoable: true }); toast('Entry deleted', true); },
  // insights
  week(el) { const n = C.addDays(ui.week, +el.dataset.v); if (n <= C.weekStart(today())) { ui.week = n; render(); refocus(`[data-act=week][data-v="${el.dataset.v}"]`); } },
  // settings
  toggle(el) {
    const s = C.clone(state), path = el.dataset.path; setPath(s, path, !getPath(s, path));
    if (path === 'profile.hideWeight') ui.reveal = false;
    commit(s); refocus(`[data-act=toggle][data-path="${path}"]`);
  },
  habitMove(el) {
    const s = C.clone(state), list = s.habits.sort((a, b) => a.sortOrder - b.sortOrder), i = list.findIndex(h => h.id === el.dataset.id), j = i + (+el.dataset.v);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; list.forEach((h, k) => { h.sortOrder = k; });
    commit(s); refocus(`[data-act=habitMove][data-id="${el.dataset.id}"][data-v="${el.dataset.v}"]:not([disabled])`);
  },
  habitActive(el) { const s = C.clone(state), h = s.habits.find(x => x.id === el.dataset.id); h.active = !h.active; commit(s); refocus(`[data-act=habitActive][data-id="${h.id}"]`); },
  habitDelete(el) { const s = C.clone(state); s.habits = s.habits.filter(h => h.id !== el.dataset.id); commit(s, { undoable: true }); toast('Habit removed (past days still count)', true); },
  async notifyEnable() {
    const s = C.clone(state), n = s.prefs.notifications;
    if (!n.enabled && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* older Safari */ }
    }
    n.enabled = !n.enabled;
    if (n.enabled && !['morning', 'water', 'evening', 'weekly'].some(k => n[k].on)) n.morning.on = true;
    commit(s); refocus('[data-act=notifyEnable]');
  },
  notifyToggle(el) { const s = C.clone(state); const r = s.prefs.notifications[el.dataset.key]; r.on = !r.on; commit(s); refocus(`[data-act=notifyToggle][data-key="${el.dataset.key}"]`); },
  testNotify() { fireReminder('morning', true); },
  export(el) {
    const k = el.dataset.kind, d = today(), tag = demo ? '-DEMO' : '';
    if (k === 'json') download(`project-150-backup${tag}-${d}.json`, C.exportBackup(state), 'application/json');
    if (k === 'weights') download(`project-150-weights${tag}-${d}.csv`, C.weightsCSV(state), 'text/csv');
    if (k === 'daily') download(`project-150-daily${tag}-${d}.csv`, C.dailyCSV(state), 'text/csv');
    if (k === 'journal') download(`project-150-journal${tag}-${d}.csv`, C.journalCSV(state), 'text/csv');
    toast('Export ready');
  },
  doImport() { const v = ui.pendingImport; if (!v) return; closeModal(); state = C.evaluateRewards(v.data, today()).state; save(); ui.pendingImport = null; render(); toast('Backup restored'); },
  deleteAll() {
    openModal(`${head('Delete all data?')}<p style="margin-bottom:10px">This permanently removes ${demo ? 'the demo data' : 'everything this app has stored on this device'}: weigh-ins, habits, rewards, journal and settings.</p>
      <p class="small" style="margin-bottom:12px">Consider exporting a backup first.</p>
      <form data-submit="deleteAll"><label class="field"><span>Type DELETE to confirm</span><input name="confirm" type="text" autocomplete="off" autocapitalize="characters" required></label>
      <div class="stack"><button type="button" class="btn sage block" data-act="export" data-kind="json">Export a backup first</button><button class="btn danger block">Delete everything</button></div></form>`, 'Delete all data');
  },
  whatsNew() { showWhatsNew(false); },
  async checkUpdate() {
    const out = $('#update-status');
    const say = t => { if (out) out.textContent = t; };
    if (!navigator.onLine) { say('You’re offline. Connect to the internet to check for updates.'); return; }
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') { say('Updates load automatically each time you open the page.'); return; }
    say('Checking…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
      const res = await fetch('version.js?check=' + Date.now(), { cache: 'no-store' });
      const m = (await res.text()).match(/version:\s*'([^']+)'/);
      const latest = m && m[1];
      if (latest && latest !== V.version) { say('Version ' + latest + ' is available.'); showUpdateBanner(latest); }
      else say('You’re on the latest version (' + V.version + ').');
    } catch (e) { say('Couldn’t check right now. Try again in a moment.'); }
  },
  reloadApp() { location.reload(); },
  enterDemo() { try { localStorage.setItem(MODE_KEY, 'demo'); } catch (e) { /* ignore */ } demo = true; state = load(); save(); ui.tab = 'today'; history.replaceState(null, '', '#today'); render(); toast('Demo mode — sample data only'); },
  exitDemo() { try { localStorage.removeItem(MODE_KEY); } catch (e) { /* ignore */ } demo = false; state = load(); ui.tab = 'today'; history.replaceState(null, '', '#today'); render(); toast(state.profile.onboarded ? 'Back to your real profile' : 'Demo closed'); },
  resetDemo() { state = C.demoState(today()); save(); render(); toast('Demo data reset'); },
};
function closeAll() { while (modals.length) closeModal(); }
function focusMain() { const h = $('#app h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }
function refocus(sel) { const el = document.querySelector(sel); if (el) { el.focus({ preventScroll: true }); return true; } return false; }

/* ═════════════════════ form submits (data-submit) ═════════════════════ */
function saveWeight({ date, valueLb, note, replaceId }) {
  commit(C.addWeight(state, { date, valueLb, note, replaceId }), { undoable: true });
  toast(replaceId ? 'Weigh-in updated' : 'Weigh-in saved', true);
}
const SUB = {
  weight(f) {
    const v = parseFloat(String(f.weight.value).replace(',', '.')), date = f.date.value;
    const lb = C.toLb(v, units());
    if (!isFinite(v) || lb < 40 || lb > 1400) { toast('Please enter a weight between ' + (units() === 'kg' ? '18 and 635 kg' : '40 and 1400 lb') + '.'); return; }
    if (!C.isISODate(date) || date > today()) { toast('Please choose today or an earlier date.'); return; }
    const p = { date, valueLb: lb, note: f.note.value.trim(), replaceId: f.dataset.id || null };
    const dups = C.findDuplicates(state.weights, date).filter(w => w.id !== p.replaceId);
    if (dups.length) {
      const same = dups.find(w => Math.abs(w.weightLb - lb) < 0.05);
      ui.pendingWeight = Object.assign(p, { dupId: dups[0].id });
      setSheet(`${head('Already logged that day')}<p style="margin-bottom:12px">${same ? 'You already saved exactly this weigh-in — maybe a double tap?' : `You have a weigh-in of <b>${W(dups[0].weightLb)}</b> on ${esc(fmtD(date))}.`}</p>
        <div class="stack"><button class="btn primary block" data-act="dupChoice" data-v="replace">Replace it</button>${same ? '' : '<button class="btn ghost block" data-act="dupChoice" data-v="both">Keep both</button>'}<button class="btn ghost block" data-act="dupChoice" data-v="cancel">Cancel</button></div>`);
      return;
    }
    closeModal(); saveWeight(p);
  },
  water(f) { const v = parseFloat(f.amount.value); if (!(v > 0)) return; closeModal(); commit(C.addWater(state, today(), C.toMl(v, state.prefs.waterUnit))); announce('Water added'); },
  win(f) {
    const s = C.clone(state), cat = C.NSV_CATEGORIES.find(c => c[0] === f.dataset.cat);
    s.nsv.push({ id: C.uid('n'), date: f.date.value || today(), category: cat[0], note: f.note.value.trim() });
    closeModal();
    const ev = C.evaluateRewards(s, today());
    state = ev.state; save(); render();
    celebrate({ title: cat[2], sub: 'Non-scale win', icon: cat[1], onClose: ev.newly.length ? () => setTimeout(() => celebrateRewards(ev.newly), 150) : null });
  },
  journal(f) {
    const s = C.clone(state), sat = f.querySelector('input[name=satisfaction]:checked');
    s.journal.push({ id: C.uid('j'), date: today(), ts: new Date().toISOString(), cravingType: f.dataset.type, trigger: f.trigger.value.trim(), response: f.response.value.trim(), satisfaction: sat ? +sat.value : null, note: f.note.value.trim(), mood: null, energy: null });
    closeModal(); commit(s); toast('Saved to your journal');
  },
  async reward(f) {
    const s = C.clone(state), id = f.dataset.id;
    let r = id ? s.rewards.find(x => x.id === id) : C.reward({ auto: false, sortOrder: 60 });
    const type = f.type.value;
    r.title = f.title.value.trim() || 'Reward'; r.icon = f.icon.value.trim() || '🎁'; r.description = f.description.value.trim();
    r.freeAlt = f.freeAlt.value.trim(); r.url = f.url.value.trim(); r.budget = f.budget.value === '' ? null : +f.budget.value;
    if (type === 'weight') {
      const v = parseFloat(f.weight.value);
      if (!isFinite(v)) { toast('Add the weight this reward unlocks at.'); return; }
      const lb = C.round1(C.toLb(v, units()));
      if (r.type !== 'weight' || Math.abs(lb - r.threshold) > 0.05) { r.auto = false; r.lossLb = null; }
      r.threshold = lb; r.metric = null;
    } else if (type === 'consistency') {
      const n = parseInt(f.days.value, 10); if (!(n > 0)) { toast('Add how many days this takes.'); return; }
      r.threshold = n; r.metric = f.metric.value; r.auto = false;
    } else { r.threshold = null; r.metric = null; }
    r.type = type;
    if (f.upload.files && f.upload.files[0]) { try { r.image = await downscale(f.upload.files[0]); } catch (e) { toast('Couldn’t read that picture.'); return; } }
    else if (f.image.value.trim()) r.image = f.image.value.trim();
    else if (!(f.keepImage && f.keepImage.checked)) r.image = '';
    if (!id) s.rewards.push(r);
    closeModal(); commit(s); toast('Reward saved');
  },
  deposit(f) {
    const amt = Math.round(parseFloat(f.amount.value) * 100) / 100; if (!(amt > 0)) return;
    const s = C.clone(state); s.savings.deposits.push({ id: C.uid('d'), amount: amt, date: f.date.value || today(), note: f.note.value.trim() });
    commit(s); toast('Added ' + money(amt) + ' to your fund');
  },
  profile(f) {
    const start = C.round1(C.toLb(parseFloat(f.start.value), units())), goal = C.round1(C.toLb(parseFloat(f.goal.value), units()));
    if (!(start > 40 && start < 1400 && goal > 40 && goal < 1400)) { toast('Please enter weights in a sensible range.'); return; }
    const pv = C.previewProfileChange(state, start, goal);
    ui.pendingProfile = { start, goal };
    const li = (arr, fn) => arr.length ? `<ul style="margin:4px 0 10px 18px">${arr.map(fn).join('')}</ul>` : '';
    openModal(`${head('Preview changes')}
      <p style="margin-bottom:10px">${W(state.profile.startLb)} → ${W(state.profile.goalLb)} &nbsp;becomes&nbsp; <b>${W(start)} → ${W(goal)}</b></p>
      ${pv.changes.length ? `<p class="eyebrow">Milestones that move</p>${li(pv.changes, c => `<li class="small">${esc(c.title)}: ${W(c.from)} → ${W(c.to)}</li>`)}` : ''}
      ${pv.added.length ? `<p class="eyebrow">New milestones</p>${li(pv.added, c => `<li class="small">${esc(c.title)} at ${W(c.to)}</li>`)}` : ''}
      ${pv.removed.length ? `<p class="eyebrow">Locked milestones removed (outside the new range)</p>${li(pv.removed, c => `<li class="small">${esc(c.title)}</li>`)}` : ''}
      ${pv.kept.length ? `<p class="eyebrow">Kept exactly as they are</p>${li(pv.kept, c => `<li class="small">${esc(c.title)} — ${c.status === 'locked' ? 'custom threshold' : c.status}</li>`)}` : ''}
      ${!pv.changes.length && !pv.added.length && !pv.removed.length ? '<p class="small" style="margin-bottom:10px">No milestones change.</p>' : ''}
      <p class="tiny" style="margin-bottom:12px">Earned and claimed rewards keep their history. Your weigh-ins are not changed.</p>
      <div class="stack"><button class="btn primary block" data-act="applyProfile">Apply changes</button><button class="btn ghost block" data-act="closeModal">Cancel</button></div>`, 'Preview changes');
  },
  addHabit(f) {
    const t = f.title.value.trim(); if (!t) return;
    const s = C.clone(state); s.habits.push({ id: C.uid('h'), kind: 'custom', icon: '✨', title: t, active: true, sortOrder: s.habits.length, target: null, unit: '' });
    commit(s); toast('Habit added'); refocus('#new-habit');
  },
  deleteAll(f) {
    if (f.confirm.value.trim().toUpperCase() !== 'DELETE') { toast('Type DELETE to confirm.'); return; }
    try { localStorage.removeItem(demo ? DEMO_KEY : KEY); if (demo) localStorage.removeItem(MODE_KEY); } catch (e) { /* ignore */ }
    demo = false; closeAll(); state = load(); ui.tab = 'today'; ui.onb = 0; render(); toast('All data deleted');
  },
};
A.applyProfile = () => { const p = ui.pendingProfile; if (!p) return; closeModal(); commit(C.applyProfileChange(state, p.start, p.goal)); toast('Goal updated — earned rewards kept'); };

/* ═════════════════════ change / input handlers ═════════════════════ */
const CH = {
  units(el) { const s = C.clone(state); s.profile.units = el.value; commit(s); },
  theme(el) { const s = C.clone(state); s.profile.theme = el.value; commit(s); },
  habitDayMin(el) { const s = C.clone(state); s.prefs.habitDayMin = +el.value; commit(s); },
  waterGoal(el) { const v = parseFloat(el.value); if (!(v >= 0)) return; const s = C.clone(state); s.prefs.waterGoalMl = Math.round(C.toMl(v, s.prefs.waterUnit)); commit(s); },
  waterStep(el) { const v = parseFloat(el.value); if (!(v > 0)) return; const s = C.clone(state); s.prefs.waterStepMl = Math.round(C.toMl(v, s.prefs.waterUnit)); commit(s); },
  waterUnit(el) { const s = C.clone(state); s.prefs.waterUnit = el.value; commit(s); },
  habitTitle(el) { const s = C.clone(state), h = s.habits.find(x => x.id === el.dataset.id); if (el.value.trim()) { h.title = el.value.trim(); commit(s); } },
  habitIcon(el) { const s = C.clone(state), h = s.habits.find(x => x.id === el.dataset.id); h.icon = el.value.trim(); commit(s); },
  list(el) { const s = C.clone(state); s.prefs[el.dataset.key] = el.value.split(/\n|,/).map(x => x.trim()).filter(Boolean); commit(s); },
  notifyTime(el) { const s = C.clone(state); s.prefs.notifications[el.dataset.key].time = el.value; delete s.prefs.notifications.lastFired[el.dataset.key]; commit(s); },
  notifyDay(el) { const s = C.clone(state); s.prefs.notifications.weekly.day = +el.value; commit(s); },
  quiet(el) { const s = C.clone(state); s.prefs.notifications[el.dataset.key] = el.value; commit(s); },
  mfpOpen(el) { const s = C.clone(state); s.prefs.mfpOpen = el.value; commit(s); },
  mfpUrl(el) { const v = el.value.trim(); if (!/^https:\/\//.test(v)) { toast('Please use a link starting with https://'); return; } const s = C.clone(state); s.prefs.mfpUrl = v; commit(s); },
  savingsTitle(el) { const s = C.clone(state); s.savings.title = el.value.trim() || 'Savings goal'; commit(s); },
  savingsTarget(el) { const v = parseFloat(el.value); if (!(v >= 0)) return; const s = C.clone(state); s.savings.target = v; commit(s); },
  rewardType(el) { const f = el.closest('form'); f.querySelectorAll('[data-show]').forEach(d => { d.hidden = d.dataset.show !== el.value; }); },
  import(el) {
    const file = el.files && el.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const v = C.validateBackup(String(rd.result));
      el.value = '';
      if (!v.ok) { openModal(`${head('Can’t import this file')}<ul style="margin-left:18px">${v.errors.map(e => `<li class="small">${esc(e)}</li>`).join('')}</ul><p class="small" style="margin-top:10px">Nothing was changed.</p>`, 'Import problem'); return; }
      ui.pendingImport = v;
      const s = v.summary;
      openModal(`${head('Restore this backup?')}<p class="small" style="margin-bottom:10px">${s.exportedAt ? 'Exported ' + esc(new Date(s.exportedAt).toLocaleString()) + '. ' : ''}Contains ${s.weights} weigh-ins, ${s.habitDays} habit days, ${s.rewards} rewards and ${s.journal} journal entries.</p>
        <p style="margin-bottom:12px"><b>This replaces the data currently on this device${demo ? ' (demo profile)' : ''}.</b></p>
        <div class="stack"><button class="btn primary block" data-act="doImport">Replace with backup</button><button class="btn ghost block" data-act="closeModal">Cancel</button></div>`, 'Restore backup');
    };
    rd.readAsText(file);
  },
};
let inputTimer = 0;
const IN = {
  dayNote(el) { const s = state, t = today(); s.days[t] = Object.assign({}, s.days[t], { note: el.value }); save(); },
  cycleNote(el) { const s = state, t = today(); s.days[t] = Object.assign({}, s.days[t], { cycle: el.value }); save(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  fn(el, e);
});
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CH[el.dataset.change]) CH[el.dataset.change](el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (!el || !IN[el.dataset.input]) return; clearTimeout(inputTimer); inputTimer = setTimeout(() => IN[el.dataset.input](el), 350); });
document.addEventListener('submit', e => { const f = e.target.closest('form[data-submit]'); if (!f) return; e.preventDefault(); SUB[f.dataset.submit](f); });
document.addEventListener('keydown', e => {
  if (!modals.length) return;
  const ov = modals[modals.length - 1].ov;
  if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
  if (e.key === 'Tab') { // keep focus inside the dialog
    const f = Array.from(ov.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')).filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details[data-acc]')) ui.openAcc[d.dataset.acc] = d.open; }, true);
window.addEventListener('resize', () => { if (ui.tab === 'journey' && ui.sub.journey === 'board') mountTiles(); });
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.some(x => x[0] === t) && t !== ui.tab) { ui.tab = t; closeAll(); render(); } });
window.addEventListener('storage', e => { if (e.key === KEY || e.key === DEMO_KEY) { state = load(); render(); } }); // another tab changed data

/* ═════════════════════ reminders & midnight rollover ═════════════════════ */
async function fireReminder(key, test) {
  const text = C.REMINDER_TEXT[key];
  ui.banner = { key, text: test ? 'Test reminder: ' + text : text };
  if (ui.tab === 'today') render();
  let shown = false;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) { await reg.showNotification('Project 150', { body: text, tag: 'p150-' + key, icon: 'icons/icon-192.png', silent: key !== 'morning' }); shown = true; }
      else { new Notification('Project 150', { body: text, tag: 'p150-' + key }); shown = true; }
    } catch (e) { shown = false; }
  }
  if (test) toast(shown ? 'Test sent — check your notifications' : 'Shown in the app (system notifications aren’t available here)');
}
function tick() {
  const t = today();
  if (t !== ui.lastDate) { // local midnight: new day, fresh water counter and habits
    const wasThisWeek = ui.week === C.weekStart(ui.lastDate);
    ui.lastDate = t; ui.reveal = false; ui.banner = null;
    if (wasThisWeek) ui.week = C.weekStart(t);
    if (!modals.length) render();
  }
  if (!state.profile.onboarded || demo) return;
  const due = C.dueReminders(state.prefs.notifications, new Date());
  if (!due.length) return;
  due.forEach(d => { state.prefs.notifications.lastFired[d.key] = t; });
  save();
  const loud = due.find(d => !d.quiet);
  if (loud) fireReminder(loud.key);
}
setInterval(tick, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });

/* ═════════════════════ version & updates ═════════════════════ */
function showWhatsNew(justUpdated) {
  const list = (V.changes || []).slice(0, justUpdated ? 1 : 5);
  openModal(`${head(justUpdated ? 'Updated to ' + esc(V.version) : 'What\u2019s new')}
    ${justUpdated ? '<p class="small" style="margin-bottom:10px">Your data is safe — updates never change it.</p>' : ''}
    ${list.map(c => `<p class="eyebrow" style="margin-top:8px">Version ${esc(c.version)}${c.date ? ' · ' + esc(fmtD(c.date, { month: 'short', day: 'numeric', year: 'numeric' })) : ''}</p><ul class="changes">${c.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`).join('')}
    <button class="btn primary block" style="margin-top:14px" data-act="closeModal">Lovely</button>`, 'What\u2019s new');
}
function showUpdateBanner(latest) {
  if (document.getElementById('update-banner')) return;
  const b = document.createElement('div');
  b.id = 'update-banner'; b.className = 'warn-banner'; b.setAttribute('role', 'status');
  b.style.background = 'var(--gold-tint)'; b.style.color = 'var(--ink)';
  b.innerHTML = `✨ ${latest ? 'Version ' + esc(latest) : 'A new version'} is ready. <button class="linkbtn" data-act="reloadApp">Reload to update</button>`;
  $('#banners').after(b);
}
function checkVersionSeen() {
  let seen = null;
  try { seen = localStorage.getItem(SEEN_KEY); localStorage.setItem(SEEN_KEY, V.version); } catch (e) { return; }
  if (seen && seen !== V.version && state.profile.onboarded) setTimeout(() => { if (!modals.length) showWhatsNew(true); }, 600);
}
if ('serviceWorker' in navigator) {
  // A new service worker took over (it activates straight away): offer a reload so the new files are used.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBanner(); hadController = true; });
}

/* ═════════════════════ boot ═════════════════════ */
render();
tick();
checkVersionSeen();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline support unavailable', e)));
}
window.P150 = { get state() { return state; }, ui, render, C }; // handy for debugging and tests
